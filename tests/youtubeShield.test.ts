import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/defaults';
import { FilterEngine } from '../src/main/privacy/FilterEngine';
import { getBuiltinRulesForList } from '../src/main/privacy/FilterLists';
import { PermissionManager } from '../src/main/privacy/PermissionManager';
import { PrivacyManager } from '../src/main/privacy/PrivacyManager';
import { buildPageScript } from '../src/shared/pageScripts';

describe('PRIVA Shield — Native YouTube Mode', () => {
  it('blocks YouTube ad & midroll endpoints while preserving video streams, captions, player API, and Google Auth', () => {
    const engine = new FilterEngine();
    engine.loadListRules('easylist', getBuiltinRulesForList('easylist'));
    engine.loadListRules('easyprivacy', getBuiltinRulesForList('easyprivacy'));
    engine.loadListRules('priva-youtube', getBuiltinRulesForList('priva-youtube'));

    const ytPage = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

    // Blocked ad/telemetry endpoints
    expect(engine.shouldBlock('https://www.youtube.com/pagead/viewthroughconversion/123/', ytPage, 'xhr', DEFAULT_SETTINGS).blocked).toBe(true);
    expect(engine.shouldBlock('https://www.youtube.com/api/stats/ads?adformat=1', ytPage, 'ping', DEFAULT_SETTINGS).blocked).toBe(true);
    expect(engine.shouldBlock('https://www.youtube.com/get_midroll_info?v=abc', ytPage, 'xhr', DEFAULT_SETTINGS).blocked).toBe(true);
    expect(engine.shouldBlock('https://www.youtube.com/youtubei/v1/player/ad_break', ytPage, 'xhr', DEFAULT_SETTINGS).blocked).toBe(true);
    expect(engine.shouldBlock('https://ads.youtube.com/beacon', ytPage, 'xhr', DEFAULT_SETTINGS).blocked).toBe(true);

    // Preserved native playback, captions, playlists/comments, and Google auth
    expect(engine.shouldBlock('https://rr3---sn-a5mlrn7z.googlevideo.com/videoplayback?itag=248', ytPage, 'media', DEFAULT_SETTINGS).blocked).toBe(false);
    expect(engine.shouldBlock('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', ytPage, 'xhr', DEFAULT_SETTINGS).blocked).toBe(false);
    expect(engine.shouldBlock('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', ytPage, 'xhr', DEFAULT_SETTINGS).blocked).toBe(false);
    expect(engine.shouldBlock('https://www.youtube.com/api/timedtext?v=abc&lang=en', ytPage, 'xhr', DEFAULT_SETTINGS).blocked).toBe(false);
    expect(engine.shouldBlock('https://accounts.google.com/ServiceLogin?service=youtube', ytPage, 'subFrame', DEFAULT_SETTINGS).blocked).toBe(false);
  });

  it('tracks YouTube Shield diagnostics and preserves Google auth cookie exception', () => {
    const pm = new PrivacyManager({
      settings: structuredClone(DEFAULT_SETTINGS),
      permissionManager: new PermissionManager(),
    });

    const lists = pm.getFilterLists();
    expect(lists.some((l) => l.id === 'priva-youtube' && l.enabled)).toBe(true);

    pm.recordYouTubePlayerStatus('healthy');
    expect(pm.getStats().youtubeShield?.playerStatus).toBe('healthy');

    pm.recordYouTubePlayerStatus('safe-mode', 'Test recovery');
    const stats = pm.getStats();
    expect(stats.youtubeShield?.playerStatus).toBe('safe-mode');
    expect(stats.youtubeShield?.filterErrors.length).toBeGreaterThan(0);

    // Verify Google auth cookie exception helper
    const isException = (pm as unknown as {
      isGoogleAuthCookieException(req: string, page: string): boolean;
    }).isGoogleAuthCookieException('https://accounts.google.com/o/oauth2/iframerpc', 'https://www.youtube.com/watch?v=1');
    expect(isException).toBe(true);
  });

  it('switches YouTube Shield to safe-mode gracefully when the video element errors', () => {
    const logs: string[] = [];
    let adStyleRemoved = false;
    const adStyleNode = {
      id: '__priva_ad_hide',
      textContent: '',
      remove: () => {
        adStyleRemoved = true;
      },
    };
    const videoEl = {
      error: { code: 4 },
      readyState: 0,
      paused: true,
      muted: false,
      playbackRate: 1,
      querySelector: () => null,
    };
    const playerEl = {
      classList: { contains: () => false },
      querySelector: () => videoEl,
    };
    const document = {
      hidden: false,
      readyState: 'complete',
      head: { appendChild: (n: unknown) => n },
      documentElement: { appendChild: (n: unknown) => n },
      getElementById: (id: string) => (id === '__priva_ad_hide' ? adStyleNode : null),
      createElement: () => adStyleNode,
      addEventListener: () => undefined,
      querySelector: (sel: string) => (sel === '.html5-video-player' ? playerEl : null),
      querySelectorAll: () => [],
    };
    const windowObj: Record<string, unknown> = {
      open: () => null,
      addEventListener: () => undefined,
    };
    const code = buildPageScript({
      ...DEFAULT_SETTINGS.privacy,
      forceDarkSites: false,
      skipOrigins: [],
    });

    runInNewContext(code, {
      window: windowObj,
      document,
      location: { origin: 'https://www.youtube.com', hostname: 'www.youtube.com', href: 'https://www.youtube.com/watch?v=1' },
      console: {
        info: (m: string) => logs.push(m),
        debug: () => undefined,
      },
      setInterval: () => 0,
      clearInterval: () => undefined,
      setTimeout: () => 0,
    });

    expect(windowObj.__privaYTSafeMode).toBe(1);
    expect(adStyleRemoved).toBe(true);
    const statusMsg = logs.find((l) => l.startsWith('__priva:yt-status:'));
    expect(statusMsg).toBeDefined();
    expect(JSON.parse(statusMsg!.slice('__priva:yt-status:'.length))).toMatchObject({
      status: 'safe-mode',
    });
  });

  it('preserves YouTube session cookies and storage during Panic Wipe while wiping other sites', async () => {
    const pm = new PrivacyManager({
      settings: structuredClone(DEFAULT_SETTINGS),
      permissionManager: new PermissionManager(),
    });

    const removed: Array<{ url: string; name: string }> = [];
    const clearedOrigins: string[] = [];
    const mockSession = {
      cookies: {
        get: async () => [
          { name: 'PREF', value: 'tz=UTC', domain: '.youtube.com', path: '/', secure: true, httpOnly: false },
          { name: 'VISITOR_INFO1_LIVE', value: 'rec123', domain: '.youtube.com', path: '/', secure: true, httpOnly: true },
          { name: 'LOGIN_INFO', value: 'yt-sess', domain: '.youtube.com', path: '/', secure: true, httpOnly: true },
          { name: 'session_id', value: 'tracker', domain: '.example.com', path: '/', secure: true, httpOnly: true },
        ],
        remove: async (url: string, name: string) => {
          removed.push({ url, name });
        },
      },
      clearCache: async () => undefined,
      clearStorageData: async (opts?: { origin?: string }) => {
        if (opts?.origin) clearedOrigins.push(opts.origin);
      },
    };

    (pm as unknown as { activeSessions: Set<unknown> }).activeSessions.add(mockSession);

    await pm.clearBrowsingData({ history: true, cookies: true, cache: true, downloads: true });

    expect(removed.map((c) => c.name)).toEqual(['session_id']);
    expect(clearedOrigins).toContain('https://example.com');
    expect(clearedOrigins).not.toContain('https://youtube.com');
  });
});
