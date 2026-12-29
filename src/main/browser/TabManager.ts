import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  app,
  clipboard,
  dialog,
  Menu,
  session,
  WebContentsView,
  type BrowserWindow,
  type MenuItemConstructorOptions,
  type Rectangle,
  type Session,
} from 'electron';
import { buildPageScript } from '../../shared/pageScripts';
import { IPC_CHANNELS, isValidHttpOrInternalUrl } from '../../shared/ipc';
import type {
  ClosedTabEntry,
  FindResult,
  MediaSourcePayload,
  ReaderArticle,
  TabInfo,
} from '../../shared/types';
import {
  isInternalUrl,
  isLocalHost,
  normalizeInternalUrl,
  resolveNavigationInput,
  stripTrackingParams,
} from '../../shared/url';
import type { DownloadManager } from './DownloadManager';
import type { HistoryService } from './HistoryService';
import type { SettingsService } from './SettingsService';

const NORMAL_PARTITION = 'persist:priva-default';
const MAX_CLOSED_TABS = 25;
const VIDEO_URL_REGEX = /\.(mp4|webm|mkv|m3u8|mov|avi|ogv)(\?.*)?$/i;

const INTERNAL_PAGE_TITLES: Record<string, string> = {
  'priva://newtab': 'New Tab',
  'priva://privacy': 'Privacy Dashboard',
  'priva://settings': 'Settings',
  'priva://history': 'History',
  'priva://bookmarks': 'Bookmarks',
  'priva://downloads': 'Downloads',
  'priva://player': 'PRIVA Player',
  'priva://performance': 'Performance',
};

const MOBILE_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36';

export interface TabManagerOptions {
  mainWindow: BrowserWindow;
  historyService: HistoryService;
  settingsService: SettingsService;
  downloadManager: DownloadManager;
  mobileMode?: boolean;
  onSessionCreated?: (sess: Session, isPrivate: boolean) => void;
  shouldAllowPopup?: (origin: string, tabId: string) => boolean;
}

/**
 * Manages Chromium `WebContentsView` tabs, normal & ephemeral private sessions,
 * native context menus, and tab lifecycle state.
 */
export class TabManager {
  private readonly mainWindow: BrowserWindow;
  private readonly historyService: HistoryService;
  private readonly settingsService: SettingsService;
  private readonly downloadManager: DownloadManager;
  private readonly mobileMode: boolean;
  private readonly onSessionCreated?: (sess: Session, isPrivate: boolean) => void;
  private readonly shouldAllowPopup?: (origin: string, tabId: string) => boolean;

  private tabs: TabInfo[] = [];
  private readonly views = new Map<string, WebContentsView>();
  private standbyNormalView: { view: WebContentsView; useTabPreload: boolean } | null = null;
  private readonly closedTabs: ClosedTabEntry[] = [];
  private latestBounds: Rectangle = { x: 0, y: 84, width: 1200, height: 716 };
  private userVisible = true;
  private splitTabId: string | null = null;
  private privatePartition: string | null = null;
  private normalSessionInitialized = false;
  private defaultUserAgent = '';

  constructor(options: TabManagerOptions) {
    this.mainWindow = options.mainWindow;
    this.historyService = options.historyService;
    this.settingsService = options.settingsService;
    this.downloadManager = options.downloadManager;
    this.mobileMode = Boolean(options.mobileMode);
    this.onSessionCreated = options.onSessionCreated;
    this.shouldAllowPopup = options.shouldAllowPopup;
  }

  public getNormalSession(): Session {
    const sess = session.fromPartition(NORMAL_PARTITION);
    if (!this.normalSessionInitialized) {
      this.normalSessionInitialized = true;
      this.downloadManager.attachSession(sess, false);
      this.onSessionCreated?.(sess, false);
    }
    return sess;
  }

  public getPrivateSession(): Session {
    if (!this.privatePartition) {
      this.privatePartition = `priva-private-${Date.now()}`;
      const sess = session.fromPartition(this.privatePartition);
      this.downloadManager.attachSession(sess, true);
      this.onSessionCreated?.(sess, true);
      return sess;
    }
    return session.fromPartition(this.privatePartition);
  }

  public list(): TabInfo[] {
    return this.tabs.map((t) => ({ ...t }));
  }

  public getActiveTab(): TabInfo | undefined {
    return this.tabs.find((t) => t.active);
  }

  public setBounds(bounds: Rectangle): void {
    if (
      !bounds ||
      typeof bounds.x !== 'number' ||
      typeof bounds.y !== 'number' ||
      typeof bounds.width !== 'number' ||
      typeof bounds.height !== 'number'
    ) {
      return;
    }
    this.latestBounds = {
      x: Math.max(0, Math.round(bounds.x)),
      y: Math.max(0, Math.round(bounds.y)),
      width: Math.max(100, Math.round(bounds.width)),
      height: Math.max(100, Math.round(bounds.height)),
    };
    this.syncViewVisibility();
  }

  public setVisible(visible: boolean): void {
    this.userVisible = Boolean(visible);
    this.syncViewVisibility();
  }

  public setSplitTab(tabId: string | null): void {
    const next = tabId && this.tabs.some((t) => t.id === tabId) ? tabId : null;
    this.splitTabId = next;
    if (next) {
      const splitTab = this.tabs.find((t) => t.id === next);
      if (splitTab && !isInternalUrl(splitTab.url)) {
        const view = this.ensureView(splitTab);
        if (view.webContents.getURL() !== splitTab.url) {
          void view.webContents.loadURL(splitTab.url).catch(() => {});
        }
      }
    }
    this.syncViewVisibility();
  }

  public async executeMediaCommand(
    tabId: string,
    cmd: {
      action:
        | 'toggle-pure-audio'
        | 'set-speed'
        | 'set-eq'
        | 'set-gain'
        | 'next-track'
        | 'prev-track'
        | 'toggle-play'
        | 'pause';
      value?: string | number | boolean;
    }
  ): Promise<boolean> {
    const view = this.views.get(tabId);
    if (!view || view.webContents.isDestroyed()) return false;
    let script = '';
    switch (cmd.action) {
      case 'toggle-pure-audio': {
        const isLock = cmd.value === 'lock';
        const enabled = isLock || Boolean(cmd.value);
        script = `(() => {
          const v = document.querySelector('video');
          if (!v) return false;
          v.style.opacity = ${enabled ? "'0'" : "''"};
          v.style.pointerEvents = ${enabled ? "'none'" : "''"};
          v.preservesPitch = true;
          try {
            const mp = document.getElementById('movie_player');
            if (mp) {
              if (${isLock}) {
                if (typeof mp.setPlaybackQualityRange === 'function') mp.setPlaybackQualityRange('tiny', 'tiny');
                if (typeof mp.setPlaybackQuality === 'function') mp.setPlaybackQuality('tiny');
              } else if (!${enabled}) {
                if (typeof mp.setPlaybackQualityRange === 'function') mp.setPlaybackQualityRange('small', 'hd1080');
                if (typeof mp.setPlaybackQuality === 'function') mp.setPlaybackQuality('auto');
              }
            }
          } catch {}
          return true;
        })()`;
        break;
      }
      case 'set-speed': {
        const rate = Math.min(3, Math.max(0.5, Number(cmd.value) || 1));
        script = `(() => {
          const v = document.querySelector('video,audio');
          if (!v) return false;
          v.preservesPitch = true;
          v.playbackRate = ${rate};
          return true;
        })()`;
        break;
      }
      case 'set-eq': {
        const preset = typeof cmd.value === 'string' ? cmd.value : 'off';
        const gain = preset === 'bass' ? 9 : preset === 'warm' ? 4 : preset === 'vocal' ? -4 : 0;
        script = `(() => {
          const el = document.querySelector('video,audio');
          if (!el) return false;
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return false;
          if (!el.__privaEq) {
            const ctx = new Ctx();
            const src = ctx.createMediaElementSource(el);
            const low = ctx.createBiquadFilter();
            low.type = 'lowshelf';
            low.frequency.value = 180;
            const gainNode = ctx.createGain();
            gainNode.gain.value = 1;
            src.connect(low);
            low.connect(gainNode);
            gainNode.connect(ctx.destination);
            el.__privaEq = { ctx, low, gainNode };
          }
          if (el.__privaEq.ctx.state === 'suspended') {
            void el.__privaEq.ctx.resume();
          }
          el.__privaEq.low.gain.value = ${gain};
          return true;
        })()`;
        break;
      }
      case 'set-gain': {
        const boost = Math.min(2, Math.max(1, Number(cmd.value) || 1));
        script = `(() => {
          const el = document.querySelector('video,audio');
          if (!el) return false;
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return false;
          if (!el.__privaEq) {
            const ctx = new Ctx();
            const src = ctx.createMediaElementSource(el);
            const low = ctx.createBiquadFilter();
            low.type = 'lowshelf';
            low.frequency.value = 180;
            const gainNode = ctx.createGain();
            gainNode.gain.value = 1;
            src.connect(low);
            low.connect(gainNode);
            gainNode.connect(ctx.destination);
            el.__privaEq = { ctx, low, gainNode };
          }
          if (el.__privaEq.ctx.state === 'suspended') {
            void el.__privaEq.ctx.resume();
          }
          el.__privaEq.gainNode.gain.value = ${boost};
          return true;
        })()`;
        break;
      }
      case 'next-track':
        script = `(() => {
          const mp = document.getElementById('movie_player');
          if (mp && typeof mp.nextVideo === 'function') { mp.nextVideo(); return true; }
          const btn = document.querySelector('.ytp-next-button, button[aria-label*="Next" i], a[aria-label*="Next" i]');
          if (btn && btn instanceof HTMLElement) { btn.click(); return true; }
          const nextLink = document.querySelector('ytm-compact-video-renderer a[href*="/watch?v="], ytd-compact-video-renderer a[href*="/watch?v="]');
          if (nextLink && nextLink instanceof HTMLElement) { nextLink.click(); return true; }
          return false;
        })()`;
        break;
      case 'prev-track':
        script = `(() => {
          const mp = document.getElementById('movie_player');
          if (mp && typeof mp.previousVideo === 'function') { mp.previousVideo(); return true; }
          const btn = document.querySelector('.ytp-prev-button, button[aria-label*="Previous" i]');
          if (btn && btn instanceof HTMLElement) { btn.click(); return true; }
          if (history.length > 1) { history.back(); return true; }
          return false;
        })()`;
        break;
      case 'toggle-play':
        script = `(() => {
          const v = document.querySelector('video,audio');
          if (!v) return false;
          const mp = document.getElementById('movie_player');
          if (v.paused) {
            if (mp && typeof mp.playVideo === 'function') mp.playVideo();
            else void v.play();
          } else {
            if (mp && typeof mp.pauseVideo === 'function') mp.pauseVideo();
            else v.pause();
          }
          return true;
        })()`;
        break;
      case 'pause':
        script = `(() => {
          document.querySelectorAll('video,audio').forEach((m) => { if (!m.paused) m.pause(); });
          return true;
        })()`;
        break;
      default:
        return false;
    }
    try {
      return Boolean(await view.webContents.executeJavaScript(script));
    } catch {
      return false;
    }
  }

  public create(opts?: { url?: string; isPrivate?: boolean; active?: boolean }): TabInfo {
    const settings = this.settingsService.get();
    const isPrivate = Boolean(opts?.isPrivate);
    const active = opts?.active ?? true;
    const initialUrl =
      opts?.url && opts.url.trim()
        ? opts.url.trim()
        : isPrivate
          ? 'priva://newtab'
          : settings.general.homepage || 'priva://newtab';

    const id = crypto.randomUUID();
    const tab: TabInfo = {
      id,
      title: isInternalUrl(initialUrl)
        ? INTERNAL_PAGE_TITLES[normalizeInternalUrl(initialUrl)] ?? 'New Tab'
        : initialUrl,
      url: initialUrl,
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      isPinned: false,
      isPrivate,
      isAudible: false,
      isMuted: false,
      securityState: isInternalUrl(initialUrl) ? 'internal' : 'secure',
      active: false,
    };

    if (active) {
      for (const t of this.tabs) t.active = false;
      tab.active = true;
    } else if (this.tabs.length === 0) {
      tab.active = true;
    }

    this.tabs.push(tab);

    if (!isInternalUrl(initialUrl)) {
      this.navigate(id, initialUrl);
    } else {
      this.syncViewVisibility();
      this.emitStateChanged();
    }

    return { ...tab };
  }

  public close(tabId: string): TabInfo[] {
    const index = this.tabs.findIndex((t) => t.id === tabId);
    if (index === -1) return this.list();

    const [removed] = this.tabs.splice(index, 1);

    if (!removed.isPrivate && !isInternalUrl(removed.url)) {
      this.closedTabs.unshift({
        url: removed.url,
        title: removed.title,
        favicon: removed.favicon,
        closedAt: Date.now(),
      });
      if (this.closedTabs.length > MAX_CLOSED_TABS) {
        this.closedTabs.length = MAX_CLOSED_TABS;
      }
    }

    this.destroyView(tabId);

    if (removed.isPrivate && !this.tabs.some((t) => t.isPrivate)) {
      void this.clearPrivateSession();
    }

    if (this.tabs.length === 0) {
      this.create({ url: 'priva://newtab', active: true });
      return this.list();
    }

    if (removed.active) {
      const nextIndex = Math.min(index, this.tabs.length - 1);
      for (const t of this.tabs) t.active = false;
      this.tabs[nextIndex].active = true;
    }

    this.syncViewVisibility();
    this.emitStateChanged();
    return this.list();
  }

  public switch(tabId: string): TabInfo[] {
    const target = this.tabs.find((t) => t.id === tabId);
    if (!target) return this.list();

    for (const t of this.tabs) {
      t.active = t.id === tabId;
    }

    this.syncViewVisibility();
    this.emitStateChanged();
    return this.list();
  }

  public reorder(fromIndex: number, toIndex: number): TabInfo[] {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= this.tabs.length ||
      toIndex >= this.tabs.length ||
      fromIndex === toIndex
    ) {
      return this.list();
    }

    const [moved] = this.tabs.splice(fromIndex, 1);
    this.tabs.splice(toIndex, 0, moved);
    this.emitStateChanged();
    return this.list();
  }

  public duplicate(tabId: string): TabInfo | null {
    const source = this.tabs.find((t) => t.id === tabId);
    if (!source) return null;
    return this.create({
      url: source.url,
      isPrivate: source.isPrivate,
      active: true,
    });
  }

  public pin(tabId: string): TabInfo[] {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) return this.list();
    tab.isPinned = !tab.isPinned;

    // Keep pinned tabs grouped on the left while preserving relative order
    const pinned = this.tabs.filter((t) => t.isPinned);
    const unpinned = this.tabs.filter((t) => !t.isPinned);
    this.tabs = [...pinned, ...unpinned];

    this.emitStateChanged();
    return this.list();
  }

  public mute(tabId: string): TabInfo[] {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) return this.list();
    tab.isMuted = !tab.isMuted;

    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.setAudioMuted(tab.isMuted);
    }

    this.emitStateChanged();
    return this.list();
  }

  public restoreClosed(): TabInfo | null {
    const entry = this.closedTabs.shift();
    if (!entry) return null;
    return this.create({ url: entry.url, isPrivate: false, active: true });
  }

  public navigate(tabId: string, rawInput: string): TabInfo[] {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab || typeof rawInput !== 'string') return this.list();

    const settings = this.settingsService.get();
    const parsed = resolveNavigationInput(
      rawInput,
      settings.general.searchEngine,
      settings.general.customSearchUrl,
      settings.security.preferHttps
    );

    if (parsed.kind === 'internal') {
      const normalized = normalizeInternalUrl(parsed.url);
      this.destroyView(tabId);
      tab.url = parsed.url;
      tab.title = INTERNAL_PAGE_TITLES[normalized] ?? 'PRIVA';
      tab.isLoading = false;
      tab.isAudible = false;
      tab.progress = 1;
      tab.error = undefined;
      tab.securityState = 'internal';
      tab.canGoBack = false;
      tab.canGoForward = false;
      this.syncViewVisibility();
      this.emitStateChanged();
      return this.list();
    }

    if (!isValidHttpOrInternalUrl(parsed.url)) {
      return this.list();
    }

    if (parsed.kind === 'url' && settings.privacy.stripTrackingParams) {
      parsed.url = stripTrackingParams(parsed.url);
    }

    const view = this.ensureView(tab);
    tab.url = parsed.url;
    tab.error = undefined;
    tab.isLoading = true;
    tab.securityState = this.computeSecurityState(parsed.url);

    this.syncViewVisibility();
    this.emitStateChanged();

    void view.webContents.loadURL(parsed.url).catch(() => {
      // did-fail-load handles user-visible load errors
    });

    return this.list();
  }

  public back(tabId: string): TabInfo[] {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed() && view.webContents.navigationHistory.canGoBack()) {
      view.webContents.navigationHistory.goBack();
    }
    return this.list();
  }

  public forward(tabId: string): TabInfo[] {
    const view = this.views.get(tabId);
    if (
      view &&
      !view.webContents.isDestroyed() &&
      view.webContents.navigationHistory.canGoForward()
    ) {
      view.webContents.navigationHistory.goForward();
    }
    return this.list();
  }

  public reload(tabId: string): TabInfo[] {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.reload();
    }
    return this.list();
  }

  public stop(tabId: string): TabInfo[] {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.stop();
    }
    return this.list();
  }

  public home(tabId: string): TabInfo[] {
    const settings = this.settingsService.get();
    return this.navigate(tabId, settings.general.homepage || 'priva://newtab');
  }

  public openDevTools(tabId: string): void {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.openDevTools({ mode: 'detach' });
    }
  }

  public findInPage(
    tabId: string,
    query: string,
    opts?: { forward?: boolean; findNext?: boolean }
  ): void {
    const view = this.views.get(tabId);
    if (!view || view.webContents.isDestroyed()) return;
    if (!query) {
      this.stopFindInPage(tabId);
      return;
    }
    view.webContents.findInPage(query, {
      forward: opts?.forward ?? true,
      findNext: opts?.findNext ?? false,
    });
  }

  public stopFindInPage(tabId: string): void {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.stopFindInPage('clearSelection');
    }
  }

  private cachedPageScriptKey = '';
  private cachedPageScript = '';

  private getCompiledPageScript(): string {
    const s = this.settingsService.get();
    const skipOrigins = this.getAllowlist();
    const key = JSON.stringify([s.privacy, s.appearance.forceDarkSites, skipOrigins]);
    if (key !== this.cachedPageScriptKey) {
      this.cachedPageScriptKey = key;
      this.cachedPageScript = buildPageScript({
        ...s.privacy,
        forceDarkSites: s.appearance.forceDarkSites,
        skipOrigins,
      });
    }
    return this.cachedPageScript;
  }

  public applyPageScriptToAllTabs(): void {
    const code = this.getCompiledPageScript();
    if (!code) return;
    for (const [id, view] of this.views.entries()) {
      if (view.webContents.isDestroyed()) continue;
      const tab = this.tabs.find((t) => t.id === id);
      if (!tab || isInternalUrl(tab.url)) continue;
      void view.webContents.executeJavaScript(code).catch(() => {});
    }
  }

  public setZoom(tabId: string, zoomFactor: number): TabInfo[] {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) return this.list();
    const clamped = Math.min(3.0, Math.max(0.25, Number(zoomFactor) || 1));
    tab.zoomFactor = clamped;
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.setZoomFactor(clamped);
    }
    this.emitStateChanged();
    return this.list();
  }

  public printPage(tabId: string): void {
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.print({});
    }
  }

  public async saveAsPdf(tabId: string): Promise<{ cancelled: boolean; filePath?: string }> {
    const tab = this.tabs.find((t) => t.id === tabId);
    const view = this.views.get(tabId);
    if (!view || view.webContents.isDestroyed()) {
      return { cancelled: true };
    }
    const safeTitle = (tab?.title || 'page').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64);
    const result = await dialog.showSaveDialog(this.mainWindow, {
      title: 'Save Page as PDF',
      defaultPath: `${safeTitle || 'page'}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (result.canceled || !result.filePath) {
      return { cancelled: true };
    }
    const data = await view.webContents.printToPDF({});
    await fs.promises.writeFile(result.filePath, data);
    return { cancelled: false, filePath: result.filePath };
  }

  public setGroup(
    tabId: string,
    group?: { id: string; name: string; color: string } | null
  ): TabInfo[] {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) return this.list();
    if (!group) {
      tab.groupId = undefined;
      tab.groupName = undefined;
      tab.groupColor = undefined;
    } else {
      tab.groupId = group.id;
      tab.groupName = group.name;
      tab.groupColor = group.color;
    }
    this.emitStateChanged();
    return this.list();
  }

  public setDesktopMode(tabId: string, enabled: boolean): TabInfo[] {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) return this.list();
    tab.desktopMode = Boolean(enabled);
    const view = this.views.get(tabId);
    if (view && !view.webContents.isDestroyed() && typeof view.webContents.setUserAgent === 'function') {
      const targetUa =
        this.mobileMode && !tab.desktopMode
          ? MOBILE_USER_AGENT
          : this.defaultUserAgent || view.webContents.getUserAgent?.() || '';
      if (targetUa) view.webContents.setUserAgent(targetUa);
      if (!isInternalUrl(tab.url)) view.webContents.reload();
    }
    this.emitStateChanged();
    return this.list();
  }

  public setBackgroundPlay(tabId: string, enabled: boolean): TabInfo[] {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab) return this.list();
    tab.backgroundPlay = Boolean(enabled);
    this.syncViewVisibility();
    this.emitStateChanged();
    return this.list();
  }

  public async extractReader(tabId: string): Promise<ReaderArticle | null> {
    const tab = this.tabs.find((t) => t.id === tabId);
    const view = this.views.get(tabId);
    if (!tab || !view || view.webContents.isDestroyed() || isInternalUrl(tab.url)) {
      return null;
    }
    try {
      const script = `(() => {
        const ALLOWED = new Set(['P','H1','H2','H3','H4','UL','OL','LI','BLOCKQUOTE','PRE','CODE','STRONG','EM','BR','A','IMG']);
        const DROP = new Set(['SCRIPT','STYLE','NOSCRIPT','IFRAME','SVG','FORM','NAV','FOOTER','ASIDE','HEADER']);
        const root = document.querySelector('article') || document.querySelector('main') || document.querySelector('[role="main"]') || document.body;
        if (!root) return null;
        function sanitize(node) {
          if (node.nodeType === 3) {
            return document.createTextNode(node.textContent || '');
          }
          if (node.nodeType !== 1) return null;
          const tag = node.tagName.toUpperCase();
          if (DROP.has(tag)) return null;
          if (!ALLOWED.has(tag)) {
            const frag = document.createDocumentFragment();
            for (const child of node.childNodes) {
              const s = sanitize(child);
              if (s) frag.appendChild(s);
            }
            return frag;
          }
          const el = document.createElement(tag.toLowerCase());
          if (tag === 'A') {
            const href = node.getAttribute('href') || '';
            try {
              const u = new URL(href, location.href);
              if (u.protocol === 'http:' || u.protocol === 'https:') {
                el.setAttribute('href', u.href);
              }
            } catch {}
          } else if (tag === 'IMG') {
            const src = node.getAttribute('src') || '';
            try {
              const u = new URL(src, location.href);
              if (u.protocol === 'http:' || u.protocol === 'https:') {
                el.setAttribute('src', u.href);
              }
            } catch {}
            const alt = node.getAttribute('alt');
            if (alt) el.setAttribute('alt', alt);
          }
          if (tag !== 'BR' && tag !== 'IMG') {
            for (const child of node.childNodes) {
              const s = sanitize(child);
              if (s) el.appendChild(s);
            }
          }
          return el;
        }
        const wrapper = document.createElement('div');
        const sanitized = sanitize(root);
        if (sanitized) wrapper.appendChild(sanitized);
        const contentHtml = wrapper.innerHTML.trim();
        const textContent = (wrapper.textContent || '').replace(/\\s+/g, ' ').trim();
        if (!textContent) return null;
        const words = textContent.split(' ').filter(Boolean).length;
        const readTimeMin = Math.max(1, Math.round(words / 200));
        const bylineEl = document.querySelector('[rel="author"], .byline, [itemprop="author"], meta[name="author"]');
        const byline = bylineEl ? (bylineEl.getAttribute && bylineEl.getAttribute('content')) || bylineEl.textContent || '' : '';
        const siteMeta = document.querySelector('meta[property="og:site_name"]');
        const siteName = (siteMeta && siteMeta.getAttribute('content')) || location.hostname;
        return {
          title: (document.querySelector('h1')?.textContent || document.title || location.href).trim(),
          byline: byline.trim() || undefined,
          siteName: siteName.trim() || undefined,
          url: location.href,
          contentHtml,
          textContent,
          readTimeMin,
        };
      })()`;
      const result = (await view.webContents.executeJavaScript(script, true)) as ReaderArticle | null;
      return result && result.textContent ? result : null;
    } catch {
      return null;
    }
  }

  public saveSessionTabs(): void {
    try {
      const filePath = this.getSessionTabsPath();
      if (!filePath) return;
      const persisted = this.tabs
        .filter((t) => !t.isPrivate)
        .map((t) => ({
          url: t.url,
          title: t.title,
          isPinned: t.isPinned,
          active: t.active,
          groupId: t.groupId,
          groupName: t.groupName,
          groupColor: t.groupColor,
        }));
      fs.writeFileSync(filePath, JSON.stringify({ tabs: persisted }, null, 2), 'utf8');
    } catch {
      // Ignore persistence errors (e.g. headless test environments)
    }
  }

  public restoreSessionTabs(): boolean {
    try {
      const filePath = this.getSessionTabsPath();
      if (!filePath || !fs.existsSync(filePath)) return false;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as {
        tabs?: Array<{
          url?: unknown;
          isPinned?: unknown;
          active?: unknown;
          groupId?: unknown;
          groupName?: unknown;
          groupColor?: unknown;
        }>;
      };
      if (!Array.isArray(parsed.tabs) || parsed.tabs.length === 0) return false;
      let restored = 0;
      for (const entry of parsed.tabs) {
        if (!entry || !isValidHttpOrInternalUrl(entry.url)) continue;
        const created = this.create({
          url: entry.url,
          isPrivate: false,
          active: Boolean(entry.active),
        });
        const target = this.tabs.find((t) => t.id === created.id);
        if (target) {
          if (typeof entry.isPinned === 'boolean') target.isPinned = entry.isPinned;
          if (typeof entry.groupId === 'string') target.groupId = entry.groupId;
          if (typeof entry.groupName === 'string') target.groupName = entry.groupName;
          if (typeof entry.groupColor === 'string') target.groupColor = entry.groupColor;
        }
        restored += 1;
      }
      if (restored > 0) {
        if (!this.tabs.some((t) => t.active)) {
          this.tabs[0].active = true;
        }
        this.syncViewVisibility();
        this.emitStateChanged();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  private getSessionTabsPath(): string | null {
    try {
      if (typeof app?.getPath !== 'function') return null;
      return path.join(app.getPath('userData'), 'session-tabs.json');
    } catch {
      return null;
    }
  }

  public openInPrivaPlayer(payload: MediaSourcePayload): void {
    let playerTab = this.tabs.find((t) => normalizeInternalUrl(t.url) === 'priva://player');
    if (playerTab) {
      this.switch(playerTab.id);
    } else {
      playerTab = this.create({ url: 'priva://player', active: true });
    }

    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC_CHANNELS.MEDIA_OPEN_IN_PLAYER, payload);
    }
  }

  public onPageEvent: (kind: 'ad' | 'cmp') => void = () => {};
  public getAllowlist: () => string[] = () => [];
  public onYouTubeStatus: (
    status: 'idle' | 'healthy' | 'recovering' | 'safe-mode',
    message?: string
  ) => void = () => {};

  /**
   * Pre-warms the normal session (DoH/Privacy hooks, YouTube socket preconnects,
   * compiled page-script cache, and a standby WebContentsView) so the first
   * YouTube video in a session starts without cold-start latency.
   */
  public warmUpNormalSession(): void {
    try {
      const sess = this.getNormalSession();
      if (typeof sess.preconnect === 'function') {
        const origins = [
          'https://www.youtube.com',
          'https://m.youtube.com',
          'https://i.ytimg.com',
          'https://www.gstatic.com',
          'https://redirector.googlevideo.com',
        ];
        for (const url of origins) {
          try {
            sess.preconnect({ url, numSockets: 2 });
          } catch {
            // Ignore preconnect failures on offline/restricted environments
          }
        }
      }
      this.getCompiledPageScript();
      if (!this.standbyNormalView && this.mainWindow && !this.mainWindow.isDestroyed()) {
        const privacy = this.settingsService.get().privacy;
        const useTabPreload = Boolean(privacy.adBlocking || privacy.youtubeAdRemoval);
        const view = new WebContentsView({
          webPreferences: {
            session: sess,
            preload: useTabPreload ? path.join(__dirname, '../tabPreload.js') : undefined,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
            backgroundThrottling: false,
          },
        });
        view.setVisible(false);
        if (typeof (view as unknown as { setBackgroundColor?: (c: string) => void }).setBackgroundColor === 'function') {
          (view as unknown as { setBackgroundColor: (c: string) => void }).setBackgroundColor('#000000');
        }
        void view.webContents.loadURL('about:blank').catch(() => {});
        this.standbyNormalView = { view, useTabPreload };
      }
    } catch {
      // Ignore warm-up failures
    }
  }

  public async cleanup(): Promise<void> {
    if (this.standbyNormalView) {
      try {
        if (!this.standbyNormalView.view.webContents.isDestroyed()) {
          this.standbyNormalView.view.webContents.close();
        }
      } catch {
        // Ignore standby cleanup errors
      }
      this.standbyNormalView = null;
    }
    for (const tabId of Array.from(this.views.keys())) {
      this.destroyView(tabId);
    }
    await this.clearPrivateSession();
  }

  private async clearPrivateSession(): Promise<void> {
    this.downloadManager.clearPrivateDownloads();
    if (!this.privatePartition) return;
    const partition = this.privatePartition;
    this.privatePartition = null;
    try {
      const sess = session.fromPartition(partition);
      await sess.clearStorageData();
      await sess.clearCache();
    } catch {
      // Ignore cleanup errors on shutdown
    }
  }

  private ensureView(tab: TabInfo): WebContentsView {
    const existing = this.views.get(tab.id);
    if (existing && !existing.webContents.isDestroyed()) {
      return existing;
    }

    const sess = tab.isPrivate ? this.getPrivateSession() : this.getNormalSession();
    const privacy = this.settingsService.get().privacy;
    const useTabPreload = Boolean(privacy.adBlocking || privacy.youtubeAdRemoval);
    let view: WebContentsView;
    if (
      !tab.isPrivate &&
      this.standbyNormalView &&
      this.standbyNormalView.useTabPreload === useTabPreload &&
      !this.standbyNormalView.view.webContents.isDestroyed()
    ) {
      view = this.standbyNormalView.view;
      this.standbyNormalView = null;
    } else {
      view = new WebContentsView({
        webPreferences: {
          session: sess,
          preload: useTabPreload ? path.join(__dirname, '../tabPreload.js') : undefined,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
          allowRunningInsecureContent: false,
          backgroundThrottling: false,
        },
      });
    }

    view.setVisible(false);
    if (typeof (view as unknown as { setBackgroundColor?: (c: string) => void }).setBackgroundColor === 'function') {
      (view as unknown as { setBackgroundColor: (c: string) => void }).setBackgroundColor('#000000');
    }
    if (typeof view.webContents.getUserAgent === 'function' && !this.defaultUserAgent) {
      this.defaultUserAgent = view.webContents.getUserAgent();
    }
    if (this.mobileMode && !tab.desktopMode && typeof view.webContents.setUserAgent === 'function') {
      view.webContents.setUserAgent(MOBILE_USER_AGENT);
    }
    this.mainWindow.contentView.addChildView(view);
    this.views.set(tab.id, view);
    this.wireViewEvents(tab, view);

    if (tab.isMuted) {
      view.webContents.setAudioMuted(true);
    }
    if (tab.zoomFactor !== undefined) {
      view.webContents.setZoomFactor(tab.zoomFactor);
    }

    return view;
  }

  private destroyView(tabId: string): void {
    const view = this.views.get(tabId);
    if (!view) return;
    this.views.delete(tabId);
    try {
      if (!this.mainWindow.isDestroyed()) {
        this.mainWindow.contentView.removeChildView(view);
      }
      if (!view.webContents.isDestroyed()) {
        view.webContents.setAudioMuted(true);
        view.webContents.stop();
        view.webContents.close();
      }
    } catch {
      // Ignore teardown errors
    }
  }

  private hiddenViewIds = new Set<string>();

  private syncViewVisibility(): void {
    const activeTab = this.getActiveTab();
    const shouldShowActiveView =
      this.userVisible && activeTab !== undefined && !isInternalUrl(activeTab.url);
    const splitTab =
      shouldShowActiveView && activeTab && this.splitTabId && this.splitTabId !== activeTab.id
        ? this.tabs.find((t) => t.id === this.splitTabId && !isInternalUrl(t.url))
        : undefined;
    const isSplit = Boolean(splitTab && this.views.has(splitTab.id));
    const halfH = Math.max(100, Math.floor(this.latestBounds.height * 0.5) - 18);

    for (const [id, view] of this.views.entries()) {
      if (view.webContents.isDestroyed()) continue;
      const tab = this.tabs.find((t) => t.id === id);
      if (shouldShowActiveView && activeTab && id === activeTab.id) {
        this.hiddenViewIds.delete(id);
        view.setBounds(
          isSplit
            ? { x: this.latestBounds.x, y: this.latestBounds.y, width: this.latestBounds.width, height: halfH }
            : this.latestBounds
        );
        view.setVisible(true);
        view.webContents.setAudioMuted(Boolean(tab?.isMuted));
      } else if (isSplit && splitTab && id === splitTab.id) {
        this.hiddenViewIds.delete(id);
        const topOffset = halfH + 36;
        view.setBounds({
          x: this.latestBounds.x,
          y: this.latestBounds.y + topOffset,
          width: this.latestBounds.width,
          height: Math.max(100, this.latestBounds.height - topOffset),
        });
        view.setVisible(true);
        view.webContents.setAudioMuted(Boolean(tab?.isMuted));
      } else {
        view.setVisible(false);
        if (!tab?.backgroundPlay && !this.hiddenViewIds.has(id)) {
          this.hiddenViewIds.add(id);
          view.webContents.setAudioMuted(true);
          if (typeof view.webContents.executeJavaScript === 'function') {
            void view.webContents
              .executeJavaScript(
                "try{document.querySelectorAll('video,audio').forEach(function(m){if(!m.paused)m.pause();});}catch(e){}"
              )
              .catch(() => {});
          }
        }
      }
    }
  }

  private wireViewEvents(tab: TabInfo, view: WebContentsView): void {
    const wc = view.webContents;

    wc.on('did-start-loading', () => {
      tab.isLoading = true;
      tab.progress = 0.2;
      tab.error = undefined;
      this.emitStateChanged();
    });

    wc.on('did-stop-loading', () => {
      tab.isLoading = false;
      tab.progress = 1;
      tab.canGoBack = wc.navigationHistory.canGoBack();
      tab.canGoForward = wc.navigationHistory.canGoForward();
      this.emitStateChanged();
    });

    wc.on('found-in-page', (_event, result) => {
      if (!this.mainWindow.isDestroyed()) {
        const payload: FindResult = {
          tabId: tab.id,
          activeMatchOrdinal: result.activeMatchOrdinal,
          matches: result.matches,
          finalUpdate: result.finalUpdate,
        };
        this.mainWindow.webContents.send(IPC_CHANNELS.TAB_FIND_RESULT, payload);
      }
    });

    const handleNav = (url: string) => {
      tab.url = url;
      tab.canGoBack = wc.navigationHistory.canGoBack();
      tab.canGoForward = wc.navigationHistory.canGoForward();
      tab.securityState = this.computeSecurityState(url);
      if (!tab.isPrivate) {
        this.historyService.record({ url, title: tab.title, favicon: tab.favicon });
      }
      this.emitStateChanged();
    };

    wc.on('will-navigate', (event, url) => {
      if (!this.settingsService.get().privacy.stripTrackingParams) return;
      const clean = stripTrackingParams(url);
      if (clean !== url && isValidHttpOrInternalUrl(clean)) {
        event.preventDefault();
        void wc.loadURL(clean).catch(() => {});
      }
    });

    const injectPageScript = () => {
      if (wc.isDestroyed() || isInternalUrl(wc.getURL())) return;
      const code = this.getCompiledPageScript();
      if (code) void wc.executeJavaScript(code).catch(() => {});
    };
    wc.on('console-message', (...a: unknown[]) => {
      const first = a[0] as { message?: string } | undefined;
      const msg = typeof first?.message === 'string' ? first.message : String(a[2] ?? '');
      if (msg === '__priva:ad') this.onPageEvent('ad');
      else if (msg === '__priva:cmp') this.onPageEvent('cmp');
      else if (msg.startsWith('__priva:yt-status:')) {
        try {
          const parsed = JSON.parse(msg.slice('__priva:yt-status:'.length)) as {
            status?: 'idle' | 'healthy' | 'recovering' | 'safe-mode';
            message?: string;
          };
          if (parsed.status) {
            this.onYouTubeStatus(parsed.status, parsed.message || undefined);
          }
        } catch {
          // Ignore malformed player status
        }
      } else if (msg.startsWith('__priva:filter:')) {
        this.onPageEvent('ad');
        if (process.env.PRIVA_DEBUG_FILTER === '1') {
          try {
            console.info('[PRIVA Filter]', JSON.parse(msg.slice('__priva:filter:'.length)));
          } catch {
            console.warn('[PRIVA Filter] Received malformed page diagnostic');
          }
        }
      }
    });
    wc.on('did-navigate', (_event, url) => {
      if (!isInternalUrl(url)) {
        injectPageScript();
      }
    });
    wc.on('dom-ready', () => {
      tab.progress = 0.7;
      injectPageScript();
      this.emitStateChanged();
    });
    wc.on('did-navigate-in-page', injectPageScript);

    wc.on('did-navigate', (_event, url) => handleNav(url));
    wc.on('did-navigate-in-page', (_event, url) => handleNav(url));

    wc.on('page-title-updated', (_event, title) => {
      tab.title = title || tab.url;
      if (!tab.isPrivate && !isInternalUrl(tab.url)) {
        this.historyService.record({ url: tab.url, title: tab.title, favicon: tab.favicon });
      }
      this.emitStateChanged();
    });

    wc.on('page-favicon-updated', (_event, favicons) => {
      if (favicons.length > 0) {
        tab.favicon = favicons[0];
        this.emitStateChanged();
      }
    });

    wc.on('media-started-playing', () => {
      tab.isAudible = true;
      this.emitStateChanged();
    });

    wc.on('media-paused', () => {
      tab.isAudible = false;
      this.emitStateChanged();
    });

    wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return; // -3 is ERR_ABORTED
      tab.isLoading = false;
      tab.progress = 1;
      tab.error = errorDescription || `Failed to load ${validatedURL}`;
      this.emitStateChanged();
    });

    wc.on('certificate-error', (_event, _url, _error, certificate) => {
      tab.securityState = 'warning';
      if (certificate) {
        tab.certificateInfo = {
          subjectName: certificate.subjectName,
          issuerName: certificate.issuerName,
          validStart: certificate.validStart,
          validExpiry: certificate.validExpiry,
        };
      }
      this.emitStateChanged();
    });

    wc.setWindowOpenHandler((details) => {
      if (!isValidHttpOrInternalUrl(details.url)) {
        return { action: 'deny' };
      }

      const settings = this.settingsService.get();
      let origin = '';
      try {
        origin = new URL(tab.url).origin;
      } catch {
        origin = '';
      }

      if (
        settings.security.blockPopups &&
        details.disposition === 'new-window' &&
        !(this.shouldAllowPopup && origin && this.shouldAllowPopup(origin, tab.id))
      ) {
        console.info('[PRIVA Filter]', {
          action: 'block-window-open',
          url: details.url,
          rule: 'popup-permission',
          timestamp: new Date().toISOString(),
        });
        return { action: 'deny' };
      }

      this.create({ url: details.url, isPrivate: tab.isPrivate, active: true });
      return { action: 'deny' };
    });

    wc.on('context-menu', (_event, params) => {
      this.showContextMenu(tab, view, params);
    });
  }

  private showContextMenu(
    tab: TabInfo,
    view: WebContentsView,
    params: Electron.ContextMenuParams
  ): void {
    const wc = view.webContents;
    const template: MenuItemConstructorOptions[] = [
      {
        label: 'Back',
        enabled: wc.navigationHistory.canGoBack(),
        click: () => wc.navigationHistory.goBack(),
      },
      {
        label: 'Forward',
        enabled: wc.navigationHistory.canGoForward(),
        click: () => wc.navigationHistory.goForward(),
      },
      {
        label: 'Reload',
        click: () => wc.reload(),
      },
      { type: 'separator' },
    ];

    if (params.isEditable) {
      template.push(
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { type: 'separator' }
      );
    } else if (params.selectionText) {
      template.push({ role: 'copy' }, { type: 'separator' });
    }

    if (params.linkURL && isValidHttpOrInternalUrl(params.linkURL)) {
      const linkUrl = params.linkURL;
      template.push(
        {
          label: 'Open link in new tab',
          click: () => this.create({ url: linkUrl, isPrivate: tab.isPrivate, active: true }),
        },
        {
          label: 'Open link in private tab',
          click: () => this.create({ url: linkUrl, isPrivate: true, active: true }),
        },
        {
          label: 'Copy link address',
          click: () => clipboard.writeText(linkUrl),
        },
        { type: 'separator' }
      );
    }

    const isVideo =
      params.mediaType === 'video' ||
      (Boolean(params.srcURL) && VIDEO_URL_REGEX.test(params.srcURL));
    if (isVideo && params.srcURL && isValidHttpOrInternalUrl(params.srcURL)) {
      const srcUrl = params.srcURL;
      template.push(
        {
          label: 'Open video in PRIVA Player',
          click: () => this.openInPrivaPlayer({ url: srcUrl, title: tab.title }),
        },
        { type: 'separator' }
      );
    }

    template.push({
      label: 'Inspect Element',
      click: () => wc.inspectElement(params.x, params.y),
    });

    const menu = Menu.buildFromTemplate(template);
    menu.popup({ window: this.mainWindow });
  }

  private computeSecurityState(url: string): TabInfo['securityState'] {
    if (isInternalUrl(url) || url.startsWith('file://')) return 'internal';
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:') return 'secure';
      if (parsed.protocol === 'http:') {
        return isLocalHost(parsed.hostname) ? 'secure' : 'insecure';
      }
      return 'warning';
    } catch {
      return 'warning';
    }
  }

  private emitStateChanged(): void {
    if (!this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC_CHANNELS.TAB_STATE_CHANGED, this.list());
    }
    this.saveSessionTabs();
  }
}
