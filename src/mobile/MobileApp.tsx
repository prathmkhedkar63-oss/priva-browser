import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyLookToRoot } from '../shared/themes';
import { isPrivaNativeAvailable, PrivaNativeBrowser } from './privaNativeBrowser';
import { getMobileBackAction } from './mobileBackAction';
import { resolveOmniboxPosition } from './mobileLayout';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Cookie,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  FileText,
  Glasses,
  Globe,
  History,
  Home,
  Lock,
  Menu,
  MoreHorizontal,
  QrCode,
  Monitor,
  Moon,
  Play,
  RotateCw,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  ShieldOff,
  Star,
  Sun,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import privaLogo from '../../assets/priva-logo.svg';
import { DEFAULT_SETTINGS, SEARCH_ENGINES } from '../shared/defaults';
import { getEngineColor, getEngineShortLabel } from '../shared/favicons';
import { SiteFavicon } from '../renderer/components/SiteFavicon';
import { MobileTabGrid } from './components/MobileTabGrid';
import type {
  BookmarkItem,
  FilterListInfo,
  InternalPage,
  MediaSourcePayload,
  PrivaSettings,
  PrivacyStats,
  SearchEngineId,
  SearchSuggestion,
  SitePrivacySettings,
  TabInfo,
} from '../shared/types';
import {
  getHostnameSafe,
  getOriginSafe,
  isInternalUrl,
  normalizeInternalUrl,
} from '../shared/url';
import { PermissionPrompt } from '../renderer/components/PermissionPrompt';
import { StatusNotification } from '../renderer/components/StatusNotification';
import { AppErrorBoundary } from '../renderer/components/AppErrorBoundary';
import { PageLoadingFallback } from '../renderer/components/PageLoadingFallback';
import { QrShareModal } from '../renderer/components/QrShareModal';
import { ReaderOverlay } from '../renderer/components/ReaderOverlay';
import { NewTabPage } from '../renderer/pages/NewTabPage';
import { PrivaMicroLogo } from '../renderer/components/PrivaMicroLogo';
import { buildElementPickerScript, buildReaderExtractScript } from '../shared/pageScripts';
import type { ReaderArticle } from '../shared/types';

const BookmarksPage = lazy(() =>
  import('../renderer/pages/BookmarksPage').then((module) => ({ default: module.BookmarksPage }))
);
const DownloadsPage = lazy(() =>
  import('../renderer/pages/DownloadsPage').then((module) => ({ default: module.DownloadsPage }))
);
const DocsPage = lazy(() =>
  import('../renderer/pages/DocsPage').then((module) => ({ default: module.DocsPage }))
);
const HistoryPage = lazy(() =>
  import('../renderer/pages/HistoryPage').then((module) => ({ default: module.HistoryPage }))
);
const PerformancePage = lazy(() =>
  import('../renderer/pages/PerformancePage').then((module) => ({ default: module.PerformancePage }))
);
const PrivacyDashboardPage = lazy(() =>
  import('../renderer/pages/PrivacyDashboardPage').then((module) => ({
    default: module.PrivacyDashboardPage,
  }))
);
const SettingsPage = lazy(() =>
  import('../renderer/pages/SettingsPage').then((module) => ({ default: module.SettingsPage }))
);
const VideoPlayerPage = lazy(() =>
  import('../renderer/media/VideoPlayerPage').then((module) => ({
    default: module.VideoPlayerPage,
  }))
);


export function MobileApp(): React.ReactElement {
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [settings, setSettings] = useState<PrivaSettings>(DEFAULT_SETTINGS);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [stats, setStats] = useState<PrivacyStats | null>(null);
  const [filterLists, setFilterLists] = useState<FilterListInfo[]>([]);
  const [allowlist, setAllowlist] = useState<string[]>([]);
  const [siteSettings, setSiteSettings] = useState<SitePrivacySettings | null>(null);
  const [pendingMedia, setPendingMedia] = useState<MediaSourcePayload | null>(null);
  const [viewportWidth, setViewportWidth] = useState(
    () => (typeof window === 'undefined' ? 0 : window.innerWidth)
  );

  // Omnibox & popovers state
  const [inputValue, setInputValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showSecurityPopover, setShowSecurityPopover] = useState(false);
  const [showEngineMenu, setShowEngineMenu] = useState(false);
  const [showShieldsPopover, setShowShieldsPopover] = useState(false);

  // Mobile sheets state
  const [showTabSwitcher, setShowTabSwitcher] = useState(false);
  const [showMenuSheet, setShowMenuSheet] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [downloadPrompt, setDownloadPrompt] = useState<{
    url: string;
    filename: string;
    mimetype: string;
    userAgent: string;
  } | null>(null);
  const [downloadDir, setDownloadDir] = useState<'downloads' | 'documents'>('downloads');
  const [scrollHidden, setScrollHidden] = useState(false);
  const [contextMenuTarget, setContextMenuTarget] = useState<{
    type: 'link' | 'image' | 'imageLink';
    url: string;
  } | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerArticle, setReaderArticle] = useState<ReaderArticle | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [showRequestLog, setShowRequestLog] = useState(false);
  const [elementPickerActive, setElementPickerActive] = useState(false);
  const [popupEvents, setPopupEvents] = useState<Array<{ reason: string; url: string; origin: string; timestamp: number }>>([]);
  const [pendingPopupToast, setPendingPopupToast] = useState<{ reason: string; url: string; origin: string } | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  // Find in Page state
  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findMatch, setFindMatch] = useState<{ active: number; total: number }>({
    active: 0,
    total: 0,
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const topChromeRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const debounceRef = useRef<number | null>(null);
  const isNativeWebView = isPrivaNativeAvailable();
  const isPrivateRef = useRef(false);
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => {
    const updateViewportWidth = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', updateViewportWidth);
    return () => window.removeEventListener('resize', updateViewportWidth);
  }, []);

  const activeTab = useMemo(() => tabs.find((t) => t.active) ?? tabs[0], [tabs]);
  const activeUrl = activeTab?.url ?? 'priva://newtab';
  const isInternal = isInternalUrl(activeUrl);
  const normalizedInternal = isInternal ? normalizeInternalUrl(activeUrl) : null;
  const isPrivate = Boolean(activeTab?.isPrivate);
  isPrivateRef.current = isPrivate;
  const currentOrigin = getOriginSafe(activeUrl);
  const currentHost = getHostnameSafe(activeUrl);
  const existingBookmark = bookmarks.find((b) => b.url === activeUrl);
  const isBottomOmnibox =
    resolveOmniboxPosition(settings.appearance.omniboxPosition, viewportWidth) === 'bottom';
  const backAction = useMemo(
    () =>
      getMobileBackAction({
        fullscreen: false,
        tabSwitcherOpen: showTabSwitcher,
        menuOpen: showMenuSheet,
        findOpen: showFindBar,
        popoverOpen:
          showSuggestions ||
          showSecurityPopover ||
          showEngineMenu ||
          showShieldsPopover,
        inputFocused: isFocused,
        canGoBack: Boolean(activeTab?.canGoBack),
        isNewTab: normalizedInternal === 'priva://newtab',
        openTabCount: tabs.length,
      }),
    [
      activeTab?.canGoBack,
      isFocused,
      normalizedInternal,
      showEngineMenu,
      showFindBar,
      showMenuSheet,
      showSecurityPopover,
      showShieldsPopover,
      showSuggestions,
      showTabSwitcher,
      tabs.length,
    ]
  );

  const applyTheme = useCallback(
    (appearance: PrivaSettings['appearance'], privateMode: boolean) => {
      const root = document.documentElement;
      const prefersDark =
        typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-color-scheme: dark)').matches
          : true;
      const isDark =
        appearance.theme === 'dark' ||
        appearance.theme === 'amoled' ||
        (appearance.theme === 'system' && prefersDark);
      const isAmoled = appearance.theme === 'amoled';
      if (isNativeWebView) {
        void PrivaNativeBrowser.setSystemBarTheme({ dark: isDark }).catch((error: unknown) => {
          console.error('Unable to update Android system bar theme', error);
        });
      }
      root.classList.toggle('dark', isDark);
      root.classList.toggle('light', !isDark);
      root.classList.toggle('amoled', isAmoled);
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

      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute(
          'content',
          privateMode ? '#140B24' : isAmoled ? '#000000' : isDark ? '#09090B' : '#FAFAFA'
        );
      }
    },
    [isNativeWebView]
  );

  // Bootstrap state & subscribe to bridge updates
  useEffect(() => {
    void window.priva.tabs.list().then(setTabs).catch(() => {});
    void window.priva.bookmarks.list().then(setBookmarks).catch(() => {});
    void window.priva.privacy.getStats().then(setStats).catch(() => {});
    void window.priva.privacy.getFilterLists().then(setFilterLists).catch(() => {});
    void window.priva.privacy.getAllowlist().then(setAllowlist).catch(() => {});

    void window.priva.settings
      .get()
      .then((s) => {
        setSettings(s);
        applyTheme(s.appearance, isPrivateRef.current);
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
      applyTheme(nextSettings.appearance, isPrivateRef.current);
    });
    const unsubFind = window.priva.tabs.onFindResult((res) => {
      setFindMatch({ active: res.activeMatchOrdinal, total: res.matches });
    });

    const dlPromptPromise = isNativeWebView
      ? PrivaNativeBrowser.addListener('downloadPrompt', (info) => {
          setDownloadDir('downloads');
          setDownloadPrompt(info);
        })
      : null;

    const ctxMenuPromise = isNativeWebView
      ? PrivaNativeBrowser.addListener('contextMenu', (info) => {
          if (settings.appearance.hapticsEnabled !== false) {
            void PrivaNativeBrowser.haptic({ style: 'medium' }).catch(() => {});
          }
          setContextMenuTarget({ type: info.type, url: info.url });
        })
      : null;

    const scrollDirPromise = isNativeWebView
      ? PrivaNativeBrowser.addListener('scrollDirection', ({ direction }) => {
          setScrollHidden(direction === 'down');
        })
      : null;

    const handlePending = (launch: { url?: string; action?: string }) => {
      if (launch.url) {
        void window.priva.tabs.create({ url: launch.url, active: true });
      } else if (launch.action === 'private_tab') {
        void window.priva.tabs.create({ url: 'priva://newtab', isPrivate: true, active: true });
      } else if (launch.action === 'pdf_scanner') {
        void window.priva.tabs.create({ url: 'priva://docs?tool=scan', active: true });
      } else if (launch.action === 'quick_search') {
        window.setTimeout(() => inputRef.current?.focus(), 120);
      }
    };

    if (isNativeWebView) {
      void PrivaNativeBrowser.consumePendingLaunch().then(handlePending).catch(() => {});
    }
    const launchIntentPromise = isNativeWebView
      ? PrivaNativeBrowser.addListener('launchIntent', handlePending)
      : null;

    const popupPromise = isNativeWebView
      ? PrivaNativeBrowser.addListener('popupBlocked', ({ rawJson }) => {
          try {
            const parsed = JSON.parse(rawJson) as { reason?: string; url?: string; origin?: string; timestamp?: number };
            const entry = {
              reason: parsed.reason || 'blocked-popup',
              url: parsed.url || '',
              origin: parsed.origin || '',
              timestamp: parsed.timestamp || Date.now(),
            };
            setPopupEvents((prev) => [entry, ...prev].slice(0, 25));
            if (entry.url && entry.url !== 'about:blank' && entry.reason !== 'click-hijack-overlay') {
              setPendingPopupToast({ reason: entry.reason, url: entry.url, origin: entry.origin });
            }
          } catch {
            // ignore
          }
        })
      : null;

    return () => {
      unsubTabs();
      unsubStats();
      unsubMedia();
      unsubSettings();
      unsubFind();
      void dlPromptPromise?.then((h) => h.remove()).catch(() => {});
      void ctxMenuPromise?.then((h) => h.remove()).catch(() => {});
      void scrollDirPromise?.then((h) => h.remove()).catch(() => {});
      void launchIntentPromise?.then((h) => h.remove()).catch(() => {});
      void popupPromise?.then((h) => h.remove()).catch(() => {});
    };
  }, [applyTheme, isNativeWebView, settings.appearance.hapticsEnabled]);

  // Listen to system dark mode changes when theme === 'system'
  useEffect(() => {
    applyTheme(settings.appearance, isPrivate);
    if (settings.appearance.theme !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => applyTheme(settings.appearance, isPrivate);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [settings.appearance, isPrivate, applyTheme]);

  // Sync omnibox text with active tab URL when unfocused
  useEffect(() => {
    if (!isFocused) {
      setInputValue(activeUrl === 'priva://newtab' ? '' : activeUrl);
    }
  }, [activeUrl, isFocused]);

  // Sync per-site privacy settings & bookmarks on navigation
  useEffect(() => {
    void window.priva.bookmarks.list().then(setBookmarks).catch(() => {});
    void window.priva.privacy.getAllowlist().then(setAllowlist).catch(() => {});
    void window.priva.privacy.getFilterLists().then(setFilterLists).catch(() => {});

    if (!currentOrigin || isInternal) {
      setSiteSettings(null);
      return;
    }
    void window.priva.privacy
      .getSiteSettings(currentOrigin)
      .then(setSiteSettings)
      .catch(() => {});
  }, [activeUrl, currentOrigin, isInternal]);

  // Close top chrome popovers when tapping outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (topChromeRef.current && !topChromeRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
        setShowSecurityPopover(false);
        setShowEngineMenu(false);
        setShowShieldsPopover(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('touchstart', handleOutside);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  // Close find bar when the active tab changes
  const activeTabId = activeTab?.id;
  useEffect(() => {
    setShowFindBar(false);
    setFindQuery('');
    setFindMatch({ active: 0, total: 0 });
  }, [activeTabId]);

  const closeAllOverlays = useCallback(() => {
    setShowSuggestions(false);
    setShowSecurityPopover(false);
    setShowEngineMenu(false);
    setShowShieldsPopover(false);
    setShowMenuSheet(false);
  }, []);

  const handleNavigate = useCallback(
    async (input: string) => {
      const trimmed = input.trim();
      if (!trimmed) return;
      closeAllOverlays();
      inputRef.current?.blur();

      if (activeTab) {
        await window.priva.tabs.navigate(activeTab.id, trimmed);
      } else {
        await window.priva.tabs.create({ url: trimmed, active: true });
      }
    },
    [activeTab, closeAllOverlays]
  );

  const openExternalUrl = useCallback(
    async (url: string) => {
      if (!url || isInternalUrl(url)) return;
      if (isNativeWebView && activeTab) {
        await window.priva.tabs.navigate(activeTab.id, url);
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    [activeTab, isNativeWebView]
  );

  // Sync embedded Android WebView bounds with <main> container (rAF-throttled)
  useEffect(() => {
    const el = contentRef.current;
    if (!el || !isNativeWebView) return;

    let lastBounds = '';
    let rafId = 0;
    const flushBounds = () => {
      rafId = 0;
      const rect = el.getBoundingClientRect();
      const bounds = {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.max(100, Math.round(rect.width)),
        height: Math.max(100, Math.round(rect.height)),
      };
      const boundsKey = `${bounds.x}:${bounds.y}:${bounds.width}:${bounds.height}`;
      if (boundsKey === lastBounds) return;
      lastBounds = boundsKey;
      void window.priva.view
        .setBounds(bounds)
        .catch(() => {});
    };

    const updateBounds = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(flushBounds);
    };

    flushBounds();
    const observer = new ResizeObserver(updateBounds);
    observer.observe(el);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('resize', updateBounds);
    visualViewport?.addEventListener('scroll', updateBounds);
    window.addEventListener('resize', updateBounds);
    window.addEventListener('orientationchange', updateBounds);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      visualViewport?.removeEventListener('resize', updateBounds);
      visualViewport?.removeEventListener('scroll', updateBounds);
      window.removeEventListener('resize', updateBounds);
      window.removeEventListener('orientationchange', updateBounds);
    };
  }, [isNativeWebView, isInternal, showFindBar]);

  const hasBlockingOverlay =
    showTabSwitcher ||
    showMenuSheet ||
    showShieldsPopover ||
    (showSuggestions && suggestions.length > 0) ||
    showEngineMenu ||
    showSecurityPopover ||
    Boolean(downloadPrompt) ||
    Boolean(contextMenuTarget) ||
    readerOpen ||
    qrOpen ||
    !settings.appearance.onboardingDone;

  useEffect(() => {
    if (!isNativeWebView) return;
    void window.priva.view
      .setVisible(!isInternal && !hasBlockingOverlay && !activeTab?.error)
      .catch(() => {});
  }, [isNativeWebView, isInternal, hasBlockingOverlay, activeTab?.error]);

const fetchSuggestions = (query: string) => {
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await window.priva.search.getSuggestions(trimmed);
        setSuggestions(res.slice(0, 6));
      } catch {
        setSuggestions([]);
      }
    }, 100);
  };

  const handleSelectEngine = async (engineId: SearchEngineId) => {
    setShowEngineMenu(false);
    const updated = await window.priva.settings.update({
      general: { ...settings.general, searchEngine: engineId },
    });
    setSettings(updated);
  };

  const handleToggleBookmark = async () => {
    if (!activeUrl || activeUrl === 'priva://newtab') return;
    if (existingBookmark) {
      await window.priva.bookmarks.delete(existingBookmark.id);
    } else {
      await window.priva.bookmarks.add({
        title: activeTab?.title || activeUrl,
        url: activeUrl,
        favicon: activeTab?.favicon,
      });
    }
    const updated = await window.priva.bookmarks.list();
    setBookmarks(updated);
  };

  const handleSaveToReadingList = async () => {
    if (!activeUrl || activeUrl === 'priva://newtab') return;
    await window.priva.bookmarks.add({
      title: activeTab?.title || activeUrl,
      url: activeUrl,
      favicon: activeTab?.favicon,
      folder: 'Reading List',
    });
    const updated = await window.priva.bookmarks.list();
    setBookmarks(updated);
    setShowMenuSheet(false);
  };

  const handleToggleSiteShields = async () => {
    if (!siteSettings || !currentOrigin) return;
    const updated = await window.priva.privacy.setSiteSettings({
      ...siteSettings,
      shieldsEnabled: !siteSettings.shieldsEnabled,
    });
    setSiteSettings(updated);
  };

  const handleToggleAllowlistOrigin = async () => {
    if (!currentOrigin || isInternal) return;
    const updated = await window.priva.privacy.toggleAllowlist(currentOrigin);
    setAllowlist(updated);
  };

  const handleCopyUrl = async () => {
    if (!activeUrl) return;
    try {
      await navigator.clipboard?.writeText(activeUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
      const clearSec = settings.privacy.clipboardAutoClearSec ?? 30;
      if (isPrivate && clearSec > 0) {
        window.setTimeout(() => {
          void navigator.clipboard?.writeText('').catch(() => {});
        }, clearSec * 1000);
      }
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleCreateTab = async (privateMode: boolean) => {
    setShowTabSwitcher(false);
    setShowMenuSheet(false);
    await window.priva.tabs.create({
      url: 'priva://newtab',
      isPrivate: privateMode,
      active: true,
    });
  };

  const handleSwitchTab = async (tabId: string) => {
    const target = tabs.find((t) => t.id === tabId);
    if (
      target?.isPrivate &&
      settings.privacy.biometricPrivateLock &&
      isNativeWebView
    ) {
      const res = await PrivaNativeBrowser.authenticateBiometric().catch(() => ({
        authenticated: false,
      }));
      if (!res.authenticated) return;
    }
    if (isNativeWebView && settings.appearance.hapticsEnabled !== false) {
      void PrivaNativeBrowser.haptic({ style: 'light' }).catch(() => {});
    }
    setScrollHidden(false);
    setShowTabSwitcher(false);
    await window.priva.tabs.switch(tabId);
  };

  const handleOpenReaderMode = async () => {
    if (!activeTab || isInternal || !isNativeWebView) return;
    setShowMenuSheet(false);
    setReaderOpen(true);
    setReaderLoading(true);
    try {
      const { result } = await PrivaNativeBrowser.evaluateJs({
        tabId: activeTab.id,
        script: buildReaderExtractScript(),
      });
      const parsed = JSON.parse(JSON.parse(result) as string) as ReaderArticle | null;
      setReaderArticle(parsed);
    } catch {
      setReaderArticle(null);
    } finally {
      setReaderLoading(false);
    }
  };

  const handleStartElementPicker = async () => {
    if (!activeTab || isInternal || !isNativeWebView) return;
    setShowShieldsPopover(false);
    setElementPickerActive(true);
    await PrivaNativeBrowser.evaluateJs({
      tabId: activeTab.id,
      script: buildElementPickerScript(),
    }).catch(() => {});
  };

  const handleSavePickedElement = async () => {
    if (!activeTab || !currentOrigin || !isNativeWebView) {
      setElementPickerActive(false);
      return;
    }
    try {
      const { result } = await PrivaNativeBrowser.evaluateJs({
        tabId: activeTab.id,
        script: 'window.__privaLastPickedSelector || ""',
      });
      const selector = JSON.parse(result) as string;
      if (selector) {
        const existing = settings.privacy.customCosmeticRules ?? {};
        const list = existing[currentOrigin] ?? [];
        if (!list.includes(selector)) {
          const updated = await window.priva.settings.update({
            privacy: {
              ...settings.privacy,
              customCosmeticRules: { ...existing, [currentOrigin]: [...list, selector] },
            },
          });
          setSettings(updated);
        }
      }
    } catch {
      // ignore
    } finally {
      setElementPickerActive(false);
    }
  };

  const handlePanicWipe = async () => {
    if (!confirmWipe) {
      setConfirmWipe(true);
      window.setTimeout(() => setConfirmWipe(false), 4000);
      return;
    }
    setConfirmWipe(false);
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
    setShowMenuSheet(false);
  };

  const handleToggleTheme = async () => {
    const nextTheme =
      settings.appearance.theme === 'dark' || settings.appearance.theme === 'amoled'
        ? 'light'
        : 'dark';
    const updated = await window.priva.settings.update({
      appearance: { ...settings.appearance, theme: nextTheme },
    });
    setSettings(updated);
  };

  const handleToggleDesktopMode = async () => {
    if (!activeTab) return;
    setShowMenuSheet(false);
    await window.priva.tabs.setDesktopMode(activeTab.id, !activeTab.desktopMode);
  };

  const handleShareUrl = async () => {
    setShowMenuSheet(false);
    if (!activeUrl) return;
    if (isPrivaNativeAvailable()) {
      try {
        await PrivaNativeBrowser.shareUrl({ url: activeUrl, title: activeTab?.title });
        return;
      } catch {
        // Fall through to Web Share / clipboard
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ url: activeUrl, title: activeTab?.title });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await handleCopyUrl();
  };

  const handleOpenFindBar = () => {
    setShowMenuSheet(false);
    setShowFindBar(true);
    window.setTimeout(() => findInputRef.current?.focus(), 60);
  };

  const handleCloseFindBar = useCallback(() => {
    setShowFindBar(false);
    setFindQuery('');
    setFindMatch({ active: 0, total: 0 });
    if (activeTab) {
      void window.priva.tabs.stopFindInPage(activeTab.id);
    }
  }, [activeTab]);

  // Android hardware/gesture back: close UI layers first, then navigate, then minimize
  const backStateRef = useRef({ tabs, activeTab, showTabSwitcher, showMenuSheet, showFindBar, isInternal, normalizedInternal });
  backStateRef.current = { tabs, activeTab, showTabSwitcher, showMenuSheet, showFindBar, isInternal, normalizedInternal };
  useEffect(() => {
    if (!isNativeWebView) return;
    let handle: { remove: () => Promise<void> } | undefined;
    let cancelled = false;
    void PrivaNativeBrowser.addListener('hardwareBack', () => {
      const st = backStateRef.current;
      if (st.showTabSwitcher) return setShowTabSwitcher(false);
      if (st.showMenuSheet) return setShowMenuSheet(false);
      if (st.showFindBar) return handleCloseFindBar();
      if (showSuggestions || showEngineMenu || showSecurityPopover || showShieldsPopover) {
        return closeAllOverlays();
      }
      if (st.activeTab?.canGoBack) return void window.priva.tabs.back(st.activeTab.id);
      if (st.isInternal && st.normalizedInternal !== 'priva://newtab' && st.activeTab) {
        return void window.priva.tabs.navigate(st.activeTab.id, 'priva://newtab');
      }
      if (st.tabs.length > 1 && st.activeTab) return void window.priva.tabs.close(st.activeTab.id);
      void PrivaNativeBrowser.exitApp().catch(() => {});
    }).then((h) => {
      if (cancelled) void h.remove();
      else handle = h;
    });
    return () => {
      cancelled = true;
      void handle?.remove();
    };
  }, [
    isNativeWebView,
    showSuggestions,
    showEngineMenu,
    showSecurityPopover,
    showShieldsPopover,
    closeAllOverlays,
    handleCloseFindBar,
  ]);

  const handleNativeBackAction = useCallback(
    (action: string) => {
      switch (action) {
        case 'close-tab-switcher':
          setShowTabSwitcher(false);
          break;
        case 'close-menu':
          setShowMenuSheet(false);
          break;
        case 'close-find':
          handleCloseFindBar();
          break;
        case 'close-popover':
          closeAllOverlays();
          break;
        case 'dismiss-input':
          setIsFocused(false);
          setShowSuggestions(false);
          inputRef.current?.blur();
          break;
        case 'navigate-back':
          if (activeTab) void window.priva.tabs.back(activeTab.id);
          break;
        case 'go-to-new-tab':
          if (activeTab) void window.priva.tabs.navigate(activeTab.id, 'priva://newtab');
          break;
        case 'close-tab':
          if (activeTab) void window.priva.tabs.close(activeTab.id);
          break;
        case 'exit-fullscreen':
        case 'minimize':
        default:
          break;
      }
    },
    [activeTab, closeAllOverlays, handleCloseFindBar]
  );

  useEffect(() => {
    if (!isNativeWebView) return;
    void PrivaNativeBrowser.setBackAction({ action: backAction }).catch((error: unknown) => {
      console.error('Unable to update Android back action', error);
    });
  }, [backAction, isNativeWebView]);

  useEffect(() => {
    if (!isNativeWebView) return;
    let disposed = false;
    let listener: { remove: () => Promise<void> } | undefined;
    void PrivaNativeBrowser.addListener('hardwareBackPressed', ({ action }) => {
      handleNativeBackAction(action);
    })
      .then((registeredListener) => {
        if (disposed) {
          void registeredListener.remove();
        } else {
          listener = registeredListener;
        }
      })
      .catch((error: unknown) => {
        console.error('Unable to register Android back action listener', error);
      });
    return () => {
      disposed = true;
      if (listener) void listener.remove();
    };
  }, [handleNativeBackAction, isNativeWebView]);

  const handleFindStep = (forward: boolean) => {
    if (!activeTab || !findQuery) return;
    void window.priva.tabs.findInPage(activeTab.id, findQuery, { forward, findNext: true });
  };

  const currentEngine = SEARCH_ENGINES[settings.general.searchEngine] ?? SEARCH_ENGINES.google;
  const showOnboarding = !settings.appearance.onboardingDone;
  const securityState = activeTab?.securityState ?? 'internal';
  const isOriginAllowlisted = Boolean(
    currentOrigin && (allowlist.includes(currentOrigin) || (currentHost && allowlist.includes(currentHost)))
  );
  const shieldsOn = (siteSettings ? siteSettings.shieldsEnabled : true) && !isOriginAllowlisted;
  const siteStats = currentOrigin ? stats?.perSite[currentOrigin] : undefined;
  const siteBlockedCount = siteStats
    ? siteStats.ads + siteStats.trackers + siteStats.cookies
    : 0;
  const activeFilterRuleCount = useMemo(
    () =>
      filterLists
        .filter((l) => l.enabled)
        .reduce((sum, l) => sum + l.ruleCount, 0),
    [filterLists]
  );

  const renderSecurityIcon = () => {
    switch (securityState) {
      case 'secure':
        return <Lock className="w-4 h-4 text-emerald-400" />;
      case 'internal':
        return <ShieldCheck className="w-4 h-4 text-purple-400" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-400" />;
      case 'insecure':
        return <Unlock className="w-4 h-4 text-red-400" />;
    }
  };

  const renderSuggestionIcon = (s: SearchSuggestion) => {
    switch (s.type) {
      case 'history':
        return s.url.startsWith('http') ? (
          <SiteFavicon url={s.url} title={s.title} size={16} className="w-4 h-4 rounded-sm object-contain" />
        ) : (
          <History className="w-4 h-4 text-[var(--priva-text-muted)]" />
        );
      case 'bookmark':
        return s.url.startsWith('http') ? (
          <SiteFavicon url={s.url} title={s.title} size={16} className="w-4 h-4 rounded-sm object-contain" />
        ) : (
          <Bookmark className="w-4 h-4 text-purple-400" />
        );
      case 'url':
        return s.url.startsWith('http') ? (
          <SiteFavicon url={s.url} title={s.title} size={16} className="w-4 h-4 rounded-sm object-contain" />
        ) : (
          <Globe className="w-4 h-4 text-emerald-400" />
        );
      default:
        return <Search className="w-4 h-4 text-purple-400" />;
    }
  };

  const renderExternalViewport = () => {
    const isBlockedByShields = Boolean(activeTab?.error?.includes('PRIVA Shields'));
    const siteRecentBlocked = (stats?.recentBlocked ?? [])
      .filter((entry) => !currentOrigin || entry.siteOrigin === currentOrigin)
      .slice(0, 5);

    if (activeTab?.error) {
      return (
        <div className="h-full w-full overflow-y-auto mobile-scroll px-4 py-6">
          <div className="max-w-md mx-auto space-y-4">
            <div className="p-5 rounded-2xl border border-purple-500/30 bg-[var(--priva-surface)] space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5 text-purple-400" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold">
                    {isBlockedByShields ? 'Blocked by PRIVA Shields' : 'Page Unavailable'}
                  </h2>
                  <p className="text-xs text-[var(--priva-text-muted)] truncate">
                    {currentHost || activeUrl}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[var(--priva-text-muted)] leading-relaxed break-words">
                {activeTab.error}
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void window.priva.tabs.reload(activeTab.id)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600 text-white mobile-touch"
                >
                  Try Again
                </button>
                {activeTab.canGoBack && (
                  <button
                    type="button"
                    onClick={() => void window.priva.tabs.back(activeTab.id)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[var(--priva-text)] mobile-touch"
                  >
                    Go Back
                  </button>
                )}
                {isBlockedByShields && currentOrigin && (
                  <button
                    type="button"
                    onClick={async () => {
                      await handleToggleAllowlistOrigin();
                      await window.priva.tabs.reload(activeTab.id);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-purple-600/20 border border-purple-500/30 text-purple-300 mobile-touch"
                  >
                    Allow &amp; Reload
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleNavigate('priva://privacy')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0A84FF] text-white mobile-touch"
                >
                  Privacy Dashboard
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (!activeTab?.error && isNativeWebView) {
      return (
        <div className="h-full w-full flex flex-col items-center justify-center px-6 text-center bg-[var(--priva-bg)]">
          <img src={privaLogo} alt="PRIVA" className="w-10 h-10 mb-3 opacity-80" />
          <p className="text-xs font-medium text-[var(--priva-text-muted)]">
            {activeTab?.isLoading ? `Loading ${currentHost || activeUrl}...` : currentHost || activeUrl}
          </p>
        </div>
      );
    }

    return (
      <div className="h-full w-full overflow-y-auto mobile-scroll px-4 py-6">
        <div className="max-w-md mx-auto space-y-4">
          {/* External Mobile Launch Card */}
          <div className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-purple-600/15 border border-purple-500/25 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5 text-purple-400" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold truncate">
                      {activeTab?.title || currentHost || activeUrl}
                    </h2>
                    {isPrivate && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-600/20 text-purple-300 border border-purple-500/30 shrink-0">
                        <EyeOff className="w-2.5 h-2.5" />
                        Private
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--priva-text-muted)] truncate mt-0.5">
                    {activeUrl}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                aria-label="Copy URL"
                className="mobile-tap-target rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)] text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch shrink-0"
              >
                {copiedUrl ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium ${
                  securityState === 'secure'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : securityState === 'insecure'
                    ? 'bg-red-500/15 text-red-400'
                    : 'bg-amber-500/15 text-amber-400'
                }`}
              >
                {renderSecurityIcon()}
                <span>
                  {securityState === 'secure'
                    ? 'HTTPS Encrypted'
                    : securityState === 'insecure'
                    ? 'Insecure HTTP'
                    : 'External Link'}
                </span>
              </span>

              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium ${
                  shieldsOn
                    ? 'bg-purple-600/15 text-purple-400'
                    : 'bg-[var(--priva-bg)] text-[var(--priva-text-muted)]'
                }`}
              >
                {shieldsOn ? <Shield className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
                <span>Shields {shieldsOn ? 'Active' : 'Paused'}</span>
              </span>
            </div>

            <p className="text-xs text-[var(--priva-text-muted)] leading-relaxed">
              External websites cannot be reliably embedded inside mobile web iframes due to X-Frame-Options and Content-Security-Policy protections. Open this page in a new browser tab or run the PRIVA Android app for native in-app WebView browsing.
            </p>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void openExternalUrl(activeUrl)}
                className="w-full py-3 px-4 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-purple-500/20 mobile-touch transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Open in New Tab</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleBookmark()}
                  className="py-2 px-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)] text-xs font-medium flex items-center justify-center gap-1.5 mobile-touch"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      existingBookmark ? 'text-purple-400 fill-purple-400' : 'text-[var(--priva-text-muted)]'
                    }`}
                  />
                  <span>{existingBookmark ? 'Bookmarked' : 'Bookmark'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => activeTab && void window.priva.tabs.home(activeTab.id)}
                  className="py-2 px-3 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)] text-xs font-medium flex items-center justify-center gap-1.5 mobile-touch"
                >
                  <Home className="w-3.5 h-3.5 text-purple-400" />
                  <span>New Tab Home</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Blocked-Tracker & Filter Preview Card */}
          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-purple-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--priva-text-muted)]">
                  Live Privacy Preview
                </h3>
              </div>
              <span className="text-[11px] font-mono text-purple-400">
                {activeFilterRuleCount.toLocaleString()} rules active
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-center">
                <div className="text-base font-bold text-purple-400">
                  {siteStats?.ads ?? 0}
                </div>
                <div className="text-[10px] text-[var(--priva-text-muted)]">Site Ads</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-center">
                <div className="text-base font-bold text-violet-400">
                  {siteStats?.trackers ?? 0}
                </div>
                <div className="text-[10px] text-[var(--priva-text-muted)]">Site Trackers</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-center">
                <div className="text-base font-bold text-emerald-400">
                  {stats?.httpsUpgrades ?? 0}
                </div>
                <div className="text-[10px] text-[var(--priva-text-muted)]">HTTPS Upgrades</div>
              </div>
            </div>

            {siteRecentBlocked.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold text-[var(--priva-text-muted)]">
                  Blocked Events
                </p>
                {siteRecentBlocked.map((ev, idx) => (
                  <div
                    key={`${ev.timestamp}-${idx}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--priva-bg)] text-[11px]"
                  >
                    <span className="truncate font-mono">{ev.domain}</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] uppercase bg-purple-600/20 text-purple-400 shrink-0">
                      {ev.category}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--priva-text-muted)]">
                Navigation filter checks are active for {currentHost || 'this destination'}. Subresource blocking inside native SFSafariViewController / Chrome Custom Tabs is managed by the OS browser sandbox.
              </p>
            )}

            <button
              type="button"
              onClick={() => void handleNavigate('priva://privacy')}
              className="w-full py-2 rounded-xl text-xs font-medium bg-purple-600/15 text-purple-400 hover:bg-purple-600/25 transition-colors mobile-touch"
            >
              Open Privacy Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderInternalPage = () => {
    let page: React.ReactNode;
    switch (normalizedInternal) {
      case 'priva://privacy':
        page = <PrivacyDashboardPage />;
        break;
      case 'priva://settings':
        page = <SettingsPage activeTabId={activeTab?.id} />;
        break;
      case 'priva://history':
        page = <HistoryPage activeTabId={activeTab?.id} onNavigate={handleNavigate} />;
        break;
      case 'priva://bookmarks':
        page = <BookmarksPage activeTabId={activeTab?.id} onNavigate={handleNavigate} />;
        break;
      case 'priva://downloads':
        page = <DownloadsPage />;
        break;
      case 'priva://docs':
        page = <DocsPage activeUrl={activeUrl} />;
        break;
      case 'priva://player':
        page = (
          <VideoPlayerPage
            initialMedia={pendingMedia}
            playerSettings={settings.player}
          />
        );
        break;
      case 'priva://performance':
        page = <PerformancePage />;
        break;
      case 'priva://newtab':
      default:
        page = <NewTabPage activeTabId={activeTab?.id} onNavigate={handleNavigate} />;
    }
    return (
      <AppErrorBoundary
        key={normalizedInternal ?? 'internal'}
        onRecover={() => {
          if (activeTab) void window.priva.tabs.navigate(activeTab.id, 'priva://newtab');
        }}
        message="PRIVA couldn't display this page. Your tabs and browsing data are unchanged."
      >
        {page}
      </AppErrorBoundary>
    );
  };

  const handleToggleForceDark = async () => {
    const updated = await window.priva.settings.update({
      appearance: {
        ...settings.appearance,
        forceDarkSites: !settings.appearance.forceDarkSites,
      },
    });
    setSettings(updated);
  };

  const handleCompleteOnboarding = async (patch: Partial<PrivaSettings>) => {
    const updated = await window.priva.settings.update({
      ...patch,
      appearance: {
        ...settings.appearance,
        ...(patch.appearance ?? {}),
        onboardingDone: true,
      },
    });
    setSettings(updated);
  };

  const handleBottomSwipeStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (t) swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleBottomSwipeEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (dy < -42 && Math.abs(dy) > Math.abs(dx)) {
      setShowMenuSheet(false);
      setShowTabSwitcher(true);
      return;
    }
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) && tabs.length > 1) {
      const idx = Math.max(0, tabs.findIndex((tab) => tab.active));
      const nextIdx = dx < 0 ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
      void window.priva.tabs.switch(tabs[nextIdx].id);
    }
  };

  const menuDestinations: Array<{
    label: string;
    url: InternalPage;
    icon: React.ReactNode;
  }> = [
    { label: 'Privacy Dashboard', url: 'priva://privacy', icon: <Shield className="w-4 h-4 text-purple-400" /> },
    { label: 'Bookmarks', url: 'priva://bookmarks', icon: <Bookmark className="w-4 h-4 text-purple-400" /> },
    { label: 'History', url: 'priva://history', icon: <History className="w-4 h-4 text-purple-400" /> },
    { label: 'Downloads', url: 'priva://downloads', icon: <Download className="w-4 h-4 text-purple-400" /> },
    { label: 'PDF & Docs', url: 'priva://docs', icon: <FileText className="w-4 h-4 text-purple-400" /> },
    { label: 'PRIVA Player', url: 'priva://player', icon: <Play className="w-4 h-4 text-purple-400" /> },
    { label: 'Performance', url: 'priva://performance', icon: <Activity className="w-4 h-4 text-purple-400" /> },
    { label: 'Settings', url: 'priva://settings', icon: <Settings className="w-4 h-4 text-purple-400" /> },
    { label: 'New Tab', url: 'priva://newtab', icon: <Home className="w-4 h-4 text-purple-400" /> },
  ];

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[var(--priva-bg)] text-[var(--priva-text)] select-none">
      {/* Floating Obsidian Glass Chrome (Bottom Pill Dock by default, or Top Bar) */}
      <header
        ref={topChromeRef}
        onTouchStart={handleBottomSwipeStart}
        onTouchEnd={(e) => {
          if (isBottomOmnibox) {
            handleBottomSwipeEnd(e);
            return;
          }
          const start = swipeStartRef.current;
          swipeStartRef.current = null;
          const t = e.changedTouches[0];
          if (start && t && t.clientY - start.y > 42 && Math.abs(t.clientY - start.y) > Math.abs(t.clientX - start.x)) {
            setShowMenuSheet(false);
            setShowTabSwitcher(true);
          }
        }}
        className={`mobile-header shrink-0 transition-all duration-200 ${
          isBottomOmnibox
            ? `mobile-omnibox-bottom order-2 px-3 pt-2 pb-2.5 bg-transparent ${
                scrollHidden && !isFocused && settings.appearance.autoHideBottomBar !== false
                  ? 'translate-y-[120%] opacity-0 pointer-events-none h-0 py-0 overflow-hidden'
                  : 'translate-y-0 opacity-100'
              }`
            : `order-1 border-b ${
                isPrivate
                  ? 'bg-gradient-to-r from-purple-950/30 via-[var(--priva-bg)] to-purple-950/30 border-purple-500/30'
                  : 'bg-[var(--priva-bg)] border-[var(--priva-border)]'
              }`
        }`}
      >
        {/* Top-mode Brand Row only (bottom mode uses clean single-row floating glass pill dock) */}
        {!isBottomOmnibox && !isFocused && (
        <div className="flex items-center justify-between px-3 py-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <PrivaMicroLogo className="w-5 h-5 shrink-0" />
            <span className="text-xs font-bold tracking-wider bg-gradient-to-r from-[#5AA9FF] to-[#0A84FF] bg-clip-text text-transparent">
              PRIVA
            </span>
            {isPrivate && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-600/20 text-purple-300 border border-purple-500/30">
                <EyeOff className="w-2.5 h-2.5" />
                Private Mode
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void handleToggleBookmark()}
              disabled={!activeUrl || activeUrl === 'priva://newtab'}
              aria-label={existingBookmark ? 'Remove bookmark' : 'Bookmark page'}
              className="mobile-tap-target rounded-xl text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] disabled:opacity-30 mobile-touch"
            >
              <Star
                className={`w-4 h-4 ${
                  existingBookmark ? 'text-purple-400 fill-purple-400' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() =>
                activeTab &&
                void (activeTab.isLoading
                  ? window.priva.tabs.stop(activeTab.id)
                  : window.priva.tabs.reload(activeTab.id))
              }
              aria-label={activeTab?.isLoading ? 'Stop loading' : 'Reload page'}
              className="mobile-tap-target rounded-xl text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch"
            >
              <RotateCw className={`w-4 h-4 ${activeTab?.isLoading ? 'animate-spin text-purple-400' : ''}`} />
            </button>
          </div>
        </div>
        )}

        {/* Floating Pill Dock / Omnibox Row */}
        <div
          className={`relative flex items-center gap-1.5 sm:gap-2 ${
            isBottomOmnibox ? 'max-w-xl mx-auto w-full' : 'px-3 mobile-pb-2'
          }`}
        >
          {isBottomOmnibox && !isFocused && (
            <button
              type="button"
              disabled={!activeTab?.canGoBack}
              onClick={() => activeTab && void window.priva.tabs.back(activeTab.id)}
              aria-label="Back"
              className="priva-glass-pill w-11 h-11 rounded-full flex items-center justify-center text-[var(--priva-text)] disabled:opacity-35 mobile-touch shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <div
            className={`flex-1 min-w-0 flex items-center gap-1 h-11 px-2 transition-all ${
              isBottomOmnibox ? 'priva-glass-pill rounded-full' : 'rounded-2xl border'
            } ${
              isFocused
                ? 'border-purple-500/75 ring-2 ring-purple-500/25'
                : isPrivate
                ? 'border-purple-500/40'
                : 'border-[var(--priva-border)]'
            }`}
          >
            {/* Security Indicator */}
            <button
              type="button"
              onClick={() => {
                setShowSecurityPopover((prev) => !prev);
                setShowEngineMenu(false);
                setShowShieldsPopover(false);
              }}
              aria-label="Connection security details"
              className="mobile-pill-icon-btn rounded-lg hover:bg-[var(--priva-surface-elevated)] mobile-touch shrink-0"
            >
              {renderSecurityIcon()}
            </button>

            {/* Search Engine Badge */}
            <button
              type="button"
              onClick={() => {
                setShowEngineMenu((prev) => !prev);
                setShowSecurityPopover(false);
                setShowShieldsPopover(false);
              }}
              aria-label={`Change search engine (current: ${currentEngine.name})`}
              className={`inline-flex items-center justify-center gap-1 rounded-full text-[11px] font-medium bg-[var(--priva-surface-elevated)] text-[var(--priva-text)] mobile-touch shrink-0 ${
                isFocused ? 'h-8 pl-1 pr-1.5' : 'w-7 h-7'
              }`}
            >
              <span
                className="w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                style={{ backgroundColor: getEngineColor(currentEngine.id) }}
              >
                {getEngineShortLabel(currentEngine.id)}
              </span>
              {isFocused && <ChevronDown className="w-3 h-3 opacity-75" />}
            </button>

            {/* Address / Search Input */}
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onFocus={(e) => {
                setIsFocused(true);
                setShowSecurityPopover(false);
                setShowEngineMenu(false);
                setShowShieldsPopover(false);
                e.currentTarget.select();
                if (inputValue.trim()) {
                  setShowSuggestions(true);
                  fetchSuggestions(inputValue);
                }
              }}
              onBlur={() => {
                setIsFocused(false);
                window.setTimeout(() => setShowSuggestions(false), 150);
              }}
              onChange={(e) => {
                const val = e.target.value;
                setInputValue(val);
                setShowSuggestions(Boolean(val.trim()));
                fetchSuggestions(val);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleNavigate(inputValue);
                } else if (e.key === 'Escape') {
                  setShowSuggestions(false);
                  setInputValue(activeUrl === 'priva://newtab' ? '' : activeUrl);
                  inputRef.current?.blur();
                }
              }}
              placeholder={`Search with ${currentEngine.name} or URL...`}
              className="flex-1 min-w-0 bg-transparent text-sm text-[var(--priva-text)] placeholder:text-[var(--priva-text-muted)] focus:outline-none"
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="none"
              enterKeyHint="go"
            />

            {/* Clear Input Button */}
            {inputValue && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setInputValue('');
                  setSuggestions([]);
                  setShowSuggestions(false);
                  inputRef.current?.focus();
                }}
                aria-label="Clear address bar"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Inline Shields + Menu inside bottom glass pill */}
            {isBottomOmnibox && !isFocused && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowShieldsPopover((prev) => !prev);
                    setShowSecurityPopover(false);
                    setShowEngineMenu(false);
                    setShowSuggestions(false);
                  }}
                  aria-label="PRIVA Shields"
                  className={`h-7 px-2 rounded-full flex items-center gap-1 text-[11px] font-semibold mobile-touch shrink-0 ${
                    shieldsOn
                      ? 'bg-purple-600/20 text-purple-300'
                      : 'text-[var(--priva-text-muted)]'
                  }`}
                >
                  {shieldsOn ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
                  {siteBlockedCount > 0 && (
                    <span className="text-[10px] font-mono">{siteBlockedCount}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowTabSwitcher(false);
                    setShowMenuSheet(true);
                  }}
                  aria-label="Open browser menu"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch shrink-0"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* Right Tab Switcher Circle (Bottom mode) or Shields Pill (Top mode) */}
          {isBottomOmnibox && !isFocused ? (
            <button
              type="button"
              onClick={() => {
                setShowMenuSheet(false);
                setShowTabSwitcher(true);
              }}
              aria-label={`Open tab switcher (${tabs.length} tabs)`}
              className={`priva-glass-pill w-11 h-11 rounded-full flex items-center justify-center mobile-touch shrink-0 ${
                isPrivate ? 'border-purple-500/60 mobile-private-glow' : ''
              }`}
            >
              <span className="min-w-[22px] h-[22px] px-1 rounded-md border-[1.5px] border-current text-[11px] font-bold flex items-center justify-center">
                {tabs.length}
              </span>
            </button>
          ) : !isBottomOmnibox ? (
          <button
            type="button"
            onClick={() => {
              setShowShieldsPopover((prev) => !prev);
              setShowSecurityPopover(false);
              setShowEngineMenu(false);
              setShowSuggestions(false);
            }}
            aria-label="PRIVA Shields"
            className={`relative h-11 px-3 rounded-2xl border flex items-center gap-1.5 text-xs font-semibold mobile-touch shrink-0 transition-colors ${
              shieldsOn
                ? 'border-purple-500/30 bg-purple-600/15 text-purple-400'
                : 'border-[var(--priva-border)] bg-[var(--priva-surface)] text-[var(--priva-text-muted)]'
            }`}
          >
            {shieldsOn ? <Shield className="w-4 h-4" /> : <ShieldOff className="w-4 h-4" />}
            {siteBlockedCount > 0 && (
              <span className="text-[10px] font-mono bg-purple-600 text-white px-1.5 py-0.5 rounded-full leading-tight">
                {siteBlockedCount}
              </span>
            )}
          </button>
          ) : null}

          {/* Security Details Popover */}
          {showSecurityPopover && (
            <div className="mobile-omnibox-popover p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] shadow-2xl text-[var(--priva-text)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {renderSecurityIcon()}
                  <span className="text-xs font-bold">
                    {securityState === 'secure'
                      ? 'Connection is secure (HTTPS)'
                      : securityState === 'internal'
                      ? 'PRIVA Internal Page'
                      : securityState === 'warning'
                      ? 'Security warning'
                      : 'Connection is not secure (HTTP)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSecurityPopover(false)}
                  aria-label="Close security popover"
                  className="p-1 rounded-lg text-[var(--priva-text-muted)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs text-[var(--priva-text-muted)]">
                {securityState === 'internal'
                  ? 'Rendered locally inside PRIVA Mobile.'
                  : securityState === 'insecure'
                  ? 'Traffic over HTTP is unencrypted. Avoid entering passwords or payment info.'
                  : 'TLS verification is enforced by your platform network stack.'}
              </p>
            </div>
          )}

          {/* Search Engine Menu Popover */}
          {showEngineMenu && (
            <div className="mobile-engine-popover w-52 py-1.5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] shadow-2xl">
              {Object.values(SEARCH_ENGINES).map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => void handleSelectEngine(eng.id)}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs mobile-touch transition-colors ${
                    eng.id === settings.general.searchEngine
                      ? 'bg-purple-600/20 text-purple-400 font-semibold'
                      : 'text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)]'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: getEngineColor(eng.id) }}
                  >
                    {getEngineShortLabel(eng.id)}
                  </span>
                  <span className="flex-1 text-left">{eng.name}</span>
                  {eng.id === settings.general.searchEngine && (
                    <span className="w-2 h-2 rounded-full bg-purple-400" />
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Shields Quick Popover */}
          {showShieldsPopover && (
            <div className="mobile-omnibox-popover p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] shadow-2xl text-[var(--priva-text)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-purple-400" />
                  <span className="text-sm font-bold">PRIVA Shields</span>
                </div>
                {!isInternal && siteSettings && (
                  <button
                    type="button"
                    onClick={() => void handleToggleSiteShields()}
                    className={`px-3 py-1 rounded-full text-xs font-semibold mobile-touch transition-colors ${
                      siteSettings.shieldsEnabled
                        ? 'bg-[#0A84FF] text-white'
                        : 'bg-[var(--priva-surface-elevated)] text-[var(--priva-text-muted)]'
                    }`}
                  >
                    {siteSettings.shieldsEnabled ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--priva-text-muted)]">
                <span className="truncate">
                  {isInternal ? 'Internal PRIVA Page' : currentOrigin || 'No active site'}
                </span>
                <span className="font-mono text-purple-400 shrink-0 ml-2">
                  {activeFilterRuleCount.toLocaleString()} rules
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-center">
                  <div className="flex items-center justify-center gap-1 text-sm font-bold text-purple-400">
                    <Ban className="w-3 h-3" />
                    <span>{stats?.adsBlocked ?? 0}</span>
                  </div>
                  <div className="text-[10px] text-[var(--priva-text-muted)] mt-0.5">Ads</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-center">
                  <div className="flex items-center justify-center gap-1 text-sm font-bold text-violet-400">
                    <Shield className="w-3 h-3" />
                    <span>{stats?.trackersBlocked ?? 0}</span>
                  </div>
                  <div className="text-[10px] text-[var(--priva-text-muted)] mt-0.5">Trackers</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-center">
                  <div className="flex items-center justify-center gap-1 text-sm font-bold text-emerald-400">
                    <Cookie className="w-3 h-3" />
                    <span>{stats?.httpsUpgrades ?? 0}</span>
                  </div>
                  <div className="text-[10px] text-[var(--priva-text-muted)] mt-0.5">HTTPS</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {!isInternal && currentOrigin && (
                  <button
                    type="button"
                    onClick={() => void handleToggleAllowlistOrigin()}
                    className="flex-1 py-2 px-2 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-bg)] text-[var(--priva-text)] mobile-touch"
                  >
                    {isOriginAllowlisted ? 'Remove Allowlist' : 'Allowlist Site'}
                  </button>
                )}
                {!isInternal && isNativeWebView && (
                  <button
                    type="button"
                    onClick={() => void handleStartElementPicker()}
                    className="flex-1 py-2 px-2 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-bg)] text-purple-300 mobile-touch"
                  >
                    Hide Element
                  </button>
                )}
                {!isInternal && currentOrigin && (
                  <button
                    type="button"
                    onClick={() => {
                      const list = settings.privacy.cosmeticDisabledOrigins ?? [];
                      const isDisabled = list.includes(currentOrigin);
                      const next = isDisabled
                        ? list.filter((o) => o !== currentOrigin)
                        : [...list, currentOrigin];
                      void window.priva.settings
                        .update({ privacy: { ...settings.privacy, cosmeticDisabledOrigins: next } })
                        .then((updated) => {
                          setSettings(updated);
                          if (activeTab) void window.priva.tabs.reload(activeTab.id);
                        });
                    }}
                    className={`flex-1 py-2 px-2 rounded-xl text-xs font-medium border mobile-touch ${
                      (settings.privacy.cosmeticDisabledOrigins ?? []).includes(currentOrigin)
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        : 'border-[var(--priva-border)] bg-[var(--priva-bg)] text-[var(--priva-text-muted)]'
                    }`}
                  >
                    {(settings.privacy.cosmeticDisabledOrigins ?? []).includes(currentOrigin)
                      ? 'Safe Mode: ON'
                      : 'Site Broken?'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowRequestLog((p) => !p)}
                  className="py-2 px-2.5 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-bg)] text-[var(--priva-text-muted)] mobile-touch"
                >
                  {showRequestLog ? 'Hide Log' : `Analyzer (${popupEvents.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => void handleNavigate('priva://privacy')}
                  className="flex-1 py-2 px-2 rounded-xl text-xs font-semibold bg-purple-600/20 text-purple-300 border border-purple-500/30 mobile-touch"
                >
                  Dashboard
                </button>
              </div>

              {showRequestLog && stats && (
                <div className="max-h-44 overflow-y-auto mobile-scroll rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)]/80 p-2 space-y-1.5">
                  {popupEvents.length > 0 && (
                    <div className="space-y-1 pb-1.5 border-b border-[var(--priva-border)]">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-purple-300">
                        Popup Analyzer
                      </p>
                      {popupEvents.slice(0, 8).map((p, idx) => (
                        <div key={`${p.timestamp}-${idx}`} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate text-[var(--priva-text)]">{p.url || p.origin}</span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 shrink-0">
                            {p.reason}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {stats.recentBlocked
                    .filter((b) => !currentOrigin || b.siteOrigin === currentOrigin)
                    .slice(0, 10)
                    .map((b, i) => (
                      <div key={`${b.domain}-${i}`} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-[var(--priva-text)]">{b.domain}</span>
                        <span className="uppercase text-[9px] px-1.5 py-0.5 rounded bg-purple-600/20 text-purple-300 shrink-0">
                          {b.category}
                        </span>
                      </div>
                    ))}
                  {popupEvents.length === 0 &&
                    stats.recentBlocked.filter((b) => !currentOrigin || b.siteOrigin === currentOrigin).length === 0 && (
                      <p className="text-[11px] text-[var(--priva-text-muted)] text-center py-2">
                        No blocked popups or requests on this page yet.
                      </p>
                    )}
                </div>
              )}
            </div>
          )}

          {/* Suggestions Dropdown */}
          {showSuggestions && suggestions.length > 0 && (
            <div className="mobile-omnibox-popover py-1.5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] shadow-2xl overflow-hidden">
              {suggestions.map((s, idx) => (
                <button
                  key={`${s.type}-${s.url}-${idx}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void handleNavigate(s.url);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2 text-left text-xs text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)] mobile-touch transition-colors"
                >
                  <span className="shrink-0">{renderSuggestionIcon(s)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{s.title}</p>
                    <p className="text-[11px] text-[var(--priva-text-muted)] truncate">{s.url}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Omnibox Focus Quick-Action Chips */}
        {isFocused && (
          <div className="max-w-xl mx-auto w-full flex items-center gap-1.5 px-1 pt-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                void navigator.clipboard
                  ?.readText()
                  .then((clip) => {
                    const trimmed = (clip || '').trim();
                    if (trimmed) void handleNavigate(trimmed);
                  })
                  .catch(() => {});
              }}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium priva-glass text-purple-300 shrink-0 mobile-touch"
            >
              Paste &amp; Go
            </button>
            {activeUrl && activeUrl !== 'priva://newtab' && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void handleCopyUrl()}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium priva-glass text-[var(--priva-text)] shrink-0 mobile-touch"
              >
                {copiedUrl ? 'Copied' : 'Copy URL'}
              </button>
            )}
            {['.com', '.org', '/'].map((suffix) => (
              <button
                key={suffix}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const next = `${inputValue}${suffix}`;
                  setInputValue(next);
                  setShowSuggestions(true);
                  fetchSuggestions(next);
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-mono priva-glass text-[var(--priva-text-muted)] shrink-0 mobile-touch"
              >
                {suffix}
              </button>
            ))}
            <label
              onMouseDown={(e) => e.preventDefault()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium priva-glass text-purple-300 shrink-0 cursor-pointer mobile-touch"
            >
              <QrCode className="w-3 h-3" />
              <span>Scan QR</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const Detector = (window as unknown as { BarcodeDetector?: new (opts?: { formats: string[] }) => { detect: (img: ImageBitmap) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
                    if (!Detector) return;
                    const bmp = await createImageBitmap(file);
                    const codes = await new Detector({ formats: ['qr_code'] }).detect(bmp);
                    bmp.close?.();
                    const raw = codes[0]?.rawValue?.trim();
                    if (raw) void handleNavigate(raw);
                  } catch {
                    // ignore unsupported
                  }
                }}
              />
            </label>
          </div>
        )}

        {/* Find in Page Bar */}
        {showFindBar && (
          <div className="mobile-find-bar max-w-xl mx-auto w-full mt-1.5 flex items-center gap-2 px-3 py-1 rounded-full priva-glass-pill">
            <Search className="w-3.5 h-3.5 text-[var(--priva-text-muted)] shrink-0" />
            <input
              ref={findInputRef}
              type="text"
              value={findQuery}
              onChange={(e) => {
                const q = e.target.value;
                setFindQuery(q);
                if (activeTab) {
                  void window.priva.tabs.findInPage(activeTab.id, q, {
                    forward: true,
                    findNext: false,
                  });
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleFindStep(!e.shiftKey);
                } else if (e.key === 'Escape') {
                  handleCloseFindBar();
                }
              }}
              placeholder="Find in page..."
              className="flex-1 min-w-0 bg-transparent text-xs text-[var(--priva-text)] placeholder:text-[var(--priva-text-muted)] focus:outline-none"
            />
            <span className="text-[11px] font-mono text-[var(--priva-text-muted)] shrink-0 tabular-nums">
              {findMatch.total > 0 ? `${findMatch.active + 1}/${findMatch.total}` : '0/0'}
            </span>
            <button
              type="button"
              onClick={() => handleFindStep(false)}
              disabled={findMatch.total === 0}
              aria-label="Previous match"
              className="mobile-tap-target rounded-lg text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] disabled:opacity-30 mobile-touch"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleFindStep(true)}
              disabled={findMatch.total === 0}
              aria-label="Next match"
              className="mobile-tap-target rounded-lg text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] disabled:opacity-30 mobile-touch"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleCloseFindBar}
              aria-label="Close find in page"
              className="mobile-tap-target rounded-lg text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Load Progress Bar */}
        {activeTab?.isLoading && (
          <div className="mobile-progress-track" aria-hidden="true">
            <div
              className="mobile-progress-bar"
              style={{
                width: `${Math.max(4, Math.min(100, Math.round((activeTab.progress ?? 0.1) * 100)))}%`,
              }}
            />
          </div>
        )}
      </header>

      {/* Main Viewport */}
      <main
        ref={contentRef}
        className={`flex-1 min-w-0 min-h-0 relative overflow-hidden bg-[var(--priva-bg)] ${
          isBottomOmnibox ? 'order-1' : 'order-2'
        }`}
      >
        {isInternal ? (
          <Suspense fallback={<PageLoadingFallback />}>{renderInternalPage()}</Suspense>
        ) : (
          renderExternalViewport()
        )}
      </main>

      {/* Bottom Thumb Navigation Bar (Top-omnibox mode only; bottom mode uses the floating glass pill dock) */}
      {!isBottomOmnibox && !isFocused && (
      <nav
        aria-label="Mobile browser navigation"
        onTouchStart={handleBottomSwipeStart}
        onTouchEnd={handleBottomSwipeEnd}
        className={`order-3 shrink-0 min-h-[52px] border-t px-2 py-1 flex items-center justify-between transition-colors ${
          isPrivate
            ? 'bg-gradient-to-r from-purple-950/35 via-[var(--priva-bg)] to-purple-950/35 border-purple-500/35'
            : 'bg-[var(--priva-bg)] border-[var(--priva-border)]'
        }`}
      >
        <button
          type="button"
          disabled={!activeTab?.canGoBack}
          onClick={() => activeTab && void window.priva.tabs.back(activeTab.id)}
          aria-label="Back"
          className="flex-1 flex items-center justify-center mobile-tap-target rounded-xl text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] disabled:opacity-30 disabled:pointer-events-none mobile-touch"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          disabled={!activeTab?.canGoForward}
          onClick={() => activeTab && void window.priva.tabs.forward(activeTab.id)}
          aria-label="Forward"
          className="flex-1 flex items-center justify-center mobile-tap-target rounded-xl text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] disabled:opacity-30 disabled:pointer-events-none mobile-touch"
        >
          <ArrowRight className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => activeTab && void window.priva.tabs.home(activeTab.id)}
          aria-label="Home"
          className="flex-1 flex items-center justify-center mobile-tap-target rounded-xl text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch"
        >
          <Home className="w-5 h-5" />
        </button>

        {/* Tab Count Pill Switcher */}
        <button
          type="button"
          onClick={() => {
            setShowMenuSheet(false);
            setShowTabSwitcher(true);
          }}
          aria-label={`Open tab switcher (${tabs.length} tabs)`}
          className="flex-1 flex items-center justify-center mobile-tap-target rounded-xl mobile-touch"
        >
          <span
            className={`mobile-tab-badge h-7 px-2 rounded-lg border text-xs font-bold flex items-center justify-center transition-all ${
              isPrivate
                ? 'border-purple-500 bg-purple-600/25 text-purple-200 mobile-private-glow'
                : 'border-[var(--priva-text-muted)] text-[var(--priva-text)]'
            }`}
          >
            {tabs.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowTabSwitcher(false);
            setShowMenuSheet(true);
          }}
          aria-label="Open browser menu"
          className="flex-1 flex items-center justify-center mobile-tap-target rounded-xl text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch"
        >
          <Menu className="w-5 h-5" />
        </button>
      </nav>
      )}

      {/* Mobile Tab Switcher Sheet (modularized component) */}
      {showTabSwitcher && (
        <MobileTabGrid
          tabs={tabs}
          isPrivate={isPrivate}
          onClose={() => setShowTabSwitcher(false)}
          onSwitchTab={(tabId) => void handleSwitchTab(tabId)}
          onCloseTab={(tabId) => void window.priva.tabs.close(tabId)}
          onCreateTab={(priv) => void handleCreateTab(priv)}
          onRestoreClosed={() => void window.priva.tabs.restoreClosed()}
          onCloseAllTabs={() => {
            void (async () => {
              for (const t of tabs) {
                if (!t.active) await window.priva.tabs.close(t.id);
              }
              if (activeTab) {
                await window.priva.tabs.navigate(activeTab.id, 'priva://newtab');
              }
              setShowTabSwitcher(false);
            })();
          }}
        />
      )}

      {/* Mobile Menu Bottom Sheet */}
      {showMenuSheet && (
        <div
          className="mobile-overlay"
          onClick={() => setShowMenuSheet(false)}
        >
          <div
            className="mobile-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex flex-col items-center py-2.5 cursor-grab"
              onTouchStart={handleBottomSwipeStart}
              onTouchEnd={(e) => {
                const start = swipeStartRef.current;
                swipeStartRef.current = null;
                const t = e.changedTouches[0];
                if (start && t && t.clientY - start.y > 36) {
                  setShowMenuSheet(false);
                }
              }}
            >
              <span className="mobile-sheet-handle" />
            </div>

            <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--priva-border)]">
              <div className="flex items-center gap-2">
                <PrivaMicroLogo className="w-5 h-5 shrink-0" />
                <span className="text-sm font-bold">PRIVA Menu</span>
              </div>
              <button
                type="button"
                onClick={() => setShowMenuSheet(false)}
                aria-label="Close menu"
                className="mobile-tap-target rounded-xl text-[var(--priva-text-muted)] mobile-touch"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 min-h-0 overflow-y-auto mobile-scroll space-y-4">
              {/* Current Site Card + Quick Nav (Bottom mode) */}
              {activeUrl && activeUrl !== 'priva://newtab' && (
                <div className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-[var(--priva-bg)]/80 border border-[var(--priva-border)]">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <SiteFavicon
                      url={activeUrl}
                      favicon={activeTab?.favicon}
                      title={activeTab?.title}
                      size={20}
                      className="w-5 h-5 rounded object-contain shrink-0"
                      fallbackClassName="w-6 h-6 rounded-lg bg-purple-600/20 text-purple-300 text-[10px] font-bold flex items-center justify-center shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{activeTab?.title || getHostnameSafe(activeUrl) || activeUrl}</p>
                      <p className="text-[11px] text-[var(--priva-text-muted)] truncate">{getHostnameSafe(activeUrl) || activeUrl}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleBookmark()}
                      aria-label={existingBookmark ? 'Remove bookmark' : 'Bookmark page'}
                      className="w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--priva-surface)] border border-[var(--priva-border)] mobile-touch"
                    >
                      <Star className={`w-4 h-4 ${existingBookmark ? 'text-purple-400 fill-purple-400' : 'text-[var(--priva-text-muted)]'}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      aria-label="Copy URL"
                      className="w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--priva-surface)] border border-[var(--priva-border)] mobile-touch"
                    >
                      {copiedUrl ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-[var(--priva-text-muted)]" />}
                    </button>
                  </div>
                </div>
              )}

              {isBottomOmnibox && (
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    disabled={!activeTab?.canGoBack}
                    onClick={() => {
                      if (activeTab) void window.priva.tabs.back(activeTab.id);
                      setShowMenuSheet(false);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--priva-bg)]/80 border border-[var(--priva-border)] text-xs font-medium disabled:opacity-35 mobile-touch"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    disabled={!activeTab?.canGoForward}
                    onClick={() => {
                      if (activeTab) void window.priva.tabs.forward(activeTab.id);
                      setShowMenuSheet(false);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--priva-bg)]/80 border border-[var(--priva-border)] text-xs font-medium disabled:opacity-35 mobile-touch"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>Forward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeTab) void (activeTab.isLoading ? window.priva.tabs.stop(activeTab.id) : window.priva.tabs.reload(activeTab.id));
                      setShowMenuSheet(false);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--priva-bg)]/80 border border-[var(--priva-border)] text-xs font-medium mobile-touch"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-purple-400" />
                    <span>{activeTab?.isLoading ? 'Stop' : 'Reload'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeTab) void window.priva.tabs.home(activeTab.id);
                      setShowMenuSheet(false);
                    }}
                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--priva-bg)]/80 border border-[var(--priva-border)] text-xs font-medium mobile-touch"
                  >
                    <Home className="w-3.5 h-3.5 text-purple-400" />
                    <span>Home</span>
                  </button>
                </div>
              )}

              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCreateTab(true)}
                  className="flex items-center gap-2.5 p-3 rounded-2xl bg-purple-600/15 border border-purple-500/30 text-purple-300 text-xs font-semibold mobile-touch"
                >
                  <EyeOff className="w-4 h-4 shrink-0" />
                  <span>New Private Tab</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (await window.priva.tabs.restoreClosed()) setShowTabSwitcher(false);
                  }}
                  className="order-last col-span-2 flex items-center justify-center gap-2 p-3 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-bg)] text-xs font-semibold mobile-touch"
                >
                  Reopen closed tab
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleForceDark()}
                  className={`flex items-center gap-2.5 p-3 rounded-2xl border text-xs font-semibold mobile-touch transition-colors ${
                    settings.appearance.forceDarkSites
                      ? 'bg-purple-600/20 border-purple-500/40 text-purple-300'
                      : 'bg-[var(--priva-bg)] border-[var(--priva-border)]'
                  }`}
                >
                  <Moon className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>{settings.appearance.forceDarkSites ? 'Dark Sites On' : 'Force Dark Sites'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleToggleTheme()}
                  className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-xs font-semibold mobile-touch"
                >
                  {settings.appearance.theme === 'dark' || settings.appearance.theme === 'amoled' ? (
                    <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <Moon className="w-4 h-4 text-purple-400 shrink-0" />
                  )}
                  <span>
                    {settings.appearance.theme === 'dark' || settings.appearance.theme === 'amoled'
                      ? 'Light Theme'
                      : 'Dark Theme'}
                  </span>
                </button>
              </div>

              {/* Page Actions */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveToReadingList()}
                  disabled={!activeUrl || activeUrl === 'priva://newtab'}
                  className="min-h-[64px] flex flex-col items-center justify-center gap-1.5 p-2 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[11px] font-medium disabled:opacity-40 mobile-touch"
                >
                  <Glasses className="w-4 h-4 text-purple-400" />
                  <span>Read Later</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenFindBar}
                  className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[11px] font-medium mobile-touch"
                >
                  <Search className="w-4 h-4 text-purple-400" />
                  <span>Find</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleDesktopMode()}
                  className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl border text-[11px] font-medium mobile-touch transition-colors ${
                    activeTab?.desktopMode
                      ? 'bg-purple-600/20 border-purple-500/40 text-purple-300'
                      : 'bg-[var(--priva-bg)] border-[var(--priva-border)]'
                  }`}
                >
                  <Monitor className="w-4 h-4 text-purple-400" />
                  <span>{activeTab?.desktopMode ? 'Desktop On' : 'Desktop'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareUrl()}
                  disabled={!activeUrl || activeUrl === 'priva://newtab'}
                  className="flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[11px] font-medium disabled:opacity-40 mobile-touch"
                >
                  <Share2 className="w-4 h-4 text-purple-400" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenuSheet(false);
                    setQrOpen(true);
                  }}
                  className="min-h-[64px] flex flex-col items-center justify-center gap-1.5 p-2 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[11px] font-medium mobile-touch"
                >
                  <QrCode className="w-4 h-4 text-purple-400" />
                  <span>QR Share</span>
                </button>
                {!isInternal && isNativeWebView && (
                  <button
                    type="button"
                    onClick={() => void handleOpenReaderMode()}
                    className="min-h-[64px] flex flex-col items-center justify-center gap-1.5 p-2 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-[11px] font-medium mobile-touch"
                  >
                    <FileText className="w-4 h-4 text-purple-400" />
                    <span>Reader</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handlePanicWipe()}
                className="w-full flex items-center justify-center gap-2 p-3 rounded-2xl bg-red-600/15 border border-red-500/40 text-red-300 text-xs font-semibold mobile-touch"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span>{confirmWipe ? 'Tap again to confirm wipe' : 'Panic Wipe (close all tabs and erase data)'}</span>
              </button>

              {/* Navigation Destinations */}
              <div className="grid grid-cols-2 gap-2.5">
                {menuDestinations.map((dest) => {
                  const isActiveDest = activeUrl.startsWith(dest.url);
                  return (
                    <button
                      key={dest.url}
                      type="button"
                      onClick={() => void handleNavigate(dest.url)}
                      className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left text-xs font-medium mobile-touch transition-colors ${
                        isActiveDest
                          ? 'bg-purple-600/20 border-purple-500/40 text-purple-300 font-semibold'
                          : 'bg-[var(--priva-bg)]/80 border-[var(--priva-border)] text-[var(--priva-text)]'
                      }`}
                    >
                      <span className="shrink-0">{dest.icon}</span>
                      <span className="truncate">{dest.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {showOnboarding && (
        <div className="mobile-overlay mobile-overlay-center p-4">
          <div className="w-full max-w-sm max-h-full overflow-y-auto mobile-scroll rounded-3xl border border-purple-500/30 bg-[var(--priva-surface)] p-5 shadow-2xl space-y-4">
            <div className="flex flex-col items-center text-center gap-1.5">
              <img src={privaLogo} alt="PRIVA" className="w-11 h-11 object-contain" />
              <h2 className="text-base font-bold">Welcome to PRIVA</h2>
              <p className="text-xs text-[var(--priva-text-muted)]">
                Quick setup â€” you can change these anytime in Settings.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--priva-text-muted)]">
                Theme
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(['dark', 'amoled', 'light', 'safari'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        appearance: { ...prev.appearance, theme: t },
                      }))
                    }
                    className={`py-2 rounded-xl text-xs font-semibold capitalize border mobile-touch ${
                      settings.appearance.theme === t
                        ? 'bg-[#0A84FF] border-purple-400 text-white'
                        : 'bg-[var(--priva-bg)] border-[var(--priva-border)] text-[var(--priva-text-muted)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--priva-text-muted)]">
                Search Engine
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['google', 'duckduckgo', 'brave'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        general: { ...prev.general, searchEngine: id },
                      }))
                    }
                    className={`py-2 rounded-xl text-xs font-semibold border mobile-touch ${
                      settings.general.searchEngine === id
                        ? 'bg-[#0A84FF] border-purple-400 text-white'
                        : 'bg-[var(--priva-bg)] border-[var(--priva-border)] text-[var(--priva-text-muted)]'
                    }`}
                  >
                    {id === 'google' ? 'Google' : id === 'duckduckgo' ? 'DDG' : 'Brave'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                void handleCompleteOnboarding({
                  general: settings.general,
                  appearance: settings.appearance,
                })
              }
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#0A84FF] to-[#5AA9FF] text-white text-sm font-semibold shadow-lg shadow-purple-500/25 mobile-touch"
            >
              Start Browsing
            </button>
          </div>
        </div>
      )}

      {downloadPrompt && (
        <div className="mobile-overlay mobile-overlay-center p-4">
          <div className="w-full max-w-sm rounded-3xl border border-purple-500/30 bg-[var(--priva-surface)] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-purple-400" />
                <h2 className="text-sm font-bold">Save Download</h2>
              </div>
              <button
                type="button"
                onClick={() => setDownloadPrompt(null)}
                aria-label="Cancel download"
                className="p-1.5 rounded-xl text-[var(--priva-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--priva-text-muted)]">
                File Name
              </label>
              <input
                type="text"
                value={downloadPrompt.filename}
                onChange={(e) =>
                  setDownloadPrompt((prev) =>
                    prev ? { ...prev, filename: e.target.value } : null
                  )
                }
                className="w-full px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--priva-text-muted)]">
                Save Location
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['downloads', 'documents'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setDownloadDir(dir)}
                    className={`py-2 rounded-xl text-xs font-semibold capitalize border mobile-touch ${
                      downloadDir === dir
                        ? 'bg-[#0A84FF] border-purple-400 text-white'
                        : 'bg-[var(--priva-bg)] border-[var(--priva-border)] text-[var(--priva-text-muted)]'
                    }`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDownloadPrompt(null)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-bg)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = downloadPrompt;
                  setDownloadPrompt(null);
                  if (target) {
                    await PrivaNativeBrowser.startDownload({
                      url: target.url,
                      filename: target.filename.trim() || 'download',
                      directory: downloadDir,
                      mimetype: target.mimetype,
                      userAgent: target.userAgent,
                    });
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#0A84FF] text-white text-xs font-semibold"
              >
                Save File
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingPopupToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] flex items-center gap-2 px-3 py-2 rounded-full priva-glass-pill text-xs">
          <span className="truncate text-[var(--priva-text)]">
            Popup blocked: {getHostnameSafe(pendingPopupToast.url) || pendingPopupToast.reason}
          </span>
          <button
            type="button"
            onClick={() => {
              const targetUrl = pendingPopupToast.url;
              setPendingPopupToast(null);
              if (targetUrl.startsWith('http')) {
                void window.priva.tabs.create({ url: targetUrl, active: true });
              }
            }}
            className="px-2.5 py-1 rounded-full bg-[#0A84FF] text-white font-semibold shrink-0"
          >
            Allow Once
          </button>
          <button
            type="button"
            onClick={() => setPendingPopupToast(null)}
            aria-label="Dismiss popup notice"
            className="p-1 text-[var(--priva-text-muted)] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {elementPickerActive && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3.5 py-2 rounded-full priva-glass-pill text-xs">
          <span className="text-purple-300 font-medium">Tap any element to hide</span>
          <button
            type="button"
            onClick={() => void handleSavePickedElement()}
            className="px-2.5 py-1 rounded-full bg-[#0A84FF] text-white font-semibold"
          >
            Save Rule
          </button>
          <button
            type="button"
            onClick={() => setElementPickerActive(false)}
            className="px-2 py-1 rounded-full bg-[var(--priva-surface)] text-[var(--priva-text-muted)]"
          >
            Cancel
          </button>
        </div>
      )}

      {contextMenuTarget && (
        <div className="mobile-overlay" onClick={() => setContextMenuTarget(null)}>
          <div className="mobile-sheet p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-col items-center pb-1">
              <span className="mobile-sheet-handle" />
            </div>
            <p className="text-xs text-[var(--priva-text-muted)] truncate px-1">{contextMenuTarget.url}</p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  const u = contextMenuTarget.url;
                  setContextMenuTarget(null);
                  void window.priva.tabs.create({ url: u, active: true });
                }}
                className="w-full py-3 px-4 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-left text-xs font-semibold mobile-touch"
              >
                Open in New Tab
              </button>
              <button
                type="button"
                onClick={() => {
                  const u = contextMenuTarget.url;
                  setContextMenuTarget(null);
                  void window.priva.tabs.create({ url: u, isPrivate: true, active: true });
                }}
                className="w-full py-3 px-4 rounded-2xl bg-purple-600/15 border border-purple-500/35 text-purple-300 text-left text-xs font-semibold mobile-touch"
              >
                Open in Private Tab
              </button>
              <button
                type="button"
                onClick={() => {
                  const u = contextMenuTarget.url;
                  setContextMenuTarget(null);
                  void navigator.clipboard?.writeText(u).catch(() => {});
                }}
                className="w-full py-3 px-4 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-left text-xs font-semibold mobile-touch"
              >
                Copy Link
              </button>
              {(contextMenuTarget.type === 'image' || contextMenuTarget.type === 'imageLink') && (
                <button
                  type="button"
                  onClick={() => {
                    const u = contextMenuTarget.url;
                    setContextMenuTarget(null);
                    setDownloadDir('downloads');
                    setDownloadPrompt({
                      url: u,
                      filename: `image-${Date.now()}.jpg`,
                      mimetype: 'image/jpeg',
                      userAgent: '',
                    });
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-left text-xs font-semibold mobile-touch"
                >
                  Save Image
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const u = contextMenuTarget.url;
                  setContextMenuTarget(null);
                  void PrivaNativeBrowser.shareUrl({ url: u }).catch(() => {});
                }}
                className="w-full py-3 px-4 rounded-2xl bg-[var(--priva-bg)] border border-[var(--priva-border)] text-left text-xs font-semibold mobile-touch"
              >
                Share
              </button>
            </div>
          </div>
        </div>
      )}

      {readerOpen && (
        <ReaderOverlay
          article={readerArticle}
          isLoading={readerLoading}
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

      <PermissionPrompt />
      <StatusNotification />
    </div>
  );
}

export default MobileApp;
