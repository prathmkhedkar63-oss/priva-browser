import QRCode from 'qrcode';
import { isPrivaNativeAvailable, PrivaNativeBrowser } from './privaNativeBrowser';
import { buildElementPickerScript, buildReaderExtractScript } from '../shared/pageScripts';
import { SEARCH_ENGINES } from '../shared/defaults';
import { getFaviconUrl, getSiteInitial } from '../shared/favicons';
import type { PrivaSettings, SearchEngineId, ThemeMode } from '../shared/types';

export interface PrivaPublicApi {
  setStats: (stats: { blocked: number }) => void;
  setSearchEngine: (name: string, logoUrl?: string) => Promise<void>;
  navigateTo: (urlOrQuery: string) => Promise<void>;
  startVoiceSearch: () => Promise<string>;
  fetchSiteLogo: (url: string, imgEl?: HTMLImageElement | null, fallbackText?: string) => Promise<string>;
  hydrateSiteLogos: (root?: ParentNode) => Promise<void>;
  setActiveSite: (url: string, title?: string, blockedCount?: number) => void;
  setLoadProgress: (pct: number) => void;
  toggleTiltVeil: (enabled: boolean) => Promise<void>;
  setPrivacyVeil: (active: boolean) => void;
  toggleZapMode: () => Promise<void>;
  zapElement: (el: HTMLElement | null) => Promise<void>;
  restoreZapped: () => Promise<void>;
  openLinkPeek: (url: string, title?: string) => Promise<{ url: string; title: string; description: string; status: number }>;
  triggerPanicWipe: () => Promise<void>;
  getTabs: () => Promise<unknown[]>;
  switchTab: (tabId: string) => Promise<void>;
  closeTab: (tabId: string) => Promise<void>;
  createTab: (isPrivate?: boolean) => Promise<unknown>;
  startPrivateSession: (initialUrlOrQuery?: string) => Promise<unknown>;
  endPrivateSession: () => Promise<void>;
  getSiteShields: (host: string) => Promise<{
    shields: boolean;
    stripParams: boolean;
    antiFingerprint: boolean;
    blockedTrackers: number;
  }>;
  setSiteShieldRule: (host: string, ruleKey: string, enabled: boolean) => Promise<void>;
  getBookmarks: (folderId?: string) => Promise<unknown[]>;
  addBookmark: (bm: { title: string; url: string; folder?: string }) => Promise<unknown>;
  deleteBookmark: (id: string) => Promise<void>;
  getHistory: (query?: string, range?: string) => Promise<unknown[]>;
  deleteHistoryEntry: (id: string) => Promise<void>;
  clearAllHistory: () => Promise<void>;
  getDownloads: () => Promise<unknown[]>;
  pauseDownload: (id: string) => Promise<void>;
  resumeDownload: (id: string) => Promise<void>;
  cancelDownload: (id: string) => Promise<void>;
  openDownload: (id: string) => Promise<void>;
  getSettings: () => Promise<PrivaSettings>;
  setSetting: (key: string, value: unknown) => Promise<PrivaSettings>;
  setThemeMode: (mode: 'amoled' | 'dark' | 'light') => Promise<void>;
  findInPage: (query: string) => Promise<void>;
  shareActivePage: () => Promise<void>;
  addToHomeScreen: (title?: string, url?: string) => Promise<boolean>;
  launchTool: (toolId: string) => Promise<void>;
  captureFullPageScreenshot: () => Promise<{ saved: boolean; uri?: string }>;
  openPdf: (uri: string) => Promise<void>;
  renderPdfPage: (pageIndex: number, darkInvert?: boolean) => Promise<string>;
  searchPdfText: (query: string) => Promise<number[]>;
  sharePdf: (uri: string) => Promise<void>;
  setDarkPdfOption: (key: string, val: unknown) => void;
  buildDarkModePdf: () => Promise<boolean>;
  mergePdfs: (uris: string[]) => Promise<void>;
  splitPdf: (uri: string, range: string) => Promise<void>;
  compressPdf: (uri: string) => Promise<void>;
  extractReaderArticle: () => Promise<unknown>;
  ttsSpeak: (text: string, rate?: number) => Promise<void>;
  ttsPause: () => Promise<void>;
  enterPipMode: () => Promise<boolean>;
  startQrScanner: () => Promise<string>;
  generateQrForUrl: (url: string) => Promise<string>;
  setDesktopMode: (enabled: boolean) => Promise<void>;
  getLibrarySnapshot: () => Promise<{
    bookmarks: unknown[];
    recentlyClosed: unknown[];
    history: unknown[];
    downloads: unknown[];
  }>;
  reopenClosedTab: (url: string) => Promise<void>;
  setDnsOverHttps: (providerUrl: string) => Promise<void>;
  authenticateBiometric: () => Promise<boolean>;
  getVaultCredentials: () => Array<{ id: string; site: string; username: string; password: string }>;
  saveVaultCredential: (cred: { site: string; username: string; password: string }) => void;
  deleteVaultCredential: (id: string) => void;
  setVaultSetting: (key: string, enabled: boolean) => Promise<void>;
  saveOfflineSnapshot: (url?: string, title?: string) => Promise<{ saved: boolean; id?: string; path?: string }>;
  listOfflineArchives: () => Promise<Array<{ id: string; url: string; title: string; path: string; savedAt: number }>>;
  openOfflineArchive: (id: string) => Promise<void>;
  deleteOfflineArchive: (id: string) => Promise<boolean>;
}

const VAULT_STORAGE_KEY = 'priva.vault.credentials.v1';
const ENGINE_ID_BY_NAME: Record<string, SearchEngineId> = {
  duckduckgo: 'duckduckgo',
  ddg: 'duckduckgo',
  brave: 'brave',
  'brave search': 'brave',
  startpage: 'startpage',
  google: 'google',
};

function readVault(): Array<{ id: string; site: string; username: string; password: string }> {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Array<{ id: string; site: string; username: string; password: string }>) : [];
  } catch {
    return [];
  }
}

function writeVault(items: Array<{ id: string; site: string; username: string; password: string }>): void {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function installPrivaApiBridge(): void {
  if (typeof window === 'undefined') return;
  const darkPdfOptions: Record<string, unknown> = {};
  let tiltUnsub: (() => void) | null = null;

  const getActiveTab = async () => {
    const list = await window.priva.tabs.list();
    return list.find((t) => t.active) ?? list[0] ?? null;
  };

  const api: PrivaPublicApi = {
    setStats: ({ blocked }) => {
      document.querySelectorAll('[data-blocked-count]').forEach((el) => {
        el.textContent = String(blocked);
      });
    },

    setSearchEngine: async (name, logoUrl) => {
      const id = ENGINE_ID_BY_NAME[name.trim().toLowerCase()] ?? 'google';
      await window.priva.settings.update({
        general: { ...(await window.priva.settings.get()).general, searchEngine: id },
      });
      const label = document.getElementById('search-engine-label');
      if (label) label.textContent = SEARCH_ENGINES[id]?.name ?? name;
      const img = document.getElementById('search-engine-logo') as HTMLImageElement | null;
      if (img && logoUrl) img.src = logoUrl;
    },

    navigateTo: async (urlOrQuery) => {
      const tab = await getActiveTab();
      if (tab) {
        await window.priva.tabs.navigate(tab.id, urlOrQuery);
      } else {
        await window.priva.tabs.create({ url: urlOrQuery, active: true });
      }
    },

    startVoiceSearch: async () => {
      if (!isPrivaNativeAvailable()) return '';
      const { query } = await PrivaNativeBrowser.startVoiceSearch();
      const input = document.getElementById('home-search-input') as HTMLInputElement | null;
      if (input && query) {
        input.value = query;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return query;
    },

    fetchSiteLogo: async (url, imgEl, fallbackText) => {
      let dataUrl = '';
      if (isPrivaNativeAvailable()) {
        try {
          const res = await PrivaNativeBrowser.fetchSiteLogo({ url });
          dataUrl = res.dataUrl;
        } catch {
          dataUrl = '';
        }
      }
      if (!dataUrl) {
        dataUrl = getFaviconUrl(url) ?? '';
      }
      if (imgEl) {
        if (dataUrl) {
          imgEl.src = dataUrl;
        } else if (fallbackText) {
          imgEl.alt = getSiteInitial(fallbackText || url);
        }
      }
      return dataUrl;
    },

    hydrateSiteLogos: async (root = document) => {
      const els = Array.from(root.querySelectorAll<HTMLImageElement>('[data-site-logo]'));
      await Promise.all(
        els.map((img) => {
          const url = img.getAttribute('data-site-logo') || img.dataset.url || '';
          const fallback = img.getAttribute('alt') || url;
          return api.fetchSiteLogo(url, img, fallback);
        })
      );
    },

    setActiveSite: (url, title, blockedCount) => {
      const urlEl = document.getElementById('active-url-text');
      const titleEl = document.getElementById('active-page-title');
      const badgeEl = document.getElementById('shield-blocked-badge');
      if (urlEl) urlEl.textContent = url;
      if (titleEl && title) titleEl.textContent = title;
      if (badgeEl && typeof blockedCount === 'number') badgeEl.textContent = String(blockedCount);
    },

    setLoadProgress: (pct) => {
      const bar = document.getElementById('rgb-scroll-bar');
      if (bar) {
        bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      }
    },

    toggleTiltVeil: async (enabled) => {
      if (!isPrivaNativeAvailable()) return;
      if (tiltUnsub) {
        tiltUnsub();
        tiltUnsub = null;
      }
      if (enabled) {
        const handle = await PrivaNativeBrowser.addListener('tiltVeil', ({ active }) => {
          api.setPrivacyVeil(active);
        });
        tiltUnsub = () => void handle.remove().catch(() => {});
      } else {
        api.setPrivacyVeil(false);
      }
      await PrivaNativeBrowser.toggleTiltVeil({ enabled });
    },

    setPrivacyVeil: (active) => {
      const veil = document.getElementById('privacy-veil-overlay');
      if (veil) veil.hidden = !active;
    },

    toggleZapMode: async () => {
      const tab = await getActiveTab();
      if (tab && isPrivaNativeAvailable()) {
        await PrivaNativeBrowser.evaluateJs({ tabId: tab.id, script: buildElementPickerScript() });
      }
    },

    zapElement: async (el) => {
      if (!el) return;
      el.style.setProperty('display', 'none', 'important');
    },

    restoreZapped: async () => {
      const s = await window.priva.settings.get();
      await window.priva.settings.update({
        privacy: { ...s.privacy, customCosmeticRules: {} },
      });
      const tab = await getActiveTab();
      if (tab) await window.priva.tabs.reload(tab.id);
    },

    openLinkPeek: async (url, title) => {
      if (isPrivaNativeAvailable()) {
        return PrivaNativeBrowser.openLinkPeek({ url });
      }
      return { url, title: title ?? url, description: '', status: 200 };
    },

    triggerPanicWipe: async () => {
      await window.priva.privacy.clearBrowsingData({
        history: true,
        cookies: true,
        cache: true,
        downloads: true,
      });
      const all = await window.priva.tabs.list();
      for (const t of all) {
        if (!t.active) await window.priva.tabs.close(t.id);
      }
      const active = await getActiveTab();
      if (active) await window.priva.tabs.navigate(active.id, 'priva://newtab');
    },

    getTabs: () => window.priva.tabs.list(),
    switchTab: (tabId) => window.priva.tabs.switch(tabId),
    closeTab: (tabId) => window.priva.tabs.close(tabId),
    createTab: (isPrivate = false) =>
      window.priva.tabs.create({ url: 'priva://newtab', isPrivate, active: true }),

    startPrivateSession: (initialUrlOrQuery) =>
      window.priva.tabs.create({
        url: initialUrlOrQuery?.trim() || 'priva://newtab',
        isPrivate: true,
        active: true,
      }),

    endPrivateSession: async () => {
      const all = await window.priva.tabs.list();
      for (const t of all) {
        if (t.isPrivate) await window.priva.tabs.close(t.id);
      }
    },

    getSiteShields: async (host) => {
      const origin = host.startsWith('http') ? host : `https://${host}`;
      const [site, settings, stats] = await Promise.all([
        window.priva.privacy.getSiteSettings(origin),
        window.priva.settings.get(),
        window.priva.privacy.getStats(),
      ]);
      const siteCount = stats.perSite[origin];
      return {
        shields: site.shieldsEnabled,
        stripParams: settings.privacy.stripTrackingParams,
        antiFingerprint: settings.privacy.fingerprintingReduction,
        blockedTrackers: siteCount ? siteCount.ads + siteCount.trackers + siteCount.cookies : 0,
      };
    },

    setSiteShieldRule: async (host, ruleKey, enabled) => {
      const origin = host.startsWith('http') ? host : `https://${host}`;
      const s = await window.priva.settings.get();
      if (ruleKey === 'stripParams') {
        await window.priva.settings.update({ privacy: { ...s.privacy, stripTrackingParams: enabled } });
      } else if (ruleKey === 'antiFingerprint') {
        await window.priva.settings.update({ privacy: { ...s.privacy, fingerprintingReduction: enabled } });
      } else {
        const cur = await window.priva.privacy.getSiteSettings(origin);
        await window.priva.privacy.setSiteSettings({ ...cur, shieldsEnabled: enabled });
      }
    },

    getBookmarks: async (folderId) => {
      const list = await window.priva.bookmarks.list();
      if (!folderId || folderId.toLowerCase() === 'all') return list;
      return list.filter((b) => b.folder.toLowerCase() === folderId.toLowerCase());
    },

    addBookmark: (bm) =>
      window.priva.bookmarks.add({ title: bm.title, url: bm.url, folder: bm.folder ?? 'Bookmarks' }),

    deleteBookmark: (id) => window.priva.bookmarks.delete(id),

    getHistory: async (query) => {
      if (query?.trim()) return window.priva.history.search(query.trim());
      return window.priva.history.list(100);
    },

    deleteHistoryEntry: (id) => window.priva.history.delete(id),
    clearAllHistory: () => window.priva.history.clearRange('all'),
    getDownloads: () => window.priva.downloads.list(),
    pauseDownload: (id) => window.priva.downloads.pause(id),
    resumeDownload: (id) => window.priva.downloads.resume(id),
    cancelDownload: (id) => window.priva.downloads.cancel(id),
    openDownload: (id) => window.priva.downloads.openFile(id),
    getSettings: () => window.priva.settings.get(),

    setSetting: async (key, value) => {
      const cur = await window.priva.settings.get();
      const k = key.toLowerCase();
      if (k.includes('force dark')) {
        return window.priva.settings.update({
          appearance: { ...cur.appearance, forceDarkSites: Boolean(value) },
        });
      }
      if (k.includes('ad')) {
        return window.priva.settings.update({
          privacy: { ...cur.privacy, adBlocking: Boolean(value) },
        });
      }
      if (k.includes('tracker')) {
        return window.priva.settings.update({
          privacy: { ...cur.privacy, trackerBlocking: Boolean(value) },
        });
      }
      if (k.includes('webrtc')) {
        return window.priva.settings.update({
          privacy: { ...cur.privacy, webrtcPolicy: value ? 'disable_non_proxied_udp' : 'default' },
        });
      }
      return cur;
    },

    setThemeMode: async (mode: 'amoled' | 'dark' | 'light') => {
      const cur = await window.priva.settings.get();
      await window.priva.settings.update({
        appearance: { ...cur.appearance, theme: mode as ThemeMode },
      });
    },

    findInPage: async (query) => {
      const tab = await getActiveTab();
      if (tab) await window.priva.tabs.findInPage(tab.id, query, { forward: true });
    },

    shareActivePage: async () => {
      const tab = await getActiveTab();
      if (!tab) return;
      if (isPrivaNativeAvailable()) {
        await PrivaNativeBrowser.shareUrl({ url: tab.url, title: tab.title });
      } else if (navigator.share) {
        await navigator.share({ url: tab.url, title: tab.title });
      }
    },

    addToHomeScreen: async (title, url) => {
      const tab = await getActiveTab();
      const t = title ?? tab?.title ?? 'PRIVA';
      const u = url ?? tab?.url ?? 'https://priva.browser';
      if (!isPrivaNativeAvailable()) return false;
      const { requested } = await PrivaNativeBrowser.addToHomeScreen({ title: t, url: u });
      return requested;
    },

    launchTool: async (toolId) => {
      const routeMap: Record<string, string> = {
        pdf: 'priva://docs',
        'pdf-tools': 'priva://docs',
        scan: 'priva://docs?tool=scan',
        downloads: 'priva://downloads',
        bookmarks: 'priva://bookmarks',
        history: 'priva://history',
        privacy: 'priva://privacy',
        settings: 'priva://settings',
      };
      await api.navigateTo(routeMap[toolId] ?? 'priva://docs');
    },

    captureFullPageScreenshot: async () => {
      if (!isPrivaNativeAvailable()) return { saved: false };
      const tab = await getActiveTab();
      return PrivaNativeBrowser.captureFullPageScreenshot({ tabId: tab?.id });
    },

    openPdf: async () => {
      await api.navigateTo('priva://docs');
    },

    renderPdfPage: async () => '',
    searchPdfText: async () => [],
    sharePdf: async (uri) => {
      if (navigator.share) await navigator.share({ title: 'PDF Document', url: uri });
    },
    setDarkPdfOption: (key, val) => {
      darkPdfOptions[key] = val;
    },
    buildDarkModePdf: async () => {
      if (!isPrivaNativeAvailable()) return false;
      const tab = await getActiveTab();
      const { started } = await PrivaNativeBrowser.buildDarkModePdf({
        tabId: tab?.id,
        title: tab?.title ?? 'PRIVA-Page',
      });
      return started;
    },
    mergePdfs: async () => {
      await api.navigateTo('priva://docs?tool=merge');
    },
    splitPdf: async () => {
      await api.navigateTo('priva://docs?tool=split');
    },
    compressPdf: async () => {
      await api.navigateTo('priva://docs?tool=compress');
    },

    extractReaderArticle: async () => {
      const tab = await getActiveTab();
      if (!tab || !isPrivaNativeAvailable()) return null;
      const { result } = await PrivaNativeBrowser.evaluateJs({
        tabId: tab.id,
        script: buildReaderExtractScript(),
      });
      try {
        return JSON.parse(JSON.parse(result) as string);
      } catch {
        return null;
      }
    },

    ttsSpeak: async (text, rate = 1) => {
      if (isPrivaNativeAvailable()) {
        await PrivaNativeBrowser.ttsSpeak({ text, rate });
      } else if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(text);
        u.rate = rate;
        window.speechSynthesis.speak(u);
      }
    },

    ttsPause: async () => {
      if (isPrivaNativeAvailable()) {
        await PrivaNativeBrowser.ttsPause();
      } else if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    },

    enterPipMode: async () => {
      if (!isPrivaNativeAvailable()) return false;
      const { supported } = await PrivaNativeBrowser.enterPipMode();
      return supported;
    },

    startQrScanner: async () => '',

    generateQrForUrl: (url) =>
      QRCode.toDataURL(url, { width: 256, margin: 1, color: { dark: '#FAFAFA', light: '#09090B' } }),

    setDesktopMode: async (enabled) => {
      const tab = await getActiveTab();
      if (tab && Boolean(tab.desktopMode) !== enabled) {
        await window.priva.tabs.setDesktopMode(tab.id, enabled);
      }
    },

    getLibrarySnapshot: async () => {
      const [bookmarks, history, downloads] = await Promise.all([
        window.priva.bookmarks.list(),
        window.priva.history.list(50),
        window.priva.downloads.list(),
      ]);
      return { bookmarks, recentlyClosed: [], history, downloads };
    },

    reopenClosedTab: (url) => api.navigateTo(url),

    setDnsOverHttps: async (providerUrl) => {
      const cur = await window.priva.settings.get();
      await window.priva.settings.update({
        privacy: { ...cur.privacy, dnsProvider: 'custom', customDohUrl: providerUrl },
      });
    },

    authenticateBiometric: async () => {
      if (!isPrivaNativeAvailable()) return true;
      const { authenticated } = await PrivaNativeBrowser.authenticateBiometric();
      return authenticated;
    },

    getVaultCredentials: () => readVault(),
    saveVaultCredential: (cred) => {
      const list = readVault();
      list.unshift({ id: `v-${Date.now()}`, ...cred });
      writeVault(list);
    },
    deleteVaultCredential: (id) => {
      writeVault(readVault().filter((c) => c.id !== id));
    },
    setVaultSetting: async (key, enabled) => {
      if (key.toLowerCase().includes('biometric')) {
        const cur = await window.priva.settings.get();
        await window.priva.settings.update({
          privacy: { ...cur.privacy, biometricPrivateLock: enabled },
        });
      }
    },

    saveOfflineSnapshot: async (url, title) => {
      if (!isPrivaNativeAvailable()) return { saved: false };
      const tab = await getActiveTab();
      return PrivaNativeBrowser.saveOfflineSnapshot({
        tabId: tab?.id,
        url: url ?? tab?.url ?? '',
        title: title ?? tab?.title ?? 'Saved Page',
      });
    },

    listOfflineArchives: async () => {
      if (!isPrivaNativeAvailable()) return [];
      const { items } = await PrivaNativeBrowser.listOfflineArchives();
      return items;
    },

    openOfflineArchive: async (id) => {
      const items = await api.listOfflineArchives();
      const found = items.find((i) => i.id === id);
      if (found) {
        await api.navigateTo(`file://${found.path}`);
      }
    },

    deleteOfflineArchive: async (id) => {
      if (!isPrivaNativeAvailable()) return false;
      const { deleted } = await PrivaNativeBrowser.deleteOfflineArchive({ id });
      return deleted;
    },
  };

  (window as unknown as { PRIVA_API: PrivaPublicApi }).PRIVA_API = api;
}
