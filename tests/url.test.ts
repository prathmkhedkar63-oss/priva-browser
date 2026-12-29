import { describe, expect, it } from 'vitest';
import {
  getHostnameSafe,
  getOriginSafe,
  isInternalUrl,
  isLocalHost,
  normalizeInternalUrl,
  resolveNavigationInput,
  stripTrackingParams,
} from '../src/shared/url';

describe('URL utilities & navigation input resolution', () => {
  describe('isInternalUrl & normalizeInternalUrl', () => {
    it('identifies priva:// URLs as internal', () => {
      expect(isInternalUrl('priva://newtab')).toBe(true);
      expect(isInternalUrl('priva://player?url=https://example.com')).toBe(true);
      expect(isInternalUrl('https://example.com')).toBe(false);
      expect(isInternalUrl('file:///C:/video.mp4')).toBe(false);
    });

    it('normalizes known internal pages and strips query strings', () => {
      expect(normalizeInternalUrl('PRIVA://SETTINGS?section=privacy')).toBe('priva://settings');
      expect(normalizeInternalUrl('priva://player?src=abc')).toBe('priva://player');
      expect(normalizeInternalUrl('priva://privacy')).toBe('priva://privacy');
    });

    it('falls back to priva://newtab for unknown internal URLs', () => {
      expect(normalizeInternalUrl('priva://unknown-page')).toBe('priva://newtab');
    });
  });

  describe('isLocalHost', () => {
    it('recognizes loopback and private network hostnames', () => {
      expect(isLocalHost('localhost')).toBe(true);
      expect(isLocalHost('LOCALHOST')).toBe(true);
      expect(isLocalHost('127.0.0.1')).toBe(true);
      expect(isLocalHost('::1')).toBe(true);
      expect(isLocalHost('192.168.1.50')).toBe(true);
      expect(isLocalHost('10.0.0.5')).toBe(true);
      expect(isLocalHost('nas.local')).toBe(true);
    });

    it('returns false for public domains', () => {
      expect(isLocalHost('example.com')).toBe(false);
      expect(isLocalHost('duckduckgo.com')).toBe(false);
    });
  });

  describe('getOriginSafe & getHostnameSafe', () => {
    it('extracts origins safely and maps internal URLs', () => {
      expect(getOriginSafe('priva://bookmarks')).toBe('priva://internal');
      expect(getOriginSafe('https://sub.example.com:8443/path?a=1')).toBe(
        'https://sub.example.com:8443'
      );
      expect(getOriginSafe('not-a-valid-url')).toBe('');
    });

    it('extracts hostnames safely', () => {
      expect(getHostnameSafe('https://docs.priva.local/guide')).toBe('docs.priva.local');
      expect(getHostnameSafe('invalid')).toBe('');
    });
  });

  describe('resolveNavigationInput', () => {
    it('returns priva://newtab for empty input', () => {
      expect(resolveNavigationInput('   ')).toEqual({
        kind: 'internal',
        url: 'priva://newtab',
      });
    });

    it('preserves priva:// and file:// URLs', () => {
      expect(resolveNavigationInput('priva://history')).toEqual({
        kind: 'internal',
        url: 'priva://history',
      });
      expect(resolveNavigationInput('file:///Users/test/video.mp4')).toEqual({
        kind: 'url',
        url: 'file:///Users/test/video.mp4',
      });
    });

    it('upgrades http:// to https:// when preferHttps is true for non-local hosts', () => {
      const upgraded = resolveNavigationInput('http://example.com/test', 'duckduckgo', undefined, true);
      expect(upgraded).toEqual({
        kind: 'url',
        url: 'https://example.com/test',
      });

      const keptHttp = resolveNavigationInput('http://example.com/test', 'duckduckgo', undefined, false);
      expect(keptHttp).toEqual({
        kind: 'url',
        url: 'http://example.com/test',
      });
    });

    it('does not upgrade localhost or LAN IPs to https://', () => {
      expect(resolveNavigationInput('http://localhost:3000/api', 'duckduckgo', undefined, true)).toEqual({
        kind: 'url',
        url: 'http://localhost:3000/api',
      });
      expect(resolveNavigationInput('localhost:5173', 'duckduckgo', undefined, true)).toEqual({
        kind: 'url',
        url: 'http://localhost:5173',
      });
      expect(resolveNavigationInput('127.0.0.1:8080', 'duckduckgo', undefined, true)).toEqual({
        kind: 'url',
        url: 'http://127.0.0.1:8080',
      });
    });

    it('adds https:// or http:// to bare domain inputs', () => {
      expect(resolveNavigationInput('eff.org/issues', 'duckduckgo', undefined, true)).toEqual({
        kind: 'url',
        url: 'https://eff.org/issues',
      });
      expect(resolveNavigationInput('eff.org', 'duckduckgo', undefined, false)).toEqual({
        kind: 'url',
        url: 'http://eff.org',
      });
    });

    it('constructs search engine URLs for queries', () => {
      expect(resolveNavigationInput('privacy browser', 'duckduckgo')).toEqual({
        kind: 'search',
        url: 'https://duckduckgo.com/?q=privacy%20browser',
        query: 'privacy browser',
      });

      expect(resolveNavigationInput('open source', 'brave')).toEqual({
        kind: 'search',
        url: 'https://search.brave.com/search?q=open%20source',
        query: 'open source',
      });

      expect(
        resolveNavigationInput('custom test', 'custom', 'https://search.example.org/?term={query}')
      ).toEqual({
        kind: 'search',
        url: 'https://search.example.org/?term=custom%20test',
        query: 'custom test',
      });
    });
  });

  describe('stripTrackingParams & local host detection', () => {
    it('removes tracking params but keeps real ones', () => {
      expect(stripTrackingParams('https://a.com/p?id=7&utm_source=x&fbclid=abc')).toBe('https://a.com/p?id=7');
      expect(stripTrackingParams('https://a.com/p?q=1')).toBe('https://a.com/p?q=1');
      expect(stripTrackingParams('priva://settings?utm_x=1')).toBe('priva://settings?utm_x=1');
    });

    it('unwraps bounce redirectors and strips tracking params', () => {
      expect(
        stripTrackingParams('https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2Fpost%3Futm_source%3Dfb%26id%3D9')
      ).toBe('https://example.com/post?id=9');
      expect(
        stripTrackingParams('https://www.google.com/url?q=https%3A%2F%2Fnews.ycombinator.com%2Fitem%3Fid%3D1')
      ).toBe('https://news.ycombinator.com/item?id=1');
    });

    it('does not treat domains starting with 10. or 192.168. as local', () => {
      expect(resolveNavigationInput('10.com').url).toBe('https://10.com');
      expect(resolveNavigationInput('10.0.0.5:8080').url).toBe('http://10.0.0.5:8080');
      expect(isLocalHost('172.20.1.1')).toBe(true);
      expect(isLocalHost('172.40.1.1')).toBe(false);
      expect(isLocalHost('10.example.com')).toBe(false);
    });
  });
});
