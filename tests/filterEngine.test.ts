import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/defaults';
import type { SitePrivacySettings } from '../src/shared/types';
import { FilterEngine, getBaseDomain, isThirdPartyRequest } from '../src/main/privacy/FilterEngine';
import {
  getBuiltinRulesForList,
  parseFilterListText,
  parseFilterRuleLine,
} from '../src/main/privacy/FilterLists';

describe('FilterLists & FilterEngine', () => {
  describe('parseFilterRuleLine', () => {
    it('parses domain-anchored rules (||domain^)', () => {
      const rule = parseFilterRuleLine('||doubleclick.net^', 'easylist', 'ad');
      expect(rule).not.toBeNull();
      expect(rule?.domain).toBe('doubleclick.net');
      expect(rule?.isException).toBe(false);
      expect(rule?.category).toBe('ad');
    });

    it('parses regex pattern rules (/pattern/)', () => {
      const rule = parseFilterRuleLine('/\\/ads\\/banner-[0-9]+\\.js/', 'custom', 'ad');
      expect(rule).not.toBeNull();
      expect(rule?.patternRegex).toBeInstanceOf(RegExp);
      expect(rule?.patternRegex?.test('https://cdn.example.com/ads/banner-123.js')).toBe(true);
    });

    it('parses exception rules (@@||allow^)', () => {
      const rule = parseFilterRuleLine('@@||trusted-ads.example.com^', 'custom', 'ad');
      expect(rule).not.toBeNull();
      expect(rule?.isException).toBe(true);
      expect(rule?.domain).toBe('trusted-ads.example.com');
    });

    it('parses $third-party modifier', () => {
      const rule = parseFilterRuleLine('||tracker.example.com^$third-party', 'custom', 'tracker');
      expect(rule).not.toBeNull();
      expect(rule?.thirdParty).toBe(true);
    });

    it('parses modifiers on slash-prefixed VAST and VPAID path rules', () => {
      for (const path of ['/vast.xml', '/vmap.xml', '/vpaid.js']) {
        const rule = parseFilterRuleLine(`${path}$third-party`, 'easylist', 'ad');
        expect(rule?.patternRegex?.test(`https://ads.example.net${path}`)).toBe(true);
        expect(rule?.thirdParty).toBe(true);
      }
    });

    it('keeps dollar anchors inside slash-delimited regular expressions', () => {
      const rule = parseFilterRuleLine('/track$/', 'custom', 'ad');
      expect(rule?.patternRegex?.test('https://example.com/track')).toBe(true);
      expect(rule?.patternRegex?.test('https://example.com/tracking')).toBe(false);
    });

    it('ignores comments and cosmetic element-hiding rules', () => {
      expect(parseFilterRuleLine('! This is a comment', 'easylist', 'ad')).toBeNull();
      expect(parseFilterRuleLine('example.com##.ad-banner', 'easylist', 'ad')).toBeNull();
    });
  });

  describe('Domain & third-party helpers', () => {
    it('computes base domain including two-part TLDs', () => {
      expect(getBaseDomain('ads.example.com')).toBe('example.com');
      expect(getBaseDomain('cdn.shop.co.uk')).toBe('shop.co.uk');
      expect(getBaseDomain('127.0.0.1')).toBe('127.0.0.1');
    });

    it('detects third-party vs first-party requests', () => {
      expect(isThirdPartyRequest('https://cdn.tracker.net/p.js', 'https://news.example.com/article')).toBe(true);
      expect(isThirdPartyRequest('https://cdn.example.com/app.js', 'https://www.example.com/home')).toBe(false);
    });
  });

  describe('FilterEngine.shouldBlock', () => {
    it('blocks matching ad & tracker rules and respects @@ exceptions', () => {
      const engine = new FilterEngine();
      const rules = parseFilterListText(
        [
          '||ads.example.net^',
          '/tracking-pixel\\.gif/',
          '@@||safe.ads.example.net^',
          '||thirdparty.example.org^$third-party',
        ].join('\n'),
        'test-list',
        'ad'
      );
      engine.loadListRules('test-list', rules);

      // Domain block
      const res1 = engine.shouldBlock(
        'https://sub.ads.example.net/banner.js',
        'https://publisher.com/',
        'script',
        DEFAULT_SETTINGS
      );
      expect(res1.blocked).toBe(true);
      expect(res1.category).toBe('ad');

      // Regex block
      const res2 = engine.shouldBlock(
        'https://metrics.site.com/tracking-pixel.gif?id=1',
        'https://site.com/',
        'image',
        DEFAULT_SETTINGS
      );
      expect(res2.blocked).toBe(true);

      // Exception bypass
      const resAllowed = engine.shouldBlock(
        'https://safe.ads.example.net/banner.js',
        'https://publisher.com/',
        'script',
        DEFAULT_SETTINGS
      );
      expect(resAllowed.blocked).toBe(false);

      // $third-party blocks on external site, allows on same site
      expect(
        engine.shouldBlock(
          'https://thirdparty.example.org/sdk.js',
          'https://other-site.com/',
          'script',
          DEFAULT_SETTINGS
        ).blocked
      ).toBe(true);

      expect(
        engine.shouldBlock(
          'https://thirdparty.example.org/sdk.js',
          'https://www.example.org/',
          'script',
          DEFAULT_SETTINGS
        ).blocked
      ).toBe(false);
    });

    it('bypasses blocking for allowlisted origins and disabled per-site shields', () => {
      const engine = new FilterEngine();
      engine.loadListRules(
        'test',
        parseFilterListText('||doubleclick.net^', 'test', 'ad')
      );

      // Allowlist bypass
      const allowlistRes = engine.shouldBlock(
        'https://ad.doubleclick.net/pixel',
        'https://example.com/page',
        'image',
        DEFAULT_SETTINGS,
        undefined,
        ['https://example.com']
      );
      expect(allowlistRes.blocked).toBe(false);

      // Per-site shields disabled bypass
      const shieldsOff: SitePrivacySettings = {
        origin: 'https://example.com',
        shieldsEnabled: false,
        blockAds: true,
        blockTrackers: true,
        blockThirdPartyCookies: true,
      };
      const shieldsRes = engine.shouldBlock(
        'https://ad.doubleclick.net/pixel',
        'https://example.com/page',
        'image',
        DEFAULT_SETTINGS,
        shieldsOff
      );
      expect(shieldsRes.blocked).toBe(false);
    });

    it('blocks real ad and tracker domains with built-in lists', () => {
      const engine = new FilterEngine();
      engine.loadListRules('easylist', getBuiltinRulesForList('easylist'));
      engine.loadListRules('easyprivacy', getBuiltinRulesForList('easyprivacy'));

      const adRes = engine.shouldBlock(
        'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
        'https://example.com/',
        'script',
        DEFAULT_SETTINGS
      );
      expect(adRes.blocked).toBe(true);
      expect(adRes.category).toBe('ad');
      expect(adRes.rule).toBe('||pagead2.googlesyndication.com^');

      const trackerRes = engine.shouldBlock(
        'https://www.google-analytics.com/analytics.js',
        'https://example.com/',
        'script',
        DEFAULT_SETTINGS
      );
      expect(trackerRes.blocked).toBe(true);
      expect(trackerRes.category).toBe('tracker');
    });

    it('blocks streaming pre-roll ad endpoints without blocking video CDNs', () => {
      const engine = new FilterEngine();
      engine.loadListRules('easylist', getBuiltinRulesForList('easylist'));

      expect(
        engine.shouldBlock(
          'https://imasdk.googleapis.com/js/sdkloader/ima3.js',
          'https://stream.example.com/',
          'script',
          DEFAULT_SETTINGS
        ).blocked
      ).toBe(true);

      expect(
        engine.shouldBlock(
          'https://pubads.g.doubleclick.net/gampad/ads',
          'https://stream.example.com/',
          'xhr',
          DEFAULT_SETTINGS
        ).blocked
      ).toBe(true);

      expect(
        engine.shouldBlock(
          'https://ads.example.net/vpaid.js',
          'https://stream.example.com/',
          'script',
          DEFAULT_SETTINGS
        ).blocked
      ).toBe(true);

      expect(
        engine.shouldBlock(
          'https://rr1---sn-test.googlevideo.com/videoplayback',
          'https://www.youtube.com/',
          'media',
          DEFAULT_SETTINGS
        ).blocked
      ).toBe(false);

      expect(
        engine.shouldBlock(
          'https://video-weaver.jfk03.hls.ttvnw.net/v1/playlist.m3u8',
          'https://www.twitch.tv/',
          'xhr',
          DEFAULT_SETTINGS
        ).blocked
      ).toBe(false);
    });
  });
});
