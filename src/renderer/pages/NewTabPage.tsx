import React, { useEffect, useState } from 'react';
import {
  Search,
  Plus,
  X,
  Globe,
  Shield,
  Lock,
  Cookie,
  Ban,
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
};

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
  const wallpaperClass =
    WALLPAPER_PRESETS[wallpaperKey]?.className ?? WALLPAPER_PRESETS.aurora.className;
  const engine =
    SEARCH_ENGINES[settings?.general.searchEngine ?? 'duckduckgo'] ??
    SEARCH_ENGINES.duckduckgo;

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
      className={`h-full w-full overflow-y-auto ${wallpaperClass} text-[var(--priva-text)] px-6 py-10 transition-colors`}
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
          <h1 className="text-6xl font-bold tracking-tight bg-gradient-to-b from-[var(--priva-text)] to-[var(--priva-text-muted)] bg-clip-text text-transparent">
            {timeString}
          </h1>
          <p className="text-sm text-[var(--priva-text-muted)] mt-1">{dateString}</p>
        </div>

        {/* Centered Search Bar */}
        <form onSubmit={handleSearchSubmit} className="w-full max-w-xl mb-10">
          <div className="flex items-center gap-3 h-12 px-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/85 backdrop-blur-xl shadow-xl focus-within:border-[var(--priva-accent)] focus-within:ring-2 focus-within:ring-purple-500/20 transition-all">
            <Search
              style={{ color: 'var(--priva-accent)' }}
              className="w-4 h-4 shrink-0"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search privately with ${engine.name} or enter URL...`}
              className="flex-1 bg-transparent text-sm text-[var(--priva-text)] placeholder:text-[var(--priva-text-muted)] focus:outline-none"
            />
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-purple-600/15 text-purple-400 shrink-0">
              {engine.name}
            </span>
          </div>
        </form>

        {/* Live Privacy Stats Summary */}
        <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-3 mb-10">
          <div className="p-3.5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/75 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Ban className="w-3.5 h-3.5 text-purple-400" />
              <span>Ads Blocked</span>
            </div>
            <div className="text-xl font-bold mt-1 text-purple-400">
              {stats?.adsBlocked ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/75 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Shield className="w-3.5 h-3.5 text-violet-400" />
              <span>Trackers Blocked</span>
            </div>
            <div className="text-xl font-bold mt-1 text-violet-400">
              {stats?.trackersBlocked ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/75 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Cookie className="w-3.5 h-3.5 text-amber-400" />
              <span>Cookies Blocked</span>
            </div>
            <div className="text-xl font-bold mt-1 text-amber-400">
              {stats?.cookiesBlocked ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/75 backdrop-blur-md">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>HTTPS Upgrades</span>
            </div>
            <div className="text-xl font-bold mt-1 text-emerald-400">
              {stats?.httpsUpgrades ?? 0}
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
                className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
              />
              <input
                type="text"
                placeholder="URL (e.g. wikipedia.org)"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#7C3AED] hover:bg-[#A855F7] text-white transition-colors"
              >
                Save
              </button>
            </form>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {shortcuts.map((sc) => (
              <div
                key={sc.id}
                onClick={() => void navigate(sc.url)}
                className="group relative flex flex-col items-center justify-center p-5 rounded-3xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/60 backdrop-blur-md hover:bg-[var(--priva-surface)] hover:border-purple-500/40 cursor-pointer transition-all"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleRemoveShortcut(sc.id);
                  }}
                  title="Remove shortcut"
                  className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 p-1 rounded-md text-[var(--priva-text-muted)] hover:text-red-400 hover:bg-red-500/10 transition-all"
                >
                  <X className="w-3 h-3" />
                </button>
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 text-xl font-bold text-white shadow-lg shadow-purple-900/30 group-hover:scale-105 transition-transform"
                  style={{
                    background: `linear-gradient(135deg, hsl(${
                      [...sc.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)
                    } 70% 55%), hsl(${
                      ([...sc.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7) + 40) % 360
                    } 70% 40%))`,
                  }}
                >
                  {(sc.title.trim()[0] ?? '•').toUpperCase()}
                </div>
                <span className="text-xs font-medium truncate max-w-full">
                  {sc.title}
                </span>
              </div>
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
                  <Globe className="w-4 h-4 text-purple-400 shrink-0" />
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
