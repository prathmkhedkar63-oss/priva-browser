import { getHostnameSafe, isInternalUrl } from './url';

/**
 * Returns a clean high-resolution favicon URL for external http(s) URLs.
 * Callers should attach an `onError` fallback to initials when offline or blocked.
 */
export function getFaviconUrl(url: string, explicitFavicon?: string, size = 64): string {
  if (explicitFavicon && /^https?:\/\//i.test(explicitFavicon)) {
    return explicitFavicon;
  }
  if (!url || isInternalUrl(url) || url.startsWith('file://')) {
    return '';
  }
  const host = getHostnameSafe(url);
  if (!host || host === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return '';
  }
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${size}`;
}

export function getSiteInitial(titleOrUrl: string): string {
  const host = getHostnameSafe(titleOrUrl).replace(/^www\./i, '');
  const source = (host || titleOrUrl || 'P').trim();
  return (source[0] || 'P').toUpperCase();
}

export function getEngineShortLabel(engineId: string): string {
  switch (engineId) {
    case 'google':
      return 'G';
    case 'duckduckgo':
      return 'D';
    case 'brave':
      return 'B';
    case 'startpage':
      return 'S';
    default:
      return 'C';
  }
}

export function getEngineColor(engineId: string): string {
  switch (engineId) {
    case 'google':
      return '#4285F4';
    case 'duckduckgo':
      return '#DE5833';
    case 'brave':
      return '#FB542B';
    case 'startpage':
      return '#6573FF';
    default:
      return '#7C3AED';
  }
}
