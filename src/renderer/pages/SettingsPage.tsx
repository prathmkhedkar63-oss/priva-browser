import React, { useEffect, useState } from 'react';
import {
  Settings,
  Shield,
  Lock,
  Palette,
  Play,
  Sliders,
  FolderOpen,
  Download,
  Upload,
  RotateCcw,
  Terminal,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import type {
  DnsProviderId,
  PrivaSettings,
  SearchEngineId,
  SitePermissionRecord,
  ThemeMode,
} from '../../shared/types';
import { DEFAULT_SETTINGS, DNS_PROVIDERS, SEARCH_ENGINES } from '../../shared/defaults';
import { decryptPrivaPayload, encryptPrivaPayload } from '../../shared/cryptoBackup';
import { Toggle } from '../ui';
import { ThemePicker } from '../components/ThemePicker';

type SettingsTab = 'general' | 'privacy' | 'security' | 'appearance' | 'themes' | 'player' | 'advanced';

export interface SettingsPageProps {
  activeTabId?: string;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ activeTabId }) => {
  const [activeSection, setActiveSection] = useState<SettingsTab>('general');
  const [settings, setSettings] = useState<PrivaSettings>(DEFAULT_SETTINGS);
  const [permissions, setPermissions] = useState<SitePermissionRecord[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    void window.priva.settings.get().then(setSettings).catch(() => {});
    void window.priva.permissions.list().then(setPermissions).catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 2500);
  };

  const updateSettings = async (patch: Partial<PrivaSettings>) => {
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);
    const saved = await window.priva.settings.update(patch);
    setSettings(saved);
  };

  const handleSelectDownloadDir = async () => {
    const dir = await window.priva.settings.selectDownloadDir();
    if (dir) {
      await updateSettings({
        general: { ...settings.general, downloadDirectory: dir },
      });
    }
  };

  const handleOpenDevTools = async () => {
    if (activeTabId) {
      await window.priva.tabs.openDevTools(activeTabId);
      return;
    }
    const tabs = await window.priva.tabs.list();
    const active = tabs.find((t) => t.active) ?? tabs[0];
    if (active) {
      await window.priva.tabs.openDevTools(active.id);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'general', label: 'General', icon: <Settings className="w-4 h-4" /> },
    { id: 'privacy', label: 'Privacy', icon: <Shield className="w-4 h-4" /> },
    { id: 'security', label: 'Security', icon: <Lock className="w-4 h-4" /> },
    { id: 'appearance', label: 'Appearance', icon: <Palette className="w-4 h-4" /> },
    { id: 'themes', label: 'Themes', icon: <Palette className="w-4 h-4" /> },
    { id: 'player', label: 'Player', icon: <Play className="w-4 h-4" /> },
    { id: 'advanced', label: 'Advanced', icon: <Sliders className="w-4 h-4" /> },
  ];

  const ToggleRow: React.FC<{
    label: string;
    description?: string;
    checked: boolean;
    onChange: (val: boolean) => void;
  }> = ({ label, description, checked, onChange }) => (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-[var(--priva-border)] last:border-b-0">
      <div>
        <p className="text-xs font-semibold">{label}</p>
        {description && (
          <p className="text-[11px] text-[var(--priva-text-muted)] mt-0.5">{description}</p>
        )}
      </div>
      <Toggle label={label} checked={checked} onChange={onChange} />
    </div>
  );

  return (
    <div className="h-full w-full overflow-y-auto bg-[var(--priva-bg)] text-[var(--priva-text)] p-4 sm:p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold">Settings</h1>
            <p className="text-xs text-[var(--priva-text-muted)]">
              Changes are saved automatically
            </p>
          </div>
          {statusMsg && (
            <span className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-xl border border-emerald-500/20">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {statusMsg}
            </span>
          )}
        </div>

        <div className="flex flex-col md:flex-row gap-6">
          {/* Navigation Sidebar */}
          <nav className="w-full md:w-52 shrink-0 flex md:flex-col gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSection(t.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                  activeSection === t.id
                    ? 'bg-purple-600/20 text-purple-400 border border-purple-500/30'
                    : 'text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] border border-transparent'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>

          {/* Section Content */}
          <div className="flex-1 p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-5">
            {activeSection === 'general' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">General</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Homepage URL</label>
                    <input
                      type="text"
                      value={settings.general.homepage}
                      onChange={(e) =>
                        void updateSettings({
                          general: { ...settings.general, homepage: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">On Startup</label>
                    <select
                      value={settings.general.startupMode}
                      onChange={(e) =>
                        void updateSettings({
                          general: {
                            ...settings.general,
                            startupMode: e.target.value as 'newtab' | 'homepage' | 'restore',
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                    >
                      <option value="newtab">Open New Tab</option>
                      <option value="homepage">Open Homepage</option>
                      <option value="restore">Restore Last Session</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Search Engine</label>
                    <select
                      value={settings.general.searchEngine}
                      onChange={(e) =>
                        void updateSettings({
                          general: {
                            ...settings.general,
                            searchEngine: e.target.value as SearchEngineId,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                    >
                      {Object.values(SEARCH_ENGINES).map((eng) => (
                        <option key={eng.id} value={eng.id}>
                          {eng.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {settings.general.searchEngine === 'custom' && (
                    <div>
                      <label className="block text-xs font-medium mb-1">
                        Custom Search URL (use {'{query}'})
                      </label>
                      <input
                        type="text"
                        value={settings.general.customSearchUrl}
                        onChange={(e) =>
                          void updateSettings({
                            general: { ...settings.general, customSearchUrl: e.target.value },
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Download Directory</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={settings.general.downloadDirectory || 'System Default Downloads'}
                      className="flex-1 px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[var(--priva-text-muted)]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSelectDownloadDir()}
                      className="px-3 py-2 rounded-xl text-xs font-medium bg-purple-600/15 text-purple-400 hover:bg-purple-600/25 flex items-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Browse
                    </button>
                  </div>
                </div>

                <ToggleRow
                  label="Ask where to save each file before downloading"
                  checked={settings.general.askWhereToSave}
                  onChange={(val) =>
                    void updateSettings({
                      general: { ...settings.general, askWhereToSave: val },
                    })
                  }
                />
              </div>
            )}

            {activeSection === 'privacy' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">Privacy &amp; DNS</h2>

                <div className="rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)] px-4 py-1">
                  <p className="pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#A78BFA]">
                    Page cleanup
                  </p>
                  <div className="grid grid-cols-3 gap-2 py-2">
                    {([
                      ['Balanced', { adBlocking: true, trackerBlocking: true, thirdPartyCookieBlocking: true, youtubeAdRemoval: true, youtubeAutoSkip: true, cookieBannerReject: true, wipeOnExit: false, searchSuggestions: false }],
                      ['Strict', { adBlocking: true, trackerBlocking: true, thirdPartyCookieBlocking: true, fingerprintingReduction: true, youtubeAdRemoval: true, youtubeAutoSkip: true, cookieBannerReject: true, wipeOnExit: false, searchSuggestions: false }],
                      ['Max', { adBlocking: true, trackerBlocking: true, thirdPartyCookieBlocking: true, fingerprintingReduction: true, doNotTrack: true, stripTrackingParams: true, youtubeAdRemoval: true, youtubeAutoSkip: true, cookieBannerReject: true, wipeOnExit: true, searchSuggestions: false }],
                    ] as const).map(([name, patch]) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => void updateSettings({ privacy: { ...settings.privacy, ...patch } })}
                        className="py-1.5 rounded-lg text-[11px] font-semibold bg-[#7C3AED]/15 text-[#A78BFA] hover:bg-[#7C3AED]/30 transition-colors"
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  {([
                    ['youtubeAdRemoval', 'YouTube Ad Removal', 'Hide ad slots and banners on YouTube'],
                    ['youtubeAutoSkip', 'Auto-Skip YouTube Ads', 'Skip or fast-forward video ads automatically'],
                    ['cookieBannerReject', 'Auto-Reject Cookie Banners', 'Click "Reject all" on consent prompts'],
                    ['wipeOnExit', 'Wipe Data on Exit', 'Clear cookies, cache, storage and history when PRIVA closes'],
                    ['searchSuggestions', 'Online Search Suggestions', 'Send typed text to your search engine for suggestions (off = fully local)'],
                  ] as const).map(([key, label, description]) => (
                    <ToggleRow
                      key={key}
                      label={label}
                      description={description}
                      checked={settings.privacy[key]}
                      onChange={(val) =>
                        void updateSettings({ privacy: { ...settings.privacy, [key]: val } })
                      }
                    />
                  ))}
                </div>

                <div>
                  <ToggleRow
                    label="Ad Blocking"
                    description="Block known advertising networks and banners"
                    checked={settings.privacy.adBlocking}
                    onChange={(val) =>
                      void updateSettings({
                        privacy: { ...settings.privacy, adBlocking: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Tracker Blocking"
                    description="Block analytics scripts and cross-site tracking pixels"
                    checked={settings.privacy.trackerBlocking}
                    onChange={(val) =>
                      void updateSettings({
                        privacy: { ...settings.privacy, trackerBlocking: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Block Third-Party Cookies"
                    description="Prevent third-party domains from storing tracking cookies"
                    checked={settings.privacy.thirdPartyCookieBlocking}
                    onChange={(val) =>
                      void updateSettings({
                        privacy: { ...settings.privacy, thirdPartyCookieBlocking: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Fingerprinting Reduction"
                    description="Reduce canvas and device fingerprint surface"
                    checked={settings.privacy.fingerprintingReduction}
                    onChange={(val) =>
                      void updateSettings({
                        privacy: { ...settings.privacy, fingerprintingReduction: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Clean Tracking Links"
                    description="Strip utm_*, fbclid, gclid and similar tracking parameters from URLs"
                    checked={settings.privacy.stripTrackingParams}
                    onChange={(val) =>
                      void updateSettings({
                        privacy: { ...settings.privacy, stripTrackingParams: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Send Do Not Track (DNT) Header"
                    checked={settings.privacy.doNotTrack}
                    onChange={(val) =>
                      void updateSettings({
                        privacy: { ...settings.privacy, doNotTrack: val },
                      })
                    }
                  />
                </div>

                {/* DNS-over-HTTPS */}
                <div className="p-4 rounded-xl border border-purple-500/25 bg-purple-600/5 space-y-3">
                  <div>
                    <h3 className="text-xs font-bold">DNS-over-HTTPS (DoH)</h3>
                    <p className="text-[11px] text-[var(--priva-text-muted)] mt-0.5">
                      DoH encrypts domain name lookups over HTTPS so local networks and
                      intermediaries cannot easily read or tamper with your DNS queries.
                    </p>
                  </div>

                  <select
                    value={settings.privacy.dnsProvider}
                    onChange={(e) =>
                      void updateSettings({
                        privacy: {
                          ...settings.privacy,
                          dnsProvider: e.target.value as DnsProviderId,
                        },
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                  >
                    {Object.values(DNS_PROVIDERS).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.description}
                      </option>
                    ))}
                  </select>

                  {settings.privacy.dnsProvider === 'custom' && (
                    <input
                      type="url"
                      placeholder="https://dns.example.com/dns-query"
                      value={settings.privacy.customDohUrl}
                      onChange={(e) =>
                        void updateSettings({
                          privacy: { ...settings.privacy, customDohUrl: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Referrer Policy</label>
                    <select
                      value={settings.privacy.referrerPolicy}
                      onChange={(e) =>
                        void updateSettings({
                          privacy: {
                            ...settings.privacy,
                            referrerPolicy: e.target.value as PrivaSettings['privacy']['referrerPolicy'],
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                    >
                      <option value="strict-origin-when-cross-origin">
                        Strict Origin When Cross-Origin
                      </option>
                      <option value="no-referrer">No Referrer</option>
                      <option value="same-origin">Same Origin Only</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">WebRTC Policy</label>
                    <select
                      value={settings.privacy.webrtcPolicy}
                      onChange={(e) =>
                        void updateSettings({
                          privacy: {
                            ...settings.privacy,
                            webrtcPolicy: e.target.value as PrivaSettings['privacy']['webrtcPolicy'],
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                    >
                      <option value="disable_non_proxied_udp">
                        Disable Non-Proxied UDP (Recommended)
                      </option>
                      <option value="default">Default</option>
                    </select>
                  </div>
                </div>

                <div>
                  <ToggleRow
                    label="Auto-Clear Private Clipboard (30s)"
                    description="Clears copied links from Private Mode after 30 seconds"
                    checked={(settings.privacy.clipboardAutoClearSec ?? 30) > 0}
                    onChange={(val) =>
                      void updateSettings({
                        privacy: { ...settings.privacy, clipboardAutoClearSec: val ? 30 : 0 },
                      })
                    }
                  />
                  <ToggleRow
                    label="Auto-Refresh Filter Lists Weekly"
                    description="Keeps EasyList and EasyPrivacy rules up to date locally"
                    checked={settings.privacy.autoUpdateFilters ?? true}
                    onChange={(val) =>
                      void updateSettings({
                        privacy: { ...settings.privacy, autoUpdateFilters: val },
                      })
                    }
                  />
                </div>
              </div>
            )}

            {activeSection === 'security' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">Security &amp; Permissions</h2>

                <div>
                  <ToggleRow
                    label="Prefer HTTPS (HTTPS-First)"
                    description="Automatically upgrade HTTP connections to HTTPS when possible"
                    checked={settings.security.preferHttps}
                    onChange={(val) =>
                      void updateSettings({
                        security: { ...settings.security, preferHttps: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="HTTPS-Only Strict Mode"
                    description="Block unencrypted HTTP connections completely and only allow HTTPS"
                    checked={settings.security.httpsOnly}
                    onChange={(val) =>
                      void updateSettings({
                        security: { ...settings.security, httpsOnly: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Warn on Insecure HTTP"
                    description="Display a warning indicator on unencrypted HTTP pages"
                    checked={settings.security.warnInsecureHttp}
                    onChange={(val) =>
                      void updateSettings({
                        security: { ...settings.security, warnInsecureHttp: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Block Pop-up Windows"
                    description="Prevent websites from opening unsolicited pop-up windows"
                    checked={settings.security.blockPopups}
                    onChange={(val) =>
                      void updateSettings({
                        security: { ...settings.security, blockPopups: val },
                      })
                    }
                  />
                </div>

                <div className="pt-2">
                  <h3 className="text-xs font-bold mb-2">Saved Site Permissions</h3>
                  {permissions.length === 0 ? (
                    <p className="text-xs text-[var(--priva-text-muted)]">
                      No saved site permissions yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-52 overflow-y-auto">
                      {permissions.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--priva-bg)]/60 border border-[var(--priva-border)] text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-medium">{p.origin}</span>
                            <span className="text-[var(--priva-text-muted)] mx-2">•</span>
                            <span className="capitalize">{p.permission}</span>
                            <span
                              className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                p.decision === 'allow'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-red-500/15 text-red-400'
                              }`}
                            >
                              {p.decision}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const updated = await window.priva.permissions.delete(p.id);
                              setPermissions(updated);
                            }}
                            className="text-[var(--priva-text-muted)] hover:text-red-400 p-1"
                            title="Revoke permission"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeSection === 'appearance' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">Appearance</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Theme</label>
                    <select
                      value={settings.appearance.theme}
                      onChange={(e) =>
                        void updateSettings({
                          appearance: {
                            ...settings.appearance,
                            theme: e.target.value as ThemeMode,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                    >
                      <option value="dark">Dark</option>
                      <option value="light">Light</option>
                      <option value="amoled">AMOLED Black</option>
                      <option value="safari">Safari Light</option>
                      <option value="system">System</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">New Tab Wallpaper</label>
                    <select
                      value={settings.appearance.wallpaper}
                      onChange={(e) =>
                        void updateSettings({
                          appearance: { ...settings.appearance, wallpaper: e.target.value },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                    >
                      <option value="aurora">Aurora Violet</option>
                      <option value="nebula">Deep Nebula</option>
                      <option value="obsidian">Obsidian</option>
                      <option value="minimal">Minimal Glow</option>
                      <option value="lagoon">Blue Lagoon</option>
                      <option value="dusk">Violet Dusk</option>
                      <option value="rose">Rose Horizon</option>
                      <option value="forest">Quiet Forest</option>
                      <option value="daily">Daily Rotation</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Tab Layout</label>
                    <select
                      value={settings.appearance.tabLayout}
                      onChange={(e) =>
                        void updateSettings({
                          appearance: {
                            ...settings.appearance,
                            tabLayout: e.target.value as 'horizontal' | 'vertical',
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                    >
                      <option value="horizontal">Horizontal</option>
                      <option value="vertical">Vertical</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Mobile Address Bar Position
                    </label>
                    <select
                      value={settings.appearance.omniboxPosition}
                      onChange={(e) =>
                        void updateSettings({
                          appearance: {
                            ...settings.appearance,
                            omniboxPosition: e.target.value as 'auto' | 'top' | 'bottom',
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                    >
                      <option value="auto">Automatic (bottom on phones, top on tablets)</option>
                      <option value="top">Top</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </div>
                </div>

                <div>
                  <ToggleRow
                    label="Show Bookmarks Bar"
                    checked={settings.appearance.showBookmarkBar}
                    onChange={(val) =>
                      void updateSettings({
                        appearance: { ...settings.appearance, showBookmarkBar: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Show Sidebar Rail"
                    checked={settings.appearance.showSidebar}
                    onChange={(val) =>
                      void updateSettings({
                        appearance: { ...settings.appearance, showSidebar: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Compact Tab Bar"
                    checked={settings.appearance.compactMode}
                    onChange={(val) =>
                      void updateSettings({
                        appearance: { ...settings.appearance, compactMode: val },
                      })
                    }
                  />
                  <ToggleRow
                    label="Force Dark Mode on Websites"
                    checked={settings.appearance.forceDarkSites}
                    onChange={(val) =>
                      void updateSettings({
                        appearance: { ...settings.appearance, forceDarkSites: val },
                      })
                    }
                  />
                </div>
              </div>
            )}

            {activeSection === 'themes' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">Themes</h2>
                <ThemePicker settings={settings} onChange={updateSettings} />
              </div>
            )}

            {activeSection === 'player' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">PRIVA Media Player</h2>

                <div>
                  <label className="block text-xs font-medium mb-1">Default Playback Speed</label>
                  <select
                    value={settings.player.defaultSpeed}
                    onChange={(e) =>
                      void updateSettings({
                        player: { ...settings.player, defaultSpeed: Number(e.target.value) },
                      })
                    }
                    className="w-48 px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((spd) => (
                      <option key={spd} value={spd}>
                        {spd}x
                      </option>
                    ))}
                  </select>
                </div>

                <ToggleRow
                  label="Autoplay Media"
                  checked={settings.player.autoplay}
                  onChange={(val) =>
                    void updateSettings({
                      player: { ...settings.player, autoplay: val },
                    })
                  }
                />
                <ToggleRow
                  label="Enable Subtitles by Default"
                  checked={settings.player.subtitlesEnabled}
                  onChange={(val) =>
                    void updateSettings({
                      player: { ...settings.player, subtitlesEnabled: val },
                    })
                  }
                />
              </div>
            )}

            {activeSection === 'advanced' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">Advanced</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await window.priva.settings.exportJson();
                      if (res.exported) showToast('Settings exported.');
                    }}
                    className="flex items-center justify-center gap-2 p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 hover:bg-[var(--priva-bg)] text-xs font-medium transition-colors"
                  >
                    <Download className="w-4 h-4 text-purple-400" />
                    Export Settings (JSON)
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const res = await window.priva.settings.importJson();
                      if (res.imported) {
                        const fresh = await window.priva.settings.get();
                        setSettings(fresh);
                        showToast('Settings imported.');
                      }
                    }}
                    className="flex items-center justify-center gap-2 p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 hover:bg-[var(--priva-bg)] text-xs font-medium transition-colors"
                  >
                    <Upload className="w-4 h-4 text-purple-400" />
                    Import Settings (JSON)
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleOpenDevTools()}
                    className="flex items-center justify-center gap-2 p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 hover:bg-[var(--priva-bg)] text-xs font-medium transition-colors"
                  >
                    <Terminal className="w-4 h-4 text-purple-400" />
                    Open Developer Tools
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const pass = window.prompt('Enter passphrase to encrypt backup (.priva):');
                      if (!pass) return;
                      try {
                        const [bm, sc] = await Promise.all([
                          window.priva.bookmarks.list(),
                          window.priva.shortcuts.get(),
                        ]);
                        const payload = JSON.stringify({
                          version: 1,
                          exportedAt: Date.now(),
                          settings,
                          bookmarks: bm,
                          shortcuts: sc,
                        });
                        const encrypted = await encryptPrivaPayload(new TextEncoder().encode(payload), pass);
                        const copy = new Uint8Array(encrypted.byteLength);
                        copy.set(encrypted);
                        const blob = new Blob([copy.buffer], { type: 'application/octet-stream' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `priva-backup-${new Date().toISOString().slice(0, 10)}.priva`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
                        showToast('Encrypted .priva backup saved.');
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'Encrypted backup failed.');
                      }
                    }}
                    className="flex items-center justify-center gap-2 p-3 rounded-xl border border-purple-500/35 bg-purple-600/15 hover:bg-purple-600/25 text-xs font-semibold text-purple-300 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Encrypted Backup (.priva)
                  </button>

                  <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-purple-500/35 bg-purple-600/15 hover:bg-purple-600/25 text-xs font-semibold text-purple-300 transition-colors cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>Restore Encrypted (.priva)</span>
                    <input
                      type="file"
                      accept=".priva,application/octet-stream"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        const pass = window.prompt('Enter backup passphrase to decrypt:');
                        if (!pass) return;
                        try {
                          const plain = await decryptPrivaPayload(new Uint8Array(await file.arrayBuffer()), pass);
                          const parsed = JSON.parse(new TextDecoder().decode(plain)) as {
                            settings?: Partial<PrivaSettings>;
                            shortcuts?: Array<{ id: string; title: string; url: string }>;
                            bookmarks?: Array<{ title: string; url: string; folder: string; favicon?: string }>;
                          };
                          if (parsed.settings) {
                            const updated = await window.priva.settings.update(parsed.settings);
                            setSettings(updated);
                          }
                          if (Array.isArray(parsed.shortcuts)) {
                            await window.priva.shortcuts.save(parsed.shortcuts);
                          }
                          if (Array.isArray(parsed.bookmarks)) {
                            for (const bm of parsed.bookmarks) {
                              if (bm.url && bm.title) {
                                await window.priva.bookmarks.add({
                                  title: bm.title,
                                  url: bm.url,
                                  folder: bm.folder || 'Bookmarks',
                                  favicon: bm.favicon,
                                });
                              }
                            }
                          }
                          showToast('Encrypted backup restored.');
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Invalid passphrase or backup.');
                        }
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={async () => {
                      const reset = await window.priva.settings.reset();
                      setSettings(reset);
                      showToast('Settings reset to defaults.');
                    }}
                    className="flex items-center justify-center gap-2 p-3 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-xs font-semibold text-red-400 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reset Browser Settings
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
