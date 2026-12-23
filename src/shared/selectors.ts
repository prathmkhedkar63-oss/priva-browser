/** Selector data for page cleanup; edit here when YouTube / CMP markup changes. */
export const YT_HIDE = [
  '#player-ads', '#masthead-ad', '.ytp-ad-overlay-container', '.ytp-ad-image-overlay',
  '.ytp-ad-overlay-slot', '.ytp-ad-text-overlay',
  '.ytp-ad-player-overlay-instream-info', '.ytp-ad-visit-advertiser-button',
  '.ytp-ad-badge', '.ytp-ad-info-dialog-container', '.ytp-ad-action-interstitial',
  '.ytp-ad-feedback-dialog-container',
  'ytd-ad-slot-renderer', 'ytd-in-feed-ad-layout-renderer', 'ytd-display-ad-renderer',
  'ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
  'ytd-reel-video-renderer:has(ytd-ad-slot-renderer)',
  'ytd-promoted-sparkles-web-renderer', 'ytd-promoted-video-renderer', 'ytd-banner-promo-renderer',
  'ytd-statement-banner-renderer', 'ytd-enforcement-message-view-model',
  'tp-yt-paper-dialog:has(ytd-enforcement-message-view-model)',
  'ytd-consent-bump-v2-lightbox', 'tp-yt-paper-dialog:has(ytd-consent-bump-v2-lightbox)',
  'yt-mealbar-promo-renderer', 'ytd-mealbar-promo-renderer',
  'tp-yt-paper-dialog:has(yt-mealbar-promo-renderer)', 'ytm-mealbar-promo-renderer',
  'ytm-ad-slot-renderer', 'ytm-rich-item-renderer:has(ytm-ad-slot-renderer)',
  'ytm-promoted-sparkles-web-renderer', 'ytm-companion-ad-renderer',
  'ytm-promoted-video-renderer',
];
export const YT_SKIP = [
  '.ytp-skip-ad-button', '.ytp-ad-skip-button', '.ytp-ad-skip-button-modern',
  '.ytm-skip-ad-button', '[id^="skip-button"] button',
  '.ytp-ad-player-overlay-skip-or-preview button',
  '.ytp-ad-skip-button-container button', '.ytp-ad-skip-button-slot button',
  'button[class*="skip-ad" i]', 'button[class*="ad-skip" i]', 'button[aria-label*="Skip ad" i]',
  'button[aria-label*="Skip Ad" i]', '[data-testid*="skip-ad" i]',
  '.vjs-skip-ad', '.jw-skip', '.video-ad-skip', '.ad-skip-button',
];
export const STREAM_AD_HIDE = [
  '.ima-ad-container', '.video-ad-container', '.vjs-ad-playing .vjs-ad-overlay',
  '.ad-overlay-container', '.player-ad-overlay', '.ad-click-overlay', '.video-ad-click-overlay',
  '[class*="ad-click-overlay" i]', '[data-ad-overlay]', '[data-ad-click]',
  '[data-a-target="video-ad-label"]',
  '[data-test-selector="ad-banner-default-text"]', '.dm-ad-container',
  '.jw-ad-media-container', '.vast-ad-overlay', '.preroll-ad',
  'ins.adsbygoogle', '[id^="div-gpt-ad"]', '[id^="google_ads_iframe"]',
  '[data-google-query-id]', '[data-ad-slot]', '[data-ad-unit]',
  'iframe[src*="doubleclick.net"]', 'iframe[src*="googlesyndication.com"]',
  'iframe[src*="adnxs.com"]', 'iframe[src*="popads"]', 'iframe[src*="exoclick"]',
  'iframe[src*="adsterra"]', 'iframe[src*="exosrv"]', 'iframe[src*="magsrv"]',
  '.OUTBRAIN', '[id^="taboola-"]', '.taboola-widget', '.trc_related_container',
  '.mgbox', '[id^="MarketGidScriptRoot"]', '.adsbygoogle-noablate',
];
export const CMP_REJECT = [
  '#onetrust-reject-all-handler', '#CybotCookiebotDialogBodyButtonDecline', '#didomi-notice-disagree-button',
  '.fc-cta-do-not-consent', 'button[data-testid="reject-all"]', 'button[aria-label*="Reject all" i]',
  '.cmp-reject-all', '.qc-cmp2-summary-buttons button[mode="secondary"]', 'button.js-reject-cookies',
  '#cookie-reject', '.cc-deny', '.cookie-reject',
];
export const CMP_TEXT = '^(reject( all)?( cookies)?|decline( all)?|deny( all)?|only (necessary|essential)( cookies)?|necessary (cookies )?only|refuse( all)?|continue without accepting|no,? thanks)$';
export const CMP_CONTAINER = '[id*=cookie i],[class*=cookie i],[id*=consent i],[class*=consent i],[id*=cmp i],[class*=cmp i],[role=dialog]';
