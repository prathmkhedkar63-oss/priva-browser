import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  DNS_PROVIDERS,
  SEARCH_ENGINES,
} from '../src/shared/defaults';
import { deepMergeSettings } from '../src/main/browser/SettingsService';

describe('Settings, Search Engines, & DNS Providers', () => {
  it('defines complete DEFAULT_SETTINGS structure with privacy-first defaults', () => {
    expect(DEFAULT_SETTINGS.general.homepage).toBe('priva://newtab');
    expect(DEFAULT_SETTINGS.general.searchEngine).toBe('google');
    expect(DEFAULT_SETTINGS.privacy.adBlocking).toBe(true);
    expect(DEFAULT_SETTINGS.privacy.trackerBlocking).toBe(true);
    expect(DEFAULT_SETTINGS.privacy.thirdPartyCookieBlocking).toBe(true);
    expect(DEFAULT_SETTINGS.privacy.webrtcPolicy).toBe('disable_non_proxied_udp');
    expect(DEFAULT_SETTINGS.security.preferHttps).toBe(true);
    expect(DEFAULT_SETTINGS.appearance.theme).toBe('light');
    expect(DEFAULT_SETTINGS.appearance.accentColor).toBe('#E65562');
    expect(DEFAULT_SETTINGS.player).toEqual({
      defaultSpeed: 1,
      autoplay: false,
      subtitlesEnabled: true,
    });
  });

  it('has valid SEARCH_ENGINES with {query} placeholders', () => {
    for (const [key, config] of Object.entries(SEARCH_ENGINES)) {
      expect(config.id).toBe(key);
      expect(config.name.length).toBeGreaterThan(0);
      expect(config.searchUrl).toContain('{query}');
      expect(config.searchUrl.startsWith('https://')).toBe(true);
    }
  });

  it('has valid DNS_PROVIDERS with DoH URLs for non-system/non-custom providers', () => {
    for (const [key, provider] of Object.entries(DNS_PROVIDERS)) {
      expect(provider.id).toBe(key);
      expect(provider.name.length).toBeGreaterThan(0);
      if (key !== 'system' && key !== 'custom') {
        expect(provider.dohUrl.startsWith('https://')).toBe(true);
      }
    }
  });

  it('deep-merges partial settings updates without clobbering sibling keys or types', () => {
    const base = structuredClone(DEFAULT_SETTINGS) as unknown as Record<string, unknown>;
    const merged = deepMergeSettings(base, {
      privacy: {
        dnsProvider: 'quad9',
        adBlocking: 'invalid-type', // type mismatch should be ignored
      },
      player: {
        defaultSpeed: 1.75,
      },
      unknownSection: { foo: 'bar' }, // unknown top-level keys should be ignored
    }) as unknown as typeof DEFAULT_SETTINGS;

    expect(merged.privacy.dnsProvider).toBe('quad9');
    expect(merged.privacy.adBlocking).toBe(true);
    expect(merged.privacy.trackerBlocking).toBe(true);
    expect(merged.player.defaultSpeed).toBe(1.75);
    expect(merged.player.subtitlesEnabled).toBe(true);
    expect((merged as unknown as Record<string, unknown>).unknownSection).toBeUndefined();
  });
});
