import https from 'node:https';
import type { PrivaSettings, SitePrivacySettings } from '../../shared/types';
import { getHostnameSafe, getOriginSafe, isInternalUrl, isLocalHost } from '../../shared/url';
import type { ParsedFilterRule, ResourceTypeFilter, RuleCategory } from './FilterLists';

export interface FilterMatchResult {
  blocked: boolean;
  category?: RuleCategory;
  rule?: string;
}

const MAX_FILTER_LIST_BYTES = 15 * 1024 * 1024; // 15 MB
const FILTER_FETCH_TIMEOUT_MS = 10_000; // 10 seconds
const MAX_REDIRECTS = 3;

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

/**
 * Extracts an approximate registrable domain (eTLD+1) for first-party vs third-party checks.
 */
export function getBaseDomain(hostname: string): string {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  if (!h) return '';
  // IPv4 or IPv6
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

export function isThirdPartyRequest(requestUrl: string, pageUrl: string): boolean {
  if (!pageUrl || isInternalUrl(pageUrl)) return false;
  const reqHost = getHostnameSafe(requestUrl);
  const pageHost = getHostnameSafe(pageUrl);
  if (!reqHost || !pageHost) return false;
  return getBaseDomain(reqHost) !== getBaseDomain(pageHost);
}

function normalizeElectronResourceType(resourceType: string): ResourceTypeFilter {
  switch (resourceType) {
    case 'script':
      return 'script';
    case 'image':
      return 'image';
    case 'stylesheet':
      return 'stylesheet';
    case 'xhr':
    case 'fetch':
      return 'xhr';
    case 'subFrame':
    case 'subframe':
    case 'subdocument':
      return 'subdocument';
    case 'font':
      return 'font';
    case 'media':
      return 'media';
    case 'ping':
      return 'ping';
    default:
      return 'other';
  }
}

interface RuleBucket {
  domainMap: Map<string, ParsedFilterRule[]>;
  tokenMap: Map<string, ParsedFilterRule[]>;
  fallbackPatterns: ParsedFilterRule[];
}

function createEmptyBucket(): RuleBucket {
  return {
    domainMap: new Map(),
    tokenMap: new Map(),
    fallbackPatterns: [],
  };
}

function matchesDomainList(hostname: string, domains: string[]): boolean {
  const h = hostname.toLowerCase();
  for (const d of domains) {
    if (h === d || h.endsWith(`.${d}`)) return true;
  }
  return false;
}

function matchesRuleModifiers(
  rule: ParsedFilterRule,
  isThirdParty: boolean,
  resType: ResourceTypeFilter,
  pageHost: string
): boolean {
  if (rule.thirdParty !== undefined && rule.thirdParty !== isThirdParty) {
    return false;
  }
  if (rule.resourceTypes && !rule.resourceTypes.has(resType)) {
    return false;
  }
  if (rule.negatedResourceTypes && rule.negatedResourceTypes.has(resType)) {
    return false;
  }
  if (rule.includeDomains && (!pageHost || !matchesDomainList(pageHost, rule.includeDomains))) {
    return false;
  }
  if (rule.excludeDomains && pageHost && matchesDomainList(pageHost, rule.excludeDomains)) {
    return false;
  }
  return true;
}

function matchesRuleTarget(
  rule: ParsedFilterRule,
  url: string,
  urlPathAndQuery: string
): boolean {
  if (rule.domain) {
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

/**
 * Domain- and token-indexed network request filter engine.
 */
export class FilterEngine {
  private rulesByList = new Map<string, ParsedFilterRule[]>();
  private blockBucket = createEmptyBucket();
  private exceptionBucket = createEmptyBucket();

  loadListRules(listId: string, rules: ParsedFilterRule[]): void {
    this.rulesByList.set(listId, rules);
    this.rebuildIndex();
  }

  removeListRules(listId: string): void {
    if (this.rulesByList.delete(listId)) {
      this.rebuildIndex();
    }
  }

  getRuleCount(listId?: string): number {
    if (listId) {
      return this.rulesByList.get(listId)?.length ?? 0;
    }
    let total = 0;
    for (const rules of this.rulesByList.values()) {
      total += rules.length;
    }
    return total;
  }

  private rebuildIndex(): void {
    const blockBucket = createEmptyBucket();
    const exceptionBucket = createEmptyBucket();

    for (const rules of this.rulesByList.values()) {
      for (const rule of rules) {
        const bucket = rule.isException ? exceptionBucket : blockBucket;
        if (rule.domain) {
          const existing = bucket.domainMap.get(rule.domain);
          if (existing) {
            existing.push(rule);
          } else {
            bucket.domainMap.set(rule.domain, [rule]);
          }
        } else if (rule.token) {
          const existing = bucket.tokenMap.get(rule.token);
          if (existing) {
            existing.push(rule);
          } else {
            bucket.tokenMap.set(rule.token, [rule]);
          }
        } else {
          bucket.fallbackPatterns.push(rule);
        }
      }
    }

    this.blockBucket = blockBucket;
    this.exceptionBucket = exceptionBucket;
  }

  private findMatchInBucket(
    bucket: RuleBucket,
    url: string,
    reqHost: string,
    urlPathAndQuery: string,
    pageHost: string,
    isThirdParty: boolean,
    resType: ResourceTypeFilter,
    allowAds: boolean,
    allowTrackers: boolean
  ): ParsedFilterRule | null {
    // 1. Domain-anchored lookup (walk subdomains from specific to parent)
    if (reqHost) {
      let current = reqHost;
      while (current) {
        const candidates = bucket.domainMap.get(current);
        if (candidates) {
          for (const rule of candidates) {
            if (rule.category === 'ad' && !allowAds) continue;
            if (rule.category === 'tracker' && !allowTrackers) continue;
            if (
              matchesRuleModifiers(rule, isThirdParty, resType, pageHost) &&
              matchesRuleTarget(rule, url, urlPathAndQuery)
            ) {
              return rule;
            }
          }
        }
        const dotIdx = current.indexOf('.');
        if (dotIdx === -1) break;
        current = current.slice(dotIdx + 1);
      }
    }

    // 2. Token-indexed pattern lookup
    if (bucket.tokenMap.size > 0) {
      const lowerUrl = url.toLowerCase();
      const tokens = lowerUrl.match(/[a-z0-9]{3,}/g);
      if (tokens) {
        const checked = new Set<string>();
        for (const tok of tokens) {
          if (checked.has(tok)) continue;
          checked.add(tok);
          const candidates = bucket.tokenMap.get(tok);
          if (!candidates) continue;
          for (const rule of candidates) {
            if (rule.category === 'ad' && !allowAds) continue;
            if (rule.category === 'tracker' && !allowTrackers) continue;
            if (
              matchesRuleModifiers(rule, isThirdParty, resType, pageHost) &&
              matchesRuleTarget(rule, url, urlPathAndQuery)
            ) {
              return rule;
            }
          }
        }
      }
    }

    // 3. Fallback patterns without 3-char tokens
    for (const rule of bucket.fallbackPatterns) {
      if (rule.category === 'ad' && !allowAds) continue;
      if (rule.category === 'tracker' && !allowTrackers) continue;
      if (
        matchesRuleModifiers(rule, isThirdParty, resType, pageHost) &&
        matchesRuleTarget(rule, url, urlPathAndQuery)
      ) {
        return rule;
      }
    }

    return null;
  }

  shouldBlock(
    url: string,
    pageUrl: string,
    resourceType: string,
    settings: PrivaSettings,
    siteSettings?: SitePrivacySettings,
    allowlist?: string[]
  ): FilterMatchResult {
    if (
      !url ||
      isInternalUrl(url) ||
      url.startsWith('file://') ||
      url.startsWith('data:') ||
      url.startsWith('blob:') ||
      url.startsWith('devtools://')
    ) {
      return { blocked: false };
    }

    if (siteSettings && !siteSettings.shieldsEnabled) {
      return { blocked: false };
    }

    const pageOrigin = pageUrl ? getOriginSafe(pageUrl) : '';
    const pageHost = pageUrl ? getHostnameSafe(pageUrl).toLowerCase() : '';
    if (allowlist && allowlist.length > 0) {
      if ((pageOrigin && allowlist.includes(pageOrigin)) || (pageHost && allowlist.includes(pageHost))) {
        return { blocked: false };
      }
    }

    const blockAds = settings.privacy.adBlocking && (siteSettings ? siteSettings.blockAds : true);
    const blockTrackers =
      settings.privacy.trackerBlocking && (siteSettings ? siteSettings.blockTrackers : true);

    if (!blockAds && !blockTrackers) {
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
    const isThirdParty = isThirdPartyRequest(url, pageUrl);
    const resType = normalizeElectronResourceType(resourceType);

    const matchedBlock = this.findMatchInBucket(
      this.blockBucket,
      url,
      reqHost,
      urlPathAndQuery,
      pageHost,
      isThirdParty,
      resType,
      blockAds,
      blockTrackers
    );

    if (!matchedBlock) {
      return { blocked: false };
    }

    // Check exception rules (@@) before blocking
    const matchedException = this.findMatchInBucket(
      this.exceptionBucket,
      url,
      reqHost,
      urlPathAndQuery,
      pageHost,
      isThirdParty,
      resType,
      true,
      true
    );

    if (matchedException) {
      return { blocked: false };
    }

    return {
      blocked: true,
      category: matchedBlock.category,
      rule: matchedBlock.raw,
    };
  }
}

function validateSafeHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid filter list URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS filter list URLs are permitted.');
  }
  if (isLocalHost(parsed.hostname) || /^127\.|^10\.|^192\.168\.|^169\.254\./.test(parsed.hostname)) {
    throw new Error('Local or private network filter list URLs are not permitted.');
  }
  return parsed;
}

/**
 * Safely fetches a remote filter list over HTTPS with a 10s timeout and 15MB size cap.
 */
export function fetchFilterList(
  url: string,
  redirectsRemaining = MAX_REDIRECTS
): Promise<{ text: string; bytes: number }> {
  return new Promise((resolve, reject) => {
    let parsed: URL;
    try {
      parsed = validateSafeHttpsUrl(url);
    } catch (err) {
      reject(err);
      return;
    }

    let settled = false;
    const fail = (err: Error) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };

    const req = https.get(
      parsed,
      {
        timeout: FILTER_FETCH_TIMEOUT_MS,
        headers: {
          'User-Agent': 'PRIVA-Browser/1.0',
          Accept: 'text/plain, */*',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;

        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsRemaining <= 0) {
            fail(new Error('Too many redirects while fetching filter list.'));
            return;
          }
          let nextUrl: string;
          try {
            nextUrl = new URL(res.headers.location, parsed).toString();
          } catch {
            fail(new Error('Invalid redirect URL for filter list.'));
            return;
          }
          fetchFilterList(nextUrl, redirectsRemaining - 1).then(resolve, reject);
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          fail(new Error(`Filter list request failed with HTTP ${status}.`));
          return;
        }

        const contentLengthHeader = res.headers['content-length'];
        if (contentLengthHeader) {
          const declaredSize = Number(contentLengthHeader);
          if (Number.isFinite(declaredSize) && declaredSize > MAX_FILTER_LIST_BYTES) {
            res.destroy();
            fail(new Error('Filter list exceeds 15MB size limit.'));
            return;
          }
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_FILTER_LIST_BYTES) {
            res.destroy();
            fail(new Error('Filter list exceeded 15MB download cap.'));
            return;
          }
          chunks.push(chunk);
        });

        res.on('end', () => {
          if (!settled) {
            settled = true;
            resolve({
              text: Buffer.concat(chunks).toString('utf8'),
              bytes: totalBytes,
            });
          }
        });

        res.on('error', (err) => fail(err));
      }
    );

    req.on('timeout', () => {
      req.destroy();
      fail(new Error('Filter list download timed out after 10 seconds.'));
    });

    req.on('error', (err) => fail(err));
  });
}
