import crypto from 'node:crypto';
import dns from 'node:dns';
import type { App, Certificate, Session, WebContents } from 'electron';
import { DEFAULT_FILTER_LISTS, DEFAULT_SETTINGS, DNS_PROVIDERS } from '../../shared/defaults';
import { IPC_CHANNELS } from '../../shared/ipc';
import type {
  AppNotification,
  CookieItem,
  FilterListInfo,
  PrivaSettings,
  PrivacyStats,
  SitePrivacySettings,
} from '../../shared/types';
import { getHostnameSafe, getOriginSafe, isInternalUrl, isLocalHost } from '../../shared/url';
import { fetchFilterList, FilterEngine, isThirdPartyRequest } from './FilterEngine';
import { getBuiltinRulesForList, parseFilterListText, type RuleCategory } from './FilterLists';
import type { PermissionManager } from './PermissionManager';

export interface PrivacyStorageAdapter {
  getSiteSettings?(origin: string): SitePrivacySettings | null;
  setSiteSettings?(settings: SitePrivacySettings): SitePrivacySettings;
  getAllowlist?(): string[];
  setAllowlist?(origins: string[]): void;
  getFilterLists?(): FilterListInfo[] | null;
  saveFilterLists?(lists: FilterListInfo[]): void;
  getFilterListContent?(id: string): string | null;
  saveFilterListContent?(id: string, text: string): void;
  clearHistory?(): Promise<void> | void;
  clearDownloads?(): Promise<void> | void;
}

export interface PrivacyManagerOptions {
  settings?: PrivaSettings;
  permissionManager: PermissionManager;
  storage?: PrivacyStorageAdapter;
  sendToRenderer?: (channel: string, payload: unknown) => void;
}

const CLIENT_HINT_HEADERS = new Set([
  'sec-ch-ua',
  'sec-ch-ua-mobile',
  'sec-ch-ua-platform',
  'sec-ch-ua-arch',
  'sec-ch-ua-bitness',
  'sec-ch-ua-full-version',
  'sec-ch-ua-full-version-list',
  'sec-ch-ua-model',
  'sec-ch-ua-platform-version',
  'sec-ch-ua-wow64',
]);

function isYouTubeSessionCookie(c: Electron.Cookie): boolean {
  const dom = (c.domain ?? '').toLowerCase();
  if (dom === 'youtube.com' || dom === '.youtube.com' || dom.endsWith('.youtube.com')) {
    return true;
  }
  // Preserve Google consent/session cookies used by YouTube signed-out feed
  if (
    (dom === 'google.com' || dom === '.google.com' || dom.endsWith('.google.com')) &&
    (c.name === 'SOCS' || c.name === 'CONSENT')
  ) {
    return true;
  }
  return false;
}

const MAX_RECENT_BLOCKED = 100;
const STATS_EMIT_THROTTLE_MS = 500;
const CERT_NOTIFY_COOLDOWN_MS = 10_000;

function deleteHeaderCaseInsensitive(
  headers: Record<string, string | string[]>,
  targetLower: string
): boolean {
  let deleted = false;
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === targetLower) {
      delete headers[key];
      deleted = true;
    }
  }
  return deleted;
}

function getHeaderCaseInsensitive(
  headers: Record<string, string | string[]>,
  targetLower: string
): { key: string; value: string } | null {
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === targetLower) {
      const val = headers[key];
      return { key, value: Array.isArray(val) ? (val[0] ?? '') : val };
    }
  }
  return null;
}

export class PrivacyManager {
  private settings: PrivaSettings;
  private permissionManager: PermissionManager;
  private storage: PrivacyStorageAdapter;
  private sendToRenderer?: (channel: string, payload: unknown) => void;
  private filterEngine = new FilterEngine();

  private attachedSessions = new WeakSet<Session>();
  private activeSessions = new Set<Session>();
  private normalSession: Session | null = null;
  private trackedWebContents = new Set<WebContents>();

  private siteSettingsMap = new Map<string, SitePrivacySettings>();
  private allowlistSet = new Set<string>();
  private filterLists: FilterListInfo[] = [];

  private stats: PrivacyStats = {
    adsBlocked: 0,
    trackersBlocked: 0,
    requestsBlocked: 0,
    cookiesBlocked: 0,
    httpsUpgrades: 0,
    sessionStart: Date.now(),
    perSite: {},
    recentBlocked: [],
    youtubeShield: {
      adsBlocked: 0,
      playerStatus: 'idle',
      filterErrors: [],
    },
  };

  private statsEmitTimer: ReturnType<typeof setTimeout> | null = null;
  private lastCertNotifyByHost = new Map<string, number>();
  private recentUpgrades = new Map<string, number>();
  private cnameCache = new Map<string, { blocked: boolean; expiresAt: number }>();
  private pendingCnameChecks = new Set<string>();

  constructor(options: PrivacyManagerOptions) {
    this.settings = options.settings ?? structuredClone(DEFAULT_SETTINGS);
    this.permissionManager = options.permissionManager;
    this.storage = options.storage ?? {};
    this.sendToRenderer = options.sendToRenderer;

    this.initializeStateFromStorage();
  }

  private initializeStateFromStorage(): void {
    const savedAllowlist = this.storage.getAllowlist?.();
    if (savedAllowlist) {
      this.allowlistSet = new Set(savedAllowlist);
    }

    const savedLists = this.storage.getFilterLists?.();
    if (savedLists && savedLists.length > 0) {
      const merged = savedLists.map((item) => ({ ...item }));
      for (const def of DEFAULT_FILTER_LISTS) {
        if (!merged.some((m) => m.id === def.id)) {
          merged.push({ ...def });
        }
      }
      this.filterLists = merged;
    } else {
      this.filterLists = DEFAULT_FILTER_LISTS.map((item) => ({ ...item }));
    }

    this.reloadEnabledFilterLists();
  }

  private getCategoryForList(list: FilterListInfo): RuleCategory {
    if (list.id === 'easylist' || list.id === 'priva-youtube' || list.name.toLowerCase().includes('ad')) {
      return 'ad';
    }
    return 'tracker';
  }

  private reloadEnabledFilterLists(): void {
    for (const list of this.filterLists) {
      if (!list.enabled) {
        this.filterEngine.removeListRules(list.id);
        continue;
      }

      const category = this.getCategoryForList(list);
      const cachedText = this.storage.getFilterListContent?.(list.id);
      if (cachedText) {
        const parsed = parseFilterListText(cachedText, list.id, category);
        this.filterEngine.loadListRules(list.id, parsed);
        list.ruleCount = parsed.length;
      } else {
        const builtin = getBuiltinRulesForList(list.id);
        this.filterEngine.loadListRules(list.id, builtin);
        list.ruleCount = builtin.length;
      }
    }
  }

  setRendererEmitter(fn: (channel: string, payload: unknown) => void): void {
    this.sendToRenderer = fn;
  }

  updateSettings(nextSettings: PrivaSettings, appInstance?: App): void {
    const prevDns = this.settings.privacy.dnsProvider;
    const prevCustomDoh = this.settings.privacy.customDohUrl;
    const prevWebrtc = this.settings.privacy.webrtcPolicy;

    this.settings = nextSettings;

    if (prevWebrtc !== nextSettings.privacy.webrtcPolicy) {
      for (const wc of this.trackedWebContents) {
        if (!wc.isDestroyed()) {
          wc.setWebRTCIPHandlingPolicy(nextSettings.privacy.webrtcPolicy);
        }
      }
    }

    if (
      appInstance &&
      (prevDns !== nextSettings.privacy.dnsProvider ||
        prevCustomDoh !== nextSettings.privacy.customDohUrl)
    ) {
      this.configureDnsOverHttps(appInstance);
    }
  }

  getStats(): PrivacyStats {
    return {
      ...this.stats,
      perSite: { ...this.stats.perSite },
      recentBlocked: [...this.stats.recentBlocked],
    };
  }

  getSiteSettings(origin: string): SitePrivacySettings {
    const normalized = getOriginSafe(origin) || origin;
    const cached = this.siteSettingsMap.get(normalized);
    if (cached) return { ...cached };

    const fromStorage = this.storage.getSiteSettings?.(normalized);
    if (fromStorage) {
      this.siteSettingsMap.set(normalized, fromStorage);
      return { ...fromStorage };
    }

    return {
      origin: normalized,
      shieldsEnabled: true,
      blockAds: true,
      blockTrackers: true,
      blockThirdPartyCookies: true,
    };
  }

  setSiteSettings(settings: SitePrivacySettings): SitePrivacySettings {
    const normalizedOrigin = getOriginSafe(settings.origin) || settings.origin;
    const next: SitePrivacySettings = {
      origin: normalizedOrigin,
      shieldsEnabled: Boolean(settings.shieldsEnabled),
      blockAds: Boolean(settings.blockAds),
      blockTrackers: Boolean(settings.blockTrackers),
      blockThirdPartyCookies: Boolean(settings.blockThirdPartyCookies),
    };
    this.siteSettingsMap.set(normalizedOrigin, next);
    if (this.storage.setSiteSettings) {
      return this.storage.setSiteSettings(next);
    }
    return { ...next };
  }

  getFilterLists(): FilterListInfo[] {
    return this.filterLists.map((l) => ({ ...l }));
  }

  toggleFilterList(id: string, enabled: boolean): FilterListInfo[] {
    const target = this.filterLists.find((l) => l.id === id);
    if (target) {
      target.enabled = Boolean(enabled);
      if (target.enabled) {
        const cachedText = this.storage.getFilterListContent?.(target.id);
        const rules = cachedText
          ? parseFilterListText(cachedText, target.id, this.getCategoryForList(target))
          : getBuiltinRulesForList(target.id);
        this.filterEngine.loadListRules(target.id, rules);
        target.ruleCount = rules.length;
      } else {
        this.filterEngine.removeListRules(target.id);
      }
      this.storage.saveFilterLists?.(this.filterLists);
    }
    return this.getFilterLists();
  }

  addCustomFilter(name: string, url: string): FilterListInfo[] {
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName || !trimmedUrl.startsWith('https://')) {
      throw new Error('Custom filter list requires a name and an https:// URL.');
    }
    // Validate URL syntax
    new URL(trimmedUrl);

    const newList: FilterListInfo = {
      id: `custom-${crypto.randomUUID()}`,
      name: trimmedName,
      description: 'User-added custom filter list',
      url: trimmedUrl,
      enabled: true,
      ruleCount: 0,
      lastUpdated: 0,
      isCustom: true,
    };
    this.filterLists.push(newList);
    this.storage.saveFilterLists?.(this.filterLists);
    return this.getFilterLists();
  }

  async updateFilterLists(): Promise<FilterListInfo[]> {
    for (const list of this.filterLists) {
      if (!list.enabled || !list.url.startsWith('https://')) {
        continue;
      }
      try {
        const { text } = await fetchFilterList(list.url);
        const category = this.getCategoryForList(list);
        const parsed = parseFilterListText(text, list.id, category);
        this.filterEngine.loadListRules(list.id, parsed);
        list.ruleCount = parsed.length;
        list.lastUpdated = Date.now();
        this.storage.saveFilterListContent?.(list.id, text);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[PRIVA Privacy] Failed to update filter list "${list.name}":`, err);
        if (this.stats.youtubeShield) {
          this.stats.youtubeShield.filterErrors.unshift({
            listId: list.id,
            message: msg,
            timestamp: Date.now(),
          });
          if (this.stats.youtubeShield.filterErrors.length > 10) {
            this.stats.youtubeShield.filterErrors.length = 10;
          }
          this.scheduleStatsEmit();
        }
      }
    }
    this.storage.saveFilterLists?.(this.filterLists);
    return this.getFilterLists();
  }

  getAllowlist(): string[] {
    return Array.from(this.allowlistSet.values());
  }

  toggleAllowlist(origin: string): string[] {
    const normalized = getOriginSafe(origin) || origin.trim();
    if (!normalized) return this.getAllowlist();
    if (this.allowlistSet.has(normalized)) {
      this.allowlistSet.delete(normalized);
    } else {
      this.allowlistSet.add(normalized);
    }
    const list = this.getAllowlist();
    this.storage.setAllowlist?.(list);
    return list;
  }

  attachToSession(ses: Session, opts?: { isPrivate?: boolean }): void {
    if (this.attachedSessions.has(ses)) {
      return;
    }
    this.attachedSessions.add(ses);
    this.activeSessions.add(ses);
    if (!opts?.isPrivate && !this.normalSession) {
      this.normalSession = ses;
      void this.clearStaleYouTubeRejectCookie(ses);
    }
    if (opts?.isPrivate || this.settings.privacy.webrtcPolicy === 'disable_non_proxied_udp') {
      (ses as unknown as { setWebRTCIPHandlingPolicy?: (policy: string) => void }).setWebRTCIPHandlingPolicy?.(
        'disable_non_proxied_udp'
      );
    }

    ses.setPermissionRequestHandler((wc, permission, callback, details) => {
      const origin = details?.requestingUrl || wc?.getURL() || '';
      this.permissionManager
        .requestPermission(wc, permission, origin, {
          mediaTypes: (details as { mediaTypes?: string[] } | undefined)?.mediaTypes,
        })
        .then((allowed) => callback(allowed))
        .catch(() => callback(false));
    });

    ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => {
      return this.permissionManager.checkPermission(wc, permission, requestingOrigin, {
        mediaType: (details as { mediaType?: string } | undefined)?.mediaType,
      });
    });

    ses.webRequest.onBeforeRequest((details, callback) => {
      const url = details.url;
      if (
        !url ||
        isInternalUrl(url) ||
        url.startsWith('file://') ||
        url.startsWith('devtools://') ||
        url.startsWith('data:') ||
        url.startsWith('blob:')
      ) {
        callback({});
        return;
      }

      // HTTPS-only mode for non-local HTTP mainFrame requests
      if (
        this.settings.security.httpsOnly &&
        url.startsWith('http://') &&
        details.resourceType === 'mainFrame'
      ) {
        const hostname = getHostnameSafe(url);
        if (hostname && !isLocalHost(hostname)) {
          const upgradedUrl = `https://${url.slice('http://'.length)}`;
          this.stats.httpsUpgrades += 1;
          this.scheduleStatsEmit();
          callback({ redirectURL: upgradedUrl });
          return;
        }
      }

      // HTTPS upgrade for non-local HTTP requests
      if (
        this.settings.security.preferHttps &&
        url.startsWith('http://') &&
        (details.resourceType === 'mainFrame' || details.resourceType === 'subFrame')
      ) {
        const hostname = getHostnameSafe(url);
        if (hostname && !isLocalHost(hostname)) {
          const lastUpgrade = this.recentUpgrades.get(url) ?? 0;
          if (Date.now() - lastUpgrade > 10_000) {
            const upgradedUrl = `https://${url.slice('http://'.length)}`;
            this.recentUpgrades.set(url, Date.now());
            if (this.recentUpgrades.size > 500) {
              this.recentUpgrades.clear();
            }
            this.stats.httpsUpgrades += 1;
            this.scheduleStatsEmit();
            callback({ redirectURL: upgradedUrl });
            return;
          }
        }
      }

      const pageUrl = this.resolvePageUrl(details);
      const siteOrigin = getOriginSafe(pageUrl) || getOriginSafe(url) || 'unknown';
      const siteSettings = siteOrigin !== 'unknown' ? this.getSiteSettings(siteOrigin) : undefined;
      const allowlist = this.getAllowlist();
      const targetHost = getHostnameSafe(url);
      const siteHost = getHostnameSafe(pageUrl);

      // Local Network Access Guard: block public pages from probing localhost / private LAN IPs
      if (
        details.resourceType !== 'mainFrame' &&
        targetHost &&
        siteHost &&
        isLocalHost(targetHost) &&
        !isLocalHost(siteHost) &&
        !allowlist.some((a) => siteOrigin.toLowerCase().includes(a.toLowerCase()))
      ) {
        this.recordBlockedEvent(url, 'tracker', siteOrigin, 'lan-access-guard');
        callback({ cancel: true });
        return;
      }

      // CNAME Cloaking Defense: block subdomains whose CNAME points to a known tracker
      if (targetHost && details.resourceType !== 'mainFrame' && this.settings.privacy.trackerBlocking) {
        const cnameResult = this.checkCnameCloak(targetHost, pageUrl, details.resourceType, siteSettings, allowlist);
        if (cnameResult) {
          this.recordBlockedEvent(url, 'tracker', siteOrigin, 'cname-cloak');
          callback({ cancel: true });
          return;
        }
      }

      const match = this.filterEngine.shouldBlock(
        url,
        pageUrl,
        details.resourceType,
        this.settings,
        siteSettings,
        allowlist
      );

      if (match.blocked && match.category) {
        this.recordBlockedEvent(url, match.category, siteOrigin, match.rule);
        callback({ cancel: true });
        return;
      }

      callback({});
    });

    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      const headers = { ...details.requestHeaders };
      const url = details.url;

      if (isInternalUrl(url) || url.startsWith('file://')) {
        callback({ requestHeaders: headers });
        return;
      }

      const pageUrl = this.resolvePageUrl(details);
      const siteOrigin = getOriginSafe(pageUrl) || getOriginSafe(url);
      const shieldsActive = this.areShieldsActive(siteOrigin);

      if (
        shieldsActive &&
        this.settings.privacy.thirdPartyCookieBlocking &&
        this.isSiteThirdPartyCookieBlocked(siteOrigin) &&
        isThirdPartyRequest(url, pageUrl) &&
        !this.isGoogleAuthCookieException(url, pageUrl)
      ) {
        if (deleteHeaderCaseInsensitive(headers, 'cookie')) {
          this.recordBlockedEvent(url, 'cookie', siteOrigin || 'unknown');
        }
      }

      // Referrer policy enforcement
      const refEntry = getHeaderCaseInsensitive(headers, 'referer');
      if (refEntry) {
        const policy = this.settings.privacy.referrerPolicy;
        if (policy === 'no-referrer') {
          delete headers[refEntry.key];
        } else if (policy === 'same-origin') {
          if (getOriginSafe(refEntry.value) !== getOriginSafe(url)) {
            delete headers[refEntry.key];
          }
        } else if (policy === 'strict-origin-when-cross-origin') {
          const refIsHttps = refEntry.value.startsWith('https://');
          const destIsHttp = url.startsWith('http://');
          if (refIsHttps && destIsHttp) {
            delete headers[refEntry.key];
          } else if (getOriginSafe(refEntry.value) !== getOriginSafe(url)) {
            const refOrigin = getOriginSafe(refEntry.value);
            if (refOrigin) {
              headers[refEntry.key] = `${refOrigin}/`;
            } else {
              delete headers[refEntry.key];
            }
          }
        }
      }

      // Do Not Track
      if (this.settings.privacy.doNotTrack) {
        headers['DNT'] = '1';
      }

      // Practical fingerprinting reduction: strip Client Hint headers
      if (this.settings.privacy.fingerprintingReduction) {
        for (const key of Object.keys(headers)) {
          if (CLIENT_HINT_HEADERS.has(key.toLowerCase())) {
            delete headers[key];
          }
        }
      }

      callback({ requestHeaders: headers });
    });

    ses.webRequest.onHeadersReceived((details, callback) => {
      const responseHeaders = details.responseHeaders ? { ...details.responseHeaders } : undefined;
      if (!responseHeaders) {
        callback({});
        return;
      }

      const url = details.url;
      if (isInternalUrl(url) || url.startsWith('file://')) {
        callback({ responseHeaders });
        return;
      }

      const pageUrl = this.resolvePageUrl(details);
      const siteOrigin = getOriginSafe(pageUrl) || getOriginSafe(url);
      const shieldsActive = this.areShieldsActive(siteOrigin);

      if (
        shieldsActive &&
        this.settings.privacy.thirdPartyCookieBlocking &&
        this.isSiteThirdPartyCookieBlocked(siteOrigin) &&
        isThirdPartyRequest(url, pageUrl) &&
        !this.isGoogleAuthCookieException(url, pageUrl)
      ) {
        if (deleteHeaderCaseInsensitive(responseHeaders, 'set-cookie')) {
          this.recordBlockedEvent(url, 'cookie', siteOrigin || 'unknown');
        }
      }

      callback({ responseHeaders });
    });
  }

  detachSession(ses: Session): void {
    this.activeSessions.delete(ses);
    if (this.normalSession === ses) {
      this.normalSession = null;
    }
  }

  private getNormalOrActiveSession(): Session | null {
    if (this.normalSession) return this.normalSession;
    const first = this.activeSessions.values().next();
    return first.done ? null : first.value;
  }

  private async clearStaleYouTubeRejectCookie(ses: Session): Promise<void> {
    if (!ses.cookies) return;
    try {
      const cookies = await ses.cookies.get({ name: 'SOCS' });
      for (const c of cookies) {
        const dom = (c.domain ?? '').toLowerCase();
        const isGoogleOrYt =
          dom === 'youtube.com' ||
          dom.endsWith('.youtube.com') ||
          dom === 'google.com' ||
          dom.endsWith('.google.com');
        if (isGoogleOrYt && c.value.startsWith('CAES')) {
          const cleanDom = (c.domain ?? '').replace(/^\./, '');
          const url = `${c.secure ? 'https' : 'http'}://${cleanDom}${c.path || '/'}`;
          await ses.cookies.remove(url, c.name).catch(() => {});
        }
      }
      const prefCookies = await ses.cookies.get({ domain: 'youtube.com', name: 'PREF' });
      if (prefCookies.length === 0 && typeof ses.cookies.set === 'function') {
        await ses.cookies
          .set({
            url: 'https://www.youtube.com',
            name: 'PREF',
            value: 'f6=400&hl=en',
            domain: '.youtube.com',
            path: '/',
            secure: true,
            expirationDate: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
          })
          .catch(() => {});
      }
      await ses.cookies.flushStore?.().catch(() => {});
    } catch {
      // Ignore cookie cleanup errors
    }
  }

  async listCookies(filterDomain?: string): Promise<CookieItem[]> {
    const ses = this.getNormalOrActiveSession();
    if (!ses || !ses.cookies) return [];
    try {
      const cookies = await ses.cookies.get({});
      const needle = filterDomain?.trim().toLowerCase();
      return cookies
        .filter((c) => !needle || (c.domain ?? '').toLowerCase().includes(needle))
        .map((c) => ({
          name: c.name,
          value: c.value,
          domain: c.domain ?? '',
          path: c.path ?? '/',
          secure: Boolean(c.secure),
          httpOnly: Boolean(c.httpOnly),
          session: Boolean(c.session),
          expirationDate: c.expirationDate,
          sameSite: c.sameSite,
        }));
    } catch {
      return [];
    }
  }

  async removeCookie(url: string, name: string): Promise<void> {
    const ses = this.getNormalOrActiveSession();
    if (!ses || !ses.cookies || !url || !name) return;
    await ses.cookies.remove(url, name);
  }

  async clearSiteCookies(domain: string): Promise<number> {
    const ses = this.getNormalOrActiveSession();
    const target = domain.trim().toLowerCase().replace(/^\./, '');
    if (!ses || !ses.cookies || !target) return 0;
    try {
      const cookies = await ses.cookies.get({});
      let removed = 0;
      for (const c of cookies) {
        const cDomain = (c.domain ?? '').toLowerCase().replace(/^\./, '');
        if (!cDomain || (cDomain !== target && !cDomain.endsWith(`.${target}`))) {
          continue;
        }
        const protocol = c.secure ? 'https:' : 'http:';
        const url = `${protocol}//${cDomain}${c.path || '/'}`;
        try {
          await ses.cookies.remove(url, c.name);
          removed += 1;
        } catch {
          // Ignore individual cookie removal failures
        }
      }
      return removed;
    } catch {
      return 0;
    }
  }

  applyWebPreferencesToWebContents(wc: WebContents): void {
    if (wc.isDestroyed()) return;
    wc.setWebRTCIPHandlingPolicy(this.settings.privacy.webrtcPolicy);

    if (!this.trackedWebContents.has(wc)) {
      this.trackedWebContents.add(wc);
      wc.once('destroyed', () => {
        this.trackedWebContents.delete(wc);
      });
    }
  }

  /**
   * Enforces strict TLS certificate validation: NEVER bypasses invalid certificates.
   */
  handleCertificateError(
    _wc: WebContents,
    url: string,
    error: string,
    _certificate: Certificate,
    callback: (isTrusted: boolean) => void
  ): void {
    // Strictly reject invalid/untrusted certificates
    callback(false);

    const host = getHostnameSafe(url) || url;
    console.warn(`[PRIVA Security] Blocked untrusted TLS certificate for ${host}: ${error}`);

    const now = Date.now();
    const lastNotified = this.lastCertNotifyByHost.get(host) ?? 0;
    if (now - lastNotified > CERT_NOTIFY_COOLDOWN_MS && this.sendToRenderer) {
      this.lastCertNotifyByHost.set(host, now);
      const notification: AppNotification = {
        id: crypto.randomUUID(),
        type: 'error',
        title: 'Untrusted TLS Certificate Blocked',
        message: `Connection to ${host} was blocked because its security certificate is invalid (${error}).`,
        timestamp: now,
      };
      this.sendToRenderer(IPC_CHANNELS.APP_NOTIFICATION, notification);
    }
  }

  attachCertificateErrorHandler(appInstance: App): void {
    appInstance.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
      event.preventDefault();
      this.handleCertificateError(webContents, url, error, certificate, callback);
    });
  }

  configureDnsOverHttps(appInstance: App): void {
    const provider = this.settings.privacy.dnsProvider;
    try {
      if (provider === 'system') {
        appInstance.configureHostResolver({
          enableBuiltInResolver: false,
          secureDnsMode: 'off',
        });
        return;
      }

      const dohUrl =
        provider === 'custom'
          ? this.settings.privacy.customDohUrl.trim()
          : DNS_PROVIDERS[provider]?.dohUrl ?? '';

      if (!dohUrl || !dohUrl.startsWith('https://')) {
        appInstance.configureHostResolver({
          enableBuiltInResolver: false,
          secureDnsMode: 'off',
        });
        return;
      }

      const servers =
        provider === 'cloudflare'
          ? [dohUrl, 'https://dns.google/dns-query']
          : [dohUrl];

      appInstance.configureHostResolver({
        enableBuiltInResolver: true,
        secureDnsMode: 'automatic',
        secureDnsServers: servers,
      });
    } catch (err) {
      console.warn('[PRIVA Privacy] Failed to configure DNS-over-HTTPS:', err);
    }
  }

  async clearBrowsingData(opts: {
    history: boolean;
    cookies: boolean;
    cache: boolean;
    downloads: boolean;
  }): Promise<void> {
    const tasks: Array<Promise<unknown>> = [];

    for (const ses of this.activeSessions) {
      if (opts.cache) {
        tasks.push(ses.clearCache());
      }
      if (opts.cookies) {
        tasks.push(
          (async () => {
            const nonYtOrigins = new Set<string>();
            if (ses.cookies) {
              try {
                const allCookies = await ses.cookies.get({});
                for (const c of allCookies) {
                  const cleanDom = (c.domain ?? '').replace(/^\./, '').toLowerCase();
                  if (!cleanDom) continue;
                  if (isYouTubeSessionCookie(c)) {
                    continue;
                  }
                  nonYtOrigins.add(`${c.secure ? 'https' : 'http'}://${cleanDom}`);
                  const url = `${c.secure ? 'https' : 'http'}://${cleanDom}${c.path || '/'}`;
                  await ses.cookies.remove(url, c.name).catch(() => {});
                }
                await ses.cookies.flushStore?.().catch(() => {});
              } catch {
                // Ignore cookie enumeration errors
              }
            }

            // Clear localstorage, indexdb, serviceworkers & cachestorage per non-YouTube origin
            // so YouTube session, recommendations & preferences stay intact across Panic Wipe.
            for (const origin of nonYtOrigins) {
              await ses
                .clearStorageData({
                  origin,
                  storages: ['localstorage', 'indexdb', 'serviceworkers', 'cachestorage'],
                })
                .catch(() => {});
            }
          })()
        );
      }
    }

    if (opts.history && this.storage.clearHistory) {
      tasks.push(Promise.resolve(this.storage.clearHistory()));
    }
    if (opts.downloads && this.storage.clearDownloads) {
      tasks.push(Promise.resolve(this.storage.clearDownloads()));
    }

    await Promise.allSettled(tasks);
  }

  private checkCnameCloak(
    hostname: string,
    pageUrl: string,
    resourceType: string,
    siteSettings: SitePrivacySettings | undefined,
    allowlist: string[]
  ): boolean {
    const h = hostname.toLowerCase();
    const now = Date.now();
    const cached = this.cnameCache.get(h);
    if (cached && cached.expiresAt > now) {
      return cached.blocked;
    }
    if (!/^(metrics|analytics|telemetry|track|tracker|pixel|collect|stats|s|beacon)\./i.test(h)) {
      return false;
    }
    if (!this.pendingCnameChecks.has(h) && typeof dns.promises?.resolveCname === 'function') {
      this.pendingCnameChecks.add(h);
      void dns.promises
        .resolveCname(h)
        .then((targets) => {
          const blocked = targets.some((target) =>
            this.filterEngine.shouldBlock(
              `https://${target}/`,
              pageUrl,
              resourceType,
              this.settings,
              siteSettings,
              allowlist
            ).blocked
          );
          if (this.cnameCache.size > 500) this.cnameCache.clear();
          this.cnameCache.set(h, { blocked, expiresAt: Date.now() + 10 * 60 * 1000 });
        })
        .catch(() => {
          this.cnameCache.set(h, { blocked: false, expiresAt: Date.now() + 5 * 60 * 1000 });
        })
        .finally(() => {
          this.pendingCnameChecks.delete(h);
        });
    }
    return false;
  }

  private resolvePageUrl(details: {
    url: string;
    referrer?: string;
    resourceType?: string;
    webContents?: WebContents;
  }): string {
    if (details.resourceType === 'mainFrame') {
      return details.url;
    }
    try {
      const wcUrl = details.webContents && !details.webContents.isDestroyed()
        ? details.webContents.getURL()
        : '';
      if (wcUrl && !isInternalUrl(wcUrl)) return wcUrl;
    } catch {
      // Ignore destroyed/unavailable webContents
    }
    return details.referrer || details.url;
  }

  private areShieldsActive(siteOrigin: string): boolean {
    if (!siteOrigin) return true;
    if (this.allowlistSet.has(siteOrigin)) return false;
    const host = getHostnameSafe(siteOrigin);
    if (host && this.allowlistSet.has(host)) return false;
    const siteSettings = this.siteSettingsMap.get(siteOrigin) ?? this.storage.getSiteSettings?.(siteOrigin);
    return siteSettings ? siteSettings.shieldsEnabled : true;
  }

  private isSiteThirdPartyCookieBlocked(siteOrigin: string): boolean {
    if (!siteOrigin) return true;
    const siteSettings = this.siteSettingsMap.get(siteOrigin) ?? this.storage.getSiteSettings?.(siteOrigin);
    return siteSettings ? siteSettings.blockThirdPartyCookies : true;
  }

  private isGoogleAuthCookieException(requestUrl: string, pageUrl: string): boolean {
    const reqHost = getHostnameSafe(requestUrl);
    const pageHost = getHostnameSafe(pageUrl);
    if (!reqHost || !pageHost) return false;
    const isYouTubePage = pageHost === 'youtube.com' || pageHost.endsWith('.youtube.com');
    const isGoogleAuthHost =
      reqHost === 'accounts.google.com' ||
      reqHost === 'accounts.youtube.com' ||
      reqHost === 'apis.google.com' ||
      reqHost === 'ogs.google.com' ||
      reqHost === 'myaccount.google.com';
    const isGoogleAuthPage =
      pageHost === 'accounts.google.com' || pageHost === 'accounts.youtube.com';
    const isYouTubeReq = reqHost === 'youtube.com' || reqHost.endsWith('.youtube.com');
    return (isYouTubePage && isGoogleAuthHost) || (isGoogleAuthPage && isYouTubeReq);
  }

  recordYouTubePlayerStatus(
    playerStatus: 'idle' | 'healthy' | 'recovering' | 'safe-mode',
    message?: string
  ): void {
    if (!this.stats.youtubeShield) {
      this.stats.youtubeShield = { adsBlocked: 0, playerStatus, filterErrors: [] };
    }
    this.stats.youtubeShield.playerStatus = playerStatus;
    this.stats.youtubeShield.lastCheckedAt = Date.now();
    if (message) {
      this.stats.youtubeShield.lastError = message;
      if (playerStatus === 'recovering' || playerStatus === 'safe-mode') {
        this.stats.youtubeShield.filterErrors.unshift({
          listId: 'priva-youtube',
          message,
          timestamp: Date.now(),
        });
        if (this.stats.youtubeShield.filterErrors.length > 10) {
          this.stats.youtubeShield.filterErrors.length = 10;
        }
      }
    }
    this.scheduleStatsEmit();
  }

  private recordBlockedEvent(
    url: string,
    category: 'ad' | 'tracker' | 'cookie',
    siteOrigin: string,
    rule?: string
  ): void {
    if (category === 'ad') {
      this.stats.adsBlocked += 1;
      this.stats.requestsBlocked += 1;
      const pageHost = getHostnameSafe(siteOrigin);
      if (pageHost === 'youtube.com' || pageHost.endsWith('.youtube.com')) {
        if (this.stats.youtubeShield) {
          this.stats.youtubeShield.adsBlocked += 1;
        }
      }
    } else if (category === 'tracker') {
      this.stats.trackersBlocked += 1;
      this.stats.requestsBlocked += 1;
    } else {
      this.stats.cookiesBlocked += 1;
    }

    const siteKey = siteOrigin || 'unknown';
    if (!this.stats.perSite[siteKey]) {
      this.stats.perSite[siteKey] = { ads: 0, trackers: 0, cookies: 0 };
    }
    if (category === 'ad') this.stats.perSite[siteKey].ads += 1;
    else if (category === 'tracker') this.stats.perSite[siteKey].trackers += 1;
    else this.stats.perSite[siteKey].cookies += 1;

    this.stats.recentBlocked.unshift({
      url,
      domain: getHostnameSafe(url) || url,
      category,
      siteOrigin: siteKey,
      timestamp: Date.now(),
      ...(rule ? { rule } : {}),
    });
    if (this.stats.recentBlocked.length > MAX_RECENT_BLOCKED) {
      this.stats.recentBlocked.length = MAX_RECENT_BLOCKED;
    }

    this.scheduleStatsEmit();
  }

  private scheduleStatsEmit(): void {
    if (!this.sendToRenderer || this.statsEmitTimer) return;
    this.statsEmitTimer = setTimeout(() => {
      this.statsEmitTimer = null;
      this.sendToRenderer?.(IPC_CHANNELS.PRIVACY_STATS_UPDATED, this.getStats());
    }, STATS_EMIT_THROTTLE_MS);
  }
}
