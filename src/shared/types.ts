export type ThemeMode = 'dark' | 'light' | 'system' | 'amoled' | 'safari';

export type SearchEngineId = 'duckduckgo' | 'brave' | 'startpage' | 'google' | 'custom';

export interface SearchEngineConfig {
  id: SearchEngineId;
  name: string;
  searchUrl: string; // Use {query} placeholder
  suggestUrl?: string;
}

export type DnsProviderId = 'system' | 'cloudflare' | 'quad9' | 'mullvad' | 'custom';

export interface DnsProviderConfig {
  id: DnsProviderId;
  name: string;
  dohUrl: string;
  description: string;
}

export type InternalPage =
  | 'priva://newtab'
  | 'priva://privacy'
  | 'priva://settings'
  | 'priva://history'
  | 'priva://bookmarks'
  | 'priva://downloads'
  | 'priva://player'
  | 'priva://docs'
  | 'priva://performance';

export interface TabInfo {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isPinned: boolean;
  isPrivate: boolean;
  isAudible: boolean;
  isMuted: boolean;
  backgroundPlay?: boolean;
  securityState: 'secure' | 'insecure' | 'internal' | 'warning';
  certificateInfo?: CertificateSummary;
  error?: string;
  active: boolean;
  zoomFactor?: number;
  progress?: number;
  groupId?: string;
  groupName?: string;
  groupColor?: string;
  desktopMode?: boolean;
  thumbnail?: string;
}

export interface FindResult {
  tabId: string;
  activeMatchOrdinal: number;
  matches: number;
  finalUpdate: boolean;
}

export interface CookieItem {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  session: boolean;
  expirationDate?: number;
  sameSite?: string;
}

export interface ReaderArticle {
  title: string;
  byline?: string;
  siteName?: string;
  url: string;
  contentHtml: string;
  textContent: string;
  readTimeMin: number;
}

export interface CertificateSummary {
  subjectName: string;
  issuerName: string;
  validStart: number;
  validExpiry: number;
}

export interface ClosedTabEntry {
  url: string;
  title: string;
  favicon?: string;
  closedAt: number;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  folder: string;
  favicon?: string;
  createdAt: number;
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  visitedAt: number;
  visitCount: number;
}

export type DownloadState = 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted';

export interface DownloadItemInfo {
  id: string;
  filename: string;
  url: string;
  savePath: string;
  receivedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  state: DownloadState;
  startedAt: number;
  completedAt?: number;
  isPrivate: boolean;
  canResume: boolean;
}

export type PermissionType =
  | 'camera'
  | 'microphone'
  | 'geolocation'
  | 'notifications'
  | 'clipboard'
  | 'popups'
  | 'downloads'
  | 'media';

export type PermissionDecision = 'allow' | 'allow-once' | 'deny';

export interface PermissionRequestPayload {
  id: string;
  origin: string;
  permission: PermissionType;
  tabId: string;
}

export interface SitePermissionRecord {
  id: string;
  origin: string;
  permission: PermissionType;
  decision: 'allow' | 'deny';
  updatedAt: number;
}

export interface FilterListInfo {
  id: string;
  name: string;
  description: string;
  url: string;
  enabled: boolean;
  ruleCount: number;
  lastUpdated: number;
  isCustom?: boolean;
}

export interface PrivacyStats {
  adsBlocked: number;
  trackersBlocked: number;
  requestsBlocked: number;
  cookiesBlocked: number;
  httpsUpgrades: number;
  sessionStart: number;
  perSite: Record<string, { ads: number; trackers: number; cookies: number }>;
  recentBlocked: Array<{
    url: string;
    domain: string;
    category: 'ad' | 'tracker' | 'cookie';
    siteOrigin: string;
    timestamp: number;
    rule?: string;
  }>;
  youtubeShield?: {
    adsBlocked: number;
    playerStatus: 'idle' | 'healthy' | 'recovering' | 'safe-mode';
    lastError?: string;
    lastCheckedAt?: number;
    filterErrors: Array<{
      listId: string;
      message: string;
      timestamp: number;
    }>;
  };
}

export interface SitePrivacySettings {
  origin: string;
  shieldsEnabled: boolean;
  blockAds: boolean;
  blockTrackers: boolean;
  blockThirdPartyCookies: boolean;
}

export interface PrivaSettings {
  general: {
    homepage: string;
    startupMode: 'newtab' | 'homepage' | 'restore';
    searchEngine: SearchEngineId;
    customSearchUrl: string;
    language: string;
    downloadDirectory: string;
    askWhereToSave: boolean;
    volumeDoubleClickSkip?: boolean;
  };
  privacy: {
    adBlocking: boolean;
    trackerBlocking: boolean;
    thirdPartyCookieBlocking: boolean;
    referrerPolicy: 'strict-origin-when-cross-origin' | 'no-referrer' | 'same-origin';
    webrtcPolicy: 'default' | 'disable_non_proxied_udp';
    fingerprintingReduction: boolean;
    dnsProvider: DnsProviderId;
    customDohUrl: string;
    doNotTrack: boolean;
    stripTrackingParams: boolean;
    youtubeAdRemoval: boolean;
    youtubeAutoSkip: boolean;
    cookieBannerReject: boolean;
    wipeOnExit: boolean;
    searchSuggestions: boolean;
    clipboardAutoClearSec?: 0 | 30 | 60;
    autoUpdateFilters?: boolean;
    dataSaver?: boolean;
    biometricPrivateLock?: boolean;
    customCosmeticRules?: Record<string, string[]>;
    cosmeticDisabledOrigins?: string[];
  };
  security: {
    preferHttps: boolean;
    httpsOnly: boolean;
    warnInsecureHttp: boolean;
    blockPopups: boolean;
  };
  appearance: {
    theme: ThemeMode;
    accentColor: string;
    showBookmarkBar: boolean;
    showSidebar: boolean;
    compactMode: boolean;
    wallpaper: string;
    tabLayout: 'horizontal' | 'vertical';
    omniboxPosition: 'auto' | 'top' | 'bottom';
    forceDarkSites: boolean;
    onboardingDone: boolean;
    hapticsEnabled?: boolean;
    autoHideBottomBar?: boolean;
    newTabPreset?: 'minimal' | 'balanced' | 'studio';
    glass?: 'off' | 'light' | 'strong';
    glassBlur?: number;
    glassTint?: number;
    corners?: 'round' | 'square';
  };
  player: {
    defaultSpeed: number;
    autoplay: boolean;
    subtitlesEnabled: boolean;
  };
}

export interface ShortcutItem {
  id: string;
  title: string;
  url: string;
}

export interface PerformanceMetrics {
  cpuPercent: number;
  memoryMB: number;
  totalPrivateMemoryMB: number;
  activeTabs: number;
  processCount: number;
  timestamp: number;
  cpuAvailable?: boolean;
  memoryAvailable?: boolean;
  memorySource?: 'process' | 'js-heap';
}

export interface SearchSuggestion {
  type: 'history' | 'bookmark' | 'search' | 'url';
  title: string;
  url: string;
}

export interface MediaSourcePayload {
  url: string;
  title?: string;
  subtitleUrl?: string;
}

export interface AppNotification {
  id: string;
  type: 'info' | 'warning' | 'error' | 'success';
  title: string;
  message: string;
  timestamp: number;
}
