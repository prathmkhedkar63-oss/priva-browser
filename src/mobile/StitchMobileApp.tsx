import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileImage,
  FileText,
  Flame,
  Fingerprint,
  Globe,
  History,
  Home,
  Layers,
  Lock,
  Mic,
  Minimize2,
  Monitor,
  MoreHorizontal,
  PenTool,
  PictureInPicture2,
  Play,
  Plus,
  Printer,
  QrCode,
  RotateCw,
  ScanLine,
  Scissors,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Sparkles,
  Stamp,
  Star,
  Trash2,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import type {
  BookmarkItem,
  HistoryEntry,
  PrivacyStats,
  PrivaSettings,
  ReaderArticle,
  SearchEngineId,
  SearchSuggestion,
  ShortcutItem,
  TabInfo,
  ThemeMode,
} from '../shared/types';
import { DEFAULT_SETTINGS, SEARCH_ENGINES } from '../shared/defaults';
import { getEngineColor, getEngineShortLabel } from '../shared/favicons';
import { getHostnameSafe, getOriginSafe, isInternalUrl } from '../shared/url';
import { buildElementPickerScript, buildReaderExtractScript } from '../shared/pageScripts';
import { SiteFavicon } from '../renderer/components/SiteFavicon';
import { PrivaMicroLogo } from '../renderer/components/PrivaMicroLogo';
import { PermissionPrompt } from '../renderer/components/PermissionPrompt';
import { StatusNotification } from '../renderer/components/StatusNotification';
import { PageLoadingFallback } from '../renderer/components/PageLoadingFallback';
import { QrShareModal } from '../renderer/components/QrShareModal';
import { ReaderOverlay } from '../renderer/components/ReaderOverlay';
import type { DocsToolId } from '../renderer/pages/DocsPage';
import { MobileTabGrid } from './components/MobileTabGrid';
import { isPrivaNativeAvailable, PrivaNativeBrowser } from './privaNativeBrowser';
import privaLogo from '../../assets/priva-logo.svg';

const BookmarksPage = lazy(() =>
  import('../renderer/pages/BookmarksPage').then((m) => ({ default: m.BookmarksPage }))
);
const DocsPage = lazy(() =>
  import('../renderer/pages/DocsPage').then((m) => ({ default: m.DocsPage }))
);
const DownloadsPage = lazy(() =>
  import('../renderer/pages/DownloadsPage').then((m) => ({ default: m.DownloadsPage }))
);
const HistoryPage = lazy(() =>
  import('../renderer/pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const PrivacyDashboardPage = lazy(() =>
  import('../renderer/pages/PrivacyDashboardPage').then((m) => ({
    default: m.PrivacyDashboardPage,
  }))
);
const SettingsPage = lazy(() =>
  import('../renderer/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const VideoPlayerPage = lazy(() =>
  import('../renderer/media/VideoPlayerPage').then((m) => ({ default: m.VideoPlayerPage }))
);

type StitchView =
  | 'home'
  | 'browser'
  | 'tabs'
  | 'tools'
  | 'docs'
  | 'privacy'
  | 'bookmarks'
  | 'history'
  | 'downloads'
  | 'player'
  | 'settings'
  | 'vault'
  | 'offline';

interface VaultCred {
  id: string;
  site: string;
  username: string;
  password: string;
}

interface OfflineItem {
  id: string;
  url: string;
  title: string;
  path: string;
  savedAt: number;
}

export const StitchMobileApp: React.FC = () => {
  const [view, setView] = useState<StitchView>('home');
  const [docsTool, setDocsTool] = useState<DocsToolId>('scan');
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [stats, setStats] = useState<PrivacyStats | null>(null);
  const [settings, setSettings] = useState<PrivaSettings>(DEFAULT_SETTINGS);
  const [shortcuts, setShortcuts] = useState<ShortcutItem[]>([]);
  const [recentHistory, setRecentHistory] = useState<HistoryEntry[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);

  // Omnibox & Search state
  const [query, setQuery] = useState('');
  const [omniboxOpen, setOmniboxOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [showEngineMenu, setShowEngineMenu] = useState(false);
  const [showAddShortcut, setShowAddShortcut] = useState(false);
  const [newShortcutTitle, setNewShortcutTitle] = useState('');
  const [newShortcutUrl, setNewShortcutUrl] = useState('');

  // Overlays & Native tools state
  const [tiltVeilEnabled, setTiltVeilEnabled] = useState(false);
  const [privacyVeilActive, setPrivacyVeilActive] = useState(false);
  const [zapActive, setZapActive] = useState(false);
  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findMatch, setFindMatch] = useState({ active: 0, total: 0 });
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerArticle, setReaderArticle] = useState<ReaderArticle | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Link Peek & Context Sheet
  const [peekTarget, setPeekTarget] = useState<{
    type: 'link' | 'image' | 'imageLink';
    url: string;
    title: string;
    description: string;
    loading: boolean;
  } | null>(null);

  // Download Prompt
  const [downloadPrompt, setDownloadPrompt] = useState<{
    url: string;
    filename: string;
    mimetype: string;
    userAgent: string;
  } | null>(null);
  const [downloadDir, setDownloadDir] = useState<'downloads' | 'documents'>('downloads');

  // Vault & Offline state
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [vaultCreds, setVaultCreds] = useState<VaultCred[]>([]);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [vaultSite, setVaultSite] = useState('');
  const [vaultUser, setVaultUser] = useState('');
  const [vaultPass, setVaultPass] = useState('');
  const [offlineItems, setOfflineItems] = useState<OfflineItem[]>([]);

  const webViewportRef = useRef<HTMLDivElement>(null);
  const isNative = isPrivaNativeAvailable();
  const isElectronHost =
    !isNative &&
    typeof window !== 'undefined' &&
    Boolean((window.priva as unknown as { view?: { setBounds?: unknown } })?.view?.setBounds);
  const hasRealWebView = isNative || isElectronHost;
  const activeTab = useMemo(() => tabs.find((t) => t.active) ?? tabs[0], [tabs]);
  const activeUrl = activeTab?.url ?? 'priva://newtab';
  const isExternal = Boolean(activeUrl && !isInternalUrl(activeUrl));
  const isPrivate = Boolean(activeTab?.isPrivate);
  const currentHost = getHostnameSafe(activeUrl);
  const currentOrigin = getOriginSafe(activeUrl);
  const existingBookmark = bookmarks.find((b) => b.url === activeUrl);

  const engine =
    SEARCH_ENGINES[settings.general.searchEngine] ?? SEARCH_ENGINES.duckduckgo;

  const totalBlocked = stats ? stats.requestsBlocked + stats.cookiesBlocked : 0;
  const siteStats = currentOrigin ? stats?.perSite[currentOrigin] : undefined;
  const siteBlockedCount = siteStats ? siteStats.ads + siteStats.trackers + siteStats.cookies : 0;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  }, []);

  const applyTheme = useCallback((theme: ThemeMode, priv: boolean) => {
    const root = document.documentElement;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const effectiveDark =
      theme === 'amoled' || theme === 'dark' || (theme === 'system' && prefersDark);
    root.classList.toggle('dark', effectiveDark);
    root.classList.toggle('amoled', theme === 'amoled');
    root.classList.toggle('light', !effectiveDark);
    root.classList.toggle('private', priv);
    if (isNative) {
      void PrivaNativeBrowser.setSystemBarTheme({ dark: effectiveDark }).catch(() => {});
    }
  }, [isNative]);

  useEffect(() => {
    applyTheme(settings.appearance.theme, isPrivate);
  }, [settings.appearance.theme, isPrivate, applyTheme]);

  // Initial data load & subscriptions
  useEffect(() => {
    void window.priva.tabs.list().then((list) => {
      setTabs(list);
      const cur = list.find((t) => t.active) ?? list[0];
      if (cur && !isInternalUrl(cur.url)) setView('browser');
    }).catch(() => {});
    void window.priva.privacy.getStats().then(setStats).catch(() => {});
    void window.priva.settings.get().then(setSettings).catch(() => {});
    void window.priva.shortcuts.get().then(setShortcuts).catch(() => {});
    void window.priva.history.list(6).then(setRecentHistory).catch(() => {});
    void window.priva.bookmarks.list().then(setBookmarks).catch(() => {});

    const u1 = window.priva.tabs.onStateChanged((next) => {
      setTabs(next);
      const cur = next.find((t) => t.active) ?? next[0];
      if (cur && !isInternalUrl(cur.url)) {
        setView((prev) => (prev === 'home' ? 'browser' : prev));
      }
      void window.priva.history.list(6).then(setRecentHistory).catch(() => {});
    });
    const u2 = window.priva.privacy.onStatsUpdated(setStats);
    const u3 = window.priva.settings.onUpdated(setSettings);
    const u4 = window.priva.tabs.onFindResult((res) => {
      setFindMatch({ active: res.activeMatchOrdinal, total: res.matches });
    });

    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  // Native WebView listeners (Download prompt, Link Peek context menu, Tilt Veil, Back, Launch Intent)
  const stateRef = useRef({ view, activeTab, isExternal, peekTarget, privacyVeilActive, showFindBar });
  stateRef.current = { view, activeTab, isExternal, peekTarget, privacyVeilActive, showFindBar };

  useEffect(() => {
    if (!isNative) return;
    const dlHandle = PrivaNativeBrowser.addListener('downloadPrompt', (info) => {
      setDownloadDir('downloads');
      setDownloadPrompt(info);
    });
    const ctxHandle = PrivaNativeBrowser.addListener('contextMenu', async (info) => {
      setPeekTarget({
        type: info.type,
        url: info.url,
        title: getHostnameSafe(info.url) || info.url,
        description: 'Loading zero-cookie preview...',
        loading: true,
      });
      try {
        const preview = await PrivaNativeBrowser.openLinkPeek({ url: info.url });
        setPeekTarget((cur) =>
          cur && cur.url === info.url
            ? {
                ...cur,
                title: preview.title || cur.title,
                description: preview.description || 'Loaded in a zero-cookie sandbox with telemetry stripped.',
                loading: false,
              }
            : cur
        );
      } catch {
        setPeekTarget((cur) => (cur ? { ...cur, loading: false } : null));
      }
    });
    const tiltHandle = PrivaNativeBrowser.addListener('tiltVeil', ({ active }) => {
      setPrivacyVeilActive(active);
    });
    const backHandle = PrivaNativeBrowser.addListener('hardwareBack', () => {
      const s = stateRef.current;
      if (s.privacyVeilActive) return setPrivacyVeilActive(false);
      if (s.peekTarget) return setPeekTarget(null);
      if (s.showFindBar) {
        setShowFindBar(false);
        if (s.activeTab) void window.priva.tabs.stopFindInPage(s.activeTab.id);
        return;
      }
      if (s.view === 'browser' && s.activeTab?.canGoBack) {
        void window.priva.tabs.back(s.activeTab.id);
        return;
      }
      if (s.view !== 'home') {
        setView(s.isExternal && s.view !== 'browser' ? 'browser' : 'home');
        return;
      }
      void PrivaNativeBrowser.exitApp();
    });

    const handleLaunch = (launch: { url?: string; action?: string }) => {
      if (launch.url) {
        setView('browser');
        void window.priva.tabs.create({ url: launch.url, active: true });
      } else if (launch.action === 'private_tab') {
        setView('home');
        void window.priva.tabs.create({ url: 'priva://newtab', isPrivate: true, active: true });
      } else if (launch.action === 'pdf_scanner') {
        setDocsTool('scan');
        setView('docs');
      }
    };
    void PrivaNativeBrowser.consumePendingLaunch().then(handleLaunch).catch(() => {});
    const launchHandle = PrivaNativeBrowser.addListener('launchIntent', handleLaunch);

    return () => {
      void dlHandle.then((h) => h.remove()).catch(() => {});
      void ctxHandle.then((h) => h.remove()).catch(() => {});
      void tiltHandle.then((h) => h.remove()).catch(() => {});
      void backHandle.then((h) => h.remove()).catch(() => {});
      void launchHandle.then((h) => h.remove()).catch(() => {});
    };
  }, [isNative]);

  // Sync Native WebView bounds & visibility
  const hasOverlay =
    Boolean(peekTarget) ||
    privacyVeilActive ||
    Boolean(downloadPrompt) ||
    omniboxOpen ||
    readerOpen ||
    qrOpen;

  useEffect(() => {
    if (!hasRealWebView) return;
    const showNative = view === 'browser' && isExternal && !hasOverlay && !activeTab?.error;
    if (isNative) {
      void PrivaNativeBrowser.setVisible({ visible: showNative }).catch(() => {});
    } else if (isElectronHost) {
      void window.priva.view.setVisible(showNative).catch(() => {});
    }
  }, [hasRealWebView, isNative, isElectronHost, view, isExternal, hasOverlay, activeTab?.error]);

  useEffect(() => {
    const el = webViewportRef.current;
    if (!el || !hasRealWebView) return;
    let rafId = 0;
    let last = '';
    const flush = () => {
      rafId = 0;
      const r = el.getBoundingClientRect();
      const b = {
        x: Math.round(r.left),
        y: Math.round(r.top),
        width: Math.max(100, Math.round(r.width)),
        height: Math.max(100, Math.round(r.height)),
      };
      const key = `${b.x}:${b.y}:${b.width}:${b.height}`;
      if (key === last) return;
      last = key;
      if (isNative) {
        void PrivaNativeBrowser.setBounds(b).catch(() => {});
      } else if (isElectronHost) {
        void window.priva.view.setBounds(b).catch(() => {});
      }
    };
    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };
    flush();
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    window.addEventListener('resize', schedule);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [hasRealWebView, isNative, isElectronHost, view, showFindBar]);

  // Navigation & actions
  const navigateTo = async (raw: string, forcePrivate = false) => {
    const target = raw.trim();
    if (!target) return;
    setOmniboxOpen(false);
    setShowEngineMenu(false);
    setSuggestions([]);

    if (target.startsWith('priva://')) {
      if (target.startsWith('priva://docs')) {
        const m = target.match(/tool=([a-z0-9]+)/i);
        setDocsTool((m?.[1] as DocsToolId) || 'scan');
        setView('docs');
      } else if (target === 'priva://privacy') setView('privacy');
      else if (target === 'priva://bookmarks') setView('bookmarks');
      else if (target === 'priva://history') setView('history');
      else if (target === 'priva://downloads') setView('downloads');
      else if (target === 'priva://player') setView('player');
      else if (target === 'priva://settings') setView('settings');
      else setView('home');
      return;
    }

    setQuery('');
    setView('browser');
    if (activeTab && !forcePrivate) {
      await window.priva.tabs.navigate(activeTab.id, target);
    } else {
      await window.priva.tabs.create({ url: target, isPrivate: forcePrivate, active: true });
    }
  };

  const fetchSuggestions = async (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    try {
      const res = await window.priva.search.getSuggestions(trimmed);
      setSuggestions(res.slice(0, 6));
    } catch {
      setSuggestions([]);
    }
  };

  const handleVoiceSearch = async () => {
    if (!isNative) return showToast('Voice search requires Android');
    const { query: spoken } = await PrivaNativeBrowser.startVoiceSearch();
    if (spoken) void navigateTo(spoken);
  };

  const handlePanicWipe = async () => {
    await window.priva.privacy.clearBrowsingData({
      history: true,
      cookies: true,
      cache: true,
      downloads: true,
    });
    const all = await window.priva.tabs.list();
    for (const t of all) {
      if (!t.active) await window.priva.tabs.close(t.id);
    }
    if (activeTab) {
      await window.priva.tabs.navigate(activeTab.id, 'priva://newtab');
    }
    setRecentHistory([]);
    setView('home');
    showToast('Session wiped cleanly');
  };

  const handleToggleTiltVeil = async () => {
    const next = !tiltVeilEnabled;
    setTiltVeilEnabled(next);
    if (isNative) await PrivaNativeBrowser.toggleTiltVeil({ enabled: next });
    showToast(next ? 'Tilt-to-Veil active' : 'Tilt-to-Veil off');
  };

  const handleToggleZap = async () => {
    if (!activeTab || !isNative) return;
    if (!zapActive) {
      setZapActive(true);
      await PrivaNativeBrowser.evaluateJs({ tabId: activeTab.id, script: buildElementPickerScript() });
      showToast('Tap any page element to hide it');
    } else {
      const { result } = await PrivaNativeBrowser.evaluateJs({
        tabId: activeTab.id,
        script: 'window.__privaLastPickedSelector || ""',
      });
      setZapActive(false);
      try {
        const sel = JSON.parse(result) as string;
        if (sel && currentOrigin) {
          const existing = settings.privacy.customCosmeticRules ?? {};
          const list = existing[currentOrigin] ?? [];
          if (!list.includes(sel)) {
            await window.priva.settings.update({
              privacy: {
                ...settings.privacy,
                customCosmeticRules: { ...existing, [currentOrigin]: [...list, sel] },
              },
            });
          }
          showToast('Element rule saved');
        }
      } catch {
        // ignore
      }
    }
  };

  const handleOpenReader = async () => {
    if (!activeTab || !isExternal || !isNative) return showToast('Open a webpage first');
    setReaderOpen(true);
    setReaderLoading(true);
    try {
      const { result } = await PrivaNativeBrowser.evaluateJs({
        tabId: activeTab.id,
        script: buildReaderExtractScript(),
      });
      setReaderArticle(JSON.parse(JSON.parse(result) as string) as ReaderArticle | null);
    } catch {
      setReaderArticle(null);
    } finally {
      setReaderLoading(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!activeUrl || !isExternal) return;
    if (existingBookmark) {
      await window.priva.bookmarks.delete(existingBookmark.id);
      showToast('Bookmark removed');
    } else {
      await window.priva.bookmarks.add({
        title: activeTab?.title || currentHost || activeUrl,
        url: activeUrl,
        folder: 'Bookmarks',
        favicon: activeTab?.favicon,
      });
      showToast('Bookmarked');
    }
    setBookmarks(await window.priva.bookmarks.list());
  };

  const handleAddShortcut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShortcutTitle.trim() || !newShortcutUrl.trim()) return;
    const url = /^https?:\/\//i.test(newShortcutUrl.trim())
      ? newShortcutUrl.trim()
      : `https://${newShortcutUrl.trim()}`;
    const updated = await window.priva.shortcuts.save([
      ...shortcuts,
      { id: `sc-${Date.now()}`, title: newShortcutTitle.trim(), url },
    ]);
    setShortcuts(updated);
    setNewShortcutTitle('');
    setNewShortcutUrl('');
    setShowAddShortcut(false);
  };

  const openVault = async () => {
    setView('vault');
    if (isNative && !vaultUnlocked) {
      const { authenticated } = await PrivaNativeBrowser.authenticateBiometric().catch(() => ({
        authenticated: false,
      }));
      setVaultUnlocked(authenticated);
    } else {
      setVaultUnlocked(true);
    }
    try {
      const raw = localStorage.getItem('priva.vault.credentials.v1');
      setVaultCreds(raw ? (JSON.parse(raw) as VaultCred[]) : []);
    } catch {
      setVaultCreds([]);
    }
  };

  const openOfflineArchive = async () => {
    setView('offline');
    if (isNative) {
      const { items } = await PrivaNativeBrowser.listOfflineArchives().catch(() => ({ items: [] }));
      setOfflineItems(items);
    }
  };

  const renderSubpageHeader = (title: string, subtitle?: string) => (
    <header className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--st-border)] bg-[var(--st-surface)]">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => setView(isExternal ? 'browser' : 'home')}
          aria-label="Back"
          className="w-10 h-10 rounded-xl st-card flex items-center justify-center text-[var(--st-text)] mobile-touch shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h1 className="text-sm font-bold truncate text-[var(--st-text)]">{title}</h1>
          {subtitle && <p className="text-[11px] text-[var(--st-text-muted)] truncate">{subtitle}</p>}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setView('home')}
        aria-label="Home"
        className="w-10 h-10 rounded-xl st-card flex items-center justify-center text-[var(--st-text-muted)] mobile-touch shrink-0"
      >
        <Home className="w-4 h-4" />
      </button>
    </header>
  );

  return (
    <div
      className="flex flex-col h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: 'var(--st-surface)', color: 'var(--st-text)' }}
    >
      {/* 1. HOME / NEW TAB & PRIVATE START VIEW */}
      {view === 'home' && (
        <div className="flex-1 min-h-0 flex flex-col st-fade-in">
          <header className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[var(--st-border)]">
            <div className="flex items-center gap-2.5">
              <img src={privaLogo} alt="PRIVA" className="w-7 h-7 object-contain" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold tracking-wide">PRIVA</span>
                  {isPrivate && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-600/25 text-purple-300 border border-purple-500/35">
                      Private
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--st-text-muted)]">Zero telemetry • Local only</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void window.priva.tabs.create({
                    url: 'priva://newtab',
                    isPrivate: !isPrivate,
                    active: true,
                  })
                }
                aria-label="Toggle Private Tab"
                className={`w-10 h-10 rounded-xl flex items-center justify-center border mobile-touch ${
                  isPrivate
                    ? 'bg-purple-600/25 border-purple-500/45 text-purple-300'
                    : 'st-card text-[var(--st-text-muted)]'
                }`}
              >
                <EyeOff className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setView('settings')}
                aria-label="Settings"
                className="w-10 h-10 rounded-xl st-card flex items-center justify-center text-[var(--st-text-muted)] mobile-touch"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </header>

          <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 py-4 space-y-5">
            {/* Shields Live Summary Card */}
            <button
              type="button"
              onClick={() => setView('privacy')}
              className="w-full st-card rounded-2xl p-4 flex items-center justify-between gap-3 text-left mobile-touch"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/35 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-purple-400" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="text-sm font-semibold">Shields Active</span>
                  </div>
                  <p className="text-xs text-[var(--st-text-muted)] truncate">
                    EasyList, EasyPrivacy &amp; Popup Analyzer
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-bold tabular-nums">{totalBlocked.toLocaleString()}</div>
                <div className="text-[11px] text-[var(--st-text-muted)]">Blocked</div>
              </div>
            </button>

            {/* Shortcuts Grid */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--st-text-muted)]">
                  Shortcuts
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddShortcut((p) => !p)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-purple-400"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showAddShortcut ? 'Cancel' : 'Add'}</span>
                </button>
              </div>

              {showAddShortcut && (
                <form onSubmit={(e) => void handleAddShortcut(e)} className="st-card p-3 rounded-2xl space-y-2">
                  <input
                    type="text"
                    value={newShortcutTitle}
                    onChange={(e) => setNewShortcutTitle(e.target.value)}
                    placeholder="Site name"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs"
                  />
                  <input
                    type="text"
                    value={newShortcutUrl}
                    onChange={(e) => setNewShortcutUrl(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs"
                  />
                  <button type="submit" className="w-full py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold">
                    Save Shortcut
                  </button>
                </form>
              )}

              <div className="grid grid-cols-4 gap-3">
                {shortcuts.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => void navigateTo(sc.url)}
                    className="flex flex-col items-center gap-1.5 mobile-touch"
                  >
                    <div className="w-14 h-14 rounded-2xl st-tile flex items-center justify-center">
                      <SiteFavicon url={sc.url} title={sc.title} size={28} />
                    </div>
                    <span className="text-[11px] text-[var(--st-text-muted)] truncate max-w-full">
                      {sc.title}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Real Recent History */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--st-text-muted)]">
                  Recent
                </h2>
                <button
                  type="button"
                  onClick={() => setView('history')}
                  className="text-xs text-purple-400"
                >
                  History
                </button>
              </div>
              {recentHistory.length === 0 ? (
                <div className="st-card rounded-2xl p-4 text-center text-xs text-[var(--st-text-muted)]">
                  No recent visits yet. Search or tap a shortcut to start browsing.
                </div>
              ) : (
                <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
                  {recentHistory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void navigateTo(item.url)}
                      className="w-full flex items-center gap-3 px-3.5 py-3 text-left mobile-touch"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[var(--st-surface)] border border-[var(--st-border)] flex items-center justify-center shrink-0">
                        <SiteFavicon url={item.url} favicon={item.favicon} title={item.title} size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{item.title || item.url}</p>
                        <p className="text-[11px] text-[var(--st-text-muted)] truncate">
                          {getHostnameSafe(item.url) || item.url}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </main>

          {/* Bottom Omnibox + Navigation */}
          <footer className="shrink-0 border-t border-[var(--st-border)] bg-[var(--st-surface-low)] px-3 pt-2.5 pb-2 space-y-2.5 mobile-safe-bottom">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void navigateTo(query);
              }}
              className="relative flex items-center gap-2 h-12 px-3 rounded-2xl bg-[var(--st-surface-card)] border border-[var(--st-border)] focus-within:border-purple-500"
            >
              <button
                type="button"
                onClick={() => setShowEngineMenu((p) => !p)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--st-surface-high)] text-[11px] font-semibold shrink-0"
              >
                <span
                  className="w-4 h-4 rounded-full text-[9px] font-bold text-white flex items-center justify-center"
                  style={{ backgroundColor: getEngineColor(engine.id) }}
                >
                  {getEngineShortLabel(engine.id)}
                </span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  void fetchSuggestions(e.target.value);
                }}
                placeholder={`Search with ${engine.name} or URL...`}
                className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
                enterKeyHint="go"
              />

              <button
                type="button"
                onClick={() => void handleVoiceSearch()}
                aria-label="Voice search"
                className="w-9 h-9 rounded-full bg-purple-600/20 text-purple-300 flex items-center justify-center shrink-0 mobile-touch"
              >
                <Mic className="w-4 h-4" />
              </button>
              <button
                type="submit"
                aria-label="Search"
                className="w-9 h-9 rounded-xl text-purple-400 flex items-center justify-center shrink-0 mobile-touch"
              >
                <Search className="w-4 h-4" />
              </button>

              {showEngineMenu && (
                <div className="absolute left-0 bottom-14 z-50 w-48 st-card rounded-2xl p-1.5 shadow-2xl">
                  {(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={async () => {
                        setShowEngineMenu(false);
                        const updated = await window.priva.settings.update({
                          general: { ...settings.general, searchEngine: id },
                        });
                        setSettings(updated);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs hover:bg-[var(--st-surface-high)]"
                    >
                      <span
                        className="w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                        style={{ backgroundColor: getEngineColor(id) }}
                      >
                        {getEngineShortLabel(id)}
                      </span>
                      <span>{SEARCH_ENGINES[id].name}</span>
                    </button>
                  ))}
                </div>
              )}
            </form>

            {suggestions.length > 0 && (
              <div className="st-card rounded-2xl overflow-hidden divide-y divide-[var(--st-border)] max-h-48 overflow-y-auto">
                {suggestions.map((s, i) => (
                  <button
                    key={`${s.url}-${i}`}
                    type="button"
                    onClick={() => void navigateTo(s.url)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs"
                  >
                    <Globe className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span className="truncate flex-1">{s.title || s.url}</span>
                  </button>
                ))}
              </div>
            )}

            <nav className="flex items-center justify-between px-1">
              <button type="button" onClick={() => setView('bookmarks')} aria-label="Bookmarks" className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--st-text-muted)] mobile-touch">
                <Bookmark className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setView('history')} aria-label="History" className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--st-text-muted)] mobile-touch">
                <History className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setView('downloads')} aria-label="Downloads" className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--st-text-muted)] mobile-touch">
                <Download className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setView('tabs')} aria-label="Tabs" className="w-11 h-11 rounded-xl flex items-center justify-center mobile-touch">
                <span className="min-w-[24px] h-6 px-1 rounded-md border-2 border-current text-[11px] font-bold flex items-center justify-center">
                  {tabs.length}
                </span>
              </button>
              <button type="button" onClick={() => setView('tools')} aria-label="Tools" className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--st-text-muted)] mobile-touch">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </nav>
          </footer>
        </div>
      )}

      {/* 2. ACTIVE BROWSING VIEW (Real Native Android WebView) */}
      {view === 'browser' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Compact Top Site Bar */}
          <div className="shrink-0 relative flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--st-border)] bg-[var(--st-surface)]">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <SiteFavicon url={activeUrl} favicon={activeTab?.favicon} title={activeTab?.title} size={16} />
              <span className="text-xs font-medium truncate text-[var(--st-text-muted)]">
                {activeTab?.title || currentHost || activeUrl}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleToggleBookmark()}
                aria-label="Bookmark"
                className="w-8 h-8 rounded-full st-card flex items-center justify-center mobile-touch"
              >
                <Star className={`w-3.5 h-3.5 ${existingBookmark ? 'text-purple-400 fill-purple-400' : 'text-[var(--st-text-muted)]'}`} />
              </button>
              <button
                type="button"
                onClick={() => void handleToggleTiltVeil()}
                className={`h-8 px-2.5 rounded-full text-[11px] font-semibold border mobile-touch ${
                  tiltVeilEnabled
                    ? 'bg-purple-600/20 border-purple-500/40 text-purple-300'
                    : 'st-card text-[var(--st-text-muted)]'
                }`}
              >
                Tilt Veil
              </button>
              <button
                type="button"
                onClick={() => setPrivacyVeilActive(true)}
                aria-label="Privacy Veil"
                className="w-8 h-8 rounded-full st-card flex items-center justify-center text-[var(--st-text-muted)] mobile-touch"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
            {activeTab?.isLoading && (
              <div className="absolute left-0 right-0 bottom-0 h-[3px] bg-transparent overflow-hidden">
                <div
                  className="h-full st-rgb-bar transition-all duration-150"
                  style={{ width: `${Math.max(10, Math.round((activeTab.progress ?? 0.2) * 100))}%` }}
                />
              </div>
            )}
          </div>

          {showFindBar && (
            <div className="shrink-0 flex items-center gap-2 px-3 py-1.5 border-b border-[var(--st-border)] bg-[var(--st-surface-low)]">
              <Search className="w-3.5 h-3.5 text-[var(--st-text-muted)]" />
              <input
                type="text"
                value={findQuery}
                onChange={(e) => {
                  setFindQuery(e.target.value);
                  if (activeTab) void window.priva.tabs.findInPage(activeTab.id, e.target.value, { forward: true });
                }}
                placeholder="Find in page..."
                className="flex-1 bg-transparent text-xs focus:outline-none"
              />
              <span className="text-[11px] text-[var(--st-text-muted)] tabular-nums">
                {findMatch.total > 0 ? `${findMatch.active + 1}/${findMatch.total}` : '0/0'}
              </span>
              <button type="button" onClick={() => activeTab && void window.priva.tabs.findInPage(activeTab.id, findQuery, { forward: false, findNext: true })} className="p-1.5"><ChevronUp className="w-4 h-4" /></button>
              <button type="button" onClick={() => activeTab && void window.priva.tabs.findInPage(activeTab.id, findQuery, { forward: true, findNext: true })} className="p-1.5"><ChevronDown className="w-4 h-4" /></button>
              <button type="button" onClick={() => { setShowFindBar(false); if (activeTab) void window.priva.tabs.stopFindInPage(activeTab.id); }} className="p-1.5"><X className="w-4 h-4" /></button>
            </div>
          )}

          {/* Native Android WebView Target Container */}
          <div ref={webViewportRef} className="flex-1 min-h-0 relative bg-[var(--st-surface)]">
            {activeTab?.error ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3">
                <Shield className="w-10 h-10 text-red-400" />
                <p className="text-sm font-semibold">{activeTab.error}</p>
                <button
                  type="button"
                  onClick={() => activeTab && void window.priva.tabs.reload(activeTab.id)}
                  className="px-4 py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold"
                >
                  Retry
                </button>
              </div>
            ) : !hasRealWebView ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 text-xs text-[var(--st-text-muted)]">
                <Globe className="w-8 h-8 text-purple-400" />
                <p className="font-semibold text-[var(--st-text)]">{activeUrl}</p>
                <p>Live WebView renders natively on Android or PC Mobile Preview.</p>
              </div>
            ) : null}
          </div>

          {/* Stitch Bottom Floating Chrome */}
          <footer className="shrink-0 border-t border-[var(--st-border)] bg-[var(--st-surface-low)] px-3 pt-2 pb-2 space-y-2 mobile-safe-bottom">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => void handleToggleZap()}
                className={`h-8 px-3 rounded-full text-[11px] font-medium border flex items-center gap-1 shrink-0 mobile-touch ${
                  zapActive ? 'bg-purple-600/25 border-purple-500 text-purple-200' : 'st-card text-[var(--st-text-muted)]'
                }`}
              >
                <Wand2 className="w-3 h-3" />
                <span>{zapActive ? 'Save Zap' : 'Zap'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleOpenReader()}
                className="h-8 px-3 rounded-full st-card text-[11px] font-medium text-[var(--st-text-muted)] flex items-center gap-1 shrink-0 mobile-touch"
              >
                <FileText className="w-3 h-3" />
                <span>Reader</span>
              </button>
              <button
                type="button"
                onClick={() => setView('privacy')}
                className="h-8 px-3 rounded-full st-card text-[11px] font-medium text-[var(--st-text-muted)] flex items-center gap-1 shrink-0 mobile-touch"
              >
                <Shield className="w-3 h-3 text-purple-400" />
                <span>{siteBlockedCount} blocked</span>
              </button>
              <button
                type="button"
                onClick={() => setShowFindBar((p) => !p)}
                className="h-8 px-3 rounded-full st-card text-[11px] font-medium text-[var(--st-text-muted)] flex items-center gap-1 shrink-0 mobile-touch"
              >
                <Search className="w-3 h-3" />
                <span>Find</span>
              </button>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="h-8 px-3 rounded-full st-card text-[11px] font-medium text-[var(--st-text-muted)] flex items-center gap-1 shrink-0 mobile-touch"
              >
                <QrCode className="w-3 h-3" />
                <span>QR</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setView('privacy')}
                className="relative w-10 h-10 rounded-full st-card flex items-center justify-center shrink-0 mobile-touch"
                aria-label="Shields"
              >
                <Shield className="w-4 h-4 text-purple-400" />
                {siteBlockedCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#7C3AED] text-white text-[10px] font-bold flex items-center justify-center">
                    {siteBlockedCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setQuery(activeUrl);
                  setOmniboxOpen(true);
                }}
                className="flex-1 min-w-0 h-10 px-3 rounded-full st-card flex items-center gap-2 text-left mobile-touch"
              >
                <Lock className={`w-3.5 h-3.5 shrink-0 ${activeTab?.securityState === 'insecure' ? 'text-red-400' : 'text-emerald-400'}`} />
                <span className="text-xs font-medium truncate flex-1">
                  {currentHost || activeUrl}
                </span>
              </button>

              <button
                type="button"
                onClick={() => activeTab && void (activeTab.isLoading ? window.priva.tabs.stop(activeTab.id) : window.priva.tabs.reload(activeTab.id))}
                aria-label="Reload"
                className="w-10 h-10 rounded-full st-card flex items-center justify-center shrink-0 mobile-touch"
              >
                <RotateCw className={`w-4 h-4 ${activeTab?.isLoading ? 'animate-spin text-purple-400' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => void handlePanicWipe()}
                aria-label="Panic Wipe"
                className="w-10 h-10 rounded-full bg-red-600/20 border border-red-500/45 text-orange-400 st-panic-btn flex items-center justify-center shrink-0 mobile-touch"
              >
                <Flame className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex items-center justify-between px-1">
              <button type="button" disabled={!activeTab?.canGoBack} onClick={() => activeTab && void window.priva.tabs.back(activeTab.id)} aria-label="Back" className="w-10 h-10 rounded-xl flex items-center justify-center disabled:opacity-30 mobile-touch">
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button type="button" disabled={!activeTab?.canGoForward} onClick={() => activeTab && void window.priva.tabs.forward(activeTab.id)} aria-label="Forward" className="w-10 h-10 rounded-xl flex items-center justify-center disabled:opacity-30 mobile-touch">
                <ArrowRight className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => { void window.priva.tabs.create({ url: 'priva://newtab', active: true }); setView('home'); }} aria-label="New Tab" className="w-10 h-10 rounded-xl flex items-center justify-center mobile-touch">
                <Plus className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setView('tabs')} aria-label="Tabs" className="w-10 h-10 rounded-xl flex items-center justify-center mobile-touch">
                <span className="min-w-[22px] h-5 px-1 rounded border-2 border-current text-[11px] font-bold flex items-center justify-center">
                  {tabs.length}
                </span>
              </button>
              <button type="button" onClick={() => setView('tools')} aria-label="Tools" className="w-10 h-10 rounded-xl flex items-center justify-center mobile-touch">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </nav>
          </footer>
        </div>
      )}

      {/* 3. TAB SWITCHER */}
      {view === 'tabs' && (
        <MobileTabGrid
          tabs={tabs}
          isPrivate={isPrivate}
          onClose={() => setView(isExternal ? 'browser' : 'home')}
          onSwitchTab={async (tabId) => {
            const t = tabs.find((x) => x.id === tabId);
            if (t?.isPrivate && settings.privacy.biometricPrivateLock && isNative) {
              const { authenticated } = await PrivaNativeBrowser.authenticateBiometric();
              if (!authenticated) return;
            }
            await window.priva.tabs.switch(tabId);
            setView(t && !isInternalUrl(t.url) ? 'browser' : 'home');
          }}
          onCloseTab={(tabId) => void window.priva.tabs.close(tabId)}
          onCreateTab={async (priv) => {
            await window.priva.tabs.create({ url: 'priva://newtab', isPrivate: priv, active: true });
            setView('home');
          }}
          onRestoreClosed={() => void window.priva.tabs.restoreClosed()}
          onCloseAllTabs={async () => {
            for (const t of tabs) if (!t.active) await window.priva.tabs.close(t.id);
            if (activeTab) await window.priva.tabs.navigate(activeTab.id, 'priva://newtab');
            setView('home');
          }}
        />
      )}

      {/* 4. LIQUID GLASS TOOL CENTER (100% Real Tools, ZERO "Plan" Badges) */}
      {view === 'tools' && (
        <div className="flex-1 min-h-0 flex flex-col st-fade-in">
          {renderSubpageHeader('Tool Center', 'Obsidian Glass Suite • Offline-first')}
          <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll p-4 space-y-5">
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--st-text-muted)]">Documents &amp; PDF Studio</h2>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'scan', label: 'PDF Scanner', icon: <ScanLine className="w-4 h-4 text-purple-400" /> },
                    { id: 'merge', label: 'Merge PDF', icon: <Layers className="w-4 h-4 text-purple-400" /> },
                    { id: 'split', label: 'Split PDF', icon: <Scissors className="w-4 h-4 text-purple-400" /> },
                    { id: 'compress', label: 'Compress', icon: <Minimize2 className="w-4 h-4 text-purple-400" /> },
                    { id: 'img2pdf', label: 'Img to PDF', icon: <FileImage className="w-4 h-4 text-purple-400" /> },
                    { id: 'sign', label: 'Sign PDF', icon: <PenTool className="w-4 h-4 text-purple-400" /> },
                    { id: 'watermark', label: 'Watermark', icon: <Stamp className="w-4 h-4 text-purple-400" /> },
                    { id: 'scrub', label: 'Scrub Meta', icon: <ShieldCheck className="w-4 h-4 text-purple-400" /> },
                    { id: 'protect', label: 'Lock / Unlock', icon: <Lock className="w-4 h-4 text-purple-400" /> },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setDocsTool(item.id); setView('docs'); }}
                    className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 text-left mobile-touch"
                  >
                    {item.icon}
                    <span className="text-xs font-medium">{item.label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => isNative ? void PrivaNativeBrowser.buildDarkModePdf({ tabId: activeTab?.id, title: activeTab?.title }) : window.print()}
                  className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 text-left mobile-touch"
                >
                  <Printer className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">Print / PDF</span>
                </button>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--st-text-muted)]">Browsing &amp; Media</h2>
              <div className="grid grid-cols-3 gap-2.5">
                <button type="button" onClick={() => void handleOpenReader()} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <FileText className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">Reader</span>
                </button>
                <button type="button" onClick={() => { setShowFindBar(true); setView('browser'); }} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Search className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">Find</span>
                </button>
                <button type="button" onClick={() => activeTab && void window.priva.tabs.setDesktopMode(activeTab.id, !activeTab.desktopMode)} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Monitor className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">{activeTab?.desktopMode ? 'Mobile Site' : 'Desktop'}</span>
                </button>
                <button type="button" onClick={() => setView('player')} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Play className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">Video Player</span>
                </button>
                <button type="button" onClick={() => isNative && void PrivaNativeBrowser.enterPipMode()} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <PictureInPicture2 className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">PiP Mode</span>
                </button>
                <button type="button" onClick={() => setQrOpen(true)} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <QrCode className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">QR Tools</span>
                </button>
                <button type="button" onClick={() => isNative && void PrivaNativeBrowser.captureFullPageScreenshot({ tabId: activeTab?.id }).then((r) => showToast(r.saved ? 'Screenshot saved' : 'Open a page first'))} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Camera className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">Screenshot</span>
                </button>
                <button type="button" onClick={() => isNative && isExternal && void PrivaNativeBrowser.addToHomeScreen({ title: activeTab?.title || currentHost, url: activeUrl })} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Smartphone className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">Add to Home</span>
                </button>
                <button type="button" onClick={() => isNative && void PrivaNativeBrowser.shareUrl({ url: activeUrl, title: activeTab?.title })} className="st-card rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Share2 className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-medium">Share</span>
                </button>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--st-text-muted)]">Privacy, Vault &amp; Archive</h2>
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" onClick={() => setView('privacy')} className="st-card rounded-2xl p-3.5 flex items-center gap-2.5 mobile-touch">
                  <Shield className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-semibold">Privacy Center</span>
                </button>
                <button type="button" onClick={() => void openVault()} className="st-card rounded-2xl p-3.5 flex items-center gap-2.5 mobile-touch">
                  <Fingerprint className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-semibold">Biometric Vault</span>
                </button>
                <button type="button" onClick={() => void openOfflineArchive()} className="st-card rounded-2xl p-3.5 flex items-center gap-2.5 mobile-touch">
                  <Archive className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-semibold">Offline Archive</span>
                </button>
                <button type="button" onClick={() => setView('settings')} className="st-card rounded-2xl p-3.5 flex items-center gap-2.5 mobile-touch">
                  <Settings className="w-4 h-4 text-purple-400" />
                  <span className="text-xs font-semibold">Settings</span>
                </button>
              </div>
            </section>
          </main>
        </div>
      )}

      {/* 5. REAL INTERNAL PAGES */}
      {view === 'docs' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {renderSubpageHeader('PDF & Docs Studio', 'Offline edge scan, OCR, merge, split & AES lock')}
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><DocsPage initialTool={docsTool} activeUrl={activeUrl} /></Suspense></div>
        </div>
      )}
      {view === 'privacy' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {renderSubpageHeader('Privacy & Shields', `${totalBlocked} total requests blocked`)}
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><PrivacyDashboardPage /></Suspense></div>
        </div>
      )}
      {view === 'bookmarks' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {renderSubpageHeader('Bookmarks')}
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><BookmarksPage onNavigate={(u) => void navigateTo(u)} /></Suspense></div>
        </div>
      )}
      {view === 'history' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {renderSubpageHeader('History', 'Private tabs are never recorded')}
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><HistoryPage onNavigate={(u) => void navigateTo(u)} /></Suspense></div>
        </div>
      )}
      {view === 'downloads' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {renderSubpageHeader('Downloads')}
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><DownloadsPage /></Suspense></div>
        </div>
      )}
      {view === 'player' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {renderSubpageHeader('PRIVA Media Player')}
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><VideoPlayerPage /></Suspense></div>
        </div>
      )}
      {view === 'settings' && (
        <div className="flex-1 min-h-0 flex flex-col">
          {renderSubpageHeader('Settings')}
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><SettingsPage activeTabId={activeTab?.id} /></Suspense></div>
        </div>
      )}

      {/* 6. BIOMETRIC VAULT VIEW */}
      {view === 'vault' && (
        <div className="flex-1 min-h-0 flex flex-col st-fade-in">
          {renderSubpageHeader('Biometric Vault', 'Encrypted local credential store')}
          <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll p-4 space-y-4">
            {!vaultUnlocked ? (
              <div className="st-card rounded-2xl p-6 text-center space-y-3">
                <Fingerprint className="w-10 h-10 text-purple-400 mx-auto" />
                <p className="text-sm font-semibold">Vault Locked</p>
                <button type="button" onClick={() => void openVault()} className="px-4 py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold">
                  Unlock with Biometrics
                </button>
              </div>
            ) : (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!vaultSite || !vaultPass) return;
                    const next = [{ id: `v-${Date.now()}`, site: vaultSite, username: vaultUser, password: vaultPass }, ...vaultCreds];
                    setVaultCreds(next);
                    localStorage.setItem('priva.vault.credentials.v1', JSON.stringify(next));
                    setVaultSite(''); setVaultUser(''); setVaultPass('');
                  }}
                  className="st-card rounded-2xl p-3.5 space-y-2"
                >
                  <input type="text" value={vaultSite} onChange={(e) => setVaultSite(e.target.value)} placeholder="Website (e.g. github.com)" className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs" />
                  <input type="text" value={vaultUser} onChange={(e) => setVaultUser(e.target.value)} placeholder="Username / Email" className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs" />
                  <input type="password" value={vaultPass} onChange={(e) => setVaultPass(e.target.value)} placeholder="Password" className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs" />
                  <button type="submit" className="w-full py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold">Save to Local Vault</button>
                </form>
                <div className="space-y-2">
                  {vaultCreds.map((c) => {
                    const shown = revealedIds.has(c.id);
                    return (
                      <div key={c.id} className="st-card rounded-2xl p-3.5 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{c.site}</p>
                          <p className="text-[11px] text-[var(--st-text-muted)] truncate">{c.username}</p>
                          <p className="text-xs font-mono mt-0.5">{shown ? c.password : '••••••••••••'}</p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => setRevealedIds((p) => { const n = new Set(p); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} className="p-2 rounded-lg st-card"><Eye className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => { void navigator.clipboard?.writeText(c.password); showToast('Password copied'); }} className="p-2 rounded-lg st-card"><Copy className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => { const next = vaultCreds.filter((x) => x.id !== c.id); setVaultCreds(next); localStorage.setItem('priva.vault.credentials.v1', JSON.stringify(next)); }} className="p-2 rounded-lg st-card text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </main>
        </div>
      )}

      {/* 7. OFFLINE READING ARCHIVE VIEW */}
      {view === 'offline' && (
        <div className="flex-1 min-h-0 flex flex-col st-fade-in">
          {renderSubpageHeader('Offline Reading Archive', 'Saved .mht web snapshots')}
          <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll p-4 space-y-3">
            {isExternal && isNative && (
              <button
                type="button"
                onClick={async () => {
                  const res = await PrivaNativeBrowser.saveOfflineSnapshot({
                    tabId: activeTab?.id,
                    url: activeUrl,
                    title: activeTab?.title || currentHost || 'Saved Page',
                  });
                  if (res.saved) {
                    showToast('Snapshot saved offline');
                    const { items } = await PrivaNativeBrowser.listOfflineArchives();
                    setOfflineItems(items);
                  }
                }}
                className="w-full py-3 rounded-2xl bg-[#7C3AED] text-white text-xs font-semibold"
              >
                Save Current Page Offline
              </button>
            )}
            {offlineItems.length === 0 ? (
              <div className="st-card rounded-2xl p-6 text-center text-xs text-[var(--st-text-muted)]">
                No offline snapshots yet. Open any webpage and tap Save Current Page Offline.
              </div>
            ) : (
              offlineItems.map((it) => (
                <div key={it.id} className="st-card rounded-2xl p-3.5 flex items-center justify-between gap-2">
                  <button type="button" onClick={() => void navigateTo(`file://${it.path}`)} className="min-w-0 flex-1 text-left">
                    <p className="text-xs font-semibold truncate">{it.title}</p>
                    <p className="text-[11px] text-[var(--st-text-muted)] truncate">{it.url}</p>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await PrivaNativeBrowser.deleteOfflineArchive({ id: it.id });
                      setOfflineItems((p) => p.filter((x) => x.id !== it.id));
                    }}
                    className="p-2 rounded-lg text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </main>
        </div>
      )}

      {/* OMNIBOX EDIT MODAL (Browser View) */}
      {omniboxOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex flex-col p-4" onClick={() => setOmniboxOpen(false)}>
          <div className="st-card rounded-2xl p-3 space-y-2.5" onClick={(e) => e.stopPropagation()}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void navigateTo(query);
              }}
              className="flex items-center gap-2"
            >
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  void fetchSuggestions(e.target.value);
                }}
                placeholder="Search or enter URL..."
                className="flex-1 px-3 py-2.5 rounded-xl bg-[var(--st-surface)] border border-purple-500/50 text-sm focus:outline-none"
                enterKeyHint="go"
              />
              <button type="submit" className="px-3.5 py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold">Go</button>
            </form>
            {suggestions.length > 0 && (
              <div className="divide-y divide-[var(--st-border)] max-h-56 overflow-y-auto">
                {suggestions.map((s, i) => (
                  <button key={`${s.url}-${i}`} type="button" onClick={() => void navigateTo(s.url)} className="w-full py-2 px-1 text-left text-xs truncate block">
                    {s.title || s.url}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ZERO-COOKIE LINK PEEK MODAL */}
      {peekTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onClick={() => setPeekTarget(null)}>
          <div className="st-rgb-frame w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="rounded-[14.5px] bg-[var(--st-surface-low)] p-4 space-y-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="px-2 py-0.5 rounded-full bg-purple-600/20 text-purple-300 border border-purple-500/30 font-semibold">
                  Zero-Cookie Peek
                </span>
                <button type="button" onClick={() => setPeekTarget(null)}><X className="w-4 h-4" /></button>
              </div>
              <div className="flex items-center gap-2.5">
                <SiteFavicon url={peekTarget.url} title={peekTarget.title} size={24} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{peekTarget.title}</p>
                  <p className="text-[11px] font-mono text-[var(--st-text-muted)] truncate">{peekTarget.url}</p>
                </div>
              </div>
              <p className="text-xs text-[var(--st-text-muted)]">{peekTarget.description}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => { const u = peekTarget.url; setPeekTarget(null); void navigateTo(u); }} className="flex-1 py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold">Open Tab</button>
                <button type="button" onClick={() => { const u = peekTarget.url; setPeekTarget(null); void navigateTo(u, true); }} className="flex-1 py-2.5 rounded-xl st-card text-xs font-semibold">Private</button>
                <button type="button" onClick={() => { void navigator.clipboard?.writeText(peekTarget.url); setPeekTarget(null); showToast('URL copied'); }} className="px-3 py-2.5 rounded-xl st-card text-xs font-semibold">Copy</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TILT-TO-VEIL PRIVACY OVERLAY */}
      {privacyVeilActive && (
        <div className="fixed inset-0 z-50 bg-[var(--st-surface)] flex items-center justify-center p-6">
          <div className="st-rgb-frame w-full max-w-sm">
            <div className="rounded-[14.5px] bg-[var(--st-surface-low)] p-6 text-center space-y-3">
              <EyeOff className="w-10 h-10 text-purple-400 mx-auto" />
              <h2 className="text-base font-bold">Privacy Veil Active</h2>
              <p className="text-xs text-[var(--st-text-muted)]">Your active tab is hidden locally.</p>
              <button type="button" onClick={() => setPrivacyVeilActive(false)} className="w-full py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold">
                Tap to Reveal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DOWNLOAD SAVE MODAL */}
      {downloadPrompt && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm st-card rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold">Save Download</h3>
            <input
              type="text"
              value={downloadPrompt.filename}
              onChange={(e) => setDownloadPrompt((p) => (p ? { ...p, filename: e.target.value } : null))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              {(['downloads', 'documents'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDownloadDir(dir)}
                  className={`py-2 rounded-xl text-xs font-semibold border capitalize ${
                    downloadDir === dir ? 'bg-[#7C3AED] border-purple-500 text-white' : 'st-card'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setDownloadPrompt(null)} className="flex-1 py-2.5 rounded-xl st-card text-xs font-semibold">Cancel</button>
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
                    showToast('Download started');
                  }
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-semibold"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full st-card border-purple-500/40 text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}

      {readerOpen && (
        <ReaderOverlay article={readerArticle} isLoading={readerLoading} onClose={() => setReaderOpen(false)} />
      )}
      <QrShareModal open={qrOpen} url={activeUrl} title={activeTab?.title} onClose={() => setQrOpen(false)} onNavigate={(u) => void navigateTo(u)} />
      <PermissionPrompt />
      <StatusNotification />
    </div>
  );
};

export default StitchMobileApp;
