import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: vi.fn(() => false),
    isPluginAvailable: vi.fn(() => false),
    getPlatform: vi.fn(() => 'web'),
  },
  registerPlugin: vi.fn(() => ({})),
}));

vi.mock('@capacitor/browser', () => ({
  Browser: {
    open: vi.fn().mockResolvedValue(undefined),
  },
}));

import { installMobilePrivaBridge } from '../src/mobile/mobilePrivaBridge';
import type { PrivaSettings, TabInfo } from '../src/shared/types';

function createMapStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Mobile PrivaBridge (installMobilePrivaBridge)', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMapStorage();
  });

  it('manages tab lifecycle, navigation stack, pinning, muting, and restoreClosed', async () => {
    const api = installMobilePrivaBridge(storage);
    const updates: TabInfo[][] = [];
    const unsubscribe = api.tabs.onStateChanged((tabs) => updates.push(tabs));

    const initial = await api.tabs.list();
    expect(initial).toHaveLength(1);
    expect(initial[0].url).toBe('priva://newtab');

    const t2 = await api.tabs.create({ url: 'https://example.com' });
    expect(t2.url).toBe('https://example.com/');
    expect((await api.tabs.list()).length).toBe(2);

    await api.tabs.navigate(t2.id, 'https://eff.org');
    const afterNav = await api.tabs.list();
    const updatedT2 = afterNav.find((t) => t.id === t2.id);
    expect(updatedT2?.url).toBe('https://eff.org/');
    expect(updatedT2?.canGoBack).toBe(true);

    await api.tabs.back(t2.id);
    expect((await api.tabs.list()).find((t) => t.id === t2.id)?.url).toBe('https://example.com/');

    await api.tabs.forward(t2.id);
    expect((await api.tabs.list()).find((t) => t.id === t2.id)?.url).toBe('https://eff.org/');

    await api.tabs.pin(t2.id);
    expect((await api.tabs.list())[0].id).toBe(t2.id);
    expect((await api.tabs.list())[0].isPinned).toBe(true);

    await api.tabs.mute(t2.id);
    expect((await api.tabs.list())[0].isMuted).toBe(true);

    const dup = await api.tabs.duplicate(t2.id);
    expect(dup).not.toBeNull();
    expect(dup?.url).toBe('https://eff.org/');

    await api.tabs.close(t2.id);
    const restored = await api.tabs.restoreClosed();
    expect(restored?.url).toBe('https://eff.org/');
    expect(updates.length).toBeGreaterThan(0);

    unsubscribe();
  });

  it('creates an active new-tab page when the final tab is closed', async () => {
    const api = installMobilePrivaBridge(storage);
    const [initialTab] = await api.tabs.list();

    await api.tabs.close(initialTab.id);

    const tabs = await api.tabs.list();
    expect(tabs).toHaveLength(1);
    expect(tabs[0].url).toBe('priva://newtab');
    expect(tabs[0].active).toBe(true);
  });

  it('coalesces tab snapshots emitted in the same event-loop turn', async () => {
    const api = installMobilePrivaBridge(storage);
    const snapshots: TabInfo[][] = [];
    api.tabs.onStateChanged((tabs) => snapshots.push(tabs));

    await Promise.all([
      api.tabs.create({ url: 'https://one.example' }),
      api.tabs.create({ url: 'https://two.example' }),
    ]);

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]).toHaveLength(3);
  });

  it('isolates private tab history and does not persist private tabs or closed private tabs', async () => {
    const api = installMobilePrivaBridge(storage);

    const normalTab = await api.tabs.create({ url: 'https://public.example.com' });
    const privateTab = await api.tabs.create({
      url: 'https://secret.example.com',
      isPrivate: true,
    });

    expect(normalTab.isPrivate).toBe(false);
    expect(privateTab.isPrivate).toBe(true);

    const history = await api.history.list();
    expect(history.some((h) => h.url.includes('public.example.com'))).toBe(true);
    expect(history.some((h) => h.url.includes('secret.example.com'))).toBe(false);

    // Closing private tab should not add it to restoreClosed
    await api.tabs.close(privateTab.id);
    const restored = await api.tabs.restoreClosed();
    expect(restored).toBeNull();

    // Re-hydrating from storage should not restore the private tab
    const api2 = installMobilePrivaBridge(storage);
    const persistedTabs = await api2.tabs.list();
    expect(persistedTabs.some((t) => t.isPrivate)).toBe(false);
  });

  it('persists bookmarks across bridge re-initialization', async () => {
    const api = installMobilePrivaBridge(storage);

    const bm = await api.bookmarks.add({
      title: 'DuckDuckGo',
      url: 'https://duckduckgo.com',
      folder: 'Search',
    });
    expect((await api.bookmarks.list())).toHaveLength(1);

    await api.bookmarks.update(bm.id, { title: 'DDG' });

    // Re-install bridge against same Map storage
    const api2 = installMobilePrivaBridge(storage);
    const reloaded = await api2.bookmarks.list();
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].title).toBe('DDG');

    await api2.bookmarks.delete(bm.id);
    expect(await api2.bookmarks.list()).toHaveLength(0);
  });

  it('updates settings, notifies settings.onUpdated listeners, and resets defaults', async () => {
    const api = installMobilePrivaBridge(storage);
    const received: PrivaSettings[] = [];
    const unsubscribe = api.settings.onUpdated((s) => received.push(s));

    const updated = await api.settings.update({
      privacy: { dnsProvider: 'mullvad' },
      player: { defaultSpeed: 1.5 },
    });

    expect(updated.privacy.dnsProvider).toBe('mullvad');
    expect(updated.player.defaultSpeed).toBe(1.5);
    expect(received).toHaveLength(1);
    expect(received[0].privacy.dnsProvider).toBe('mullvad');

    const reset = await api.settings.reset();
    expect(reset.privacy.dnsProvider).toBe('cloudflare');
    expect(received).toHaveLength(2);

    unsubscribe();
  });

  it('loads built-in FilterLists rules, blocks ad URLs, and respects per-site shields & allowlist', async () => {
    const api = installMobilePrivaBridge(storage);

    const lists = await api.privacy.getFilterLists();
    expect(lists.length).toBeGreaterThanOrEqual(3);
    const easylist = lists.find((l) => l.id === 'easylist');
    expect(easylist?.ruleCount).toBeGreaterThan(0);

    // Navigating to a known ad domain should be blocked & increment adsBlocked
    const tab = (await api.tabs.list())[0];
    await api.tabs.navigate(tab.id, 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js');
    const statsAfterBlock = await api.privacy.getStats();
    expect(statsAfterBlock.adsBlocked).toBeGreaterThanOrEqual(1);
    expect(statsAfterBlock.recentBlocked[0]?.rule).toBe('||googlesyndication.com^');

    // Disable shields for https://pagead2.googlesyndication.com
    await api.privacy.setSiteSettings({
      origin: 'https://pagead2.googlesyndication.com',
      shieldsEnabled: false,
      blockAds: true,
      blockTrackers: true,
      blockThirdPartyCookies: true,
    });
    const beforeCount = (await api.privacy.getStats()).adsBlocked;
    await api.tabs.navigate(tab.id, 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js');
    expect((await api.privacy.getStats()).adsBlocked).toBe(beforeCount);

    // Toggle allowlist
    const allowlist = await api.privacy.toggleAllowlist('https://doubleclick.net');
    expect(allowlist).toContain('https://doubleclick.net');
    await api.tabs.navigate(tab.id, 'https://doubleclick.net/ad.js');
    expect((await api.privacy.getStats()).adsBlocked).toBe(beforeCount);
  });
});
