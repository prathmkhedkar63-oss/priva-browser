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
    const isLocal =
      trimmed.startsWith('localhost') ||
      trimmed.startsWith('127.') ||
      trimmed.startsWith('192.168.') ||
      trimmed.startsWith('10.') ||
      /^(\d{1,3}\.){3}\d{1,3}/.test(trimmed);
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
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.startsWith('192.168.') ||
    h.startsWith('10.') ||
    h.endsWith('.local')
  );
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
