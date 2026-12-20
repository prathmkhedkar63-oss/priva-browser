import { getHostnameSafe, getOriginSafe, isInternalUrl } from './url';

/**
 * Uses only a page's own favicon or an already-local image; never sends UI-only
 * favicon lookups to an external aggregation service.
 */
export function getFaviconUrl(url: string, explicitFavicon?: string): string {
  if (!url || isInternalUrl(url) || url.startsWith('file://')) {
    return '';
  }
  const host = getHostnameSafe(url);
  if (!host || host === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return '';
  }
  if (!explicitFavicon) return '';
  if (/^(?:data:image\/|blob:)/i.test(explicitFavicon)) return explicitFavicon;
  if (!/^https?:\/\//i.test(explicitFavicon)) return '';
  return getOriginSafe(explicitFavicon) === getOriginSafe(url) ? explicitFavicon : '';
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
