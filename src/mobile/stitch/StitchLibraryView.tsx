import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Download,
  ExternalLink,
  Folder,
  History,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { BookmarkItem, DownloadItemInfo, FilterListInfo, HistoryEntry, PrivacyStats, PrivaSettings } from '../../shared/types';
import { getHostnameSafe } from '../../shared/url';
import { SiteFavicon } from '../../renderer/components/SiteFavicon';
import { StitchHeader, StitchSwitch } from './StitchControls';

const DOH_LABELS: Record<string, string> = {
  cloudflare: 'DoH Cloudflare',
  quad9: 'DoH Quad9',
  mullvad: 'DoH Mullvad',
  custom: 'DoH Custom',
  off: 'System DNS',
};

export function StitchPrivacyView({
  stats,
  settings,
  currentHost,
  siteBlockedCount,
  onUpdateSettings,
  onBack,
  onHome,
  onToast,
}: {
  stats: PrivacyStats;
  settings: PrivaSettings;
  currentHost: string;
  siteBlockedCount: number;
  onUpdateSettings: (patch: Partial<PrivaSettings>) => Promise<void>;
  onBack: () => void;
  onHome: () => void;
  onToast: (msg: string) => void;
}) {
  const totalAds = stats.adsBlocked;
  const totalTrackers = stats.trackersBlocked;
  const [filterLists, setFilterLists] = useState<FilterListInfo[]>([]);
  const [updatingLists, setUpdatingLists] = useState(false);

  useEffect(() => {
    void window.priva.privacy.getFilterLists().then(setFilterLists).catch(() => {});
  }, []);

  const latestUpdate = Math.max(0, ...filterLists.map((l) => l.lastUpdated || 0));
  const enabledLists = filterLists.filter((l) => l.enabled);
  const ytShield = stats.youtubeShield;
  const freshnessLabel =
    latestUpdate > 0
      ? (() => {
          const hrs = Math.max(0, Math.round((Date.now() - latestUpdate) / 3600000));
          return hrs < 1 ? 'Updated <1h ago' : hrs < 24 ? `Updated ${hrs}h ago` : new Date(latestUpdate).toLocaleDateString();
        })()
      : 'Built-in lists';

  return (
    <div className="flex-1 min-h-0 flex flex-col st-fade-in">
      <StitchHeader title="Privacy Dashboard" onBack={onBack} onHome={onHome} />
      <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-6 space-y-4 max-w-3xl mx-auto w-full">
        {/* Hero Protection Card */}
        <div className="st-card rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border st-shield-pulse"
              style={{
                backgroundColor: 'var(--st-primary-container)',
                borderColor: 'var(--st-private-border)',
              }}
            >
              <ShieldCheck className="w-5 h-5" style={{ color: 'var(--st-primary)' }} />
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold">Protection Active</div>
              <div className="text-xs text-[var(--st-text-muted)] truncate">
                {settings.privacy.adBlocking ? 'EasyList + EasyPrivacy' : 'Ad block off'} ·{' '}
                {DOH_LABELS[settings.privacy.dnsProvider] || 'DoH Cloudflare'}
              </div>
            </div>
          </div>
          <span
            className="px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0"
            style={{
              color: 'var(--st-success)',
              borderColor: 'rgba(34, 197, 94, 0.35)',
              backgroundColor: 'rgba(34, 197, 94, 0.08)',
            }}
          >
            On
          </span>
        </div>

        {/* 2-Col Stat Cards + Zero-Tracker Empty State */}
        <div className="grid grid-cols-2 gap-3">
          <div className="st-card rounded-2xl p-4 space-y-1">
            <div className="text-xs text-[var(--st-text-muted)]">Ads Blocked</div>
            <div className="text-2xl font-bold tabular-nums st-digit-roll">{totalAds.toLocaleString()}</div>
            <div className="text-[11px] font-medium" style={{ color: 'var(--st-primary)' }}>
              EasyList · {freshnessLabel}
            </div>
          </div>
          <div className="st-card rounded-2xl p-4 space-y-1">
            <div className="text-xs text-[var(--st-text-muted)]">Trackers Blocked</div>
            <div className="text-2xl font-bold tabular-nums st-digit-roll">{totalTrackers.toLocaleString()}</div>
            <div className="text-[11px] font-medium" style={{ color: 'var(--st-primary)' }}>
              EasyPrivacy · {enabledLists.length || 4} lists
            </div>
          </div>
        </div>

        {totalAds + totalTrackers === 0 && (
          <div className="st-card rounded-2xl p-3.5 text-xs text-[var(--st-text-muted)] flex items-center justify-between gap-3">
            <span>No trackers or ads intercepted on this host yet — clean session.</span>
            <span className="shrink-0 font-semibold" style={{ color: 'var(--st-success)' }}>Clean</span>
          </div>
        )}

        {/* Per-Site Shield Presets */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-semibold text-[var(--st-text-muted)]">Shield Preset</span>
            <span className="text-[11px] st-mono text-[var(--st-text-subtle)] truncate max-w-[160px]">
              {currentHost || 'Global'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: 'strict',
                  label: 'Strict',
                  active:
                    settings.privacy.adBlocking &&
                    settings.privacy.trackerBlocking &&
                    settings.privacy.thirdPartyCookieBlocking &&
                    settings.privacy.fingerprintingReduction,
                  patch: {
                    privacy: {
                      ...settings.privacy,
                      adBlocking: true,
                      trackerBlocking: true,
                      thirdPartyCookieBlocking: true,
                      fingerprintingReduction: true,
                    },
                    security: { ...settings.security, blockPopups: true },
                  },
                },
                {
                  id: 'balanced',
                  label: 'Balanced',
                  active:
                    settings.privacy.adBlocking &&
                    settings.privacy.trackerBlocking &&
                    !settings.privacy.fingerprintingReduction,
                  patch: {
                    privacy: {
                      ...settings.privacy,
                      adBlocking: true,
                      trackerBlocking: true,
                      thirdPartyCookieBlocking: true,
                      fingerprintingReduction: false,
                    },
                    security: { ...settings.security, blockPopups: true },
                  },
                },
                {
                  id: 'safe',
                  label: 'Safe Mode',
                  active: !settings.privacy.adBlocking && !settings.privacy.trackerBlocking,
                  patch: {
                    privacy: {
                      ...settings.privacy,
                      adBlocking: false,
                      trackerBlocking: false,
                      thirdPartyCookieBlocking: false,
                      fingerprintingReduction: false,
                    },
                    security: { ...settings.security, blockPopups: false },
                  },
                },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => void onUpdateSettings(preset.patch)}
                className="h-9 rounded-xl text-xs font-semibold border transition-colors mobile-touch"
                style={
                  preset.active
                    ? {
                        backgroundColor: 'var(--st-primary)',
                        borderColor: 'var(--st-primary)',
                        color: '#0A0A0D',
                      }
                    : {
                        backgroundColor: 'var(--st-surface-low)',
                        borderColor: 'var(--st-border)',
                        color: 'var(--st-text-muted)',
                      }
                }
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Current Site Controls */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-semibold text-[var(--st-text-muted)]">Current Site Controls</span>
            <span className="text-[11px] st-mono text-[var(--st-text-subtle)] truncate max-w-[160px]">
              {currentHost || 'priva://newtab'}
            </span>
          </div>
          <div className="st-card rounded-2xl divide-y divide-[var(--st-border)]">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="text-sm font-medium">Block Popups &amp; Redirects</div>
                <div className="text-xs text-[var(--st-text-muted)]">Stop popunders and forced redirects</div>
              </div>
              <StitchSwitch
                checked={settings.security.blockPopups}
                onChange={(v) =>
                  void onUpdateSettings({ security: { ...settings.security, blockPopups: v } })
                }
                label="Block Popups"
              />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="text-sm font-medium">Strip Tracking Parameters</div>
                <div className="text-xs text-[var(--st-text-muted)]">Clean utm_*, fbclid, and gclid</div>
              </div>
              <StitchSwitch
                checked={settings.privacy.stripTrackingParams}
                onChange={(v) =>
                  void onUpdateSettings({ privacy: { ...settings.privacy, stripTrackingParams: v } })
                }
                label="Strip Tracking Parameters"
              />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="text-sm font-medium">Fingerprinting Reduction</div>
                <div className="text-xs text-[var(--st-text-muted)]">Block third-party cookies &amp; telemetry</div>
              </div>
              <StitchSwitch
                checked={settings.privacy.thirdPartyCookieBlocking}
                onChange={(v) =>
                  void onUpdateSettings({
                    privacy: { ...settings.privacy, thirdPartyCookieBlocking: v, fingerprintingReduction: v },
                  })
                }
                label="Fingerprinting Reduction"
              />
            </div>
          </div>
        </div>

        {/* Matched Rules / This Tab */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-semibold text-[var(--st-text-muted)]">
              Session Shield Summary
            </span>
            <span className="text-[11px] text-[var(--st-text-subtle)]">This tab: {siteBlockedCount}</span>
          </div>
          <div className="st-card rounded-2xl divide-y divide-[var(--st-border)]">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="text-xs st-mono truncate">||ads &amp; analytics network rules</div>
                <div className="text-[11px] text-[var(--st-text-muted)]">EasyList · EasyPrivacy · PRIVA Core</div>
              </div>
              <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--st-error)' }}>
                {settings.privacy.adBlocking ? 'Active' : 'Paused'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="text-xs st-mono truncate">Popup &amp; Redirect Analyzer</div>
                <div className="text-[11px] text-[var(--st-text-muted)]">Strict anti-popunder &amp; VAST filter</div>
              </div>
              <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--st-success)' }}>
                {settings.security.blockPopups ? 'Protected' : 'Off'}
              </span>
            </div>
          </div>
        </div>

        {/* YouTube Shield — Native Mode Diagnostics */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-semibold text-[var(--st-text-muted)]">
              YouTube Shield Diagnostics
            </span>
            <button
              type="button"
              disabled={updatingLists}
              onClick={async () => {
                setUpdatingLists(true);
                try {
                  setFilterLists(await window.priva.privacy.updateFilterLists());
                } finally {
                  setUpdatingLists(false);
                }
              }}
              className="text-[11px] font-semibold"
              style={{ color: 'var(--st-primary)' }}
            >
              {updatingLists ? 'Updating...' : 'Update Lists'}
            </button>
          </div>
          <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] text-xs">
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[var(--st-text-muted)]">Active Subscriptions</span>
              <span className="font-semibold tabular-nums">
                {enabledLists.length} / {filterLists.length || 4}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[var(--st-text-muted)]">Last Filter Update</span>
              <span className="st-mono text-[11px]">{freshnessLabel}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[var(--st-text-muted)]">YT Ad Requests Blocked</span>
              <span className="font-semibold tabular-nums">{ytShield?.adsBlocked ?? 0}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[var(--st-text-muted)]">Filter Errors</span>
              <span className="font-semibold tabular-nums">{ytShield?.filterErrors?.length ?? 0}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-[var(--st-text-muted)]">Player Compatibility</span>
              <span
                className="font-semibold capitalize"
                style={{
                  color:
                    ytShield?.playerStatus === 'safe-mode'
                      ? 'var(--st-warning)'
                      : ytShield?.playerStatus === 'healthy'
                      ? 'var(--st-success)'
                      : 'var(--st-text-muted)',
                }}
              >
                {ytShield?.playerStatus ?? 'idle'}
              </span>
            </div>
          </div>
        </div>

        {/* Blocked Requests Live Audit Log */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-semibold text-[var(--st-text-muted)]">
              Blocked Requests Log
            </span>
            {currentHost && (
              <button
                type="button"
                onClick={async () => {
                  await window.priva.privacy.toggleAllowlist(`https://${currentHost}`);
                  onToast(`Toggled allowlist for ${currentHost}`);
                }}
                className="text-[11px] font-semibold"
                style={{ color: 'var(--st-primary)' }}
              >
                Allow / Block {currentHost}
              </button>
            )}
          </div>
          {(() => {
            const recent = (stats.recentBlocked || [])
              .filter((ev) => !currentHost || ev.siteOrigin.includes(currentHost))
              .slice(-8)
              .reverse();
            if (recent.length === 0) {
              return (
                <div className="st-card rounded-2xl p-3.5 text-xs text-[var(--st-text-muted)]">
                  No blocked requests logged for this view yet.
                </div>
              );
            }
            return (
              <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] text-xs">
                {recent.map((ev, idx) => (
                  <div key={`${ev.domain}-${ev.timestamp}-${idx}`} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <div className="st-mono text-[11px] font-medium truncate">{ev.domain}</div>
                      <div className="text-[10px] text-[var(--st-text-muted)] truncate">{ev.rule || ev.category}</div>
                    </div>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase shrink-0"
                      style={{ backgroundColor: 'var(--st-primary-container)', color: 'var(--st-on-primary-container)' }}
                    >
                      {ev.category}
                    </span>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* One-Tap Reset Site Rules */}
        <button
          type="button"
          onClick={async () => {
            await onUpdateSettings({
              privacy: {
                ...settings.privacy,
                adBlocking: true,
                trackerBlocking: true,
                thirdPartyCookieBlocking: true,
                fingerprintingReduction: false,
                cosmeticDisabledOrigins: [],
              },
            });
            onToast('Site rules reset to balanced defaults');
          }}
          className="w-full h-11 rounded-2xl st-card text-xs font-semibold flex items-center justify-center gap-2 mobile-touch"
          style={{ color: 'var(--st-text)' }}
        >
          Reset Site Rules &amp; Overrides
        </button>
      </main>
    </div>
  );
}

export function StitchBookmarksView({
  bookmarks,
  onOpenUrl,
  onRefresh,
  onBack,
  onHome,
  onToast,
}: {
  bookmarks: BookmarkItem[];
  onOpenUrl: (url: string) => void;
  onRefresh: () => Promise<void>;
  onBack: () => void;
  onHome: () => void;
  onToast: (msg: string) => void;
}) {
  const [filter, setFilter] = useState('');
  const [folder, setFolder] = useState<string>('All');
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');

  const folders = useMemo(() => {
    const unique = Array.from(new Set(bookmarks.map((b) => b.folder || 'Bookmarks')));
    return ['All', ...unique];
  }, [bookmarks]);

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return bookmarks.filter((b) => {
      if (folder !== 'All' && (b.folder || 'Bookmarks') !== folder) return false;
      if (!q) return true;
      return b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q);
    });
  }, [bookmarks, filter, folder]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    await window.priva.bookmarks.add({
      title: title.trim() || getHostnameSafe(normalized) || normalized,
      url: normalized,
      folder: folder === 'All' ? 'Bookmarks' : folder,
    });
    setTitle('');
    setUrl('');
    setShowAdd(false);
    await onRefresh();
    onToast('Bookmark saved');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col st-fade-in">
      <StitchHeader
        title="Bookmarks"
        onBack={onBack}
        onHome={onHome}
        rightSlot={
          <button
            type="button"
            onClick={() => setShowAdd((p) => !p)}
            className="h-9 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 text-[#0A0A0D] mobile-touch"
            style={{ backgroundColor: 'var(--st-primary)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        }
      />

      <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-6 space-y-4 max-w-3xl mx-auto w-full">
        <div className="flex items-center gap-2.5 px-3.5 h-11 rounded-full st-card">
          <Search className="w-4 h-4 text-[var(--st-text-muted)] shrink-0" />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search bookmarks..."
            className="flex-1 bg-transparent text-sm focus:outline-none text-[var(--st-text)]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {folders.map((f) => {
            const active = folder === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFolder(f)}
                className="h-8 px-3.5 rounded-full text-xs font-medium shrink-0 border transition-colors"
                style={
                  active
                    ? { backgroundColor: 'var(--st-primary)', borderColor: 'var(--st-primary)', color: '#0A0A0D' }
                    : { backgroundColor: 'var(--st-surface-low)', borderColor: 'var(--st-border)', color: 'var(--st-text-muted)' }
                }
              >
                {f}
              </button>
            );
          })}
        </div>

        {showAdd && (
          <form onSubmit={(e) => void handleAdd(e)} className="st-card rounded-2xl p-3.5 space-y-2.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs"
            />
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-xs font-semibold text-[#0A0A0D]"
              style={{ backgroundColor: 'var(--st-primary)' }}
            >
              Save Bookmark
            </button>
          </form>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--st-text-muted)]">
          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--st-primary)' }} />
          <span>Synced locally</span>
        </div>

        {visible.length === 0 ? (
          <div className="st-card rounded-2xl p-6 text-center text-xs text-[var(--st-text-muted)]">
            <Bookmark className="w-6 h-6 mx-auto mb-2" style={{ color: 'var(--st-primary)' }} />
            No bookmarks yet.
          </div>
        ) : (
          <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
            {visible.map((b) => (
              <div key={b.id} className="flex items-center gap-2 pl-3.5 pr-1.5 py-2">
                <button
                  type="button"
                  onClick={() => onOpenUrl(b.url)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left mobile-touch min-h-[44px]"
                >
                  <div className="st-favicon-pill w-9 h-9">
                    <SiteFavicon url={b.url} favicon={b.favicon} title={b.title} size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{b.title}</div>
                    <div className="text-[11px] st-mono text-[var(--st-text-muted)] truncate">{b.url}</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await window.priva.bookmarks.delete(b.id);
                    await onRefresh();
                    onToast('Bookmark removed');
                  }}
                  aria-label="Delete bookmark"
                  className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--st-text-muted)] hover:text-red-400 mobile-touch shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export function StitchHistoryView({
  history,
  onOpenUrl,
  onRefresh,
  onBack,
  onHome,
  onToast,
}: {
  history: HistoryEntry[];
  onOpenUrl: (url: string) => void;
  onRefresh: () => Promise<void>;
  onBack: () => void;
  onHome: () => void;
  onToast: (msg: string) => void;
}) {
  const [filter, setFilter] = useState('');

  const grouped = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const filtered = history.filter(
      (h) => !q || h.title.toLowerCase().includes(q) || h.url.toLowerCase().includes(q)
    );
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();
    const today: HistoryEntry[] = [];
    const earlier: HistoryEntry[] = [];
    for (const item of filtered) {
      if (item.visitedAt >= todayMs) today.push(item);
      else earlier.push(item);
    }
    return { today, earlier };
  }, [history, filter]);

  const renderGroup = (label: string, items: HistoryEntry[], live = false) =>
    items.length > 0 && (
      <section className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-xs font-semibold text-[var(--st-text-muted)]">{label}</span>
          {live && (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--st-text-muted)]">
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--st-primary)' }} />
              Live log
            </span>
          )}
        </div>
        <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-2 pl-3.5 pr-1.5 py-2">
              <button
                type="button"
                onClick={() => onOpenUrl(item.url)}
                className="flex-1 min-w-0 flex items-center gap-3 text-left mobile-touch min-h-[44px]"
              >
                <div className="st-favicon-pill w-8 h-8">
                  <SiteFavicon url={item.url} favicon={item.favicon} title={item.title} size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{item.title || item.url}</div>
                  <div className="text-[11px] st-mono text-[var(--st-text-muted)] truncate">
                    {getHostnameSafe(item.url) || item.url} ·{' '}
                    {new Date(item.visitedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await window.priva.history.delete(item.id);
                  await onRefresh();
                }}
                aria-label="Remove entry"
                className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--st-text-muted)] mobile-touch shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    );

  return (
    <div className="flex-1 min-h-0 flex flex-col st-fade-in">
      <StitchHeader
        title="History"
        onBack={onBack}
        onHome={onHome}
        rightSlot={
          history.length > 0 ? (
            <button
              type="button"
              onClick={async () => {
                await window.priva.history.clearRange('all');
                await onRefresh();
                onToast('History cleared');
              }}
              className="h-9 px-3.5 rounded-full text-xs font-semibold border mobile-touch"
              style={{
                backgroundColor: 'var(--st-error-container)',
                borderColor: 'rgba(239, 68, 68, 0.35)',
                color: 'var(--st-on-error-container)',
              }}
            >
              Clear
            </button>
          ) : null
        }
      />

      <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-6 space-y-4 max-w-3xl mx-auto w-full">
        <div className="flex items-center gap-2.5 px-3.5 h-11 rounded-full st-card">
          <Search className="w-4 h-4 text-[var(--st-text-muted)] shrink-0" />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search history..."
            className="flex-1 bg-transparent text-sm focus:outline-none text-[var(--st-text)]"
          />
        </div>

        {grouped.today.length === 0 && grouped.earlier.length === 0 ? (
          <div className="st-card rounded-2xl p-6 text-center text-xs text-[var(--st-text-muted)]">
            <History className="w-6 h-6 mx-auto mb-2" style={{ color: 'var(--st-primary)' }} />
            No browsing history.
          </div>
        ) : (
          <>
            {renderGroup('Today', grouped.today, true)}
            {renderGroup('Earlier', grouped.earlier, false)}
          </>
        )}
      </main>
    </div>
  );
}

export function StitchDownloadsView({
  onBack,
  onHome,
  onToast,
}: {
  onBack: () => void;
  onHome: () => void;
  onToast: (msg: string) => void;
}) {
  const [items, setItems] = useState<DownloadItemInfo[]>([]);

  useEffect(() => {
    void window.priva.downloads.list().then(setItems).catch(() => {});
    return window.priva.downloads.onUpdated((next) => setItems(next));
  }, []);

  const inProgress = items.filter((d) => d.state === 'progressing');
  const completed = items.filter((d) => d.state !== 'progressing');

  return (
    <div className="flex-1 min-h-0 flex flex-col st-fade-in">
      <StitchHeader
        title="Downloads"
        subtitle="/Downloads"
        onBack={onBack}
        onHome={onHome}
        rightSlot={
          items.length > 0 ? (
            <button
              type="button"
              onClick={async () => {
                await window.priva.downloads.clearHistory();
                setItems([]);
                onToast('Download list cleared');
              }}
              className="h-9 px-3 rounded-full st-card text-xs font-semibold"
            >
              Clear
            </button>
          ) : null
        }
      />

      <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-6 space-y-4 max-w-3xl mx-auto w-full">
        {items.length === 0 ? (
          <div className="st-card rounded-2xl p-6 text-center text-xs text-[var(--st-text-muted)]">
            <Download className="w-6 h-6 mx-auto mb-2" style={{ color: 'var(--st-primary)' }} />
            No downloads yet.
          </div>
        ) : (
          <>
            {inProgress.length > 0 && (
              <section className="space-y-2">
                <span className="text-xs font-semibold text-[var(--st-text-muted)]">In Progress</span>
                {inProgress.map((dl) => {
                  const pct =
                    dl.totalBytes > 0 ? Math.min(100, Math.round((dl.receivedBytes / dl.totalBytes) * 100)) : 20;
                  return (
                    <div key={dl.id} className="st-card rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                            style={{ backgroundColor: 'var(--st-primary-container)' }}
                          >
                            <Download className="w-4 h-4" style={{ color: 'var(--st-primary)' }} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{dl.filename}</div>
                            <div className="text-[11px] st-mono text-[var(--st-text-muted)]">
                              {(dl.receivedBytes / 1048576).toFixed(1)} MB · {pct}%
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void window.priva.downloads.cancel(dl.id)}
                          aria-label="Cancel"
                          className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--st-text-muted)] mobile-touch"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--st-surface)] overflow-hidden">
                        <div className="h-full bg-[var(--st-primary)] st-fluid-progress rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {completed.length > 0 && (
              <section className="space-y-2.5">
                <span className="text-xs font-semibold text-[var(--st-text-muted)]">
                  Completed &amp; Interrupted
                </span>
                {completed.map((dl) => {
                  const isFailed = dl.state === 'interrupted' || dl.state === 'cancelled';
                  return (
                    <div key={dl.id} className="st-card rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: isFailed ? 'var(--st-error-container)' : 'var(--st-surface)',
                              borderColor: isFailed ? 'rgba(239, 68, 68, 0.35)' : 'var(--st-border)',
                            }}
                          >
                            <Folder
                              className="w-4 h-4"
                              style={{ color: isFailed ? 'var(--st-error)' : 'var(--st-primary)' }}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{dl.filename}</div>
                            <div className="text-[11px] st-mono text-[var(--st-text-muted)]">
                              {dl.totalBytes > 0 ? `${(dl.totalBytes / 1048576).toFixed(1)} MB` : 'Saved'} ·{' '}
                              <span style={{ color: isFailed ? 'var(--st-error)' : 'inherit' }}>{dl.state}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {isFailed ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (dl.url) {
                                void window.priva.tabs.create({ url: dl.url });
                                onToast('Retrying download...');
                              }
                            }}
                            className="flex-1 h-11 rounded-xl text-xs font-semibold text-[#0A0A0D] flex items-center justify-center gap-1.5 mobile-touch"
                            style={{ backgroundColor: 'var(--st-primary)' }}
                          >
                            <span>Retry Download</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => void window.priva.downloads.openFile(dl.id)}
                              className="flex-1 h-11 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs font-medium flex items-center justify-center gap-1.5 mobile-touch"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Open file</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void window.priva.downloads.showInFolder(dl.id)}
                              className="h-11 px-4 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs font-medium mobile-touch"
                            >
                              Folder
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
