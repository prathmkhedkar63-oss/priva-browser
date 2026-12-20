import React, { useEffect, useState } from 'react';
import {
  Search,
  Plus,
  X,
  Shield,
  Sun,
  Moon,
  Bookmark,
  SlidersHorizontal,
  History,
} from 'lucide-react';
import type {
  HistoryEntry,
  PrivaSettings,
  PrivacyStats,
  ShortcutItem,
} from '../../shared/types';
import { SEARCH_ENGINES } from '../../shared/defaults';
import { getEngineColor, getEngineShortLabel } from '../../shared/favicons';
import { SiteFavicon } from '../components/SiteFavicon';
import { Button, IconButton } from '../ui';
import privaLogo from '../../../assets/priva-logo.svg';

export interface NewTabPageProps {
  activeTabId?: string;
  onNavigate?: (input: string) => void;
}

const WALLPAPER_PRESETS: Record<string, { label: string; className: string }> = {
  aurora: {
    label: 'Aurora Violet',
    className:
      'bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.28)_0%,_rgba(168,85,247,0.12)_38%,_var(--priva-bg)_75%)]',
  },
  nebula: {
    label: 'Deep Nebula',
    className:
      'bg-[radial-gradient(circle_at_20%_20%,_rgba(168,85,247,0.25),_transparent_45%),radial-gradient(circle_at_80%_75%,_rgba(124,58,237,0.22),_transparent_50%)]',
  },
  obsidian: {
    label: 'Obsidian',
    className: 'bg-[var(--priva-bg)]',
  },
  minimal: {
    label: 'Minimal Glow',
    className:
      'bg-[linear-gradient(180deg,_rgba(124,58,237,0.12)_0%,_var(--priva-bg)_55%)]',
  },
  lagoon: {
    label: 'Blue Lagoon',
    className:
      'bg-[radial-gradient(ellipse_at_15%_15%,_rgba(14,165,233,0.24),_transparent_48%),radial-gradient(ellipse_at_85%_85%,_rgba(20,184,166,0.18),_var(--priva-bg)_65%)]',
  },
  dusk: {
    label: 'Violet Dusk',
    className:
      'bg-[radial-gradient(ellipse_at_50%_0%,_rgba(192,132,252,0.26),_transparent_52%),linear-gradient(180deg,_rgba(30,27,75,0.18),_var(--priva-bg)_80%)]',
  },
  rose: {
    label: 'Rose Horizon',
    className:
      'bg-[radial-gradient(ellipse_at_20%_80%,_rgba(244,63,94,0.18),_transparent_48%),radial-gradient(ellipse_at_90%_15%,_rgba(217,70,239,0.2),_var(--priva-bg)_70%)]',
  },
  forest: {
    label: 'Quiet Forest',
    className:
      'bg-[radial-gradient(ellipse_at_80%_10%,_rgba(16,185,129,0.2),_transparent_48%),radial-gradient(ellipse_at_15%_85%,_rgba(34,197,94,0.12),_var(--priva-bg)_70%)]',
  },
  daily: {
    label: 'Daily Rotation',
    className: 'bg-[var(--priva-bg)]',
  },
};

const DAILY_WALLPAPERS = ['aurora', 'nebula', 'lagoon', 'dusk', 'rose', 'forest'];

export const NewTabPage: React.FC<NewTabPageProps> = ({ activeTabId, onNavigate }) => {
  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [settings, setSettings] = useState<PrivaSettings | null>(null);
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>([]);
  const [recentHistory, setRecentHistory] = useState<HistoryEntry[]>([]);
  const [stats, setStats] = useState<PrivacyStats | null>(null);
  const [showAddShortcut, setShowAddShortcut] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [showQuickSettings, setShowQuickSettings] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void window.priva.settings.get().then(setSettings).catch(() => {});
    void window.priva.shortcuts.get().then(setShortcuts).catch(() => {});
    void window.priva.history.list(6).then(setRecentHistory).catch(() => {});
    void window.priva.privacy.getStats().then(setStats).catch(() => {});

    const unsub = window.priva.privacy.onStatsUpdated(setStats);
    return unsub;
  }, []);

  const navigate = async (target: string) => {
    if (onNavigate) {
      onNavigate(target);
      return;
    }
    if (activeTabId) {
      await window.priva.tabs.navigate(activeTabId, target);
      return;
    }
    const tabs = await window.priva.tabs.list();
    const active = tabs.find((t) => t.active) ?? tabs[0];
    if (active) {
      await window.priva.tabs.navigate(active.id, target);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    void navigate(query.trim());
  };

  const handleAddShortcut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) return;
    const normalizedUrl =
      newUrl.startsWith('http://') || newUrl.startsWith('https://')
        ? newUrl.trim()
        : `https://${newUrl.trim()}`;
    const updated = [
      ...shortcuts,
      { id: `sc-${Date.now()}`, title: newTitle.trim(), url: normalizedUrl },
    ];
    const saved = await window.priva.shortcuts.save(updated);
    setShortcuts(saved);
    setNewTitle('');
    setNewUrl('');
    setShowAddShortcut(false);
  };

  const handleRemoveShortcut = async (id: string) => {
    const updated = shortcuts.filter((s) => s.id !== id);
    const saved = await window.priva.shortcuts.save(updated);
    setShortcuts(saved);
  };

  const updateSettingsPatch = async (patch: Partial<PrivaSettings>) => {
    const updated = await window.priva.settings.update(patch);
    setSettings(updated);
  };

  const wallpaperKey = settings?.appearance.wallpaper ?? 'aurora';
  const dayNumber = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000
  );
  const activeWallpaperKey =
    wallpaperKey === 'daily'
      ? DAILY_WALLPAPERS[((dayNumber % DAILY_WALLPAPERS.length) + DAILY_WALLPAPERS.length) % DAILY_WALLPAPERS.length]
      : wallpaperKey;
  const wallpaperClass =
    WALLPAPER_PRESETS[activeWallpaperKey]?.className ?? WALLPAPER_PRESETS.aurora.className;
  const engine =
    SEARCH_ENGINES[settings?.general.searchEngine ?? 'google'] ??
    SEARCH_ENGINES.google;

  const adsBlocked = stats?.adsBlocked ?? 0;
  const trackersBlocked = stats?.trackersBlocked ?? 0;
  const cookiesBlocked = stats?.cookiesBlocked ?? 0;
  const httpsUpgrades = stats?.httpsUpgrades ?? 0;
  const totalBlocked = adsBlocked + trackersBlocked + cookiesBlocked + httpsUpgrades;
  const safeTotal = Math.max(1, totalBlocked);
  const adsDeg = Math.round((adsBlocked / safeTotal) * 360);
  const trackersDeg = Math.round(((adsBlocked + trackersBlocked) / safeTotal) * 360);
  const cookiesDeg = Math.round(((adsBlocked + trackersBlocked + cookiesBlocked) / safeTotal) * 360);
  const ringBg =
    totalBlocked > 0
      ? `conic-gradient(#7C3AED 0deg ${adsDeg}deg, #A855F7 ${adsDeg}deg ${trackersDeg}deg, #F59E0B ${trackersDeg}deg ${cookiesDeg}deg, #10B981 ${cookiesDeg}deg 360deg)`
      : 'conic-gradient(rgba(124,58,237,0.35) 0deg 360deg)';

  const timeString = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateString = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div
      className={`h-full w-full overflow-y-auto ${wallpaperClass} text-[var(--priva-text)] px-4 sm:px-6 py-5 sm:py-10 transition-colors`}
    >
      <div className="max-w-4xl mx-auto flex flex-col items-center">
        {/* Top-right Quick Settings Toggle */}
        <div className="w-full flex justify-end mb-4">
          <button
            type="button"
            onClick={() => setShowQuickSettings((p) => !p)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-surface)]/80 hover:bg-[var(--priva-surface)] transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-purple-400" />
            <span>Customize</span>
          </button>
        </div>

        {/* Quick Settings Drawer */}
        {showQuickSettings && settings && (
          <div className="w-full mb-8 p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/90 backdrop-blur-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() =>
                void updateSettingsPatch({
                  appearance: {
                    ...settings.appearance,
                    theme: settings.appearance.theme === 'dark' ? 'light' : 'dark',
                  },
                })
              }
              className="flex items-center justify-between px-3 py-2 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 text-xs font-medium hover:border-purple-500/40 transition-colors"
            >
              <span className="flex items-center gap-2">
                {settings.appearance.theme === 'dark' ? (
                  <Moon className="w-3.5 h-3.5 text-purple-400" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                )}
                Theme
              </span>
              <span className="capitalize text-purple-400">
                {settings.appearance.theme}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                void updateSettingsPatch({
                  privacy: {
                    ...settings.privacy,
                    adBlocking: !settings.privacy.adBlocking,
                    trackerBlocking: !settings.privacy.trackerBlocking,
                  },
                })
              }
              className="flex items-center justify-between px-3 py-2 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 text-xs font-medium hover:border-purple-500/40 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-purple-400" />
                Shields
              </span>
              <span
                className={
                  settings.privacy.adBlocking ? 'text-emerald-400' : 'text-zinc-400'
                }
              >
                {settings.privacy.adBlocking ? 'Active' : 'Paused'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                void updateSettingsPatch({
                  appearance: {
                    ...settings.appearance,
                    showBookmarkBar: !settings.appearance.showBookmarkBar,
                  },
                })
              }
              className="flex items-center justify-between px-3 py-2 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 text-xs font-medium hover:border-purple-500/40 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Bookmark className="w-3.5 h-3.5 text-purple-400" />
                Bookmarks Bar
              </span>
              <span className="text-purple-400">
                {settings.appearance.showBookmarkBar ? 'Shown' : 'Hidden'}
              </span>
            </button>

            <select
              value={wallpaperKey}
              onChange={(e) =>
                void updateSettingsPatch({
                  appearance: { ...settings.appearance, wallpaper: e.target.value },
                })
              }
              aria-label="Wallpaper preset"
              className="px-3 py-2 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 text-xs font-medium focus:outline-none focus:border-purple-500"
            >
              {Object.entries(WALLPAPER_PRESETS).map(([key, preset]) => (
                <option key={key} value={key}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Brand Logo, Clock & Date */}
        <div className="text-center mb-8 select-none">
          <img
            src={privaLogo}
            alt="PRIVA"
            className="w-14 h-14 mx-auto mb-2 drop-shadow-[0_0_20px_rgba(124,58,237,0.45)]"
          />
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight bg-gradient-to-b from-[var(--priva-text)] to-[var(--priva-text-muted)] bg-clip-text text-transparent">
            {timeString}
          </h1>
          <p className="text-sm text-[var(--priva-text-muted)] mt-1">{dateString}</p>
        </div>

        {/* Centered Search Bar */}
        <form onSubmit={handleSearchSubmit} className="w-full max-w-xl mb-9">
          <div className="flex items-center gap-3 h-12 px-3.5 rounded-full border border-[var(--priva-border)] bg-[var(--priva-surface)]/85 backdrop-blur-xl shadow-xl focus-within:border-[var(--priva-accent)] focus-within:ring-2 focus-within:ring-purple-500/20 transition-all">
            <span
              className="w-6 h-6 rounded-full text-[11px] font-bold text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: getEngineColor(engine.id) }}
              title={`Searching with ${engine.name}`}
            >
              {getEngineShortLabel(engine.id)}
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search with ${engine.name} or enter URL...`}
              className="flex-1 bg-transparent text-sm text-[var(--priva-text)] placeholder:text-[var(--priva-text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Search"
              className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--priva-accent)]/15 hover:bg-[var(--priva-accent)]/25 text-[var(--priva-accent)] transition-colors shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Live Privacy Shield Ring Summary */}
        <div className="w-full mb-10 p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/75 backdrop-blur-md flex flex-col sm:flex-row items-center gap-5">
          <button
            type="button"
            onClick={() => void navigate('priva://privacy')}
            className="relative w-24 h-24 rounded-full p-[6px] shrink-0 transition-transform hover:scale-105"
            style={{ background: ringBg }}
            title="Open Privacy Dashboard"
          >
            <div className="w-full h-full rounded-full bg-[var(--priva-bg)] flex flex-col items-center justify-center">
              <span className="text-lg font-bold leading-none text-[var(--priva-text)]">
                {totalBlocked}
              </span>
              <span className="text-[9px] uppercase tracking-wider text-[var(--priva-text-muted)] mt-0.5">
                Shielded
              </span>
            </div>
          </button>

          <div className="flex-1 w-full grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[var(--priva-bg)]/60 border border-[var(--priva-border)]">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--priva-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#7C3AED]" />
                <span>Ads</span>
              </div>
              <div className="text-lg font-bold mt-0.5 text-[var(--priva-text)]">{adsBlocked}</div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--priva-bg)]/60 border border-[var(--priva-border)]">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--priva-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#A855F7]" />
                <span>Trackers</span>
              </div>
              <div className="text-lg font-bold mt-0.5 text-[var(--priva-text)]">{trackersBlocked}</div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--priva-bg)]/60 border border-[var(--priva-border)]">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--priva-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                <span>Cookies</span>
              </div>
              <div className="text-lg font-bold mt-0.5 text-[var(--priva-text)]">{cookiesBlocked}</div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--priva-bg)]/60 border border-[var(--priva-border)]">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--priva-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span>HTTPS</span>
              </div>
              <div className="text-lg font-bold mt-0.5 text-[var(--priva-text)]">{httpsUpgrades}</div>
            </div>
          </div>
        </div>

        {/* Customizable Shortcuts Grid */}
        <section className="w-full mb-10">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--priva-text-muted)]">
              Shortcuts
            </h2>
            <button
              type="button"
              onClick={() => setShowAddShortcut((p) => !p)}
              className="flex items-center gap-1 text-xs font-medium text-purple-400 hover:text-purple-300 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Shortcut</span>
            </button>
          </div>

          {showAddShortcut && (
            <form
              onSubmit={(e) => void handleAddShortcut(e)}
              className="mb-4 p-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)] flex flex-wrap gap-2"
            >
              <input
                type="text"
                placeholder="Title (e.g. Wikipedia)"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
              />
              <input
                type="text"
                placeholder="URL (e.g. wikipedia.org)"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
              >
                Save
              </Button>
            </form>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {shortcuts.map((sc) => (
              <article
                key={sc.id}
                className="group relative flex min-h-32 flex-col items-center justify-center rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/75 hover:bg-[var(--priva-surface)] hover:border-purple-500/40 transition-all"
              >
                <IconButton
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleRemoveShortcut(sc.id);
                  }}
                  aria-label={`Remove ${sc.title} shortcut`}
                  className="absolute right-0.5 top-0.5 bg-[var(--priva-surface)]/90 text-[var(--priva-text-muted)] hover:text-red-400 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                >
                  <X className="h-4 w-4" />
                </IconButton>
                <button
                  type="button"
                  aria-label={`Open ${sc.title}`}
                  onClick={() => void navigate(sc.url)}
                  className="flex min-h-32 w-full flex-col items-center justify-center rounded-2xl p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--priva-accent)]"
                >
                  <div className="mb-2 flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]">
                    <SiteFavicon
                      url={sc.url}
                      title={sc.title}
                      size={22}
                      className="h-5 w-5 rounded object-contain"
                      fallbackClassName="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-600/20 text-xs font-bold text-purple-300"
                    />
                  </div>
                  <span className="max-w-full truncate text-xs font-medium">{sc.title}</span>
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Recently Visited */}
        {recentHistory.length > 0 && (
          <section className="w-full">
            <div className="flex items-center gap-2 mb-3">
              <History className="w-3.5 h-3.5 text-[var(--priva-text-muted)]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--priva-text-muted)]">
                Recently Visited
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {recentHistory.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void navigate(item.url)}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/60 hover:bg-[var(--priva-surface)] text-left transition-colors"
                >
                  <SiteFavicon
                    url={item.url}
                    favicon={item.favicon}
                    title={item.title}
                    size={16}
                    className="w-4 h-4 rounded object-contain shrink-0"
                    fallbackClassName="w-4 h-4 rounded bg-purple-600/20 text-purple-300 text-[10px] font-semibold flex items-center justify-center shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">
                      {item.title || item.url}
                    </p>
                    <p className="text-[10px] text-[var(--priva-text-muted)] truncate">
                      {item.url}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default NewTabPage;
