import { SEARCH_ENGINES } from './defaults';
import type { InternalPage, SearchEngineId } from './types';

export const INTERNAL_PAGES: InternalPage[] = [
  'priva://newtab',
  'priva://privacy',
  'priva://settings',
  'priva://history',
  'priva://bookmarks',
  'priva://downloads',
  'priva://player',
  'priva://performance',
];

export function isInternalUrl(url: string): boolean {
  return url.startsWith('priva://');
}

export function normalizeInternalUrl(url: string): InternalPage {
  const base = url.split('?')[0].toLowerCase();
  if (INTERNAL_PAGES.includes(base as InternalPage)) {
    return base as InternalPage;
  }
  return 'priva://newtab';
}

const DOMAIN_LIKE_REGEX = /^(localhost(:\d+)?|(\d{1,3}\.){3}\d{1,3}(:\d+)?|([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,})(:\d+)?(\/.*)?$/;
const SCHEME_REGEX = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;

export interface ParsedInput {
  kind: 'url' | 'search' | 'internal';
  url: string;
  query?: string;
}

export function resolveNavigationInput(
  rawInput: string,
  searchEngine: SearchEngineId = 'duckduckgo',
  customSearchUrl?: string,
  preferHttps = true
): ParsedInput {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: 'internal', url: 'priva://newtab' };
  }

  if (trimmed.startsWith('priva://')) {
    return { kind: 'internal', url: trimmed };
  }

  if (trimmed.startsWith('file://')) {
    return { kind: 'url', url: trimmed };
  }

  // Explicitly entered scheme
  if (SCHEME_REGEX.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' && preferHttps && !isLocalHost(parsed.hostname)) {
        parsed.protocol = 'https:';
      }
      return { kind: 'url', url: parsed.toString() };
    } catch {
      // Fall through to search
    }
  }

  // Looks like a domain/IP/localhost without spaces
  if (!trimmed.includes(' ') && DOMAIN_LIKE_REGEX.test(trimmed)) {
    const host = trimmed.split(/[/?#:]/)[0];
    const isLocal = isLocalHost(host);
    const scheme = isLocal ? 'http://' : preferHttps ? 'https://' : 'http://';
    return { kind: 'url', url: `${scheme}${trimmed}` };
  }

  // Otherwise treat as search query
  const template =
    searchEngine === 'custom' && customSearchUrl
      ? customSearchUrl
      : (SEARCH_ENGINES[searchEngine] ?? SEARCH_ENGINES.duckduckgo).searchUrl;
  const searchUrl = template.includes('{query}')
    ? template.replace('{query}', encodeURIComponent(trimmed))
    : `${template}${encodeURIComponent(trimmed)}`;

  return { kind: 'search', url: searchUrl, query: trimmed };
}

export function isLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  }
  return h === 'localhost' || h === '::1' || h === '[::1]' || h.endsWith('.local') || h.endsWith('.localhost');
}

export function getOriginSafe(url: string): string {
  try {
    if (isInternalUrl(url)) return 'priva://internal';
    const u = new URL(url);
    return u.origin;
  } catch {
    return '';
  }
}

export function getHostnameSafe(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname;
  } catch {
    return '';
  }
}

const TRACKING_PARAM_EXACT = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'twclid', 'ttclid',
  'yclid', 'igshid', 'mc_eid', 'mc_cid', '_hsenc', '_hsmi', 'mkt_tok', 'vero_id', 'oly_enc_id',
  'oly_anon_id', 'spm', 'si', '_ga', '_gl', 'rb_clickid', 's_cid', 'ref_src', 'ref_url',
]);

/**
 * Removes well-known click-tracking query params (utm_*, fbclid, gclid, ...).
 * Returns the input untouched when nothing changes or the URL is not http(s).
 */
export function stripTrackingParams(url: string): string {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return url;
    if (!u.search) return url;
    let changed = false;
    for (const key of [...u.searchParams.keys()]) {
      const k = key.toLowerCase();
      if (k.startsWith('utm_') || k.startsWith('pk_') || TRACKING_PARAM_EXACT.has(k)) {
        u.searchParams.delete(key);
        changed = true;
      }
    }
    return changed ? u.toString() : url;
  } catch {
    return url;
  }
}

/** Opera-style display: "https://www.example.com/a?b" -> "example.com"; non-http input is returned unchanged. */
export function displayHost(value: string): string {
  if (!/^https?:\/\//i.test(value)) return value;
  try {
    return new URL(value).hostname.replace(/^www\./, '');
  } catch {
    return value;
  }
}
