import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import type { MediaSourcePayload, PrivaSettings, TabInfo } from '../shared/types';
import { isInternalUrl, normalizeInternalUrl } from '../shared/url';
import { BookmarkBar } from './components/BookmarkBar';
import { PermissionPrompt } from './components/PermissionPrompt';
import { Sidebar } from './components/Sidebar';
import { StatusNotification } from './components/StatusNotification';
import { TabBar } from './components/TabBar';
import { TitleBar } from './components/TitleBar';
import { Toolbar } from './components/Toolbar';
import { VideoPlayerPage } from './media/VideoPlayerPage';
import { BookmarksPage } from './pages/BookmarksPage';
import { DownloadsPage } from './pages/DownloadsPage';
import { HistoryPage } from './pages/HistoryPage';
import { NewTabPage } from './pages/NewTabPage';
import { PerformancePage } from './pages/PerformancePage';
import { PrivacyDashboardPage } from './pages/PrivacyDashboardPage';
import { SettingsPage } from './pages/SettingsPage';

export function App(): React.ReactElement {
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [settings, setSettings] = useState<PrivaSettings>(DEFAULT_SETTINGS);
  const [showSidebar, setShowSidebar] = useState(true);
  const [pendingMedia, setPendingMedia] = useState<MediaSourcePayload | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const activeTab = useMemo(() => tabs.find((t) => t.active) ?? tabs[0], [tabs]);
  const activeUrl = activeTab?.url ?? 'priva://newtab';
  const isInternal = isInternalUrl(activeUrl);
  const normalizedInternal = isInternal ? normalizeInternalUrl(activeUrl) : null;

  const applyTheme = useCallback((appearance: PrivaSettings['appearance']) => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark =
      appearance.theme === 'dark' || appearance.theme === 'amoled' || (appearance.theme === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
    root.classList.toggle('light', !isDark);
    root.classList.toggle('amoled', appearance.theme === 'amoled');
    if (appearance.accentColor) {
      root.style.setProperty('--priva-accent', appearance.accentColor);
    }
  }, []);

  useEffect(() => {
    void window.priva.tabs.list().then(setTabs).catch(() => {});
    void window.priva.settings
      .get()
      .then((s) => {
        setSettings(s);
        setShowSidebar(s.appearance.showSidebar);
        applyTheme(s.appearance);
      })
      .catch(() => {});

    const unsubTabs = window.priva.tabs.onStateChanged((nextTabs) => {
      setTabs(nextTabs);
    });

    const unsubMedia = window.priva.media.onOpenInPlayer((payload) => {
      setPendingMedia(payload);
    });

    const unsubSettings = window.priva.settings.onUpdated((nextSettings) => {
      setSettings(nextSettings);
      setShowSidebar(nextSettings.appearance.showSidebar);
      applyTheme(nextSettings.appearance);
    });

    return () => {
      unsubTabs();
      unsubMedia();
      unsubSettings();
    };
  }, [applyTheme]);

  // Sync WebContentsView bounds with the content container
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const updateBounds = () => {
      const rect = el.getBoundingClientRect();
      void window.priva.view
        .setBounds({
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.max(100, Math.round(rect.width)),
          height: Math.max(100, Math.round(rect.height)),
        })
        .catch(() => {});
    };

    updateBounds();
    const observer = new ResizeObserver(updateBounds);
    observer.observe(el);
    window.addEventListener('resize', updateBounds);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateBounds);
    };
  }, [showSidebar, settings.appearance.showBookmarkBar, settings.appearance.compactMode]);

  useEffect(() => {
    void window.priva.view.setVisible(!isInternal).catch(() => {});
  }, [isInternal]);

  // Global browser keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        void window.priva.tabs.create({ url: 'priva://newtab', active: true });
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void window.priva.tabs.create({ url: 'priva://newtab', isPrivate: true, active: true });
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Backspace') {
        // Panic Wipe: close every tab, erase history/cookies/cache/downloads
        e.preventDefault();
        void (async () => {
          const all = await window.priva.tabs.list();
          for (const t of all) {
            // blank the tab first so "restore closed tab" cannot reopen a wiped URL
            await window.priva.tabs.navigate(t.id, 'priva://newtab');
            await window.priva.tabs.close(t.id);
          }
          await window.priva.privacy.clearBrowsingData({
            history: true,
            cookies: true,
            cache: true,
            downloads: true,
          });
        })().catch(() => {});
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        void window.priva.tabs.restoreClosed();
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'w') {
        if (activeTab) {
          e.preventDefault();
          void window.priva.tabs.close(activeTab.id);
        }
      } else if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') || e.key === 'F5') {
        if (activeTab && !isInternal) {
          e.preventDefault();
          void window.priva.tabs.reload(activeTab.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, isInternal]);

  const handleNavigate = useCallback(
    async (input: string) => {
      if (activeTab) {
        await window.priva.tabs.navigate(activeTab.id, input);
      } else {
        await window.priva.tabs.create({ url: input, active: true });
      }
    },
    [activeTab]
  );

  const handleToggleSidebar = useCallback(() => {
    setShowSidebar((prev) => {
      const next = !prev;
      void window.priva.settings
        .update({ appearance: { ...settings.appearance, showSidebar: next } })
        .catch(() => {});
      return next;
    });
  }, [settings.appearance]);

  const renderInternalPage = () => {
    switch (normalizedInternal) {
      case 'priva://privacy':
        return <PrivacyDashboardPage />;
      case 'priva://settings':
        return <SettingsPage activeTabId={activeTab?.id} />;
      case 'priva://history':
        return <HistoryPage activeTabId={activeTab?.id} onNavigate={handleNavigate} />;
      case 'priva://bookmarks':
        return <BookmarksPage activeTabId={activeTab?.id} onNavigate={handleNavigate} />;
      case 'priva://downloads':
        return <DownloadsPage />;
      case 'priva://player':
        return (
          <VideoPlayerPage
            initialMedia={pendingMedia}
            playerSettings={settings.player}
          />
        );
      case 'priva://performance':
        return <PerformancePage />;
      case 'priva://newtab':
      default:
        return <NewTabPage activeTabId={activeTab?.id} onNavigate={handleNavigate} />;
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--priva-bg)] text-[var(--priva-text)] select-none">
      <TitleBar
        isPrivate={activeTab?.isPrivate}
        activeTabTitle={activeTab?.title}
        compactMode={settings.appearance.compactMode}
      />

      <TabBar
        tabs={tabs}
        compactMode={settings.appearance.compactMode}
        onSelectTab={(id) => void window.priva.tabs.switch(id)}
        onCloseTab={(id) => void window.priva.tabs.close(id)}
        onCreateTab={(isPrivate) =>
          void window.priva.tabs.create({ url: 'priva://newtab', isPrivate, active: true })
        }
      />

      <Toolbar
        activeTab={activeTab}
        searchEngine={settings.general.searchEngine}
        showSidebar={showSidebar}
        onToggleSidebar={handleToggleSidebar}
        onNavigate={handleNavigate}
      />

      {settings.appearance.showBookmarkBar && (
        <BookmarkBar activeTabId={activeTab?.id} onNavigate={handleNavigate} />
      )}

      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {showSidebar && (
          <Sidebar
            activeUrl={activeUrl}
            activeTabId={activeTab?.id}
            onNavigate={handleNavigate}
          />
        )}

        <main ref={contentRef} className="flex-1 min-w-0 min-h-0 relative overflow-auto bg-[var(--priva-bg)]">
          {isInternal ? (
            renderInternalPage()
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-[var(--priva-text-muted)]">
              {activeTab?.error ? (
                <div className="max-w-md p-6 rounded-2xl bg-[var(--priva-surface)] border border-[var(--priva-border)] text-center space-y-3">
                  <div className="text-sm font-semibold text-red-400">Page Failed to Load</div>
                  <div className="text-xs text-[var(--priva-text-muted)] break-all">
                    {activeTab.error}
                  </div>
                  <button
                    onClick={() => activeTab && void window.priva.tabs.reload(activeTab.id)}
                    className="px-4 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#A855F7] text-white text-xs font-medium transition-colors"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <span>Loading {activeTab?.url}...</span>
              )}
            </div>
          )}
        </main>
      </div>

      <PermissionPrompt />
      <StatusNotification />
    </div>
  );
}

export default App;
