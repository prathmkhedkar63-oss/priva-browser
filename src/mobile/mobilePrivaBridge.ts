import { isPrivaNativeAvailable, PrivaNativeBrowser } from './privaNativeBrowser';
import { buildPageScript } from '../shared/pageScripts';
import { getNavigationErrorMessage } from './navigationErrorMessage';
import { getMobilePerformanceMetrics } from './mobilePerformance';
import {
  DEFAULT_FILTER_LISTS,
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUTS,
  SEARCH_ENGINES,
} from '../shared/defaults';
import { isValidHttpOrInternalUrl } from '../shared/ipc';
import { exportHistoryJson, parseHistoryImport } from '../shared/historyTransfer';
import type { PrivaAPI } from '../shared/privaApi';
import '../shared/privaApi';
import type {
  AppNotification,
  BookmarkItem,
  ClosedTabEntry,
  CookieItem,
  DownloadItemInfo,
  FilterListInfo,
  FindResult,
  HistoryEntry,
  MediaSourcePayload,
  PerformanceMetrics,
  PermissionDecision,
  PermissionRequestPayload,
  PrivaSettings,
  PrivacyStats,
  SearchSuggestion,
  ShortcutItem,
  SitePermissionRecord,
  SitePrivacySettings,
  TabInfo,
} from '../shared/types';
import {
  getHostnameSafe,
  getOriginSafe,
  isInternalUrl,
  isLocalHost,
  normalizeInternalUrl,
  resolveNavigationInput,
  stripTrackingParams,
} from '../shared/url';
import {
  getBuiltinRulesForList,
  parseFilterListText,
  type ParsedFilterRule,
  type RuleCategory,
} from '../main/privacy/FilterLists';

const STORAGE_KEYS = {
  settings: 'priva:mobile:settings',
  bookmarks: 'priva:mobile:bookmarks',
  history: 'priva:mobile:history',
  shortcuts: 'priva:mobile:shortcuts',
  permissions: 'priva:mobile:permissions',
  siteSettings: 'priva:mobile:privacy:siteSettings',
  filterLists: 'priva:mobile:privacy:filterLists',
  filterContentPrefix: 'priva:mobile:privacy:filterListContent:',
  allowlist: 'priva:mobile:privacy:allowlist',
  downloads: 'priva:mobile:downloads',
  tabs: 'priva:mobile:tabs',
} as const;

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

const MAX_CLOSED_TABS = 25;
const MAX_HISTORY_ENTRIES = 1000;
const MAX_RECENT_BLOCKED = 100;
const FILTER_FETCH_TIMEOUT_MS = 8000;

const TWO_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'com.au',
  'net.au',
  'org.au',
  'co.jp',
  'ne.jp',
  'or.jp',
  'co.nz',
  'co.in',
  'com.br',
  'com.mx',
  'com.cn',
  'com.tw',
  'com.hk',
  'co.kr',
  'co.za',
]);

interface TabHistoryEntry {
  url: string;
  title: string;
  error?: string;
}

interface TabHistoryStack {
  entries: TabHistoryEntry[];
  index: number;
}

interface FilterMatchResult {
  blocked: boolean;
  category?: RuleCategory;
  rule?: string;
}

function createInMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length(): number {
      return map.size;
    },
    clear(): void {
      map.clear();
    },
    getItem(key: string): string | null {
      return map.get(key) ?? null;
    },
    key(index: number): string | null {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string): void {
      map.delete(key);
    },
    setItem(key: string, value: string): void {
      map.set(key, String(value));
    },
  };
}

function resolveStorage(provided?: Storage): Storage {
  if (provided) return provided;
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Fallback to in-memory storage if localStorage access is blocked
  }
  return createInMemoryStorage();
}

function generateId(): string {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  return `priva-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function cloneValue<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMergeSettings<T extends Record<string, unknown>>(
  target: T,
  source: Record<string, unknown>
): T {
  const result: Record<string, unknown> = { ...target };
  for (const key of Object.keys(target)) {
    const targetVal = target[key];
    const sourceVal = source[key];
    if (sourceVal === undefined) continue;

    if (isPlainObject(targetVal) && isPlainObject(sourceVal)) {
      result[key] = deepMergeSettings(targetVal, sourceVal);
    } else if (typeof targetVal === typeof sourceVal) {
      result[key] = sourceVal;
    }
  }
  return result as T;
}

function readJson<T>(storage: Storage, key: string, fallback: T): T {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(storage: Storage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / security errors
  }
}

function getBaseDomain(hostname: string): string {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  if (!h) return '';
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(h) || h.includes(':')) {
    return h;
  }
  const parts = h.split('.');
  if (parts.length <= 2) return h;
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (TWO_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }
  return lastTwo;
}

function isThirdPartyUrl(requestUrl: string, pageUrl: string): boolean {
  if (!pageUrl || isInternalUrl(pageUrl)) return false;
  const reqHost = getHostnameSafe(requestUrl);
  const pageHost = getHostnameSafe(pageUrl);
  if (!reqHost || !pageHost) return false;
  return getBaseDomain(reqHost) !== getBaseDomain(pageHost);
}

function matchesDomainList(hostname: string, domains: string[]): boolean {
  const h = hostname.toLowerCase();
  for (const d of domains) {
    if (h === d || h.endsWith(`.${d}`)) return true;
  }
  return false;
}

function matchesParsedRule(
  rule: ParsedFilterRule,
  url: string,
  reqHost: string,
  urlPathAndQuery: string,
  pageHost: string,
  isThirdParty: boolean
): boolean {
  if (rule.thirdParty !== undefined && rule.thirdParty !== isThirdParty) {
    return false;
  }
  if (rule.resourceTypes && rule.resourceTypes.size > 0 && !rule.resourceTypes.has('other')) {
    return false;
  }
  if (rule.negatedResourceTypes && rule.negatedResourceTypes.has('other')) {
    return false;
  }
  if (rule.includeDomains && (!pageHost || !matchesDomainList(pageHost, rule.includeDomains))) {
    return false;
  }
  if (rule.excludeDomains && pageHost && matchesDomainList(pageHost, rule.excludeDomains)) {
    return false;
  }
  if (rule.domain) {
    if (reqHost !== rule.domain && !reqHost.endsWith(`.${rule.domain}`)) {
      return false;
    }
    if (rule.domainPathRegex) {
      return rule.domainPathRegex.test(urlPathAndQuery);
    }
    return true;
  }
  if (rule.patternRegex) {
    return rule.patternRegex.test(url);
  }
  return false;
}

function computeSecurityState(url: string): TabInfo['securityState'] {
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

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeHtml(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function exportBookmarksToHtml(bookmarks: BookmarkItem[]): string {
  const byFolder = new Map<string, BookmarkItem[]>();
  for (const bm of bookmarks) {
    const folder = bm.folder || 'General';
    const group = byFolder.get(folder) ?? [];
    group.push(bm);
    byFolder.set(folder, group);
  }

  const lines: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>',
  ];

  for (const [folder, items] of byFolder.entries()) {
    lines.push(`    <DT><H3>${escapeHtml(folder)}</H3>`);
    lines.push('    <DL><p>');
    for (const bm of items) {
      const addDate = Math.floor(bm.createdAt / 1000);
      lines.push(
        `        <DT><A HREF="${escapeHtml(bm.url)}" ADD_DATE="${addDate}">${escapeHtml(bm.title)}</A>`
      );
    }
    lines.push('    </DL><p>');
  }

  lines.push('</DL><p>');
  return lines.join('\n');
}

function parseBookmarksFromHtml(html: string): Array<{ title: string; url: string; folder: string }> {
  const results: Array<{ title: string; url: string; folder: string }> = [];
  const folderStack: string[] = ['General'];
  const tokenRegex = /<H3[^>]*>([\s\S]*?)<\/H3>|<A\s+[^>]*HREF="([^"]*)"[^>]*>([\s\S]*?)<\/A>|<\/DL>/gi;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(html)) !== null) {
    if (match[0].toUpperCase() === '</DL>') {
      if (folderStack.length > 1) folderStack.pop();
      continue;
    }
    if (match[1] !== undefined) {
      const name = unescapeHtml(match[1].replace(/<[^>]+>/g, '')).trim();
      if (name) folderStack.push(name.slice(0, 128));
      continue;
    }
    if (match[2] !== undefined) {
      const url = unescapeHtml(match[2]).trim();
      if (!isValidHttpOrInternalUrl(url)) continue;
      const title = unescapeHtml((match[3] ?? '').replace(/<[^>]+>/g, '')).trim() || url;
      results.push({
        title: title.slice(0, 512),
        url,
        folder: folderStack[folderStack.length - 1] || 'General',
      });
    }
  }
  return results;
}

function triggerDownloadBlob(filename: string, content: string, mimeType: string): boolean {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }
  try {
    const blob = new Blob([content], { type: mimeType });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    return true;
  } catch {
    return false;
  }
}

function pickBrowserFile(accept: string): Promise<File | null> {
  if (typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';

    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', handleFocusBack);
      input.remove();
      resolve(file);
    };

    const handleFocusBack = () => {
      window.setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finish(null);
        }
      }, 300);
    };

    input.addEventListener('change', () => {
      finish(input.files?.[0] ?? null);
    });
    input.addEventListener('cancel', () => {
      finish(null);
    });
    window.addEventListener('focus', handleFocusBack, { once: true });

    document.body.appendChild(input);
    input.click();
  });
}

function isNativePlatform(): boolean {
  return isPrivaNativeAvailable();
}

function collectBlockedDomains(
  rulesByList: Map<string, ParsedFilterRule[]>,
  category: RuleCategory
): string[] {
  const domains = new Set<string>();
  for (const rules of rulesByList.values()) {
    for (const rule of rules) {
      if (!rule.isException && rule.category === category && rule.domain && !rule.domainPathRegex) {
        domains.add(rule.domain.toLowerCase());
      }
    }
  }
  return Array.from(domains);
}

function collectBlockedPathTokens(rulesByList: Map<string, ParsedFilterRule[]>): string[] {
  const tokens = new Set<string>();
  for (const rules of rulesByList.values()) {
    for (const rule of rules) {
      if (rule.isException || !rule.token) continue;
      if ((rule.domainPathRegex || !rule.domain) && rule.token.length >= 6) {
        tokens.add(rule.token.toLowerCase());
      }
    }
  }
  return Array.from(tokens).slice(0, 500);
}

/**
 * Installs and returns the mobile `PrivaAPI` implementation backed by Web Storage,
 * built-in `FilterLists` rules, and `@capacitor/browser` on native Capacitor platforms.
 */
export function installMobilePrivaBridge(storage?: Storage): PrivaAPI {
  const store = resolveStorage(storage);

  // Listeners
  const tabListeners = new Set<(tabs: TabInfo[]) => void>();
  const findResultListeners = new Set<(result: FindResult) => void>();
  const downloadListeners = new Set<(downloads: DownloadItemInfo[]) => void>();
  const settingsListeners = new Set<(settings: PrivaSettings) => void>();
  const statsListeners = new Set<(stats: PrivacyStats) => void>();
  const permissionPromptListeners = new Set<(req: PermissionRequestPayload) => void>();
  const mediaListeners = new Set<(payload: MediaSourcePayload) => void>();
  const notificationListeners = new Set<(n: AppNotification) => void>();
  const lastProgressEmit = new Map<string, number>();

  // Load persisted state
  const loadSettings = (): PrivaSettings => {
    const raw = readJson<unknown>(store, STORAGE_KEYS.settings, null);
    if (!isPlainObject(raw)) {
      return cloneValue(DEFAULT_SETTINGS);
    }
    return deepMergeSettings(
      cloneValue(DEFAULT_SETTINGS) as unknown as Record<string, unknown>,
      raw
    ) as unknown as PrivaSettings;
  };

  let settings: PrivaSettings = loadSettings();
  let bookmarks: BookmarkItem[] = readJson<BookmarkItem[]>(store, STORAGE_KEYS.bookmarks, []);
  let historyEntries: HistoryEntry[] = readJson<HistoryEntry[]>(store, STORAGE_KEYS.history, []);
  let permissions: SitePermissionRecord[] = readJson<SitePermissionRecord[]>(
    store,
    STORAGE_KEYS.permissions,
    []
  );
  const siteSettingsMap: Record<string, SitePrivacySettings> = readJson<
    Record<string, SitePrivacySettings>
  >(store, STORAGE_KEYS.siteSettings, {});
  let allowlist: string[] = readJson<string[]>(store, STORAGE_KEYS.allowlist, []);
  let downloads: DownloadItemInfo[] = readJson<DownloadItemInfo[]>(store, STORAGE_KEYS.downloads, []);

  const loadShortcuts = (): ShortcutItem[] => {
    const raw = store.getItem(STORAGE_KEYS.shortcuts);
    if (raw === null) {
      const defaults = DEFAULT_SHORTCUTS.map((s) => ({ ...s }));
      writeJson(store, STORAGE_KEYS.shortcuts, defaults);
      return defaults;
    }
    const parsed = readJson<ShortcutItem[]>(store, STORAGE_KEYS.shortcuts, []);
    return Array.isArray(parsed) ? parsed : [];
  };
  let shortcuts: ShortcutItem[] = loadShortcuts();

  // Filter lists & compiled rules
  const getCategoryForList = (list: FilterListInfo): RuleCategory => {
    if (list.id === 'easylist' || list.name.toLowerCase().includes('ad')) {
      return 'ad';
    }
    return 'tracker';
  };

  const savedFilterLists = readJson<FilterListInfo[] | null>(store, STORAGE_KEYS.filterLists, null);
  const filterLists: FilterListInfo[] =
    Array.isArray(savedFilterLists) && savedFilterLists.length > 0
      ? savedFilterLists.map((item) => ({ ...item }))
      : DEFAULT_FILTER_LISTS.map((item) => ({ ...item }));

  const rulesByList = new Map<string, ParsedFilterRule[]>();

  const loadRulesForList = (list: FilterListInfo): ParsedFilterRule[] => {
    const cachedText = store.getItem(`${STORAGE_KEYS.filterContentPrefix}${list.id}`);
    if (cachedText) {
      return parseFilterListText(cachedText, list.id, getCategoryForList(list));
    }
    return getBuiltinRulesForList(list.id);
  };

  const rebuildFilterRules = () => {
    rulesByList.clear();
    for (const list of filterLists) {
      const rules = loadRulesForList(list);
      if (rules.length > 0 || list.ruleCount === 0) {
        list.ruleCount = rules.length;
      }
      if (list.enabled) {
        rulesByList.set(list.id, rules);
      }
    }
    writeJson(store, STORAGE_KEYS.filterLists, filterLists);
  };

  rebuildFilterRules();

  const stats: PrivacyStats = {
    adsBlocked: 0,
    trackersBlocked: 0,
    requestsBlocked: 0,
    cookiesBlocked: 0,
    httpsUpgrades: 0,
    sessionStart: Date.now(),
    perSite: {},
    recentBlocked: [],
  };

  const emitNotification = (
    type: AppNotification['type'],
    title: string,
    message: string
  ): void => {
    const notification: AppNotification = {
      id: generateId(),
      type,
      title,
      message,
      timestamp: Date.now(),
    };
    for (const cb of notificationListeners) {
      cb(notification);
    }
  };

  let statsUpdateTimer: ReturnType<typeof setTimeout> | null = null;
  const emitStatsUpdated = (): void => {
    if (statsUpdateTimer) return;
    statsUpdateTimer = setTimeout(() => {
      statsUpdateTimer = null;
      const snapshot: PrivacyStats = {
        ...stats,
        perSite: { ...stats.perSite },
        recentBlocked: [...stats.recentBlocked],
      };
      for (const cb of statsListeners) {
        cb(snapshot);
      }
    }, 100);
  };

  const recordBlockedEvent = (
    url: string,
    category: 'ad' | 'tracker' | 'cookie',
    siteOrigin: string,
    rule?: string
  ): void => {
    if (category === 'ad') {
      stats.adsBlocked += 1;
      stats.requestsBlocked += 1;
    } else if (category === 'tracker') {
      stats.trackersBlocked += 1;
      stats.requestsBlocked += 1;
    } else {
      stats.cookiesBlocked += 1;
    }

    const siteKey = siteOrigin || 'unknown';
    if (!stats.perSite[siteKey]) {
      stats.perSite[siteKey] = { ads: 0, trackers: 0, cookies: 0 };
    }
    if (category === 'ad') stats.perSite[siteKey].ads += 1;
    else if (category === 'tracker') stats.perSite[siteKey].trackers += 1;
    else stats.perSite[siteKey].cookies += 1;

    stats.recentBlocked.unshift({
      url,
      domain: getHostnameSafe(url) || url,
      category,
      siteOrigin: siteKey,
      timestamp: Date.now(),
      ...(rule ? { rule } : {}),
    });
    if (stats.recentBlocked.length > MAX_RECENT_BLOCKED) {
      stats.recentBlocked.length = MAX_RECENT_BLOCKED;
    }

    emitStatsUpdated();
  };

  const getSitePrivacySettings = (origin: string): SitePrivacySettings => {
    const normalized = getOriginSafe(origin) || origin;
    const saved = siteSettingsMap[normalized];
    if (saved) return { ...saved };
    return {
      origin: normalized,
      shieldsEnabled: true,
      blockAds: true,
      blockTrackers: true,
      blockThirdPartyCookies: true,
    };
  };

  const evaluateUrlAgainstFilters = (url: string, pageUrl: string): FilterMatchResult => {
    if (
      !url ||
      isInternalUrl(url) ||
      url.startsWith('file://') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      return { blocked: false };
    }

    const pageOrigin = getOriginSafe(pageUrl) || getOriginSafe(url);
    const pageHost = (getHostnameSafe(pageUrl) || getHostnameSafe(url)).toLowerCase();
    const siteSettings = pageOrigin ? getSitePrivacySettings(pageOrigin) : undefined;

    if (siteSettings && !siteSettings.shieldsEnabled) {
      return { blocked: false };
    }
    if ((pageOrigin && allowlist.includes(pageOrigin)) || (pageHost && allowlist.includes(pageHost))) {
      return { blocked: false };
    }

    const allowAds = settings.privacy.adBlocking && (siteSettings ? siteSettings.blockAds : true);
    const allowTrackers =
      settings.privacy.trackerBlocking && (siteSettings ? siteSettings.blockTrackers : true);
    if (!allowAds && !allowTrackers) {
      return { blocked: false };
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return { blocked: false };
    }

    const reqHost = parsedUrl.hostname.toLowerCase();
    const urlPathAndQuery = `${parsedUrl.pathname}${parsedUrl.search}`;
    const isThirdParty = isThirdPartyUrl(url, pageUrl);

    let matchedBlock: ParsedFilterRule | null = null;
    for (const rules of rulesByList.values()) {
      for (const rule of rules) {
        if (rule.isException) continue;
        if (rule.category === 'ad' && !allowAds) continue;
        if (rule.category === 'tracker' && !allowTrackers) continue;
        if (matchesParsedRule(rule, url, reqHost, urlPathAndQuery, pageHost, isThirdParty)) {
          matchedBlock = rule;
          break;
        }
      }
      if (matchedBlock) break;
    }

    if (!matchedBlock) {
      return { blocked: false };
    }

    for (const rules of rulesByList.values()) {
      for (const rule of rules) {
        if (!rule.isException) continue;
        if (matchesParsedRule(rule, url, reqHost, urlPathAndQuery, pageHost, isThirdParty)) {
          return { blocked: false };
        }
      }
    }

    return {
      blocked: true,
      category: matchedBlock.category,
      rule: matchedBlock.raw,
    };
  };

  // History helper (never records private tabs or internal priva:// URLs)
  const recordHistoryVisit = (url: string, title: string, favicon?: string): void => {
    if (!isValidHttpOrInternalUrl(url) || isInternalUrl(url)) return;
    const now = Date.now();
    const cleanTitle = (title || url).trim().slice(0, 512);
    const existing = historyEntries.find((h) => h.url === url);
    if (existing) {
      existing.title = cleanTitle;
      if (favicon) existing.favicon = favicon;
      existing.visitedAt = now;
      existing.visitCount += 1;
    } else {
      historyEntries.unshift({
        id: generateId(),
        url,
        title: cleanTitle,
        favicon,
        visitedAt: now,
        visitCount: 1,
      });
    }
    historyEntries.sort((a, b) => b.visitedAt - a.visitedAt);
    if (historyEntries.length > MAX_HISTORY_ENTRIES) {
      historyEntries.length = MAX_HISTORY_ENTRIES;
    }
    writeJson(store, STORAGE_KEYS.history, historyEntries);
  };

  // Tab management state
  let tabs: TabInfo[] = [];
  const closedTabs: ClosedTabEntry[] = [];
  const historyStacks = new Map<string, TabHistoryStack>();

  const persistNonPrivateTabs = () => {
    const normalTabs = tabs
      .filter((t) => !t.isPrivate)
      .map((t) => ({
        url: t.url,
        title: t.title,
        isPinned: t.isPinned,
        isMuted: t.isMuted,
        active: t.active,
      }));
    writeJson(store, STORAGE_KEYS.tabs, normalTabs);
  };

  let tabsUpdateScheduled = false;
  const emitTabsChanged = () => {
    if (tabsUpdateScheduled) return;
    tabsUpdateScheduled = true;
    queueMicrotask(() => {
      tabsUpdateScheduled = false;
      persistNonPrivateTabs();
      const snapshot = tabs.map((t) => ({ ...t }));
      for (const cb of tabListeners) {
        cb(snapshot);
      }
    });
  };

  const syncTabNavigationFlags = (tab: TabInfo) => {
    const stack = historyStacks.get(tab.id);
    if (!stack) {
      tab.canGoBack = false;
      tab.canGoForward = false;
      return;
    }
    tab.canGoBack = stack.index > 0;
    tab.canGoForward = stack.index < stack.entries.length - 1;
  };

  const pushTabHistory = (tab: TabInfo, entry: TabHistoryEntry, replaceCurrent = false) => {
    let stack = historyStacks.get(tab.id);
    if (!stack) {
      stack = { entries: [], index: -1 };
      historyStacks.set(tab.id, stack);
    }

    if (replaceCurrent && stack.entries.length > 0 && stack.index >= 0) {
      stack.entries[stack.index] = entry;
    } else {
      const current = stack.index >= 0 ? stack.entries[stack.index] : undefined;
      if (current && current.url === entry.url && current.error === entry.error) {
        stack.entries[stack.index] = entry;
      } else {
        stack.entries = stack.entries.slice(0, stack.index + 1);
        stack.entries.push(entry);
        stack.index = stack.entries.length - 1;
      }
    }
    syncTabNavigationFlags(tab);
  };

  const applyNavigationToTab = (
    tab: TabInfo,
    rawInput: string,
    opts?: { replaceCurrent?: boolean; openNative?: boolean }
  ): void => {
    const trimmed = rawInput.trim();
    const parsed = resolveNavigationInput(
      trimmed,
      settings.general.searchEngine,
      settings.general.customSearchUrl,
      settings.security.preferHttps
    );

    if (trimmed.toLowerCase().startsWith('http://') && parsed.url.startsWith('https://')) {
      stats.httpsUpgrades += 1;
      emitStatsUpdated();
    }

    if (parsed.kind === 'internal') {
      const normalized = normalizeInternalUrl(parsed.url);
      const title = INTERNAL_PAGE_TITLES[normalized] ?? 'PRIVA';
      tab.url = parsed.url;
      tab.title = title;
      tab.isLoading = false;
      tab.error = undefined;
      tab.securityState = 'internal';
      pushTabHistory(tab, { url: parsed.url, title }, opts?.replaceCurrent);
      emitTabsChanged();
      return;
    }

    if (!isValidHttpOrInternalUrl(parsed.url)) {
      return;
    }

    if (parsed.kind === 'url' && settings.privacy.stripTrackingParams) {
      parsed.url = stripTrackingParams(parsed.url);
    }

    if (parsed.url.startsWith('file://')) {
      const title = getHostnameSafe(parsed.url) || parsed.url;
      tab.url = parsed.url;
      tab.title = title;
      tab.isLoading = false;
      tab.error = undefined;
      tab.securityState = 'internal';
      pushTabHistory(tab, { url: parsed.url, title }, opts?.replaceCurrent);
      emitTabsChanged();
      return;
    }

    const filterResult = evaluateUrlAgainstFilters(parsed.url, parsed.url);
    const hostTitle = getHostnameSafe(parsed.url) || parsed.url;

    if (filterResult.blocked && filterResult.category) {
      const siteOrigin = getOriginSafe(parsed.url) || 'unknown';
      recordBlockedEvent(parsed.url, filterResult.category, siteOrigin, filterResult.rule);
      const blockedMsg = `Blocked by PRIVA Shields (${filterResult.category} filter: ${filterResult.rule ?? 'rule match'})`;
      tab.url = parsed.url;
      tab.title = hostTitle;
      tab.isLoading = false;
      tab.error = blockedMsg;
      tab.securityState = computeSecurityState(parsed.url);
      pushTabHistory(
        tab,
        { url: parsed.url, title: hostTitle, error: blockedMsg },
        opts?.replaceCurrent
      );
      emitTabsChanged();
      emitNotification('warning', 'Blocked by PRIVA Shields', `${hostTitle} matched ${filterResult.category} protection rules.`);
      return;
    }

    const engineConfig = SEARCH_ENGINES[settings.general.searchEngine] ?? SEARCH_ENGINES.duckduckgo;
    const title =
      parsed.kind === 'search' && parsed.query
        ? `${parsed.query} — ${engineConfig.name}`
        : hostTitle;

    tab.url = parsed.url;
    tab.title = title;
    tab.isLoading = false;
    tab.error = undefined;
    tab.securityState = computeSecurityState(parsed.url);
    pushTabHistory(tab, { url: parsed.url, title }, opts?.replaceCurrent);

    if (!tab.isPrivate) {
      recordHistoryVisit(parsed.url, title, tab.favicon);
    }

    emitTabsChanged();

    if (opts?.openNative !== false && isNativePlatform()) {
      void PrivaNativeBrowser.loadUrl({
        tabId: tab.id,
        url: parsed.url,
        isPrivate: tab.isPrivate,
      });
    }
  };

  const createTabInternal = (
    opts?: { url?: string; isPrivate?: boolean; active?: boolean; isPinned?: boolean; isMuted?: boolean },
    openNative = true
  ): TabInfo => {
    const isPrivate = Boolean(opts?.isPrivate);
    const active = opts?.active ?? true;
    const initialUrl =
      opts?.url && opts.url.trim()
        ? opts.url.trim()
        : isPrivate
          ? 'priva://newtab'
          : settings.general.homepage || 'priva://newtab';

    const tab: TabInfo = {
      id: generateId(),
      title: isInternalUrl(initialUrl)
        ? INTERNAL_PAGE_TITLES[normalizeInternalUrl(initialUrl)] ?? 'New Tab'
        : initialUrl,
      url: initialUrl,
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      isPinned: Boolean(opts?.isPinned),
      isPrivate,
      isAudible: false,
      isMuted: Boolean(opts?.isMuted),
      securityState: isInternalUrl(initialUrl) ? 'internal' : computeSecurityState(initialUrl),
      active: false,
    };

    if (active) {
      for (const t of tabs) t.active = false;
      tab.active = true;
    } else if (tabs.length === 0) {
      tab.active = true;
    }

    tabs.push(tab);
    applyNavigationToTab(tab, initialUrl, { replaceCurrent: true, openNative });
    return { ...tab };
  };

  // Initialize starting tabs
  const initializeTabs = () => {
    if (settings.general.startupMode === 'restore') {
      const saved = readJson<
        Array<{ url: string; title?: string; isPinned?: boolean; isMuted?: boolean; active?: boolean }>
      >(store, STORAGE_KEYS.tabs, []);
      if (Array.isArray(saved) && saved.length > 0) {
        for (const item of saved) {
          if (item && typeof item.url === 'string') {
            createTabInternal(
              {
                url: item.url,
                isPrivate: false,
                active: Boolean(item.active),
                isPinned: Boolean(item.isPinned),
                isMuted: Boolean(item.isMuted),
              },
              false
            );
          }
        }
        if (tabs.length > 0 && !tabs.some((t) => t.active)) {
          tabs[0].active = true;
        }
        return;
      }
    }

    const startUrl =
      settings.general.startupMode === 'homepage'
        ? settings.general.homepage || 'priva://newtab'
        : 'priva://newtab';
    createTabInternal({ url: startUrl, active: true }, false);
  };

  initializeTabs();

  // Pending permission prompts
  const pendingPrompts = new Map<string, (decision: PermissionDecision) => void>();

  // Downloads helper
  const emitDownloadsUpdated = () => {
    const persistable = downloads.filter((d) => !d.isPrivate);
    writeJson(store, STORAGE_KEYS.downloads, persistable);
    const snapshot = downloads.map((d) => ({ ...d }));
    for (const cb of downloadListeners) {
      cb(snapshot);
    }
  };

  // Build PrivaAPI
  const api: PrivaAPI = {
    window: {
      minimize: async () => {},
      maximize: async () => {},
      close: async () => {},
      isMaximized: async () => true,
      toggleFullscreen: async () => {
        if (typeof document === 'undefined') return false;
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen?.();
            return false;
          }
          await document.documentElement.requestFullscreen?.();
          return Boolean(document.fullscreenElement);
        } catch {
          return Boolean(document.fullscreenElement);
        }
      },
    },

    view: {
      setBounds: async (bounds) => {
        if (isNativePlatform()) {
          await PrivaNativeBrowser.setBounds(bounds);
        }
      },
      setVisible: async (visible) => {
        if (isNativePlatform()) {
          await PrivaNativeBrowser.setVisible({ visible });
        }
      },
      setSplit: async () => {
        // Handled natively in mobile shell layout
      },
    },

    tabs: {
      list: async () => tabs.map((t) => ({ ...t })),

      create: async (opts) => createTabInternal(opts, true),

      close: async (tabId) => {
        const index = tabs.findIndex((t) => t.id === tabId);
        if (index === -1) return;

        const [removed] = tabs.splice(index, 1);
        historyStacks.delete(tabId);
        lastProgressEmit.delete(tabId);
        if (isNativePlatform()) {
          void PrivaNativeBrowser.closeTab({ tabId });
        }

        if (!removed.isPrivate && !isInternalUrl(removed.url)) {
          closedTabs.unshift({
            url: removed.url,
            title: removed.title,
            favicon: removed.favicon,
            closedAt: Date.now(),
          });
          if (closedTabs.length > MAX_CLOSED_TABS) {
            closedTabs.length = MAX_CLOSED_TABS;
          }
        }

        if (tabs.length === 0) {
          createTabInternal({ url: 'priva://newtab', active: true });
          return;
        }

        if (removed.active) {
          const nextIdx = Math.min(index, tabs.length - 1);
          for (const t of tabs) t.active = false;
          tabs[nextIdx].active = true;
          if (isNativePlatform()) {
            void PrivaNativeBrowser.switchTab({ tabId: tabs[nextIdx].id });
          }
        }

        emitTabsChanged();
      },

      switch: async (tabId) => {
        const prevActive = tabs.find((t) => t.active);
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        if (prevActive && prevActive.id !== tabId && isNativePlatform() && !isInternalUrl(prevActive.url)) {
          void PrivaNativeBrowser.captureTabThumbnail({ tabId: prevActive.id })
            .then(({ dataUrl }) => {
              if (dataUrl) {
                prevActive.thumbnail = dataUrl;
                emitTabsChanged();
              }
            })
            .catch(() => {});
        }
        for (const t of tabs) {
          t.active = t.id === tabId;
        }
        if (isNativePlatform()) {
          void PrivaNativeBrowser.switchTab({ tabId });
        }
        emitTabsChanged();
      },

      reorder: async (fromIndex, toIndex) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= tabs.length ||
          toIndex >= tabs.length ||
          fromIndex === toIndex
        ) {
          return;
        }
        const [moved] = tabs.splice(fromIndex, 1);
        tabs.splice(toIndex, 0, moved);
        emitTabsChanged();
      },

      duplicate: async (tabId) => {
        const source = tabs.find((t) => t.id === tabId);
        if (!source) return null;
        return createTabInternal(
          {
            url: source.url,
            isPrivate: source.isPrivate,
            active: true,
          },
          false
        );
      },

      pin: async (tabId) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        target.isPinned = !target.isPinned;
        const pinned = tabs.filter((t) => t.isPinned);
        const unpinned = tabs.filter((t) => !t.isPinned);
        tabs = [...pinned, ...unpinned];
        emitTabsChanged();
      },

      mute: async (tabId) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        target.isMuted = !target.isMuted;
        emitTabsChanged();
      },

      restoreClosed: async () => {
        const entry = closedTabs.shift();
        if (!entry) return null;
        return createTabInternal({ url: entry.url, isPrivate: false, active: true }, true);
      },

      navigate: async (tabId, input) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target || typeof input !== 'string') return;
        applyNavigationToTab(target, input, { openNative: true });
      },

      back: async (tabId) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        if (isNativePlatform() && !isInternalUrl(target.url)) {
          const res = await PrivaNativeBrowser.goBack({ tabId });
          if (res.handled) return;
        }
        const stack = historyStacks.get(tabId);
        if (!stack || stack.index <= 0) return;
        stack.index -= 1;
        const entry = stack.entries[stack.index];
        target.url = entry.url;
        target.title = entry.title;
        target.error = entry.error;
        target.isLoading = false;
        target.securityState = computeSecurityState(entry.url);
        syncTabNavigationFlags(target);
        if (isNativePlatform() && !isInternalUrl(entry.url)) {
          void PrivaNativeBrowser.loadUrl({ tabId, url: entry.url, isPrivate: target.isPrivate });
        }
        emitTabsChanged();
      },

      forward: async (tabId) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        if (isNativePlatform() && !isInternalUrl(target.url)) {
          const res = await PrivaNativeBrowser.goForward({ tabId });
          if (res.handled) return;
        }
        const stack = historyStacks.get(tabId);
        if (!stack || stack.index >= stack.entries.length - 1) return;
        stack.index += 1;
        const entry = stack.entries[stack.index];
        target.url = entry.url;
        target.title = entry.title;
        target.error = entry.error;
        target.isLoading = false;
        target.securityState = computeSecurityState(entry.url);
        syncTabNavigationFlags(target);
        if (isNativePlatform() && !isInternalUrl(entry.url)) {
          void PrivaNativeBrowser.loadUrl({ tabId, url: entry.url, isPrivate: target.isPrivate });
        }
        emitTabsChanged();
      },

      reload: async (tabId) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        if (isNativePlatform() && !isInternalUrl(target.url)) {
          await PrivaNativeBrowser.reload({ tabId });
          return;
        }
        applyNavigationToTab(target, target.url, { replaceCurrent: true, openNative: true });
      },

      stop: async (tabId) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        if (isNativePlatform() && !isInternalUrl(target.url)) {
          await PrivaNativeBrowser.stopLoading({ tabId });
        }
        target.isLoading = false;
        emitTabsChanged();
      },

      home: async (tabId) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        const homeUrl = settings.general.homepage || 'priva://newtab';
        applyNavigationToTab(target, homeUrl, { openNative: true });
      },

      openDevTools: async () => {
        emitNotification(
          'info',
          'Developer Tools',
          'Full DevTools inspection is available in PRIVA Desktop.'
        );
      },

      findInPage: async (tabId, query, opts) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        if (isNativePlatform() && !isInternalUrl(target.url)) {
          await PrivaNativeBrowser.findInPage({
            tabId,
            query,
            forward: opts?.forward ?? true,
            findNext: opts?.findNext ?? false,
          });
          return;
        }
        const empty: FindResult = {
          tabId,
          activeMatchOrdinal: 0,
          matches: 0,
          finalUpdate: true,
        };
        for (const cb of findResultListeners) {
          cb(empty);
        }
      },

      stopFindInPage: async (tabId) => {
        if (isNativePlatform()) {
          await PrivaNativeBrowser.stopFindInPage({ tabId });
        }
      },

      onFindResult: (cb) => {
        findResultListeners.add(cb);
        return () => {
          findResultListeners.delete(cb);
        };
      },

      setZoom: async (tabId, zoomFactor) => {
        const clamped = Math.max(0.25, Math.min(5, zoomFactor));
        const target = tabs.find((t) => t.id === tabId);
        if (target) {
          target.zoomFactor = clamped;
          emitTabsChanged();
        }
        return clamped;
      },

      printPage: async () => {
        if (typeof window !== 'undefined' && typeof window.print === 'function') {
          window.print();
        }
      },

      saveAsPdf: async () => {
        emitNotification(
          'info',
          'Save as PDF',
          'Full PDF export is available in PRIVA Desktop.'
        );
        return { saved: false };
      },

      setGroup: async (tabId, group) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        if (!group) {
          target.groupId = undefined;
          target.groupName = undefined;
          target.groupColor = undefined;
        } else {
          target.groupId = group.id;
          target.groupName = group.name;
          target.groupColor = group.color;
        }
        emitTabsChanged();
      },

      extractReader: async () => null,

      setDesktopMode: async (tabId, enabled) => {
        const target = tabs.find((t) => t.id === tabId);
        if (!target) return;
        target.desktopMode = Boolean(enabled);
        if (isNativePlatform() && !isInternalUrl(target.url)) {
          await PrivaNativeBrowser.setDesktopMode({ tabId, enabled: Boolean(enabled) });
        }
        emitTabsChanged();
      },

      setBackgroundPlay: async (tabId, enabled) => {
        const target = tabs.find((t) => t.id === tabId);
        if (target) {
          target.backgroundPlay = Boolean(enabled);
          emitTabsChanged();
        }
        return [...tabs];
      },
      execMedia: async () => false,

      onStateChanged: (cb) => {
        tabListeners.add(cb);
        return () => {
          tabListeners.delete(cb);
        };
      },
    },

    search: {
      getSuggestions: async (query) => {
        const trimmed = query.trim();
        if (!trimmed) return [];
        const q = trimmed.toLowerCase();
        const suggestions: SearchSuggestion[] = [];
        const seenUrls = new Set<string>();

        // 1. Bookmark matches
        for (const bm of bookmarks) {
          if (bm.title.toLowerCase().includes(q) || bm.url.toLowerCase().includes(q)) {
            if (!seenUrls.has(bm.url)) {
              seenUrls.add(bm.url);
              suggestions.push({
                type: 'bookmark',
                title: bm.title,
                url: bm.url,
              });
            }
          }
          if (suggestions.length >= 3) break;
        }

        // 2. History matches (most frequent / recent)
        const matchingHistory = historyEntries
          .filter((h) => h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q))
          .sort((a, b) => b.visitCount - a.visitCount || b.visitedAt - a.visitedAt);

        for (const h of matchingHistory) {
          if (!seenUrls.has(h.url)) {
            seenUrls.add(h.url);
            suggestions.push({
              type: 'history',
              title: h.title || h.url,
              url: h.url,
            });
          }
          if (suggestions.length >= 6) break;
        }

        // 3. Direct URL / internal page resolution
        const parsed = resolveNavigationInput(
          trimmed,
          settings.general.searchEngine,
          settings.general.customSearchUrl,
          settings.security.preferHttps
        );

        if ((parsed.kind === 'url' || parsed.kind === 'internal') && !seenUrls.has(parsed.url)) {
          seenUrls.add(parsed.url);
          suggestions.push({
            type: 'url',
            title: parsed.url,
            url: parsed.url,
          });
        }

        // 4. Search engine query suggestion
        const engine =
          SEARCH_ENGINES[settings.general.searchEngine] ?? SEARCH_ENGINES.duckduckgo;
        const template =
          settings.general.searchEngine === 'custom' && settings.general.customSearchUrl
            ? settings.general.customSearchUrl
            : engine.searchUrl;
        const searchUrl = template.includes('{query}')
          ? template.replace('{query}', encodeURIComponent(trimmed))
          : `${template}${encodeURIComponent(trimmed)}`;

        if (!seenUrls.has(searchUrl)) {
          suggestions.push({
            type: 'search',
            title: `Search ${engine.name} for "${trimmed}"`,
            url: searchUrl,
          });
        }

        return suggestions.slice(0, 8);
      },
    },

    bookmarks: {
      list: async () =>
        [...bookmarks].sort((a, b) => b.createdAt - a.createdAt).map((b) => ({ ...b })),

      add: async (item) => {
        if (!isValidHttpOrInternalUrl(item.url)) {
          throw new Error('Invalid bookmark URL');
        }
        const created: BookmarkItem = {
          id: generateId(),
          title: (item.title || item.url).trim().slice(0, 512),
          url: item.url,
          folder: (item.folder || 'General').trim().slice(0, 128) || 'General',
          favicon: item.favicon,
          createdAt: Date.now(),
        };
        bookmarks = [created, ...bookmarks];
        writeJson(store, STORAGE_KEYS.bookmarks, bookmarks);
        return { ...created };
      },

      update: async (id, patch) => {
        const index = bookmarks.findIndex((b) => b.id === id);
        if (index === -1) return null;
        if (patch.url !== undefined && !isValidHttpOrInternalUrl(patch.url)) {
          throw new Error('Invalid bookmark URL');
        }
        const current = bookmarks[index];
        const updated: BookmarkItem = {
          ...current,
          title:
            patch.title !== undefined
              ? patch.title.trim().slice(0, 512) || current.title
              : current.title,
          url: patch.url !== undefined ? patch.url : current.url,
          folder:
            patch.folder !== undefined
              ? patch.folder.trim().slice(0, 128) || 'General'
              : current.folder,
        };
        bookmarks[index] = updated;
        writeJson(store, STORAGE_KEYS.bookmarks, bookmarks);
        return { ...updated };
      },

      delete: async (id) => {
        bookmarks = bookmarks.filter((b) => b.id !== id);
        writeJson(store, STORAGE_KEYS.bookmarks, bookmarks);
      },

      importHtml: async () => {
        const file = await pickBrowserFile('.html,.htm,text/html');
        if (!file) return { imported: 0 };
        const html = await file.text();
        const parsed = parseBookmarksFromHtml(html);
        if (parsed.length === 0) return { imported: 0 };
        const now = Date.now();
        const added: BookmarkItem[] = parsed.map((p, idx) => ({
          id: generateId(),
          title: p.title,
          url: p.url,
          folder: p.folder,
          createdAt: now + idx,
        }));
        bookmarks = [...added, ...bookmarks];
        writeJson(store, STORAGE_KEYS.bookmarks, bookmarks);
        return { imported: added.length };
      },

      exportHtml: async () => {
        const html = exportBookmarksToHtml(bookmarks);
        const exported = triggerDownloadBlob('priva-bookmarks.html', html, 'text/html');
        return exported ? { exported: true, path: 'priva-bookmarks.html' } : { exported: false };
      },
    },

    history: {
      list: async (limit = 500) => {
        const safeLimit = Math.max(1, Math.min(limit, 5000));
        return [...historyEntries]
          .sort((a, b) => b.visitedAt - a.visitedAt)
          .slice(0, safeLimit)
          .map((h) => ({ ...h }));
      },

      search: async (query) => {
        const trimmed = query.trim().toLowerCase();
        if (!trimmed) {
          return [...historyEntries]
            .sort((a, b) => b.visitedAt - a.visitedAt)
            .slice(0, 200)
            .map((h) => ({ ...h }));
        }
        return historyEntries
          .filter(
            (h) => h.title.toLowerCase().includes(trimmed) || h.url.toLowerCase().includes(trimmed)
          )
          .sort((a, b) => b.visitCount - a.visitCount || b.visitedAt - a.visitedAt)
          .slice(0, 200)
          .map((h) => ({ ...h }));
      },

      delete: async (id) => {
        historyEntries = historyEntries.filter((h) => h.id !== id);
        writeJson(store, STORAGE_KEYS.history, historyEntries);
      },

      clearRange: async (range) => {
        if (range === 'all') {
          historyEntries = [];
          writeJson(store, STORAGE_KEYS.history, historyEntries);
          return;
        }
        const offsets: Record<'hour' | 'day' | 'week', number> = {
          hour: 60 * 60 * 1000,
          day: 24 * 60 * 60 * 1000,
          week: 7 * 24 * 60 * 60 * 1000,
        };
        const cutoff = Date.now() - offsets[range];
        historyEntries = historyEntries.filter((h) => h.visitedAt < cutoff);
        writeJson(store, STORAGE_KEYS.history, historyEntries);
      },

      importJson: async () => {
        const file = await pickBrowserFile('.json,application/json');
        if (!file) return { imported: 0 };
        if (file.size > 10 * 1024 * 1024) {
          throw new Error('History backup exceeds the 10 MB import limit.');
        }

        const entries = parseHistoryImport(await file.text());
        const existingUrls = new Set(historyEntries.map((entry) => entry.url));
        const availableSlots = Math.max(0, MAX_HISTORY_ENTRIES - historyEntries.length);
        let imported = 0;
        for (const entry of entries) {
          if (existingUrls.has(entry.url) || imported >= availableSlots) continue;
          historyEntries.push({ ...entry, id: generateId() });
          existingUrls.add(entry.url);
          imported += 1;
        }
        historyEntries.sort((a, b) => b.visitedAt - a.visitedAt);
        writeJson(store, STORAGE_KEYS.history, historyEntries);
        return { imported };
      },

      exportJson: async () => {
        const exported = triggerDownloadBlob(
          'priva-history.json',
          exportHistoryJson(historyEntries),
          'application/json'
        );
        return exported
          ? { exported: true, path: 'priva-history.json' }
          : { exported: false };
      },
    },

    downloads: {
      list: async () => downloads.map((d) => ({ ...d })),

      pause: async (id) => {
        const item = downloads.find((d) => d.id === id);
        if (item && item.state === 'progressing') {
          item.state = 'paused';
          item.speedBytesPerSec = 0;
          emitDownloadsUpdated();
        }
      },

      resume: async (id) => {
        const item = downloads.find((d) => d.id === id);
        if (item && item.state === 'paused' && item.canResume) {
          item.state = 'progressing';
          emitDownloadsUpdated();
        }
      },

      cancel: async (id) => {
        const item = downloads.find((d) => d.id === id);
        if (item && (item.state === 'progressing' || item.state === 'paused')) {
          item.state = 'cancelled';
          item.speedBytesPerSec = 0;
          emitDownloadsUpdated();
        }
      },

      openFile: async (id) => {
        const item = downloads.find((d) => d.id === id);
        if (!item) return;
        if (isValidHttpOrInternalUrl(item.url) && !isInternalUrl(item.url)) {
          const active = tabs.find((t) => t.active) ?? tabs[0];
          if (active && isNativePlatform()) {
            applyNavigationToTab(active, item.url, { openNative: true });
          } else if (typeof window !== 'undefined' && typeof window.open === 'function') {
            window.open(item.url, '_blank', 'noopener,noreferrer');
          }
        }
      },

      showInFolder: async () => {
        emitNotification(
          'info',
          'Downloads Folder',
          'Files are saved in your device system Downloads folder.'
        );
      },

      clearHistory: async () => {
        downloads = downloads.filter((d) => d.state === 'progressing' || d.state === 'paused');
        emitDownloadsUpdated();
      },

      onUpdated: (cb) => {
        downloadListeners.add(cb);
        return () => {
          downloadListeners.delete(cb);
        };
      },
    },

    settings: {
      get: async () => cloneValue(settings),

      update: async (patch) => {
        if (!isPlainObject(patch)) {
          throw new Error('Settings patch must be a plain object');
        }
        settings = deepMergeSettings(
          settings as unknown as Record<string, unknown>,
          patch as Record<string, unknown>
        ) as unknown as PrivaSettings;
        writeJson(store, STORAGE_KEYS.settings, settings);
        const snapshot = cloneValue(settings);
        for (const cb of settingsListeners) {
          cb(snapshot);
        }
        syncNativePrivacy();
        return cloneValue(settings);
      },

      reset: async () => {
        settings = cloneValue(DEFAULT_SETTINGS);
        writeJson(store, STORAGE_KEYS.settings, settings);
        const snapshot = cloneValue(settings);
        for (const cb of settingsListeners) {
          cb(snapshot);
        }
        syncNativePrivacy();
        return cloneValue(settings);
      },

      exportJson: async () => {
        const json = JSON.stringify(settings, null, 2);
        const exported = triggerDownloadBlob('priva-settings.json', json, 'application/json');
        return exported ? { exported: true, path: 'priva-settings.json' } : { exported: false };
      },

      importJson: async () => {
        const file = await pickBrowserFile('.json,application/json');
        if (!file) return { imported: false };
        try {
          const parsed = JSON.parse(await file.text()) as unknown;
          if (!isPlainObject(parsed)) return { imported: false };
          settings = deepMergeSettings(
            cloneValue(DEFAULT_SETTINGS) as unknown as Record<string, unknown>,
            parsed
          ) as unknown as PrivaSettings;
          writeJson(store, STORAGE_KEYS.settings, settings);
          const snapshot = cloneValue(settings);
          for (const cb of settingsListeners) {
            cb(snapshot);
          }
          return { imported: true };
        } catch {
          return { imported: false };
        }
      },

      selectDownloadDir: async () => null,

      onUpdated: (cb) => {
        settingsListeners.add(cb);
        return () => {
          settingsListeners.delete(cb);
        };
      },
    },

    shortcuts: {
      get: async () => shortcuts.map((s) => ({ ...s })),

      save: async (items) => {
        const sanitized: ShortcutItem[] = [];
        for (const item of items) {
          if (!item || typeof item.title !== 'string' || !isValidHttpOrInternalUrl(item.url)) {
            continue;
          }
          const id =
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim()
              : `sc-${sanitized.length}-${Date.now()}`;
          sanitized.push({
            id,
            title: item.title.trim().slice(0, 128) || item.url,
            url: item.url,
          });
        }
        shortcuts = sanitized;
        writeJson(store, STORAGE_KEYS.shortcuts, shortcuts);
        return shortcuts.map((s) => ({ ...s }));
      },
    },

    privacy: {
      getStats: async () => ({
        ...stats,
        perSite: { ...stats.perSite },
        recentBlocked: [...stats.recentBlocked],
      }),

      onStatsUpdated: (cb) => {
        statsListeners.add(cb);
        return () => {
          statsListeners.delete(cb);
        };
      },

      getSiteSettings: async (origin) => getSitePrivacySettings(origin),

      setSiteSettings: async (nextSettings) => {
        const normalizedOrigin = getOriginSafe(nextSettings.origin) || nextSettings.origin;
        const normalized: SitePrivacySettings = {
          origin: normalizedOrigin,
          shieldsEnabled: Boolean(nextSettings.shieldsEnabled),
          blockAds: Boolean(nextSettings.blockAds),
          blockTrackers: Boolean(nextSettings.blockTrackers),
          blockThirdPartyCookies: Boolean(nextSettings.blockThirdPartyCookies),
        };
        siteSettingsMap[normalizedOrigin] = normalized;
        writeJson(store, STORAGE_KEYS.siteSettings, siteSettingsMap);
        return { ...normalized };
      },

      getFilterLists: async () => filterLists.map((l) => ({ ...l })),

      toggleFilterList: async (id, enabled) => {
        const target = filterLists.find((l) => l.id === id);
        if (target) {
          target.enabled = Boolean(enabled);
          rebuildFilterRules();
        }
        return filterLists.map((l) => ({ ...l }));
      },

      addCustomFilter: async (name, url) => {
        const trimmedName = name.trim();
        const trimmedUrl = url.trim();
        if (!trimmedName || !trimmedUrl.startsWith('https://')) {
          throw new Error('Custom filter list requires a name and an https:// URL.');
        }
        new URL(trimmedUrl);

        const customList: FilterListInfo = {
          id: `custom-${generateId()}`,
          name: trimmedName,
          description: 'User-added custom filter list',
          url: trimmedUrl,
          enabled: true,
          ruleCount: 0,
          lastUpdated: 0,
          isCustom: true,
        };
        filterLists.push(customList);
        writeJson(store, STORAGE_KEYS.filterLists, filterLists);
        return filterLists.map((l) => ({ ...l }));
      },

      updateFilterLists: async () => {
        const now = Date.now();
        for (const list of filterLists) {
          if (!list.enabled) continue;

          if (list.url.startsWith('builtin://')) {
            const builtin = getBuiltinRulesForList(list.id);
            rulesByList.set(list.id, builtin);
            list.ruleCount = builtin.length;
            list.lastUpdated = now;
            continue;
          }

          if (list.url.startsWith('https://') && typeof fetch === 'function') {
            try {
              const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
              const timer =
                controller && typeof setTimeout === 'function'
                  ? setTimeout(() => controller.abort(), FILTER_FETCH_TIMEOUT_MS)
                  : null;
              const response = await fetch(list.url, {
                signal: controller?.signal,
              });
              if (timer !== null) clearTimeout(timer);
              if (response.ok) {
                const text = await response.text();
                const parsed = parseFilterListText(text, list.id, getCategoryForList(list));
                if (parsed.length > 0) {
                  store.setItem(`${STORAGE_KEYS.filterContentPrefix}${list.id}`, text);
                  rulesByList.set(list.id, parsed);
                  list.ruleCount = parsed.length;
                  list.lastUpdated = now;
                  continue;
                }
              }
            } catch {
              // Fallback to built-in rules when CORS or network prevents remote fetch
            }
          }

          // Refresh built-in fallback counts if remote update wasn't reachable
          const fallbackRules = loadRulesForList(list);
          if (fallbackRules.length > 0) {
            rulesByList.set(list.id, fallbackRules);
            list.ruleCount = fallbackRules.length;
            list.lastUpdated = now;
          }
        }

        writeJson(store, STORAGE_KEYS.filterLists, filterLists);
        return filterLists.map((l) => ({ ...l }));
      },

      getAllowlist: async () => [...allowlist],

      toggleAllowlist: async (origin) => {
        const normalized = getOriginSafe(origin) || origin.trim();
        if (!normalized) return [...allowlist];
        if (allowlist.includes(normalized)) {
          allowlist = allowlist.filter((item) => item !== normalized);
        } else {
          allowlist = [...allowlist, normalized];
        }
        writeJson(store, STORAGE_KEYS.allowlist, allowlist);
        syncNativePrivacy();
        return [...allowlist];
      },

      clearBrowsingData: async (opts) => {
        if (opts.history) {
          historyEntries = [];
          writeJson(store, STORAGE_KEYS.history, historyEntries);
        }
        if (opts.downloads) {
          downloads = downloads.filter((d) => d.state === 'progressing' || d.state === 'paused');
          emitDownloadsUpdated();
        }
        if (opts.cookies && typeof document !== 'undefined') {
          try {
            const cookieNames = document.cookie
              .split(';')
              .map((c) => c.split('=')[0]?.trim())
              .filter(Boolean);
            for (const name of cookieNames) {
              document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
            }
          } catch {
            // Ignore cookie clearing errors
          }
        }
        if (opts.cache && typeof caches !== 'undefined') {
          try {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          } catch {
            // Ignore Cache API errors
          }
        }
        if (isNativePlatform()) {
          await PrivaNativeBrowser.clearBrowsingData({
            cookies: Boolean(opts.cookies),
            cache: Boolean(opts.cache),
          });
        }
        emitNotification('success', 'Browsing Data Cleared', 'Selected mobile browsing data was cleared.');
      },

      listCookies: async (filterDomain) => {
        if (typeof document === 'undefined' || !document.cookie) return [];
        const filter = filterDomain?.trim().toLowerCase() ?? '';
        const host = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost';
        if (filter && !host.toLowerCase().includes(filter)) return [];
        const items: CookieItem[] = [];
        for (const pair of document.cookie.split(';')) {
          const idx = pair.indexOf('=');
          if (idx <= 0) continue;
          const name = pair.slice(0, idx).trim();
          const value = pair.slice(idx + 1).trim();
          if (!name) continue;
          items.push({
            name,
            value,
            domain: host,
            path: '/',
            secure: typeof window !== 'undefined' && window.location.protocol === 'https:',
            httpOnly: false,
            session: true,
          });
        }
        return items;
      },

      removeCookie: async (_url, name) => {
        if (typeof document === 'undefined' || !name) return;
        document.cookie = `${encodeURIComponent(name)}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
      },

      clearSiteCookies: async (domain) => {
        if (typeof document === 'undefined' || !document.cookie) return 0;
        const filter = domain.trim().toLowerCase();
        const host = typeof window !== 'undefined' ? (window.location.hostname || '').toLowerCase() : '';
        if (filter && host && !host.includes(filter) && !filter.includes(host)) {
          return 0;
        }
        let removed = 0;
        for (const pair of document.cookie.split(';')) {
          const name = pair.split('=')[0]?.trim();
          if (!name) continue;
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
          removed += 1;
        }
        return removed;
      },
    },

    permissions: {
      list: async () =>
        [...permissions].sort((a, b) => b.updatedAt - a.updatedAt).map((p) => ({ ...p })),

      set: async (origin, permission, decision) => {
        const normalized = isInternalUrl(origin)
          ? 'priva://internal'
          : getOriginSafe(origin) || origin.trim();
        if (!normalized) return [...permissions];

        const existingIndex = permissions.findIndex(
          (p) => p.origin === normalized && p.permission === permission
        );
        const record: SitePermissionRecord = {
          id: existingIndex >= 0 ? permissions[existingIndex].id : generateId(),
          origin: normalized,
          permission,
          decision,
          updatedAt: Date.now(),
        };
        if (existingIndex >= 0) {
          permissions[existingIndex] = record;
        } else {
          permissions.unshift(record);
        }
        writeJson(store, STORAGE_KEYS.permissions, permissions);
        return [...permissions].sort((a, b) => b.updatedAt - a.updatedAt).map((p) => ({ ...p }));
      },

      delete: async (id) => {
        permissions = permissions.filter((p) => p.id !== id);
        writeJson(store, STORAGE_KEYS.permissions, permissions);
        return [...permissions].sort((a, b) => b.updatedAt - a.updatedAt).map((p) => ({ ...p }));
      },

      onPrompt: (cb) => {
        permissionPromptListeners.add(cb);
        return () => {
          permissionPromptListeners.delete(cb);
        };
      },

      respond: async (id, decision) => {
        const resolver = pendingPrompts.get(id);
        if (resolver) {
          pendingPrompts.delete(id);
          resolver(decision);
        }
      },
    },

    media: {
      onOpenInPlayer: (cb) => {
        mediaListeners.add(cb);
        return () => {
          mediaListeners.delete(cb);
        };
      },

      pickLocalFile: async () => {
        const file = await pickBrowserFile('video/*,audio/*,.mp4,.webm,.mkv,.mov,.ogv');
        if (!file || typeof URL.createObjectURL !== 'function') return null;
        return URL.createObjectURL(file);
      },

      pickSubtitleFile: async () => {
        const file = await pickBrowserFile('.vtt,.srt,text/vtt');
        if (!file || typeof URL.createObjectURL !== 'function') return null;
        return URL.createObjectURL(file);
      },
    },

    performance: {
      getMetrics: async (): Promise<PerformanceMetrics> => {
        const perf =
          typeof globalThis !== 'undefined'
            ? (globalThis.performance as
                | (Performance & {
                    memory?: {
                      usedJSHeapSize: number;
                      totalJSHeapSize?: number;
                    };
                  })
                | undefined)
            : undefined;

        return getMobilePerformanceMetrics(tabs.length, perf?.memory);
      },
    },

    notifications: {
      onNotification: (cb) => {
        notificationListeners.add(cb);
        return () => {
          notificationListeners.delete(cb);
        };
      },
    },
  };

  const syncNativePrivacy = () => {
    if (!isNativePlatform()) return;
    void PrivaNativeBrowser.syncPrivacyConfig({
      shieldsEnabled: true,
      blockAds: settings.privacy.adBlocking,
      blockTrackers: settings.privacy.trackerBlocking,
      blockThirdPartyCookies: settings.privacy.thirdPartyCookieBlocking,
      preferHttps: settings.security.preferHttps,
      blockedAdDomains: collectBlockedDomains(rulesByList, 'ad'),
      blockedTrackerDomains: collectBlockedDomains(rulesByList, 'tracker'),
      blockedPathTokens: collectBlockedPathTokens(rulesByList),
      allowlist: [...allowlist],
      pageScript: buildPageScript({
        ...settings.privacy,
        forceDarkSites: settings.appearance.forceDarkSites,
        skipOrigins: [...allowlist].map((o) => o.toLowerCase()),
        cosmeticDisabledOrigins: settings.privacy.cosmeticDisabledOrigins,
        customCosmeticRules: settings.privacy.customCosmeticRules,
      }),
      wipeOnExit: settings.privacy.wipeOnExit,
      dataSaver: Boolean(settings.privacy.dataSaver),
    });
  };

  // Native Android WebView bridge listeners
  if (isNativePlatform()) {
    syncNativePrivacy();
    void PrivaNativeBrowser.addListener('tabNavigationState', (data) => {
      const target = tabs.find((t) => t.id === data.tabId);
      if (!target) return;
      if (data.url && !isInternalUrl(data.url)) {
        target.url = data.url;
        target.securityState = computeSecurityState(data.url);
      }
      if (data.isLoading) {
        target.error = undefined;
      }
      if (data.title) {
        target.title = data.title;
      }
      target.isLoading = Boolean(data.isLoading);
      target.canGoBack = Boolean(data.canGoBack);
      target.canGoForward = Boolean(data.canGoForward);
      if (!target.isPrivate && data.url && !data.isLoading && !isInternalUrl(data.url)) {
        recordHistoryVisit(data.url, data.title || data.url, target.favicon);
      }
      emitTabsChanged();
    });

    const lastPageToast: Record<string, number> = {};
    void PrivaNativeBrowser.addListener('pageEvent', (data) => {
      const now = Date.now();
      if (now - (lastPageToast[data.kind] ?? 0) < 8000) return;
      lastPageToast[data.kind] = now;
      emitNotification(
        'success',
        data.kind === 'ad' ? 'Ad skipped' : 'Cookie banner rejected',
        data.kind === 'ad' ? 'YouTube ad removed.' : 'Consent prompt declined.'
      );
    });
    void PrivaNativeBrowser.addListener('requestBlocked', (data) => {
      recordBlockedEvent(
        data.url,
        data.category || 'tracker',
        data.siteOrigin || 'unknown',
        data.rule
      );
    });

    void PrivaNativeBrowser.addListener('tabProgress', (data) => {
      const target = tabs.find((t) => t.id === data.tabId);
      if (!target) return;
      const clamped = Math.max(0, Math.min(1, Number(data.progress) || 0));
      const now = Date.now();
      if (clamped < 1 && now - (lastProgressEmit.get(data.tabId) ?? 0) < 100) return;
      if (clamped >= 1) lastProgressEmit.delete(data.tabId);
      else lastProgressEmit.set(data.tabId, now);
      target.progress = clamped;
      target.isLoading = clamped < 1;
      emitTabsChanged();
    });

    void PrivaNativeBrowser.addListener('findResult', (data) => {
      const result: FindResult = {
        tabId: data.tabId,
        activeMatchOrdinal: Number(data.activeMatchOrdinal) || 0,
        matches: Number(data.matches) || 0,
        finalUpdate: Boolean(data.finalUpdate),
      };
      for (const cb of findResultListeners) {
        cb(result);
      }
    });

    void PrivaNativeBrowser.addListener('downloadStarted', (data) => {
      const active = tabs.find((t) => t.active) ?? tabs[0];
      const item: DownloadItemInfo = {
        id: generateId(),
        filename: data.filename || 'download',
        url: data.url,
        savePath: `Downloads/${data.filename || 'download'}`,
        receivedBytes: 0,
        totalBytes: 0,
        speedBytesPerSec: 0,
        state: 'progressing',
        startedAt: Date.now(),
        isPrivate: Boolean(active?.isPrivate),
        canResume: false,
      };
      downloads = [item, ...downloads];
      emitDownloadsUpdated();
      emitNotification('info', 'Download Started', `Downloading ${item.filename}`);
    });

    void PrivaNativeBrowser.addListener('sslError', (data) => {
      const target = tabs.find((t) => t.id === data.tabId);
      if (target) {
        target.securityState = 'warning';
        target.error = data.error || 'Untrusted TLS certificate rejected';
        target.isLoading = false;
        emitTabsChanged();
      }
      emitNotification(
        'error',
        'Untrusted Certificate Blocked',
        `PRIVA blocked an untrusted TLS certificate for ${data.url || 'this site'}.`
      );
    });

    void PrivaNativeBrowser.addListener('navigationError', (data) => {
      const target = tabs.find((t) => t.id === data.tabId);
      if (!target) return;
      target.url = data.url || target.url;
      target.error = getNavigationErrorMessage(Number(data.errorCode));
      target.isLoading = false;
      target.securityState = 'warning';
      emitTabsChanged();
    });
  }

  if (typeof window !== 'undefined' && !window.priva) {
    window.priva = api;
  }

  return api;
}
