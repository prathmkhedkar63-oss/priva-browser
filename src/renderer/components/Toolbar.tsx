import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  X,
  Home,
  Star,
  Shield,
  ShieldOff,
  Download,
  PanelLeft,
  Settings,
  ExternalLink,
} from 'lucide-react';
import type {
  BookmarkItem,
  PrivacyStats,
  SearchEngineId,
  SitePrivacySettings,
  TabInfo,
} from '../../shared/types';
import { getOriginSafe, isInternalUrl } from '../../shared/url';
import { AddressBar } from './AddressBar';

export interface ToolbarProps {
  activeTab?: TabInfo;
  searchEngine?: SearchEngineId;
  showSidebar?: boolean;
  onToggleSidebar?: () => void;
  onNavigate?: (input: string) => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTab,
  searchEngine,
  showSidebar,
  onToggleSidebar,
  onNavigate,
}) => {
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [stats, setStats] = useState<PrivacyStats | null>(null);
  const [siteSettings, setSiteSettings] = useState<SitePrivacySettings | null>(null);
  const [showShieldsPopover, setShowShieldsPopover] = useState(false);
  const [hasActiveDownload, setHasActiveDownload] = useState(false);
  const shieldsRef = useRef<HTMLDivElement>(null);

  const currentUrl = activeTab?.url ?? '';
  const currentOrigin = getOriginSafe(currentUrl);
  const isInternal = isInternalUrl(currentUrl);
  const existingBookmark = bookmarks.find((b) => b.url === currentUrl);

  useEffect(() => {
    void window.priva.bookmarks.list().then(setBookmarks).catch(() => {});
    void window.priva.privacy.getStats().then(setStats).catch(() => {});
    void window.priva.downloads.list().then((dls) => {
      setHasActiveDownload(dls.some((d) => d.state === 'progressing'));
    }).catch(() => {});

    const unsubStats = window.priva.privacy.onStatsUpdated(setStats);
    const unsubDownloads = window.priva.downloads.onUpdated((dls) => {
      setHasActiveDownload(dls.some((d) => d.state === 'progressing'));
    });

    return () => {
      unsubStats();
      unsubDownloads();
    };
  }, []);

  useEffect(() => {
    if (!currentOrigin || isInternal) {
      setSiteSettings(null);
      return;
    }
    void window.priva.privacy
      .getSiteSettings(currentOrigin)
      .then(setSiteSettings)
      .catch(() => {});
  }, [currentOrigin, isInternal]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (shieldsRef.current && !shieldsRef.current.contains(e.target as Node)) {
        setShowShieldsPopover(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const navigate = async (target: string) => {
    if (onNavigate) {
      onNavigate(target);
      return;
    }
    if (activeTab?.id) {
      await window.priva.tabs.navigate(activeTab.id, target);
    }
  };

  const handleToggleBookmark = async () => {
    if (!currentUrl || currentUrl === 'priva://newtab') return;
    if (existingBookmark) {
      await window.priva.bookmarks.delete(existingBookmark.id);
    } else {
      await window.priva.bookmarks.add({
        title: activeTab?.title || currentUrl,
        url: currentUrl,
        favicon: activeTab?.favicon,
      });
    }
    const updated = await window.priva.bookmarks.list();
    setBookmarks(updated);
  };

  const handleToggleSiteShields = async () => {
    if (!siteSettings || !currentOrigin) return;
    const updated = await window.priva.privacy.setSiteSettings({
      ...siteSettings,
      shieldsEnabled: !siteSettings.shieldsEnabled,
    });
    setSiteSettings(updated);
  };

  const handleToggleSidebar = async () => {
    if (onToggleSidebar) {
      onToggleSidebar();
      return;
    }
    const settings = await window.priva.settings.get();
    await window.priva.settings.update({
      appearance: {
        ...settings.appearance,
        showSidebar: !settings.appearance.showSidebar,
      },
    });
  };

  const siteStats = currentOrigin ? stats?.perSite[currentOrigin] : undefined;
  const siteBlockedCount = siteStats
    ? siteStats.ads + siteStats.trackers + siteStats.cookies
    : 0;
  const shieldsOn = siteSettings ? siteSettings.shieldsEnabled : true;

  return (
    <div className="h-11 w-full flex items-center gap-2 px-2.5 border-b border-[var(--priva-border)] bg-[var(--priva-bg)] select-none">
      {/* Navigation Controls */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          disabled={!activeTab?.canGoBack}
          onClick={() => activeTab && void window.priva.tabs.back(activeTab.id)}
          title="Back"
          aria-label="Back"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!activeTab?.canGoForward}
          onClick={() => activeTab && void window.priva.tabs.forward(activeTab.id)}
          title="Forward"
          aria-label="Forward"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (!activeTab) return;
            if (activeTab.isLoading) {
              void window.priva.tabs.stop(activeTab.id);
            } else {
              void window.priva.tabs.reload(activeTab.id);
            }
          }}
          title={activeTab?.isLoading ? 'Stop loading' : 'Reload'}
          aria-label={activeTab?.isLoading ? 'Stop loading' : 'Reload'}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
        >
          {activeTab?.isLoading ? (
            <X className="w-4 h-4" />
          ) : (
            <RotateCw className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => activeTab && void window.priva.tabs.home(activeTab.id)}
          title="Home"
          aria-label="Home"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
        >
          <Home className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Integrated AddressBar */}
      <AddressBar
        activeTab={activeTab}
        searchEngine={searchEngine}
        onNavigate={onNavigate}
      />

      {/* Right Action Controls */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Bookmark Star Toggle */}
        <button
          type="button"
          onClick={() => void handleToggleBookmark()}
          disabled={!currentUrl || currentUrl === 'priva://newtab'}
          title={existingBookmark ? 'Remove bookmark' : 'Bookmark this page'}
          aria-label="Toggle bookmark"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors disabled:opacity-30 ${
            existingBookmark
              ? 'text-purple-600 dark:text-purple-400 bg-purple-600/15'
              : 'text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)]'
          }`}
        >
          <Star className={`w-4 h-4 ${existingBookmark ? 'fill-purple-600 dark:fill-purple-400' : ''}`} />
        </button>

        {/* PRIVA Shields Popover */}
        <div ref={shieldsRef} className="relative">
          <button
            type="button"
            onClick={() => setShowShieldsPopover((prev) => !prev)}
            title="PRIVA Shields"
            aria-label="PRIVA Shields"
            style={shieldsOn ? { color: 'var(--priva-accent)' } : undefined}
            className={`relative h-7 px-2 rounded-lg flex items-center gap-1 text-xs font-semibold transition-colors ${
              shieldsOn
                ? 'bg-purple-600/15 hover:bg-purple-600/25'
                : 'text-[var(--priva-text-muted)] hover:bg-[var(--priva-surface)]'
            }`}
          >
            {shieldsOn ? (
              <Shield className="w-3.5 h-3.5" />
            ) : (
              <ShieldOff className="w-3.5 h-3.5" />
            )}
            {siteBlockedCount > 0 && (
              <span
                style={{ backgroundColor: 'var(--priva-accent)' }}
                className="text-[10px] font-mono text-white px-1 rounded-full leading-tight"
              >
                {siteBlockedCount}
              </span>
            )}
          </button>

          {showShieldsPopover && (
            <div className="absolute right-0 top-9 z-50 w-72 p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/95 backdrop-blur-md shadow-2xl text-[var(--priva-text)] transition-all duration-150">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span className="text-xs font-bold">PRIVA Shields</span>
                </div>
                {!isInternal && siteSettings && (
                  <button
                    type="button"
                    onClick={() => void handleToggleSiteShields()}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                      shieldsOn
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-[var(--priva-surface-elevated)] text-[var(--priva-text-muted)]'
                    }`}
                  >
                    {shieldsOn ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>

              <p className="text-[11px] text-[var(--priva-text-muted)] truncate mb-3">
                {isInternal ? 'Internal PRIVA Page' : currentOrigin || 'No active site'}
              </p>

              <div className="grid grid-cols-3 gap-2 mb-3">
                <div className="p-2 rounded-xl bg-[var(--priva-bg)]/70 border border-[var(--priva-border)] text-center">
                  <div className="text-sm font-bold text-purple-400">
                    {siteStats?.ads ?? 0}
                  </div>
                  <div className="text-[10px] text-[var(--priva-text-muted)]">Ads</div>
                </div>
                <div className="p-2 rounded-xl bg-[var(--priva-bg)]/70 border border-[var(--priva-border)] text-center">
                  <div className="text-sm font-bold text-violet-400">
                    {siteStats?.trackers ?? 0}
                  </div>
                  <div className="text-[10px] text-[var(--priva-text-muted)]">Trackers</div>
                </div>
                <div className="p-2 rounded-xl bg-[var(--priva-bg)]/70 border border-[var(--priva-border)] text-center">
                  <div className="text-sm font-bold text-emerald-400">
                    {siteStats?.cookies ?? 0}
                  </div>
                  <div className="text-[10px] text-[var(--priva-text-muted)]">Cookies</div>
                </div>
              </div>

              <div className="flex gap-1.5">
                {([
                  ['youtubeAdRemoval', 'YT ads'],
                  ['cookieBannerReject', 'Banners'],
                  ['wipeOnExit', 'Wipe'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      void window.priva.settings.get().then((s) =>
                        window.priva.settings.update({
                          privacy: { ...s.privacy, [key]: !s.privacy[key] },
                        })
                      )
                    }
                    className="flex-1 py-1 rounded-lg text-[10px] font-semibold bg-[var(--priva-bg)]/70 border border-[var(--priva-border)] hover:border-purple-500/60 transition-colors"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowShieldsPopover(false);
                  void navigate('priva://privacy');
                }}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-medium bg-purple-600/15 text-purple-600 dark:text-purple-400 hover:bg-purple-600/25 transition-colors"
              >
                <span>Open Privacy Dashboard</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Downloads */}
        <button
          type="button"
          onClick={() => void navigate('priva://downloads')}
          title="Downloads"
          aria-label="Downloads"
          className="relative w-7 h-7 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
        >
          <Download className="w-4 h-4" />
          {hasActiveDownload && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
          )}
        </button>

        {/* Sidebar Toggle */}
        <button
          type="button"
          onClick={() => void handleToggleSidebar()}
          title="Toggle Sidebar"
          aria-label="Toggle Sidebar"
          style={showSidebar ? { color: 'var(--priva-accent)' } : undefined}
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            showSidebar
              ? 'bg-purple-600/15'
              : 'text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)]'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        {/* Settings */}
        <button
          type="button"
          onClick={() => void navigate('priva://settings')}
          title="Settings"
          aria-label="Settings"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default Toolbar;
