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
  LayoutGrid,
  BookOpen,
  Glasses,
  ChevronRight,
  Trash2,
  FileText,
  Layers,
  Scissors,
  FileImage,
  ShieldCheck,
  ScanLine,
  RotateCw,
  Stamp,
  Minimize2,
  PenTool,
} from 'lucide-react';
import type {
  BookmarkItem,
  HistoryEntry,
  PrivaSettings,
  PrivacyStats,
  ShortcutItem,
} from '../../shared/types';
import { SEARCH_ENGINES } from '../../shared/defaults';
import { getEngineColor, getEngineShortLabel } from '../../shared/favicons';
import { getHostnameSafe } from '../../shared/url';
import { resolveWallpaperStyle } from '../../shared/themes';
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
      'bg-[radial-gradient(ellipse_at_top,_rgba(10,132,255,0.28)_0%,_rgba(90,169,255,0.12)_38%,_var(--priva-bg)_75%)]',
  },
  nebula: {
    label: 'Deep Nebula',
    className:
      'bg-[radial-gradient(circle_at_20%_20%,_rgba(90,169,255,0.25),_transparent_45%),radial-gradient(circle_at_80%_75%,_rgba(10,132,255,0.22),_transparent_50%)]',
  },
  obsidian: {
    label: 'Obsidian',
    className: 'bg-[var(--priva-bg)]',
  },
  minimal: {
    label: 'Minimal Glow',
    className:
      'bg-[linear-gradient(180deg,_rgba(10,132,255,0.12)_0%,_var(--priva-bg)_55%)]',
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

const NewTabClock: React.FC = () => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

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
    <>
      <h1 className="text-[clamp(2.25rem,7vw,3.75rem)] font-bold tracking-tight bg-gradient-to-b from-[var(--priva-text)] to-[var(--priva-text-muted)] bg-clip-text text-transparent">
        {timeString}
      </h1>
      <p className="text-sm text-[var(--priva-text-muted)] mt-1">{dateString}</p>
    </>
  );
};

export const NewTabPage: React.FC<NewTabPageProps> = ({ activeTabId, onNavigate }) => {
  const [query, setQuery] = useState('');
  const [settings, setSettings] = useState<PrivaSettings | null>(null);
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [recentHistory, setRecentHistory] = useState<HistoryEntry[]>([]);
  const [stats, setStats] = useState<PrivacyStats | null>(null);
  const [activeHubTab, setActiveHubTab] = useState<'start' | 'bookmarks' | 'reading' | 'history'>('start');
  const [showAddShortcut, setShowAddShortcut] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [showQuickSettings, setShowQuickSettings] = useState(false);

  useEffect(() => {
    void window.priva.settings.get().then(setSettings).catch(() => {});
    void window.priva.shortcuts.get().then(setShortcuts).catch(() => {});
    void window.priva.bookmarks.list().then(setBookmarks).catch(() => {});
    void window.priva.history.list(12).then(setRecentHistory).catch(() => {});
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
  const today = new Date();
  const dayNumber = Math.floor(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86_400_000
  );
  const activeWallpaperKey =
    wallpaperKey === 'daily'
      ? DAILY_WALLPAPERS[((dayNumber % DAILY_WALLPAPERS.length) + DAILY_WALLPAPERS.length) % DAILY_WALLPAPERS.length]
      : wallpaperKey;
  const { isPhoto, ...customCss } = resolveWallpaperStyle(activeWallpaperKey) ?? {};
  const customStyle = Object.keys(customCss).length > 0 ? customCss : null;
  const wallpaperClass = customStyle
    ? ''
    : (WALLPAPER_PRESETS[activeWallpaperKey]?.className ?? WALLPAPER_PRESETS.aurora.className);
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
      ? `conic-gradient(#0A84FF 0deg ${adsDeg}deg, #5AA9FF ${adsDeg}deg ${trackersDeg}deg, #F59E0B ${trackersDeg}deg ${cookiesDeg}deg, #10B981 ${cookiesDeg}deg 360deg)`
      : 'conic-gradient(rgba(10,132,255,0.35) 0deg 360deg)';

  return (
    <div
      style={customStyle ?? undefined}
      className={`h-full w-full overflow-y-auto ${wallpaperClass} ${
        isPhoto ? 'text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.45)]' : 'text-[var(--priva-text)]'
      } px-4 sm:px-6 py-5 sm:py-10 transition-colors`}
    >
      <div className="max-w-4xl mx-auto flex flex-col items-center">
        {/* Top Floating Segmented Glass Pill + Customize */}
        <div className="w-full flex items-center justify-between gap-2 mb-5">
          <div className="priva-glass-pill inline-flex items-center p-1 rounded-full gap-0.5 max-w-full overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'start', label: 'Start', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                { id: 'bookmarks', label: 'Bookmarks', icon: <BookOpen className="w-3.5 h-3.5" /> },
                { id: 'reading', label: 'Reading List', icon: <Glasses className="w-3.5 h-3.5" /> },
                { id: 'history', label: 'History', icon: <History className="w-3.5 h-3.5" /> },
              ] as const
            ).map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setActiveHubTab(seg.id)}
                title={seg.label}
                aria-label={seg.label}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  activeHubTab === seg.id
                    ? 'bg-[var(--priva-accent)]/25 text-[var(--priva-text)] shadow-sm'
                    : 'text-[var(--priva-text-muted)] hover:text-[var(--priva-text)]'
                }`}
              >
                {seg.icon}
                <span className="hidden sm:inline">{seg.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowQuickSettings((p) => !p)}
            className="priva-glass flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium hover:opacity-90 transition-opacity shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">Customize</span>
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

            <select
              value={settings.appearance.newTabPreset ?? 'balanced'}
              onChange={(e) =>
                void updateSettingsPatch({
                  appearance: {
                    ...settings.appearance,
                    newTabPreset: e.target.value as 'minimal' | 'balanced' | 'studio',
                  },
                })
              }
              aria-label="New Tab layout preset"
              className="px-3 py-2 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/60 text-xs font-medium focus:outline-none focus:border-purple-500 sm:col-span-2 lg:col-span-4"
            >
              <option value="minimal">Focus Preset: Minimal (Clock + Search + Favorites)</option>
              <option value="balanced">Focus Preset: Balanced (+ Privacy Ring)</option>
              <option value="studio">Focus Preset: Studio (+ PDF &amp; Docs Dock)</option>
            </select>
          </div>
        )}

        {activeHubTab === 'bookmarks' && (
          <section className="w-full space-y-2.5 mb-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Bookmarks</h2>
              <button
                type="button"
                onClick={() => void navigate('priva://bookmarks')}
                className="text-xs text-purple-400 hover:underline flex items-center gap-0.5"
              >
                Manage All <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {bookmarks.filter((b) => b.folder !== 'Reading List').length === 0 ? (
              <div className="priva-glass-card p-6 rounded-2xl text-center text-xs text-[var(--priva-text-muted)]">
                No bookmarks yet. Tap the star while browsing to save a site.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {bookmarks
                  .filter((b) => b.folder !== 'Reading List')
                  .slice(0, 12)
                  .map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => void navigate(bm.url)}
                      className="priva-glass-card flex items-center gap-3 p-3 rounded-2xl text-left hover:border-purple-500/40 transition-colors"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[var(--priva-bg)]/70 flex items-center justify-center shrink-0">
                        <SiteFavicon url={bm.url} favicon={bm.favicon} title={bm.title} size={20} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{bm.title || bm.url}</p>
                        <p className="text-[11px] text-[var(--priva-text-muted)] truncate">
                          {getHostnameSafe(bm.url) || bm.url}
                        </p>
                      </div>
                    </button>
                  ))}
              </div>
            )}
          </section>
        )}

        {activeHubTab === 'reading' && (
          <section className="w-full space-y-2.5 mb-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Reading List</h2>
              <span className="text-xs text-[var(--priva-text-muted)]">
                {bookmarks.filter((b) => b.folder === 'Reading List').length} saved
              </span>
            </div>
            {bookmarks.filter((b) => b.folder === 'Reading List').length === 0 ? (
              <div className="priva-glass-card p-6 rounded-2xl text-center text-xs text-[var(--priva-text-muted)]">
                Save articles or pages from the browser menu to read later.
              </div>
            ) : (
              <div className="space-y-2.5">
                {bookmarks
                  .filter((b) => b.folder === 'Reading List')
                  .map((item) => (
                    <div
                      key={item.id}
                      className="priva-glass-card flex items-center gap-3 p-3 rounded-2xl"
                    >
                      <button
                        type="button"
                        onClick={() => void navigate(item.url)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <div className="w-11 h-11 rounded-xl bg-[var(--priva-bg)]/75 flex items-center justify-center shrink-0">
                          <SiteFavicon
                            url={item.url}
                            favicon={item.favicon}
                            title={item.title}
                            size={24}
                            className="w-6 h-6 rounded object-contain"
                            fallbackClassName="w-7 h-7 rounded-lg bg-purple-600/25 text-purple-300 text-xs font-bold flex items-center justify-center"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{item.title || item.url}</p>
                          <p className="text-[11px] text-[var(--priva-text-muted)] truncate mt-0.5">
                            {getHostnameSafe(item.url) || item.url}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label="Remove from Reading List"
                        onClick={async () => {
                          await window.priva.bookmarks.delete(item.id);
                          setBookmarks(await window.priva.bookmarks.list());
                        }}
                        className="p-2 rounded-xl text-[var(--priva-text-muted)] hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </section>
        )}

        {activeHubTab === 'history' && (
          <section className="w-full space-y-2.5 mb-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Recent History</h2>
              <button
                type="button"
                onClick={() => void navigate('priva://history')}
                className="text-xs text-purple-400 hover:underline flex items-center gap-0.5"
              >
                Show All <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {recentHistory.length === 0 ? (
              <div className="priva-glass-card p-6 rounded-2xl text-center text-xs text-[var(--priva-text-muted)]">
                No recent browsing history yet.
              </div>
            ) : (
              <div className="space-y-2">
                {recentHistory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void navigate(item.url)}
                    className="priva-glass-card w-full flex items-center gap-3 p-3 rounded-2xl text-left hover:border-purple-500/40 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[var(--priva-bg)]/70 flex items-center justify-center shrink-0">
                      <SiteFavicon url={item.url} favicon={item.favicon} title={item.title} size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{item.title || item.url}</p>
                      <p className="text-[11px] text-[var(--priva-text-muted)] truncate">
                        {getHostnameSafe(item.url) || item.url}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {activeHubTab === 'start' && (
          <>
        {/* Brand Logo, Clock & Date */}
        <div className="text-center mb-8 select-none">
          <img
            src={privaLogo}
            alt="PRIVA"
            className="w-14 h-14 mx-auto mb-2 drop-shadow-[0_0_20px_rgba(10,132,255,0.45)]"
          />
          <NewTabClock />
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

        {/* Live Privacy Shield Ring Summary (Balanced & Studio presets) */}
        {(settings?.appearance.newTabPreset ?? 'balanced') !== 'minimal' && (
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
                <span className="w-2 h-2 rounded-full bg-[#0A84FF]" />
                <span>Ads</span>
              </div>
              <div className="text-lg font-bold mt-0.5 text-[var(--priva-text)]">{adsBlocked}</div>
            </div>

            <div className="p-3 rounded-xl bg-[var(--priva-bg)]/60 border border-[var(--priva-border)]">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--priva-text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[#5AA9FF]" />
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
        )}

        {/* Quick PDF & Document Converter Strip (Studio preset) */}
        {(settings?.appearance.newTabPreset ?? 'balanced') === 'studio' && (
        <section className="w-full mb-8">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-sm font-bold text-[var(--priva-text)]">
              Quick PDF &amp; Document Tools
            </h2>
            <button
              type="button"
              onClick={() => void navigate('priva://docs')}
              className="flex items-center gap-0.5 text-xs text-purple-400 hover:underline"
            >
              <span>Open Studio</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="priva-glass-card p-3 rounded-2xl grid grid-cols-3 sm:grid-cols-5 gap-2">
            {(
              [
                { id: 'scan', label: 'PDF Scanner', icon: <ScanLine className="w-3.5 h-3.5 text-purple-400" /> },
                { id: 'scrub', label: 'Scrub PDF', icon: <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> },
                { id: 'merge', label: 'Merge PDFs', icon: <Layers className="w-3.5 h-3.5 text-purple-400" /> },
                { id: 'split', label: 'Split PDF', icon: <Scissors className="w-3.5 h-3.5 text-amber-400" /> },
                { id: 'organize', label: 'Rotate & Edit', icon: <RotateCw className="w-3.5 h-3.5 text-violet-400" /> },
                { id: 'img2pdf', label: 'Images → PDF', icon: <FileImage className="w-3.5 h-3.5 text-pink-400" /> },
                { id: 'compress', label: 'Compress PDF', icon: <Minimize2 className="w-3.5 h-3.5 text-cyan-400" /> },
                { id: 'sign', label: 'Sign PDF', icon: <PenTool className="w-3.5 h-3.5 text-purple-300" /> },
                { id: 'watermark', label: 'Watermark', icon: <Stamp className="w-3.5 h-3.5 text-indigo-400" /> },
                { id: 'reader', label: 'Doc Reader', icon: <FileText className="w-3.5 h-3.5 text-sky-400" /> },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => void navigate(`priva://docs?tool=${q.id}`)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--priva-bg)]/70 border border-[var(--priva-border)] hover:border-purple-500/45 text-xs font-medium transition-colors"
              >
                {q.icon}
                <span className="truncate">{q.label}</span>
              </button>
            ))}
          </div>
        </section>
        )}

        {/* Favorites (Squircle 4-col grid) */}
        <section className="w-full mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[var(--priva-text)]">
              Favorites
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowAddShortcut((p) => !p)}
                className="flex items-center gap-1 text-xs font-medium text-purple-400 hover:text-purple-300 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveHubTab('bookmarks')}
                className="flex items-center gap-0.5 text-xs text-[var(--priva-text-muted)] hover:text-[var(--priva-text)]"
              >
                <span>Show All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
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

          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3">
            {shortcuts.map((sc) => (
              <article
                key={sc.id}
                className="group relative flex flex-col items-center"
              >
                <IconButton
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleRemoveShortcut(sc.id);
                  }}
                  aria-label={`Remove ${sc.title} shortcut`}
                  className="absolute -right-1 -top-1 z-10 bg-[var(--priva-surface)]/90 text-[var(--priva-text-muted)] hover:text-red-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </IconButton>
                <button
                  type="button"
                  aria-label={`Open ${sc.title}`}
                  onClick={() => void navigate(sc.url)}
                  className="flex w-full flex-col items-center gap-1.5 rounded-2xl p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--priva-accent)]"
                >
                  <div className="priva-glass-card flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl transition-transform group-hover:scale-105">
                    <SiteFavicon
                      url={sc.url}
                      title={sc.title}
                      size={28}
                      className="h-7 w-7 rounded-lg object-contain"
                      fallbackClassName="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600/25 text-sm font-bold text-purple-300"
                    />
                  </div>
                  <span className="w-full line-clamp-2 text-center text-[11px] font-medium leading-tight text-[var(--priva-text)]">
                    {sc.title}
                  </span>
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Reading List & Recently Visited Frosted Cards */}
        {(bookmarks.some((b) => b.folder === 'Reading List') || recentHistory.length > 0) && (
          <section className="w-full">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[var(--priva-text)]">
                {bookmarks.some((b) => b.folder === 'Reading List') ? 'Reading List' : 'Recently Visited'}
              </h2>
              <button
                type="button"
                onClick={() =>
                  setActiveHubTab(
                    bookmarks.some((b) => b.folder === 'Reading List') ? 'reading' : 'history'
                  )
                }
                className="flex items-center gap-0.5 text-xs text-[var(--priva-text-muted)] hover:text-[var(--priva-text)]"
              >
                <span>Show All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(bookmarks.some((b) => b.folder === 'Reading List')
                ? bookmarks.filter((b) => b.folder === 'Reading List').slice(0, 4)
                : recentHistory.slice(0, 4)
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void navigate(item.url)}
                  className="priva-glass-card flex items-center gap-3 p-3 rounded-2xl text-left hover:border-purple-500/40 transition-colors"
                >
                  <div className="w-12 h-12 rounded-xl bg-[var(--priva-bg)]/75 flex items-center justify-center shrink-0 overflow-hidden">
                    <SiteFavicon
                      url={item.url}
                      favicon={item.favicon}
                      title={item.title}
                      size={26}
                      className="w-7 h-7 rounded-lg object-contain"
                      fallbackClassName="w-8 h-8 rounded-lg bg-purple-600/25 text-purple-300 text-xs font-bold flex items-center justify-center"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate text-[var(--priva-text)]">
                      {item.title || item.url}
                    </p>
                    <p className="text-[11px] text-[var(--priva-text-muted)] truncate mt-0.5">
                      {getHostnameSafe(item.url) || item.url}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
          </>
        )}
      </div>
    </div>
  );
};

export default NewTabPage;
