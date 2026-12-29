import type {
  AppNotification,
  BookmarkItem,
  CookieItem,
  DownloadItemInfo,
  FilterListInfo,
  FindResult,
  HistoryEntry,
  MediaSourcePayload,
  PerformanceMetrics,
  PermissionDecision,
  PermissionRequestPayload,
  PermissionType,
  PrivaSettings,
  PrivacyStats,
  ReaderArticle,
  SearchSuggestion,
  ShortcutItem,
  SitePermissionRecord,
  SitePrivacySettings,
  TabInfo,
} from './types';

export interface PrivaAPI {
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<void>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    toggleFullscreen: () => Promise<boolean>;
  };
  view: {
    setBounds: (bounds: { x: number; y: number; width: number; height: number }) => Promise<void>;
    setVisible: (visible: boolean) => Promise<void>;
    setSplit?: (tabId: string | null) => Promise<void>;
  };
  tabs: {
    list: () => Promise<TabInfo[]>;
    create: (opts?: { url?: string; isPrivate?: boolean; active?: boolean }) => Promise<TabInfo>;
    close: (tabId: string) => Promise<void>;
    switch: (tabId: string) => Promise<void>;
    reorder: (fromIndex: number, toIndex: number) => Promise<void>;
    duplicate: (tabId: string) => Promise<TabInfo | null>;
    pin: (tabId: string) => Promise<void>;
    mute: (tabId: string) => Promise<void>;
    restoreClosed: () => Promise<TabInfo | null>;
    navigate: (tabId: string, input: string) => Promise<void>;
    back: (tabId: string) => Promise<void>;
    forward: (tabId: string) => Promise<void>;
    reload: (tabId: string) => Promise<void>;
    stop: (tabId: string) => Promise<void>;
    home: (tabId: string) => Promise<void>;
    openDevTools: (tabId: string) => Promise<void>;
    findInPage: (tabId: string, query: string, opts?: { forward?: boolean; findNext?: boolean }) => Promise<void>;
    stopFindInPage: (tabId: string) => Promise<void>;
    onFindResult: (cb: (result: FindResult) => void) => () => void;
    setZoom: (tabId: string, zoomFactor: number) => Promise<number>;
    printPage: (tabId: string) => Promise<void>;
    saveAsPdf: (tabId: string) => Promise<{ saved: boolean; path?: string }>;
    setGroup: (tabId: string, group?: { id: string; name: string; color: string } | null) => Promise<void>;
    extractReader: (tabId: string) => Promise<ReaderArticle | null>;
    setDesktopMode: (tabId: string, enabled: boolean) => Promise<void>;
    setBackgroundPlay?: (tabId: string, enabled: boolean) => Promise<TabInfo[]>;
    execMedia?: (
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
    ) => Promise<boolean>;
    onStateChanged: (cb: (tabs: TabInfo[]) => void) => () => void;
  };
  search: {
    getSuggestions: (query: string) => Promise<SearchSuggestion[]>;
  };
  bookmarks: {
    list: () => Promise<BookmarkItem[]>;
    add: (item: { title: string; url: string; folder?: string; favicon?: string }) => Promise<BookmarkItem>;
    update: (id: string, patch: { title?: string; url?: string; folder?: string }) => Promise<BookmarkItem | null>;
    delete: (id: string) => Promise<void>;
    importHtml: () => Promise<{ imported: number }>;
    exportHtml: () => Promise<{ exported: boolean; path?: string }>;
  };
  history: {
    list: (limit?: number) => Promise<HistoryEntry[]>;
    search: (query: string) => Promise<HistoryEntry[]>;
    delete: (id: string) => Promise<void>;
    clearRange: (range: 'hour' | 'day' | 'week' | 'all') => Promise<void>;
    importJson: () => Promise<{ imported: number }>;
    exportJson: () => Promise<{ exported: boolean; path?: string }>;
  };
  downloads: {
    list: () => Promise<DownloadItemInfo[]>;
    pause: (id: string) => Promise<void>;
    resume: (id: string) => Promise<void>;
    cancel: (id: string) => Promise<void>;
    openFile: (id: string) => Promise<void>;
    showInFolder: (id: string) => Promise<void>;
    clearHistory: () => Promise<void>;
    onUpdated: (cb: (downloads: DownloadItemInfo[]) => void) => () => void;
  };
  settings: {
    get: () => Promise<PrivaSettings>;
    update: (patch: Partial<PrivaSettings>) => Promise<PrivaSettings>;
    reset: () => Promise<PrivaSettings>;
    exportJson: () => Promise<{ exported: boolean; path?: string }>;
    importJson: () => Promise<{ imported: boolean }>;
    selectDownloadDir: () => Promise<string | null>;
    onUpdated: (cb: (settings: PrivaSettings) => void) => () => void;
  };
  shortcuts: {
    get: () => Promise<ShortcutItem[]>;
    save: (items: ShortcutItem[]) => Promise<ShortcutItem[]>;
  };
  privacy: {
    getStats: () => Promise<PrivacyStats>;
    onStatsUpdated: (cb: (stats: PrivacyStats) => void) => () => void;
    getSiteSettings: (origin: string) => Promise<SitePrivacySettings>;
    setSiteSettings: (settings: SitePrivacySettings) => Promise<SitePrivacySettings>;
    getFilterLists: () => Promise<FilterListInfo[]>;
    toggleFilterList: (id: string, enabled: boolean) => Promise<FilterListInfo[]>;
    addCustomFilter: (name: string, url: string) => Promise<FilterListInfo[]>;
    updateFilterLists: () => Promise<FilterListInfo[]>;
    getAllowlist: () => Promise<string[]>;
    toggleAllowlist: (origin: string) => Promise<string[]>;
    clearBrowsingData: (opts: {
      history: boolean;
      cookies: boolean;
      cache: boolean;
      downloads: boolean;
    }) => Promise<void>;
    listCookies: (filterDomain?: string) => Promise<CookieItem[]>;
    removeCookie: (url: string, name: string) => Promise<void>;
    clearSiteCookies: (domain: string) => Promise<number>;
  };
  permissions: {
    list: () => Promise<SitePermissionRecord[]>;
    set: (origin: string, permission: PermissionType, decision: 'allow' | 'deny') => Promise<SitePermissionRecord[]>;
    delete: (id: string) => Promise<SitePermissionRecord[]>;
    onPrompt: (cb: (req: PermissionRequestPayload) => void) => () => void;
    respond: (id: string, decision: PermissionDecision) => Promise<void>;
  };
  media: {
    onOpenInPlayer: (cb: (payload: MediaSourcePayload) => void) => () => void;
    pickLocalFile: () => Promise<string | null>;
    pickSubtitleFile: () => Promise<string | null>;
  };
  performance: {
    getMetrics: () => Promise<PerformanceMetrics>;
  };
  notifications: {
    onNotification: (cb: (n: AppNotification) => void) => () => void;
  };
}

declare global {
  interface Window {
    priva: PrivaAPI;
  }
}
