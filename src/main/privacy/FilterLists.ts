export type RuleCategory = 'ad' | 'tracker';

export type ResourceTypeFilter =
  | 'script'
  | 'image'
  | 'stylesheet'
  | 'xhr'
  | 'subdocument'
  | 'font'
  | 'media'
  | 'ping'
  | 'other';

export interface ParsedFilterRule {
  raw: string;
  listId: string;
  category: RuleCategory;
  isException: boolean;
  /** Domain-anchored rule (e.g. ||doubleclick.net^) */
  domain?: string;
  /** Optional path/pattern after domain anchor */
  domainPathRegex?: RegExp;
  /** Compiled regex for general URL pattern matching */
  patternRegex?: RegExp;
  /** Literal token (3+ lowercase chars) for fast pre-filtering */
  token?: string;
  /** $third-party / $~third-party */
  thirdParty?: boolean;
  /** Allowed resource types (if specified via $script, $image, etc.) */
  resourceTypes?: Set<ResourceTypeFilter>;
  /** Negated resource types (if specified via $~script, etc.) */
  negatedResourceTypes?: Set<ResourceTypeFilter>;
  /** $domain=a.com|b.com */
  includeDomains?: string[];
  /** $domain=~a.com|~b.com */
  excludeDomains?: string[];
}

/**
 * Curated EasyList-style ad network & ad beacon rules.
 * Covers major ad exchanges, display networks, native ads, and mobile/video ad SDKs.
 */
export const BUILTIN_AD_RULES_TEXT = `
! PRIVA Built-in Ad Blocking Rules (EasyList-compatible)
||doubleclick.net^
||googlesyndication.com^
||googleadservices.com^
||adservice.google.com^
||pagead2.googlesyndication.com^
||tpc.googlesyndication.com^
||adnxs.com^
||adsrvr.org^
||advertising.com^
||pubmatic.com^
||rubiconproject.com^
||openx.net^
||criteo.com^
||criteo.net^
||taboola.com^
||outbrain.com^
||revcontent.com^
||mgid.com^
||amazon-adsystem.com^
||media.net^
||casalemedia.com^
||indexexchange.com^
||bidswitch.net^
||smartadserver.com^
||sharethrough.com^
||triplelift.com^
||teads.tv^
||spotxchange.com^
||adform.net^
||adroll.com^
||yieldmo.com^
||33across.com^
||sovrn.com^
||lijit.com^
||gumgum.com^
||kargo.com^
||conversantmedia.com^
||zemanta.com^
||buysellads.com^
||carbonads.com^
||ads-twitter.com^
||adcolony.com^
||applovin.com^
||unityads.unity3d.com^
||vungle.com^
||chartboost.com^
||inmobi.com^
||mopub.com^
||serving-sys.com^
||sizmek.com^
||flashtalking.com^
||innovid.com^
||moatads.com^
||adsafeprotected.com^
||doubleverify.com^
||adtechus.com^
||exponential.com^
||undertone.com^
||sonobi.com^
||rhythmone.com^
||contextweb.com^
||pulsepoint.com^
||districtm.io^
||prebid.org^$third-party
||adthrive.com^
||mediavine.com^
||ezoic.net^
||propellerads.com^
||popads.net^
||popcash.net^
||exoclick.com^
||trafficjunky.net^
||juicyads.com^
||adsterra.com^
||hilltopads.net^
||monetag.com^
||clickadu.com^
||trafficstars.com^
||plugrush.com^
||bidvertiser.com^
||zergnet.com^
||dianomi.com^
||nativo.com^
||pubgalaxy.com^
||snigelweb.com^
||freestar.com^
||playwire.com^
||nitropay.com^
||venatusmedia.com^
||adpushup.com^
||setupad.com^
||optidigital.com^
||publift.com^
||yieldlove.com^
||infolinks.com^
||adblade.com^
||content.ad^
||adnow.com^
||galaksion.com^
||clickaine.com^
||evadav.com^
||richads.com^
||rollerads.com^
||kadam.net^
||adcash.com^
||yllix.com^
||acscdn.com^
||highperformanceformat.com^
||effectivegatecpm.com^
||profitabledisplaynetwork.com^
||profitableratecpm.com^
||topcreativeformat.com^
||alwingulla.com^
||thaudray.com^
||gloaphoo.com^
||dolohen.com^
||izooto.com^
||pushcrew.com^
||pushengage.com^
||notix.io^
||a-ads.com^
||coinzilla.com^
||bitmedia.io^
||adreactor.com^
||adskeeper.com^
||adskeeper.co.uk^
||idealmedia.io^
||lentainform.com^
||directrev.com^
||revenuehits.com^
||adversal.com^
||zeroredirect1.com^
||onclickalgo.com^
||onclickmax.com^
||onclickperformance.com^
||onclickprediction.com^
||onclickrev.com^
||popmyads.com^
||popunder.net^
||adxpansion.com^
||ero-advertising.com^
||realsrv.com^
||syndication.realsrv.com^
||magsrv.com^
||exosrv.com^
||syndication.exosrv.com^
||exdynsrv.com^
||a.magsrv.com^
||a.exosrv.com^
||a.realsrv.com^
||tsdtocl.com^
||wpadmngr.com^
||bvtpk.com^
||d3iz6lralvg77g.cloudfront.net^
||ad-delivery.net^
||btloader.com^
||adlightning.com^
||confiant-integrations.net^
||geoedge.be^
||clean.gg^
||mediafuse.com^
||kueezrtb.com^
||nobid.io^
||smilewanted.com^
||unruly.co^
||beachfront.com^
||loopme.com^
||fyber.com^
||ironsrc.com^
||tapjoy.com^
||smaato.net^
||pubnative.net^
||verve.com^
||magnite.com^
||tremorhub.com^
||videoamp.com^
||freewheel.tv^
||adswizz.com^
||tritondigital.com^
||kargo.com^
||triplelift.com^
||criteo.io^
||rtbhouse.com^
||creativecdn.com^
||outbrainimg.com^
||trc.taboola.com^
||cdn.taboola.com^
||widgets.outbrain.com^
||amplify.outbrain.com^
||syndication.twitter.com^
||ads-api.twitter.com^
||ads.tiktok.com^
||ads.linkedin.com^
||ads.pinterest.com^
||ads.reddit.com^
||ads.youtube.com^
||ads.yahoo.com^
||s.yimg.com/rq/darla/^
||bat.bing.com^
||ad.doubleclick.net^
||static.doubleclick.net^
||stats.g.doubleclick.net^
||cm.g.doubleclick.net^
||m.doubleclick.net^
||fls.doubleclick.net^
||ade.googlesyndication.com^
||pagead2.googleadservices.com^
||www.googleadservices.com^
||admob.com^
||pagead/js/adsbygoogle.js$script
/pagead/js/adsbygoogle.js$script
/pagead/ads?$third-party
/ads/ga-audiences$third-party
! Streaming pre-roll, VAST, VPAID & video ad servers (keeps real video CDNs allowed)
||pubads.g.doubleclick.net^
||securepubads.g.doubleclick.net^
||imasdk.googleapis.com^
||fwmrm.net^
||v.fwmrm.net^
||springserve.com^
||spotxchange.com^
||search.spotxchange.com^
||teads.tv^
||connatix.com^
||aniview.com^
||vidoomy.com^
||primis.tech^
||brid.tv^
||jwpltx.com^
||prd.jwpltx.com^
||video-ad-stats.googlesyndication.com^
||youtube.com/pagead/
||youtube.com/api/stats/ads^
||youtube.com/ptracking^
||youtube.com/get_midroll_info^
||dai.google.com/linear/hls/event/
||amazon-adsystem.com^
||aax.amazon-adsystem.com^
||media.admob.com^
||googleadservices.com/pagead/^
||adservice.google.com^
||ad.mail.ru^
||s.youtube.com/api/stats/qoe?adformat=
/vast.xml$third-party
/vmap.xml$third-party
/vpaid.js$third-party
/preroll$third-party
/midroll$third-party
@@||googlevideo.com^
@@||ytimg.com^
@@||ggpht.com^
@@||ttvnw.net^
@@||vimeocdn.com^
@@||dmcdn.net^
`;

/**
 * Curated EasyPrivacy-style tracker, analytics, and telemetry rules.
 */
export const BUILTIN_TRACKER_RULES_TEXT = `
! PRIVA Built-in Tracker & Telemetry Rules (EasyPrivacy-compatible)
||google-analytics.com^
||googletagmanager.com^
||googletagservices.com^
||analytics.google.com^
||ssl.google-analytics.com^
||connect.facebook.net^
||facebook.net/tr^
||pixel.facebook.com^
||an.facebook.com^
||scorecardresearch.com^
||sb.scorecardresearch.com^
||quantserve.com^
||pixel.quantserve.com^
||hotjar.com^
||static.hotjar.com^
||mixpanel.com^
||api.mixpanel.com^
||segment.io^
||segment.com^
||cdn.segment.com^
||api.segment.io^
||amplitude.com^
||api.amplitude.com^
||cdn.amplitude.com^
||sentry.io^
||browser.sentry-cdn.com^
||fullstory.com^
||rs.fullstory.com^
||logrocket.com^
||cdn.logrocket.io^
||mouseflow.com^
||crazyegg.com^
||luckyorange.com^
||clarity.ms^
||heap.io^
||heapanalytics.com^
||kissmetrics.com^
||optimizely.com^
||chartbeat.com^
||static.chartbeat.com^
||newrelic.com^
||js-agent.newrelic.com^
||bam.nr-data.net^
||nr-data.net^
||datadoghq-browser-agent.com^
||bugsnag.com^
||rollbar.com^
||demdex.net^
||omtrdc.net^
||2o7.net^
||krxd.net^
||bluekai.com^
||exelator.com^
||mathtag.com^
||rlcdn.com^
||tapad.com^
||addthis.com^
||sharethis.com^
||bat.bing.com^
||analytics.tiktok.com^
||analytics.twitter.com^
||static.ads-twitter.com^
||snap.licdn.com^
||px.ads.linkedin.com^
||tr.snapchat.com^
||ct.pinterest.com^
||branch.io^
||app.link^
||appsflyer.com^
||adjust.com^
||kochava.com^
||mc.yandex.ru^
||yandex.ru/metrika^
||hm.baidu.com^
||piwik.pro^
||matomo.cloud^$third-party
||plausible.io^$third-party
||stats.wp.com^
||pixel.wp.com^
||imrworldwide.com^
||nielsen.com^$third-party
||comscore.com^
||parsely.com^
||bounceexchange.com^
||permutive.com^
||pendo.io^
||intercom.io^$third-party
||drift.com^$third-party
||hubspot.com/hs-scripts^
||hs-analytics.net^
||mktoresp.com^
||pardot.com^
/gtag/js?$third-party
/gtm.js?$third-party
/analytics.js$third-party
`;

/**
 * Curated PRIVA Core rules targeting fingerprinting scripts and telemetry beacons.
 */
export const BUILTIN_CORE_RULES_TEXT = `
! PRIVA Core Privacy & Fingerprinting Rules
||fingerprintjs.com^
||fpjs.io^
||fpnpmcdn.net^
||iovation.com^
||threatmetrix.com^
||siftscience.com^
||perimeterx.net^$third-party
||maxmind.com/js^
||deviceatlas.com^
||51degrees.com^
||trustpilot.com/tp.js^$third-party
||browser-intake-datadoghq.com^
||app-measurement.com^
||crashlytics.com^
||events.mapbox.com^
||telemetry.mozilla.org^
||vortex.data.microsoft.com^
||settings-win.data.microsoft.com^
||watson.telemetry.microsoft.com^
||metrics.icloud.com^
`;

const RESOURCE_TYPE_MAP: Record<string, ResourceTypeFilter> = {
  script: 'script',
  image: 'image',
  stylesheet: 'stylesheet',
  xmlhttprequest: 'xhr',
  xhr: 'xhr',
  subdocument: 'subdocument',
  font: 'font',
  media: 'media',
  ping: 'ping',
  other: 'other',
};

const MAX_REGEX_LENGTH = 512;

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractToken(pattern: string): string | undefined {
  const cleaned = pattern.replace(/^\|\|?/, '').replace(/\^/g, '/');
  const matches = cleaned.match(/[a-z0-9]{3,}/gi);
  if (!matches || matches.length === 0) return undefined;
  // Pick the longest alphanumeric literal token for highest selectivity
  let best = matches[0];
  for (let i = 1; i < matches.length; i++) {
    if (matches[i].length > best.length) {
      best = matches[i];
    }
  }
  return best.toLowerCase();
}

function compileWildcardPattern(pattern: string): RegExp | undefined {
  if (!pattern || pattern.length > MAX_REGEX_LENGTH) return undefined;
  let anchoredStart = false;
  let anchoredEnd = false;
  let body = pattern;

  if (body.startsWith('|') && !body.startsWith('||')) {
    anchoredStart = true;
    body = body.slice(1);
  }
  if (body.endsWith('|')) {
    anchoredEnd = true;
    body = body.slice(0, -1);
  }

  let regexStr = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '*') {
      regexStr += '.*';
    } else if (ch === '^') {
      regexStr += '(?:[^a-zA-Z0-9_.%-]|$)';
    } else {
      regexStr += escapeRegex(ch);
    }
  }

  if (anchoredStart) regexStr = `^${regexStr}`;
  if (anchoredEnd) regexStr = `${regexStr}$`;

  try {
    return new RegExp(regexStr, 'i');
  } catch {
    return undefined;
  }
}

function parseModifiers(
  modStr: string
): Pick<
  ParsedFilterRule,
  'thirdParty' | 'resourceTypes' | 'negatedResourceTypes' | 'includeDomains' | 'excludeDomains'
> | null {
  const result: Pick<
    ParsedFilterRule,
    'thirdParty' | 'resourceTypes' | 'negatedResourceTypes' | 'includeDomains' | 'excludeDomains'
  > = {};

  const parts = modStr.split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim().toLowerCase();
    if (!part) continue;

    if (part === 'third-party' || part === '3p') {
      result.thirdParty = true;
    } else if (part === '~third-party' || part === '~3p' || part === 'first-party' || part === '1p') {
      result.thirdParty = false;
    } else if (part.startsWith('domain=')) {
      const domainList = part.slice('domain='.length).split('|').filter(Boolean);
      const inc: string[] = [];
      const exc: string[] = [];
      for (const d of domainList) {
        if (d.startsWith('~')) {
          exc.push(d.slice(1));
        } else {
          inc.push(d);
        }
      }
      if (inc.length > 0) result.includeDomains = inc;
      if (exc.length > 0) result.excludeDomains = exc;
    } else if (part.startsWith('~')) {
      const mapped = RESOURCE_TYPE_MAP[part.slice(1)];
      if (mapped) {
        if (!result.negatedResourceTypes) result.negatedResourceTypes = new Set();
        result.negatedResourceTypes.add(mapped);
      }
    } else {
      const mapped = RESOURCE_TYPE_MAP[part];
      if (mapped) {
        if (!result.resourceTypes) result.resourceTypes = new Set();
        result.resourceTypes.add(mapped);
      }
      // Unsupported modifiers (e.g. $important, $csp, $redirect) are safely ignored
      // unless it's a cosmetic/html-only rule like $elemhide/$document/$generichide
      if (part === 'elemhide' || part === 'generichide' || part === 'document') {
        return null;
      }
    }
  }

  return result;
}

/**
 * Parses a single EasyList/EasyPrivacy rule line into a `ParsedFilterRule`,
 * or returns `null` for comments, empty lines, cosmetic rules, or invalid rules.
 */
export function parseFilterRuleLine(
  rawLine: string,
  listId: string,
  category: RuleCategory
): ParsedFilterRule | null {
  const line = rawLine.trim();
  if (!line || line.startsWith('!') || line.startsWith('[')) {
    return null;
  }

  // Skip cosmetic / element hiding / scriptlet rules
  if (
    line.includes('##') ||
    line.includes('#@#') ||
    line.includes('#?#') ||
    line.includes('#$#')
  ) {
    return null;
  }

  let isException = false;
  let body = line;
  if (body.startsWith('@@')) {
    isException = true;
    body = body.slice(2);
  }

  // Split modifiers at the last '$' (unless it looks like a regex rule ending with '/')
  let modifiers: ReturnType<typeof parseModifiers> = {};
  const isPureRegex = body.startsWith('/') && body.endsWith('/') && body.length > 2;
  if (!isPureRegex) {
    const dollarIdx = body.lastIndexOf('$');
    if (dollarIdx > 0) {
      const modPart = body.slice(dollarIdx + 1);
      const parsedMods = parseModifiers(modPart);
      if (parsedMods === null) return null;
      modifiers = parsedMods;
      body = body.slice(0, dollarIdx);
    }
  }

  if (!body) return null;

  // Regex rule: /pattern/
  if (body.startsWith('/') && body.endsWith('/') && body.length > 2) {
    const regexBody = body.slice(1, -1);
    if (regexBody.length > MAX_REGEX_LENGTH) return null;
    try {
      const patternRegex = new RegExp(regexBody, 'i');
      return {
        raw: line,
        listId,
        category,
        isException,
        patternRegex,
        token: extractToken(regexBody),
        ...modifiers,
      };
    } catch {
      return null;
    }
  }

  // Domain-anchored rule: ||domain^ or ||domain/path
  if (body.startsWith('||')) {
    const rest = body.slice(2);
    // Extract domain portion up to ^, /, *, or ?
    const sepMatch = rest.match(/^([a-z0-9.-]+)(.*)$/i);
    if (sepMatch && sepMatch[1].includes('.')) {
      const domain = sepMatch[1].toLowerCase().replace(/^\.+|\.+$/g, '');
      let trailing = sepMatch[2] ?? '';
      // If trailing is just '^' or empty, pure domain match
      if (trailing === '^' || trailing === '') {
        return {
          raw: line,
          listId,
          category,
          isException,
          domain,
          ...modifiers,
        };
      }
      if (trailing.startsWith('^')) {
        trailing = trailing.slice(1);
      }
      if (!trailing) {
        return {
          raw: line,
          listId,
          category,
          isException,
          domain,
          ...modifiers,
        };
      }
      const domainPathRegex = compileWildcardPattern(trailing);
      if (!domainPathRegex) return null;
      return {
        raw: line,
        listId,
        category,
        isException,
        domain,
        domainPathRegex,
        ...modifiers,
      };
    }
  }

  // General URL / wildcard rule
  const patternRegex = compileWildcardPattern(body);
  if (!patternRegex) return null;

  return {
    raw: line,
    listId,
    category,
    isException,
    patternRegex,
    token: extractToken(body),
    ...modifiers,
  };
}

/**
 * Parses an EasyList / EasyPrivacy formatted filter list string into rules.
 */
export function parseFilterListText(
  text: string,
  listId: string,
  category: RuleCategory
): ParsedFilterRule[] {
  const rules: ParsedFilterRule[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const parsed = parseFilterRuleLine(lines[i], listId, category);
    if (parsed) {
      rules.push(parsed);
    }
  }
  return rules;
}

export const BUILTIN_YOUTUBE_RULES_TEXT = `
! PRIVA YouTube Shield (Native Mode) — Preserves video streams, captions, playlists, and Google Auth
||ads.youtube.com^
||youtube.com/pagead/
||youtube.com/api/stats/ads^
||youtube.com/ptracking^
||youtube.com/get_midroll_info^
||youtube.com/youtubei/v1/player/ad_break^
||s.youtube.com/api/stats/qoe?adformat=
@@||googlevideo.com^
@@||youtube.com/youtubei/v1/player?
@@||youtube.com/youtubei/v1/next^
@@||youtube.com/api/timedtext^
@@||accounts.google.com^
`;

export function getBuiltinRulesForList(listId: string): ParsedFilterRule[] {
  if (listId === 'easylist') {
    return parseFilterListText(BUILTIN_AD_RULES_TEXT, 'easylist', 'ad');
  }
  if (listId === 'easyprivacy') {
    return parseFilterListText(BUILTIN_TRACKER_RULES_TEXT, 'easyprivacy', 'tracker');
  }
  if (listId === 'priva-core') {
    return parseFilterListText(BUILTIN_CORE_RULES_TEXT, 'priva-core', 'tracker');
  }
  if (listId === 'priva-youtube') {
    return parseFilterListText(BUILTIN_YOUTUBE_RULES_TEXT, 'priva-youtube', 'ad');
  }
  return [];
}
