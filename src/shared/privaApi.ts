import type {
  AppNotification,
  BookmarkItem,
  DownloadItemInfo,
  FilterListInfo,
  HistoryEntry,
  MediaSourcePayload,
  PerformanceMetrics,
  PermissionDecision,
  PermissionRequestPayload,
  PermissionType,
  PrivaSettings,
  PrivacyStats,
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
  };
  view: {
    setBounds: (bounds: { x: number; y: number; width: number; height: number }) => Promise<void>;
    setVisible: (visible: boolean) => Promise<void>;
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
