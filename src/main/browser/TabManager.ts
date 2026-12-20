import crypto from 'node:crypto';
import {
  clipboard,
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
import type { ClosedTabEntry, MediaSourcePayload, TabInfo } from '../../shared/types';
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

export interface TabManagerOptions {
  mainWindow: BrowserWindow;
  historyService: HistoryService;
  settingsService: SettingsService;
  downloadManager: DownloadManager;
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
  private readonly onSessionCreated?: (sess: Session, isPrivate: boolean) => void;
  private readonly shouldAllowPopup?: (origin: string, tabId: string) => boolean;

  private tabs: TabInfo[] = [];
  private readonly views = new Map<string, WebContentsView>();
  private readonly closedTabs: ClosedTabEntry[] = [];
  private latestBounds: Rectangle = { x: 0, y: 84, width: 1200, height: 716 };
  private userVisible = true;
  private privatePartition: string | null = null;
  private normalSessionInitialized = false;

  constructor(options: TabManagerOptions) {
    this.mainWindow = options.mainWindow;
    this.historyService = options.historyService;
    this.settingsService = options.settingsService;
    this.downloadManager = options.downloadManager;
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
      tab.url = parsed.url;
      tab.title = INTERNAL_PAGE_TITLES[normalized] ?? 'PRIVA';
      tab.isLoading = false;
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

  public async cleanup(): Promise<void> {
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
    const view = new WebContentsView({
      webPreferences: {
        session: sess,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
      },
    });

    view.setVisible(false);
    this.mainWindow.contentView.addChildView(view);
    this.views.set(tab.id, view);
    this.wireViewEvents(tab, view);

    if (tab.isMuted) {
      view.webContents.setAudioMuted(true);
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
        view.webContents.close();
      }
    } catch {
      // Ignore teardown errors
    }
  }

  private syncViewVisibility(): void {
    const activeTab = this.getActiveTab();
    const shouldShowActiveView =
      this.userVisible && activeTab !== undefined && !isInternalUrl(activeTab.url);

    for (const [id, view] of this.views.entries()) {
      if (view.webContents.isDestroyed()) continue;
      if (shouldShowActiveView && activeTab && id === activeTab.id) {
        view.setBounds(this.latestBounds);
        view.setVisible(true);
      } else {
        view.setVisible(false);
      }
    }
  }

  private wireViewEvents(tab: TabInfo, view: WebContentsView): void {
    const wc = view.webContents;

    wc.on('did-start-loading', () => {
      tab.isLoading = true;
      tab.error = undefined;
      this.emitStateChanged();
    });

    wc.on('did-stop-loading', () => {
      tab.isLoading = false;
      tab.canGoBack = wc.navigationHistory.canGoBack();
      tab.canGoForward = wc.navigationHistory.canGoForward();
      this.emitStateChanged();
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
      const p = this.settingsService.get().privacy;
      const code = buildPageScript({ ...p, skipOrigins: this.getAllowlist() });
      if (code) void wc.executeJavaScript(code).catch(() => {});
    };
    wc.on('console-message', (...a: unknown[]) => {
      const first = a[0] as { message?: string } | undefined;
      const msg = typeof first?.message === 'string' ? first.message : String(a[2] ?? '');
      if (msg === '__priva:ad') this.onPageEvent('ad');
      else if (msg === '__priva:cmp') this.onPageEvent('cmp');
    });
    wc.on('dom-ready', injectPageScript);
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
  }
}
