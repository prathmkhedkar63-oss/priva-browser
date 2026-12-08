import { DNS_PROVIDERS } from '../../shared/defaults';
import type { FilterListInfo, PrivaSettings, PrivacyStats } from '../../shared/types';

export type SecurityCheckStatus = 'enabled' | 'partial' | 'disabled';

export interface SecurityAuditCheck {
  id: string;
  title: string;
  status: SecurityCheckStatus;
  summary: string;
  limitation?: string;
}

export interface SecurityAuditReport {
  generatedAt: number;
  checks: SecurityAuditCheck[];
  honestNotice: string;
}

/**
 * Produces an honest, accurate privacy & security posture report from live settings and filter lists.
 */
export function runSecurityAudit(
  settings: PrivaSettings,
  filterLists: FilterListInfo[],
  stats: PrivacyStats
): SecurityAuditReport {
  const enabledLists = filterLists.filter((l) => l.enabled);
  const totalRules = enabledLists.reduce((acc, l) => acc + l.ruleCount, 0);

  const checks: SecurityAuditCheck[] = [];

  // 1. Ad & Tracker Filtering
  const adsOn = settings.privacy.adBlocking;
  const trackersOn = settings.privacy.trackerBlocking;
  checks.push({
    id: 'request-filtering',
    title: 'Network Request Filtering',
    status: adsOn && trackersOn && totalRules > 0 ? 'enabled' : adsOn || trackersOn ? 'partial' : 'disabled',
    summary:
      adsOn || trackersOn
        ? `${enabledLists.length} filter list(s) active (${totalRules} rules loaded). Blocked ${stats.requestsBlocked} requests this session.`
        : 'Both ad blocking and tracker blocking are disabled.',
    limitation:
      'Blocks known network-level ad/tracker URLs; does not perform cosmetic DOM element hiding or guarantee blocking of novel first-party trackers.',
  });

  // 2. Third-Party Cookie Blocking
  checks.push({
    id: 'third-party-cookies',
    title: 'Third-Party Cookie Blocking',
    status: settings.privacy.thirdPartyCookieBlocking ? 'enabled' : 'disabled',
    summary: settings.privacy.thirdPartyCookieBlocking
      ? `Stripping Cookie and Set-Cookie headers on cross-site requests (${stats.cookiesBlocked} blocked this session).`
      : 'Third-party cookies are currently permitted.',
    limitation:
      'First-party cookies and same-site storage remain enabled so logins and site preferences continue to work.',
  });

  // 3. Strict TLS & HTTPS Preference
  checks.push({
    id: 'https-tls',
    title: 'HTTPS Preference & Strict TLS Validation',
    status: settings.security.preferHttps ? 'enabled' : 'partial',
    summary: settings.security.preferHttps
      ? `Automatically upgrades non-local HTTP navigations to HTTPS (${stats.httpsUpgrades} upgrades) and strictly rejects untrusted TLS certificates.`
      : 'Strict TLS certificate rejection is active, but automatic HTTP-to-HTTPS upgrade is disabled.',
  });

  // 4. DNS-over-HTTPS (DoH)
  const provider = settings.privacy.dnsProvider;
  const dohConfigured =
    provider !== 'system' &&
    (provider !== 'custom' || settings.privacy.customDohUrl.startsWith('https://'));
  const providerName = DNS_PROVIDERS[provider]?.name ?? provider;
  checks.push({
    id: 'dns-over-https',
    title: 'DNS-over-HTTPS (DoH)',
    status: dohConfigured ? 'enabled' : 'disabled',
    summary: dohConfigured
      ? `Encrypted DNS queries routed via ${providerName}.`
      : 'Using system/ISP DNS resolver.',
    limitation:
      'DoH encrypts DNS lookups between your device and the DoH provider, but your ISP or network can still observe destination IP addresses and TLS SNI.',
  });

  // 5. WebRTC IP Policy
  checks.push({
    id: 'webrtc-policy',
    title: 'WebRTC IP Handling',
    status: settings.privacy.webrtcPolicy === 'disable_non_proxied_udp' ? 'enabled' : 'partial',
    summary:
      settings.privacy.webrtcPolicy === 'disable_non_proxied_udp'
        ? 'Non-proxied UDP is disabled for WebRTC to reduce local/public IP exposure.'
        : 'Default WebRTC IP handling is active.',
    limitation:
      'Disabling non-proxied UDP may affect peer-to-peer video/audio call quality on some WebRTC apps.',
  });

  // 6. Fingerprinting Reduction
  checks.push({
    id: 'fingerprinting-reduction',
    title: 'Practical Fingerprinting Reduction',
    status: settings.privacy.fingerprintingReduction ? 'enabled' : 'disabled',
    summary: settings.privacy.fingerprintingReduction
      ? 'Strips Sec-CH-UA-* Client Hint headers and pairs with WebRTC/DoH protections.'
      : 'Client Hint header stripping is disabled.',
    limitation:
      'Reduces passive header signals without breaking web apps; does not provide complete anonymity or perfect fingerprint immunity.',
  });

  // 7. Referrer & DNT
  checks.push({
    id: 'referrer-dnt',
    title: 'Referrer Minimization & Do Not Track',
    status:
      settings.privacy.referrerPolicy === 'no-referrer' ||
      settings.privacy.referrerPolicy === 'same-origin'
        ? 'enabled'
        : settings.privacy.doNotTrack
          ? 'partial'
          : 'disabled',
    summary: `Referrer policy: ${settings.privacy.referrerPolicy}. Do Not Track (DNT: 1): ${settings.privacy.doNotTrack ? 'enabled' : 'disabled'}.`,
  });

  return {
    generatedAt: Date.now(),
    checks,
    honestNotice:
      'PRIVA is a local privacy-hardened browser, not an anonymity network like Tor. Websites and network observers can still see your IP address unless you use an external VPN or anonymity network.',
  };
}
