import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyLookToRoot } from '../shared/themes';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import type {
  MediaSourcePayload,
  PrivaSettings,
  PrivacyStats,
  ReaderArticle,
  TabInfo,
} from '../shared/types';
import { isInternalUrl, normalizeInternalUrl } from '../shared/url';
import { BookmarkBar } from './components/BookmarkBar';
import { CommandPalette } from './components/CommandPalette';
import { FindBar } from './components/FindBar';
import { PermissionPrompt } from './components/PermissionPrompt';
import { QrShareModal } from './components/QrShareModal';
import { ReaderOverlay } from './components/ReaderOverlay';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { StatusNotification } from './components/StatusNotification';
import { PageLoadingFallback } from './components/PageLoadingFallback';
import { TabBar } from './components/TabBar';
import { TitleBar } from './components/TitleBar';
import { Toolbar } from './components/Toolbar';
import { NewTabPage } from './pages/NewTabPage';

const VideoPlayerPage = lazy(() =>
  import('./media/VideoPlayerPage').then((module) => ({ default: module.VideoPlayerPage }))
);
const DocsPage = lazy(() =>
  import('./pages/DocsPage').then((module) => ({ default: module.DocsPage }))
);
const BookmarksPage = lazy(() =>
  import('./pages/BookmarksPage').then((module) => ({ default: module.BookmarksPage }))
);
const DownloadsPage = lazy(() =>
  import('./pages/DownloadsPage').then((module) => ({ default: module.DownloadsPage }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((module) => ({ default: module.HistoryPage }))
);
const PerformancePage = lazy(() =>
  import('./pages/PerformancePage').then((module) => ({ default: module.PerformancePage }))
);
const PrivacyDashboardPage = lazy(() =>
  import('./pages/PrivacyDashboardPage').then((module) => ({
    default: module.PrivacyDashboardPage,
  }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage }))
);

export function App(): React.ReactElement {
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [settings, setSettings] = useState<PrivaSettings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<PrivacyStats | null>(null);
  const [showSidebar, setShowSidebar] = useState(true);
  const [pendingMedia, setPendingMedia] = useState<MediaSourcePayload | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerArticle, setReaderArticle] = useState<ReaderArticle | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toolbarOverlayOpen, setToolbarOverlayOpen] = useState(false);
  const [tabMenuOpen, setTabMenuOpen] = useState(false);
  const [bookmarkMenuOpen, setBookmarkMenuOpen] = useState(false);
  const [permissionOpen, setPermissionOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const activeTab = useMemo(() => tabs.find((t) => t.active) ?? tabs[0], [tabs]);
  const activeUrl = activeTab?.url ?? 'priva://newtab';
  const isInternal = isInternalUrl(activeUrl);
  const normalizedInternal = isInternal ? normalizeInternalUrl(activeUrl) : null;
  const isVerticalTabs = settings.appearance.tabLayout === 'vertical';

  const applyTheme = useCallback(
    (appearance: PrivaSettings['appearance'], privateMode: boolean) => {
      const root = document.documentElement;
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark =
        appearance.theme === 'dark' ||
        appearance.theme === 'amoled' ||
        (appearance.theme === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
      root.classList.toggle('light', !isDark);
      root.classList.toggle('amoled', appearance.theme === 'amoled');
      root.classList.toggle('safari', appearance.theme === 'safari');
      root.classList.toggle('private', privateMode);
      applyLookToRoot(root, appearance);
      if (appearance.theme === 'safari') {
        root.style.setProperty('--priva-accent', '#007aff');
      } else if (appearance.accentColor) {
        root.style.setProperty(
          '--priva-accent',
          appearance.accentColor.toLowerCase() === '#7c3aed' ? '#0A84FF' : appearance.accentColor
        );
      }
    },
    []
  );

  useEffect(() => {
    void window.priva.tabs.list().then(setTabs).catch(() => {});
    void window.priva.privacy.getStats().then(setStats).catch(() => {});
    void window.priva.settings
      .get()
      .then((s) => {
        setSettings(s);
        setShowSidebar(s.appearance.showSidebar);
      })
      .catch(() => {});

    const unsubTabs = window.priva.tabs.onStateChanged((nextTabs) => {
      setTabs(nextTabs);
    });

    const unsubStats = window.priva.privacy.onStatsUpdated(setStats);

    const unsubMedia = window.priva.media.onOpenInPlayer((payload) => {
      setPendingMedia(payload);
    });

    const unsubSettings = window.priva.settings.onUpdated((nextSettings) => {
      setSettings(nextSettings);
      setShowSidebar(nextSettings.appearance.showSidebar);
    });

    return () => {
      unsubTabs();
      unsubStats();
      unsubMedia();
      unsubSettings();
    };
  }, [applyTheme]);

  useEffect(() => {
    applyTheme(settings.appearance, Boolean(activeTab?.isPrivate));
  }, [activeTab?.isPrivate, applyTheme, settings.appearance]);

  // Sync WebContentsView bounds with the content container
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const updateBounds = () => {
      const rect = el.getBoundingClientRect();
      // Shift native WebContentsView down when FindBar is open so matches stay visible
      const findOffset = findOpen && !isInternal ? 48 : 0;
      void window.priva.view
        .setBounds({
          x: Math.round(rect.left),
          y: Math.round(rect.top + findOffset),
          width: Math.max(100, Math.round(rect.width)),
          height: Math.max(100, Math.round(rect.height - findOffset)),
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
  }, [
    showSidebar,
    settings.appearance.showBookmarkBar,
    settings.appearance.compactMode,
    settings.appearance.tabLayout,
    findOpen,
    isInternal,
  ]);

  // Auto-close ReaderOverlay when switching tabs or navigating away
  useEffect(() => {
    setReaderOpen(false);
    setReaderArticle(null);
  }, [activeTab?.id, activeUrl]);

  useEffect(() => {
    const shouldShowView =
      !isInternal &&
      !readerOpen &&
      !paletteOpen &&
      !toolbarOverlayOpen &&
      !tabMenuOpen &&
      !bookmarkMenuOpen &&
      !permissionOpen &&
      !qrOpen;
    void window.priva.view.setVisible(shouldShowView).catch(() => {});
  }, [
    isInternal,
    readerOpen,
    paletteOpen,
    toolbarOverlayOpen,
    tabMenuOpen,
    bookmarkMenuOpen,
    permissionOpen,
    qrOpen,
  ]);

  const handleOpenReader = useCallback(async () => {
    if (!activeTab || isInternal) return;
    setReaderOpen(true);
    setReaderLoading(true);
    setReaderArticle(null);
    try {
      const article = await window.priva.tabs.extractReader(activeTab.id);
      setReaderArticle(article);
    } catch {
      setReaderArticle(null);
    } finally {
      setReaderLoading(false);
    }
  }, [activeTab, isInternal]);

  const handleToggleFullscreen = useCallback(() => {
    void window.priva.window.toggleFullscreen().catch(() => {});
  }, []);

  const handlePanicWipe = useCallback(() => {
    void (async () => {
      const all = await window.priva.tabs.list();
      for (const t of all) {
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
  }, []);

  // Global browser keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && !e.shiftKey && key === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (mod && !e.shiftKey && key === 't') {
        e.preventDefault();
        void window.priva.tabs.create({ url: 'priva://newtab', active: true });
      } else if (mod && e.shiftKey && key === 'n') {
        e.preventDefault();
        void window.priva.tabs.create({ url: 'priva://newtab', isPrivate: true, active: true });
      } else if (mod && e.shiftKey && e.key === 'Backspace') {
        e.preventDefault();
        handlePanicWipe();
      } else if (mod && e.shiftKey && key === 't') {
        e.preventDefault();
        void window.priva.tabs.restoreClosed();
      } else if (mod && !e.shiftKey && key === 'w') {
        if (activeTab) {
          e.preventDefault();
          void window.priva.tabs.close(activeTab.id);
        }
      } else if ((mod && key === 'r') || e.key === 'F5') {
        if (activeTab && !isInternal) {
          e.preventDefault();
          void window.priva.tabs.reload(activeTab.id);
        }
      } else if (mod && !e.shiftKey && key === 'f') {
        e.preventDefault();
        setFindOpen(true);
      } else if (mod && (e.key === '=' || e.key === '+')) {
        if (activeTab) {
          e.preventDefault();
          const current = activeTab.zoomFactor ?? 1;
          const next = Math.min(3, Number((current + 0.1).toFixed(2)));
          void window.priva.tabs.setZoom(activeTab.id, next).catch(() => {});
        }
      } else if (mod && e.key === '-') {
        if (activeTab) {
          e.preventDefault();
          const current = activeTab.zoomFactor ?? 1;
          const next = Math.max(0.5, Number((current - 0.1).toFixed(2)));
          void window.priva.tabs.setZoom(activeTab.id, next).catch(() => {});
        }
      } else if (mod && e.key === '0') {
        if (activeTab) {
          e.preventDefault();
          void window.priva.tabs.setZoom(activeTab.id, 1).catch(() => {});
        }
      } else if (e.key === 'F11') {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (mod && !e.shiftKey && key === 'p') {
        if (activeTab && !isInternal) {
          e.preventDefault();
          void window.priva.tabs.printPage(activeTab.id).catch(() => {});
        }
      } else if (mod && e.key === 'Tab') {
        if (tabs.length > 1) {
          e.preventDefault();
          const currentIdx = Math.max(0, tabs.findIndex((t) => t.active));
          const nextIdx = e.shiftKey
            ? (currentIdx - 1 + tabs.length) % tabs.length
            : (currentIdx + 1) % tabs.length;
          void window.priva.tabs.switch(tabs[nextIdx].id);
        }
      } else if (mod && !e.shiftKey && e.key >= '1' && e.key <= '9') {
        if (tabs.length > 0) {
          e.preventDefault();
          const idx = e.key === '9' ? tabs.length - 1 : Number(e.key) - 1;
          if (tabs[idx]) {
            void window.priva.tabs.switch(tabs[idx].id);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, isInternal, tabs, handleToggleFullscreen, handlePanicWipe]);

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
      case 'priva://docs':
        return <DocsPage activeUrl={activeUrl} />;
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
      {isVerticalTabs ? (
        <TitleBar isPrivate={activeTab?.isPrivate} />
      ) : (
        <TabBar
          tabs={tabs}
          layout="horizontal"
          unified
          isPrivate={activeTab?.isPrivate}
          compactMode={settings.appearance.compactMode}
          onSelectTab={(id) => void window.priva.tabs.switch(id)}
          onCloseTab={(id) => void window.priva.tabs.close(id)}
          onCreateTab={(isPrivate) =>
            void window.priva.tabs.create({ url: 'priva://newtab', isPrivate, active: true })
          }
          onMenuOpenChange={setTabMenuOpen}
        />
      )}

      <Toolbar
        activeTab={activeTab}
        searchEngine={settings.general.searchEngine}
        showSidebar={showSidebar}
        onToggleSidebar={handleToggleSidebar}
        onNavigate={handleNavigate}
        onOpenFind={() => setFindOpen(true)}
        onOpenReader={() => void handleOpenReader()}
        onOpenQr={() => setQrOpen(true)}
        onToggleFullscreen={handleToggleFullscreen}
        onOverlayChange={setToolbarOverlayOpen}
      />

      {settings.appearance.showBookmarkBar && (
        <BookmarkBar
          activeTabId={activeTab?.id}
          onNavigate={handleNavigate}
          onMenuOpenChange={setBookmarkMenuOpen}
        />
      )}

      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {isVerticalTabs && (
          <TabBar
            tabs={tabs}
            layout="vertical"
            compactMode={settings.appearance.compactMode}
            onSelectTab={(id) => void window.priva.tabs.switch(id)}
            onCloseTab={(id) => void window.priva.tabs.close(id)}
            onCreateTab={(isPrivate) =>
              void window.priva.tabs.create({ url: 'priva://newtab', isPrivate, active: true })
            }
            onMenuOpenChange={setTabMenuOpen}
          />
        )}

        {showSidebar && !isVerticalTabs && (
          <div className="hidden md:flex">
            <Sidebar
              activeUrl={activeUrl}
              activeTabId={activeTab?.id}
              onNavigate={handleNavigate}
            />
          </div>
        )}

        <main ref={contentRef} className="flex-1 min-w-0 min-h-0 relative overflow-auto bg-[var(--priva-bg)]">
          {isInternal ? (
            <Suspense fallback={<PageLoadingFallback />}>{renderInternalPage()}</Suspense>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-[var(--priva-text-muted)]">
              {activeTab?.error ? (
                <div className="max-w-md p-6 rounded-xl bg-[var(--priva-surface)] border border-[var(--priva-border)] text-center space-y-3">
                  <div className="text-sm font-semibold text-red-400">Page Failed to Load</div>
                  <div className="text-xs text-[var(--priva-text-muted)] break-all">
                    {activeTab.error}
                  </div>
                  <button
                    onClick={() => activeTab && void window.priva.tabs.reload(activeTab.id)}
                    className="px-4 py-1.5 rounded-lg bg-[var(--priva-accent)] hover:opacity-90 text-white text-xs font-medium"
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

      <StatusBar
        activeTab={activeTab}
        stats={stats}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenPrivacy={() => void handleNavigate('priva://privacy')}
        onResetZoom={() =>
          activeTab && void window.priva.tabs.setZoom(activeTab.id, 1).catch(() => {})
        }
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        tabs={tabs}
        activeTab={activeTab}
        settings={settings}
        onNavigate={(url) => void handleNavigate(url)}
        onOpenFind={() => setFindOpen(true)}
        onOpenReader={() => void handleOpenReader()}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleSidebar={handleToggleSidebar}
        onPanicWipe={handlePanicWipe}
      />

      <FindBar
        isOpen={findOpen}
        tabId={activeTab?.id}
        onClose={() => setFindOpen(false)}
      />

      {readerOpen && (
        <ReaderOverlay
          article={readerArticle}
          isLoading={readerLoading}
          onSavePdf={() => window.print()}
          onClose={() => setReaderOpen(false)}
        />
      )}

      <QrShareModal
        open={qrOpen}
        url={activeUrl}
        title={activeTab?.title}
        onClose={() => setQrOpen(false)}
        onNavigate={(u) => void handleNavigate(u)}
      />

      <PermissionPrompt onVisibilityChange={setPermissionOpen} />
      <StatusNotification />
    </div>
  );
}

export default App;
