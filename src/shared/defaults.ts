import type { DnsProviderConfig, FilterListInfo, PrivaSettings, SearchEngineConfig, ShortcutItem } from './types';

export const SEARCH_ENGINES: Record<string, SearchEngineConfig> = {
  duckduckgo: {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    searchUrl: 'https://duckduckgo.com/?q={query}',
    suggestUrl: 'https://duckduckgo.com/ac/?q={query}&type=list',
  },
  brave: {
    id: 'brave',
    name: 'Brave Search',
    searchUrl: 'https://search.brave.com/search?q={query}',
  },
  startpage: {
    id: 'startpage',
    name: 'Startpage',
    searchUrl: 'https://www.startpage.com/do/search?q={query}',
  },
  google: {
    id: 'google',
    name: 'Google',
    searchUrl: 'https://www.google.com/search?q={query}',
  },
  custom: {
    id: 'custom',
    name: 'Custom',
    searchUrl: 'https://duckduckgo.com/?q={query}',
  },
};

export const DNS_PROVIDERS: Record<string, DnsProviderConfig> = {
  system: {
    id: 'system',
    name: 'System Default',
    dohUrl: '',
    description: 'Uses your operating system and ISP DNS resolver.',
  },
  cloudflare: {
    id: 'cloudflare',
    name: 'Cloudflare (1.1.1.1)',
    dohUrl: 'https://cloudflare-dns.com/dns-query',
    description: 'Fast DNS-over-HTTPS operated by Cloudflare.',
  },
  quad9: {
    id: 'quad9',
    name: 'Quad9 (9.9.9.9)',
    dohUrl: 'https://dns.quad9.net/dns-query',
    description: 'Security-focused DNS-over-HTTPS blocking known malicious domains.',
  },
  mullvad: {
    id: 'mullvad',
    name: 'Mullvad DNS',
    dohUrl: 'https://dns.mullvad.net/dns-query',
    description: 'Privacy-oriented DNS-over-HTTPS with no logging.',
  },
  custom: {
    id: 'custom',
    name: 'Custom DoH',
    dohUrl: '',
    description: 'Specify your own DNS-over-HTTPS endpoint URL.',
  },
};

export const DEFAULT_FILTER_LISTS: FilterListInfo[] = [
  {
    id: 'easylist',
    name: 'EasyList (Built-in + Updatable)',
    description: 'Primary ad-blocking filter list for common ad networks and banners.',
    url: 'https://easylist.to/easylist/easylist.txt',
    enabled: true,
    ruleCount: 0,
    lastUpdated: 0,
  },
  {
    id: 'easyprivacy',
    name: 'EasyPrivacy (Built-in + Updatable)',
    description: 'Blocks web trackers, analytics scripts, and tracking pixels.',
    url: 'https://easylist.to/easylist/easyprivacy.txt',
    enabled: true,
    ruleCount: 0,
    lastUpdated: 0,
  },
  {
    id: 'priva-core',
    name: 'PRIVA Core Privacy Rules',
    description: 'Curated built-in rules for telemetry, fingerprinting scripts, and ad beacons.',
    url: 'builtin://priva-core',
    enabled: true,
    ruleCount: 0,
    lastUpdated: 0,
  },
  {
    id: 'priva-youtube',
    name: 'PRIVA YouTube Shield (Native Mode)',
    description: 'YouTube-specific ad & telemetry rules that preserve playback, captions, and Google sign-in.',
    url: 'builtin://priva-youtube',
    enabled: true,
    ruleCount: 0,
    lastUpdated: 0,
  },
];

export const DEFAULT_SHORTCUTS: ShortcutItem[] = [
  { id: 'sc-google', title: 'Google', url: 'https://www.google.com' },
  { id: 'sc-ddg', title: 'DuckDuckGo', url: 'https://duckduckgo.com' },
  { id: 'sc-github', title: 'GitHub', url: 'https://github.com' },
  { id: 'sc-wiki', title: 'Wikipedia', url: 'https://www.wikipedia.org' },
];

export const DEFAULT_SETTINGS: PrivaSettings = {
  general: {
    homepage: 'priva://newtab',
    startupMode: 'newtab',
    searchEngine: 'google',
    customSearchUrl: 'https://www.google.com/search?q={query}',
    language: 'en-US',
    downloadDirectory: '',
    askWhereToSave: true,
    volumeDoubleClickSkip: true,
  },
  privacy: {
    adBlocking: true,
    trackerBlocking: true,
    thirdPartyCookieBlocking: true,
    referrerPolicy: 'strict-origin-when-cross-origin',
    webrtcPolicy: 'disable_non_proxied_udp',
    fingerprintingReduction: true,
    dnsProvider: 'cloudflare',
    customDohUrl: '',
    doNotTrack: true,
    stripTrackingParams: true,
    youtubeAdRemoval: true,
    youtubeAutoSkip: true,
    cookieBannerReject: true,
    wipeOnExit: false,
    searchSuggestions: false,
    clipboardAutoClearSec: 30,
    autoUpdateFilters: true,
    dataSaver: false,
    biometricPrivateLock: false,
    customCosmeticRules: {},
  },
  security: {
    preferHttps: true,
    httpsOnly: false,
    warnInsecureHttp: true,
    blockPopups: true,
  },
  appearance: {
    theme: 'light',
    accentColor: '#E65562',
    showBookmarkBar: true,
    showSidebar: true,
    compactMode: false,
    wallpaper: 'obsidian',
    tabLayout: 'horizontal',
    omniboxPosition: 'auto',
    forceDarkSites: false,
    onboardingDone: false,
    hapticsEnabled: true,
    autoHideBottomBar: true,
    newTabPreset: 'balanced',
    glass: 'off',
    glassBlur: 20,
    glassTint: 60,
    corners: 'round',
  },
  player: {
    defaultSpeed: 1,
    autoplay: false,
    subtitlesEnabled: true,
  },
};
