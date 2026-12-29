import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Camera,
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
  Headphones,
  History,
  Layers,
  Lock,
  Mic,
  Minimize2,
  Minus,
  Monitor,
  Moon,
  MoreHorizontal,
  Pause,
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
  SkipBack,
  SkipForward,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  Square,
  Stamp,
  Star,
  Trash2,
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
import { getHostnameSafe, getOriginSafe, isInternalUrl } from '../shared/url';
import { buildElementPickerScript, buildReaderExtractScript } from '../shared/pageScripts';
import { SiteFavicon } from '../renderer/components/SiteFavicon';
import { PermissionPrompt } from '../renderer/components/PermissionPrompt';
import { StatusNotification } from '../renderer/components/StatusNotification';
import { PageLoadingFallback } from '../renderer/components/PageLoadingFallback';
import { QrShareModal } from '../renderer/components/QrShareModal';
import { ReaderOverlay } from '../renderer/components/ReaderOverlay';
import type { DocsToolId } from '../renderer/pages/DocsPage';
import { MobileTabGrid } from './components/MobileTabGrid';
import { isPrivaNativeAvailable, PrivaNativeBrowser } from './privaNativeBrowser';
import { FireSweepOverlay, StitchHeader, StitchSwitch } from './stitch/StitchControls';
import {
  StitchBookmarksView,
  StitchDownloadsView,
  StitchHistoryView,
  StitchPrivacyView,
} from './stitch/StitchLibraryView';
import { ALL_BG_PRESETS, StitchSettingsView } from './stitch/StitchSettingsView';
import privaLogoImg from './assets/priva-logo.png';
import { decryptVaultData, encryptVaultData } from './vaultCrypto';
import {
  DjAndRadioSheet,
  type EqPreset,
  FloatingTabBubble,
  PocketGuardOverlay,
  type RadioTrack,
  StealthCurtainOverlay,
} from './stitch/StitchPowerOverlays';

const DocsPage = lazy(() =>
  import('../renderer/pages/DocsPage').then((m) => ({ default: m.DocsPage }))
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
  | 'offline'
  | 'library';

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
  const [bgPresetId, setBgPresetId] = useState<string>(() => {
    try {
      return localStorage.getItem('priva.mobile.bgPreset.v1') || 'solid-amoled';
    } catch {
      return 'solid-amoled';
    }
  });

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
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'bookmarks' | 'history' | 'downloads' | 'pdfs'>('all');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryDownloads, setLibraryDownloads] = useState<Array<{ id: string; filename: string; state: string; totalBytes: number }>>([]);
  const [findMatch, setFindMatch] = useState({ active: 0, total: 0 });
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerArticle, setReaderArticle] = useState<ReaderArticle | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [fireSweep, setFireSweep] = useState(false);
  const [browserControlsVisible, setBrowserControlsVisible] = useState(true);
  const fadeTimerRef = useRef<number | null>(null);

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
  const [offlineQuery, setOfflineQuery] = useState('');

  // Power Media, Split-Screen, Bubble, Curtain & Pocket Guard state
  const [curtainOpen, setCurtainOpen] = useState(false);
  const [pocketGuardOpen, setPocketGuardOpen] = useState(false);
  const [djSheetOpen, setDjSheetOpen] = useState(false);
  const [pureAudio, setPureAudio] = useState(false);
  const pureAudioBeforeLockRef = useRef(false);
  const [djSpeed, setDjSpeed] = useState(1);
  const [djEq, setDjEq] = useState<EqPreset>('off');
  const [djGain, setDjGain] = useState(1);
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const sleepTimerRef = useRef<number | null>(null);
  const [splitTabId, setSplitTabId] = useState<string | null>(null);
  const [bubbleTabId, setBubbleTabId] = useState<string | null>(null);
  const [radioQueue, setRadioQueue] = useState<RadioTrack[]>(() => {
    try {
      const raw = localStorage.getItem('priva.radio.queue.v1');
      return raw ? (JSON.parse(raw) as RadioTrack[]) : [];
    } catch {
      return [];
    }
  });
  const [radioIndex, setRadioIndex] = useState(0);
  const [radioShuffle, setRadioShuffle] = useState(false);
  const [radioRepeatOne, setRadioRepeatOne] = useState(false);
  const lastVolTapRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });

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

  const bumpBrowserControls = useCallback(() => {
    setBrowserControlsVisible(true);
    if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    fadeTimerRef.current = window.setTimeout(() => {
      setBrowserControlsVisible(false);
    }, 3500);
  }, []);

  useEffect(() => {
    if (view === 'browser' && !omniboxOpen && !showFindBar && !readerOpen && !qrOpen) {
      bumpBrowserControls();
    } else if (fadeTimerRef.current) {
      window.clearTimeout(fadeTimerRef.current);
    }
    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, [view, omniboxOpen, showFindBar, readerOpen, qrOpen, activeTab?.id, bumpBrowserControls]);

  const activeBgPreset = useMemo(
    () => ALL_BG_PRESETS.find((p) => p.id === bgPresetId) ?? ALL_BG_PRESETS[0],
    [bgPresetId]
  );

  const handleChangeBgPreset = useCallback((id: string) => {
    setBgPresetId(id);
    try {
      localStorage.setItem('priva.mobile.bgPreset.v1', id);
    } catch {
      // ignore storage errors
    }
  }, []);

  const applyTheme = useCallback((theme: ThemeMode, priv: boolean) => {
    const root = document.documentElement;
    const hasMobileChoice = (() => {
      try {
        return localStorage.getItem('priva.mobile.themeChosen.v1') === '1';
      } catch {
        return false;
      }
    })();
    const mobileTheme: ThemeMode = hasMobileChoice ? theme : 'amoled';
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const effectiveDark =
      mobileTheme === 'amoled' || mobileTheme === 'dark' || (mobileTheme === 'system' && prefersDark);
    root.classList.toggle('dark', effectiveDark);
    root.classList.toggle('amoled', mobileTheme === 'amoled');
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
    void window.priva.shortcuts.get().then((list) => {
      const cleaned = list.filter((s) => !/youtube\.com/i.test(s.url));
      if (cleaned.length !== list.length) {
        void window.priva.shortcuts.save(cleaned).catch(() => {});
      }
      setShortcuts(cleaned.length > 0 ? cleaned : [
        { id: 'sc-google', title: 'Google', url: 'https://www.google.com' },
        { id: 'sc-ddg', title: 'DuckDuckGo', url: 'https://duckduckgo.com' },
        { id: 'sc-github', title: 'GitHub', url: 'https://github.com' },
        { id: 'sc-wiki', title: 'Wikipedia', url: 'https://www.wikipedia.org' },
      ]);
    }).catch(() => {});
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
    qrOpen ||
    djSheetOpen ||
    curtainOpen ||
    pocketGuardOpen;

  useEffect(() => {
    try {
      localStorage.setItem('priva.radio.queue.v1', JSON.stringify(radioQueue));
    } catch {
      // Ignore storage failures
    }
  }, [radioQueue]);

  useEffect(() => {
    void window.priva.view.setSplit?.(view === 'browser' && !hasOverlay ? splitTabId : null);
  }, [splitTabId, view, hasOverlay]);

  const handleRadioNext = useCallback(() => {
    if (radioQueue.length > 0) {
      const nextIdx = radioRepeatOne
        ? radioIndex
        : radioShuffle
        ? Math.floor(Math.random() * radioQueue.length)
        : (radioIndex + 1) % radioQueue.length;
      setRadioIndex(nextIdx);
      const track = radioQueue[nextIdx];
      if (track && activeTab) {
        void window.priva.tabs.navigate(activeTab.id, track.url);
        showToast(`Next: ${track.title}`);
        return;
      }
    }
    if (activeTab) {
      void window.priva.tabs.execMedia?.(activeTab.id, { action: 'next-track' });
      showToast('Next track');
    }
  }, [radioQueue, radioIndex, radioRepeatOne, radioShuffle, activeTab, showToast]);

  const handleRadioPrev = useCallback(() => {
    if (radioQueue.length > 0) {
      const prevIdx = (radioIndex - 1 + radioQueue.length) % radioQueue.length;
      setRadioIndex(prevIdx);
      const track = radioQueue[prevIdx];
      if (track && activeTab) {
        void window.priva.tabs.navigate(activeTab.id, track.url);
        showToast(`Previous: ${track.title}`);
        return;
      }
    }
    if (activeTab) {
      void window.priva.tabs.execMedia?.(activeTab.id, { action: 'prev-track' });
      showToast('Previous track');
    }
  }, [radioQueue, radioIndex, activeTab, showToast]);

  useEffect(() => {
    if (settings.general.volumeDoubleClickSkip === false) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'AudioVolumeUp' && e.key !== 'AudioVolumeDown') return;
      const now = Date.now();
      if (lastVolTapRef.current.key === e.key && now - lastVolTapRef.current.ts <= 380) {
        e.preventDefault();
        lastVolTapRef.current = { key: '', ts: 0 };
        if (e.key === 'AudioVolumeUp') handleRadioNext();
        else handleRadioPrev();
      } else {
        lastVolTapRef.current = { key: e.key, ts: now };
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settings.general.volumeDoubleClickSkip, handleRadioNext, handleRadioPrev]);

  const enterLockMode = useCallback(
    (kind: 'curtain' | 'pocket') => {
      pureAudioBeforeLockRef.current = pureAudio;
      if (activeTab) {
        if (!activeTab.backgroundPlay) {
          void window.priva.tabs.setBackgroundPlay?.(activeTab.id, true);
        }
        setPureAudio(true);
        void window.priva.tabs.execMedia?.(activeTab.id, { action: 'toggle-pure-audio', value: 'lock' });
      }
      if (kind === 'curtain') setCurtainOpen(true);
      else setPocketGuardOpen(true);
    },
    [activeTab, pureAudio]
  );

  const exitLockMode = useCallback(() => {
    setCurtainOpen(false);
    setPocketGuardOpen(false);
    const restore = pureAudioBeforeLockRef.current;
    setPureAudio(restore);
    if (activeTab) {
      void window.priva.tabs.execMedia?.(activeTab.id, { action: 'toggle-pure-audio', value: restore });
    }
  }, [activeTab]);

  useEffect(() => {
    if (!isNative) return;
    let sub: { remove: () => Promise<void> } | undefined;
    void PrivaNativeBrowser.addListener('audioInterrupted', (data) => {
      if (activeTab) {
        void window.priva.tabs.execMedia?.(activeTab.id, { action: 'pause' });
      }
      document.querySelectorAll('video,audio').forEach((m) => {
        if (m instanceof HTMLMediaElement && !m.paused) m.pause();
      });
      showToast(
        data?.reason === 'headphone-disconnected'
          ? 'Paused (headphones disconnected)'
          : 'Playback stopped (incoming call / audio focus)'
      );
    }).then((h) => {
      sub = h;
    });
    return () => {
      void sub?.remove();
    };
  }, [isNative, activeTab, showToast]);

  useEffect(() => {
    if (sleepTimerRef.current) {
      window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    if (sleepMinutes > 0) {
      sleepTimerRef.current = window.setTimeout(() => {
        if (activeTab) void window.priva.tabs.execMedia?.(activeTab.id, { action: 'pause' });
        setSleepMinutes(0);
        showToast('Sleep timer paused playback');
      }, sleepMinutes * 60_000);
    }
    return () => {
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
    };
  }, [sleepMinutes, activeTab, showToast]);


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
    setFireSweep(true);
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
    window.setTimeout(() => setFireSweep(false), 1100);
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

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        setVaultUnlocked(false);
        setRevealedIds(new Set());
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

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
      const items = await decryptVaultData<VaultCred>(raw);
      setVaultCreds(items);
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

  const isMobilePreviewWindow = useMemo(() => {
    try {
      return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mobilePreview') === '1';
    } catch {
      return false;
    }
  }, []);

  return (
    <div
      className="flex flex-col h-full w-full overflow-hidden select-none"
      style={{ backgroundColor: 'var(--st-surface)', color: 'var(--st-text)' }}
    >
      {isMobilePreviewWindow && (
        <div
          className="shrink-0 h-8 px-2.5 flex items-center justify-between border-b border-[var(--st-border)] bg-[#0A0A0D]"
          style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        >
          <div className="flex items-center gap-2 min-w-0">
            <img src={privaLogoImg} alt="PRIVA" className="h-3.5 w-auto object-contain shrink-0" />
            <span className="text-[11px] font-medium text-[var(--st-text)] truncate">
              PRIVA Mobile Browser
            </span>
          </div>
          <div
            className="flex items-center gap-0.5 shrink-0"
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          >
            <button
              type="button"
              onClick={() => window.location.reload()}
              title="Refresh latest UI build"
              aria-label="Refresh latest UI build"
              className="h-6 px-2 rounded flex items-center gap-1 text-[11px] text-[#B59EFF] hover:bg-white/10 transition-colors"
            >
              <RotateCw className="w-3 h-3" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void window.priva.window.minimize()}
              aria-label="Minimize"
              className="w-7 h-6 rounded flex items-center justify-center text-[var(--st-text-muted)] hover:bg-white/10 transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void window.priva.window.maximize()}
              aria-label="Maximize"
              className="w-7 h-6 rounded flex items-center justify-center text-[var(--st-text-muted)] hover:bg-white/10 transition-colors"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => void window.priva.window.close()}
              aria-label="Close"
              className="w-7 h-6 rounded flex items-center justify-center text-[var(--st-text-muted)] hover:bg-red-500/80 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {/* 1. HOME / NEW TAB & PRIVATE START VIEW */}
      {view === 'home' && (
        <div
          className={`flex-1 min-h-0 flex flex-col st-fade-in bg-cover bg-center relative ${!isPrivate && activeBgPreset.type === 'gradient' ? 'st-gradient-drift' : ''}`}
          style={
            isPrivate
              ? { backgroundColor: 'var(--st-private-surface)' }
              : activeBgPreset.type === 'wallpaper'
              ? { backgroundImage: `url(${activeBgPreset.value})` }
              : activeBgPreset.id !== 'solid-amoled'
              ? { background: activeBgPreset.value }
              : { backgroundColor: 'var(--st-surface)' }
          }
        >
          {!isPrivate && activeBgPreset.type === 'wallpaper' && (
            <div className="absolute inset-0 bg-black/55 pointer-events-none" />
          )}

          {isPrivate ? (
            <>
              {/* Stitch 04 Private Browsing Header */}
              <header className="relative z-10 shrink-0 flex items-center justify-center px-4 pt-3 pb-1">
                <div
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--st-private-container)',
                    borderColor: 'var(--st-private-border)',
                    color: 'var(--st-on-primary-container)',
                  }}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Private Mode</span>
                </div>
              </header>

              <main className="relative z-10 flex-1 min-h-0 overflow-y-auto mobile-scroll px-5 py-6 flex flex-col items-center justify-center space-y-5">
                <div
                  className="w-16 h-16 rounded-2xl border flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--st-private-container)',
                    borderColor: 'var(--st-private-border)',
                  }}
                >
                  <EyeOff className="w-7 h-7" style={{ color: 'var(--st-primary)' }} />
                </div>

                <div className="text-center space-y-2 max-w-xs">
                  <h1 className="text-2xl font-semibold tracking-tight">Private Browsing</h1>
                  <p className="text-xs leading-relaxed text-[var(--st-text-muted)]">
                    This session is isolated from your normal tabs. History, cookies, and site data are cleared when you close all private tabs.
                  </p>
                </div>

                <div
                  className="w-full max-w-sm rounded-2xl border divide-y overflow-hidden"
                  style={{
                    backgroundColor: 'var(--st-private-container)',
                    borderColor: 'var(--st-private-border)',
                  }}
                >
                  <div className="flex items-start gap-3 p-4">
                    <Trash2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--st-success)' }} />
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold">Not saved on this device</div>
                      <div className="text-[11px] text-[var(--st-text-muted)]">
                        Visited pages, search queries, cookies, and cached files are removed on exit.
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 p-4" style={{ borderColor: 'var(--st-private-border)' }}>
                    <Globe className="w-4 h-4 mt-0.5 shrink-0 text-[var(--st-text-muted)]" />
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold">Still visible on the network</div>
                      <div className="text-[11px] text-[var(--st-text-muted)]">
                        Websites you visit, your ISP, and network administrators can still see your connection.
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void window.priva.tabs.create({
                      url: 'priva://newtab',
                      isPrivate: false,
                      active: true,
                    })
                  }
                  className="px-4 py-2.5 rounded-xl st-card text-xs font-semibold flex items-center gap-2 mobile-touch"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Exit private browsing</span>
                </button>
              </main>
            </>
          ) : (
            <>
              {/* Stitch 01 Clean Floating Header */}
              <header className="relative z-10 shrink-0 flex items-center justify-between px-4 pt-3 pb-2 max-w-2xl mx-auto w-full">
                <div className="flex flex-col items-start gap-0.5">
                  <img src={privaLogoImg} alt="PRIVA" className="h-7 w-auto object-contain select-none" />
                  <p className="text-[11px] text-[var(--st-text-muted)]">Private by default</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void window.priva.privacy.getStats().then(setStats).catch(() => {});
                      void window.priva.history.list(6).then(setRecentHistory).catch(() => {});
                      showToast('Refreshed');
                    }}
                    aria-label="Refresh"
                    className="w-11 h-11 rounded-xl st-card flex items-center justify-center text-[var(--st-text-muted)] hover:text-[var(--st-primary)] mobile-touch"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void window.priva.tabs.create({
                        url: 'priva://newtab',
                        isPrivate: true,
                        active: true,
                      })
                    }
                    aria-label="New Private Tab"
                    className="w-11 h-11 rounded-xl st-card flex items-center justify-center text-[var(--st-text-muted)] hover:text-[var(--st-text)] mobile-touch"
                  >
                    <EyeOff className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('settings')}
                    aria-label="Settings"
                    className="w-11 h-11 rounded-xl st-card flex items-center justify-center text-[var(--st-text-muted)] hover:text-[var(--st-text)] mobile-touch"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>
              </header>

              <main className="relative z-10 flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 py-3 space-y-5 max-w-2xl mx-auto w-full">
                {/* Shields Live Summary Card */}
                <button
                  type="button"
                  onClick={() => setView('privacy')}
                  className="w-full rounded-2xl bg-gradient-to-br from-[#1A1A24] via-[#111115] to-[#0A0A0D] border border-[#24242B] shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_8px_24px_rgba(0,0,0,0.6)] p-4 flex items-center justify-between gap-3 text-left mobile-touch"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 st-shield-pulse"
                      style={{
                        backgroundColor: 'var(--st-primary-container)',
                        borderColor: 'var(--st-private-border)',
                      }}
                    >
                      <ShieldCheck className="w-5 h-5" style={{ color: 'var(--st-primary)' }} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--st-success)' }} />
                        <span className="text-sm font-semibold">Shields Active</span>
                      </div>
                      <p className="text-xs text-[var(--st-text-muted)] truncate">
                        EasyList &amp; EasyPrivacy enabled
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-bold tabular-nums">{totalBlocked.toLocaleString()}</div>
                    <div className="text-[11px] text-[var(--st-text-muted)]">Blocked</div>
                  </div>
                </button>

                {/* Dedicated Persistent YouTube Block (Separate from Shortcuts, Preserved Across Panic Wipe) */}
                <button
                  type="button"
                  onClick={() => {
                    const existingYt = tabs.find((t) => /youtube\.com/i.test(t.url) && !t.isPrivate);
                    if (existingYt) {
                      void window.priva.tabs.switch(existingYt.id).then(() => setView('browser'));
                    } else {
                      void navigateTo('https://m.youtube.com');
                    }
                  }}
                  className="w-full rounded-2xl st-card p-3.5 flex items-center justify-between gap-3 text-left mobile-touch hover:border-[var(--st-primary)] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#1A1A24] border border-[var(--st-border)] flex items-center justify-center shrink-0">
                      <SiteFavicon url="https://www.youtube.com" title="YouTube" size={22} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">YouTube</div>
                      <p className="text-[11px] text-[var(--st-text-muted)] truncate">
                        Native Mode · Ad-free &amp; persistent session
                      </p>
                    </div>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0"
                    style={{
                      backgroundColor: 'var(--st-primary-container)',
                      color: 'var(--st-on-primary-container)',
                    }}
                  >
                    {tabs.some((t) => /youtube\.com/i.test(t.url) && !t.isPrivate) ? 'Resume' : 'Open'}
                  </span>
                </button>

                {/* Shortcuts Grid */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-[var(--st-text-muted)]">Shortcuts</h2>
                    <button
                      type="button"
                      onClick={() => setShowAddShortcut((p) => !p)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium"
                      style={{ color: 'var(--st-primary)' }}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>{showAddShortcut ? 'Cancel' : 'Customize'}</span>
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
                      <button
                        type="submit"
                        className="w-full py-2 rounded-xl text-xs font-semibold text-[#0A0A0D]"
                        style={{ backgroundColor: 'var(--st-primary)' }}
                      >
                        Save Shortcut
                      </button>
                    </form>
                  )}

                  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2.5 sm:gap-3">
                    {shortcuts.map((sc, idx) => (
                      <div key={sc.id} className={`relative st-cascade-${(idx % 4) + 1}`}>
                        <button
                          type="button"
                          onClick={() => void navigateTo(sc.url)}
                          className="w-full flex flex-col items-center gap-2 mobile-touch"
                        >
                          <div className="w-14 h-14 rounded-xl bg-[var(--st-surface-low)] border border-[var(--st-border)] flex items-center justify-center transition-all group-hover:border-[var(--st-primary)] active:scale-95">
                            <span className="st-favicon-pill">
                              <SiteFavicon
                                url={sc.url}
                                title={sc.title}
                                size={24}
                                fallbackClassName="w-6 h-6 rounded-lg bg-[#1E1438] text-[#B59EFF] text-xs font-bold flex items-center justify-center shrink-0"
                              />
                            </span>
                          </div>
                          <span className="text-[11px] text-[var(--st-text-muted)] truncate max-w-full">
                            {sc.title}
                          </span>
                        </button>
                        {showAddShortcut && (
                          <button
                            type="button"
                            aria-label={`Remove ${sc.title}`}
                            onClick={async () => {
                              const next = shortcuts.filter((x) => x.id !== sc.id);
                              setShortcuts(await window.priva.shortcuts.save(next));
                            }}
                            className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#2B0B0E] border border-red-500/40 text-[#FCA5A5] flex items-center justify-center"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                {/* Real Recent History */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-[var(--st-text-muted)]">Recent</h2>
                    <button
                      type="button"
                      onClick={() => setView('history')}
                      className="text-xs text-[var(--st-text-muted)]"
                    >
                      History
                    </button>
                  </div>
                  {recentHistory.length === 0 ? (
                    <div className="st-card rounded-2xl p-4 text-center text-xs text-[var(--st-text-muted)]">
                      {isPrivate
                        ? 'Private session active — recent visits are not recorded.'
                        : 'No recent visits yet. Search or tap a shortcut to start browsing.'}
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
                          <div className="st-favicon-pill w-8 h-8">
                            <SiteFavicon
                              url={item.url}
                              favicon={item.favicon}
                              title={item.title}
                              size={16}
                              fallbackClassName="w-4 h-4 rounded-sm bg-[#1E1438] text-[#B59EFF] text-[10px] font-bold flex items-center justify-center shrink-0"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate">{item.title || item.url}</p>
                            <p className="text-[11px] st-mono text-[var(--st-text-muted)] truncate">
                              {getHostnameSafe(item.url) || item.url}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </main>
            </>
          )}

          {/* Bottom Omnibox + Transparent Navigation */}
          <footer
            className="relative z-10 shrink-0 px-3 pt-2 pb-2 space-y-2 mobile-safe-bottom max-w-2xl mx-auto w-full"
            style={{ backgroundColor: 'transparent' }}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void navigateTo(query);
              }}
              className="relative flex items-center gap-2 h-12 px-3 rounded-full bg-white/[0.06] backdrop-blur-xl border border-white/12 st-search-glow"
            >
              {isPrivate ? (
                <EyeOff className="w-4 h-4 shrink-0" style={{ color: 'var(--st-secondary)' }} />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowEngineMenu((p) => !p)}
                  className="flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--st-surface-card)] border border-[var(--st-border)] text-[11px] font-semibold shrink-0"
                >
                  <SiteFavicon url={engine.searchUrl.replace('{query}', '')} title={engine.name} size={15} />
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>
              )}

              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  void fetchSuggestions(e.target.value);
                }}
                placeholder={isPrivate ? `Search privately with ${engine.name}...` : 'Search or enter address'}
                className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
                enterKeyHint="go"
              />

              {!isPrivate && (
                <button
                  type="button"
                  onClick={() => void handleVoiceSearch()}
                  aria-label="Voice search"
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 st-voice-pulse"
                  style={{
                    backgroundColor: 'var(--st-primary-container)',
                    color: 'var(--st-primary)',
                  }}
                >
                  <Mic className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Search"
                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                style={{ color: 'var(--st-primary)' }}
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
                      <SiteFavicon url={SEARCH_ENGINES[id].searchUrl.replace('{query}', '')} title={SEARCH_ENGINES[id].name} size={16} />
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
                    <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--st-primary)' }} />
                    <span className="truncate flex-1">{s.title || s.url}</span>
                  </button>
                ))}
              </div>
            )}

            <nav className="flex items-center justify-between px-1">
              <button type="button" onClick={() => setView('bookmarks')} aria-label="Bookmarks" className="w-11 h-11 rounded-full bg-transparent hover:bg-white/10 flex items-center justify-center text-[var(--st-text-muted)] transition-colors mobile-touch">
                <Bookmark className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setView('history')} aria-label="History" className="w-11 h-11 rounded-full bg-transparent hover:bg-white/10 flex items-center justify-center text-[var(--st-text-muted)] transition-colors mobile-touch">
                <History className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setView('downloads')} aria-label="Downloads" className="w-11 h-11 rounded-full bg-transparent hover:bg-white/10 flex items-center justify-center text-[var(--st-text-muted)] transition-colors mobile-touch">
                <Download className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => setView('tabs')} aria-label="Tabs" className="w-11 h-11 rounded-full bg-transparent hover:bg-white/10 flex items-center justify-center transition-colors mobile-touch">
                <span className="st-tab-badge min-w-[24px] h-6 px-1 rounded-md border-2 border-current text-[11px] font-bold flex items-center justify-center">
                  {tabs.length}
                </span>
              </button>
              <button type="button" onClick={() => setView('tools')} aria-label="Tools" className="w-11 h-11 rounded-full bg-transparent hover:bg-white/10 flex items-center justify-center text-[var(--st-text-muted)] transition-colors mobile-touch">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </nav>
            <div className="flex justify-center pt-0.5">
              <div className="w-24 h-1 rounded-full bg-white/15" />
            </div>
          </footer>
        </div>
      )}

      {/* 2. FULL-SCREEN ACTIVE BROWSING VIEW (Auto-Fading Translucent Bottom Pill) */}
      {view === 'browser' && (
        <div
          className="flex-1 min-h-0 flex flex-col relative"
          style={{ backgroundColor: 'var(--st-surface)' }}
          onPointerDown={() => bumpBrowserControls()}
        >
          {/* Ultra-thin RGB Loading Bar only */}
          {activeTab?.isLoading && (
            <div className="shrink-0 h-[2px] w-full bg-transparent overflow-hidden">
              <div
                className="h-full st-rgb-bar transition-all duration-150"
                style={{ width: `${Math.max(10, Math.round((activeTab.progress ?? 0.2) * 100))}%` }}
              />
            </div>
          )}

          {showFindBar && (
            <div className="shrink-0 flex items-center gap-2 px-3 py-1.5 border-b border-white/10 bg-black/75 backdrop-blur-xl">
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

          {/* Native WebView Full-Screen Viewport */}
          <div ref={webViewportRef} className="flex-1 min-h-0 relative bg-[var(--st-surface)]">
            {splitTabId && (() => {
              const splitTab = tabs.find((t) => t.id === splitTabId);
              return (
                <div
                  className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-20 h-9 px-3 flex items-center justify-between border-y"
                  style={{ backgroundColor: 'var(--st-surface-card)', borderColor: 'var(--st-primary)' }}
                >
                  <span className="text-[11px] font-semibold truncate">
                    Split: {splitTab?.title || getHostnameSafe(splitTab?.url || '') || 'Second Tab'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (splitTabId) {
                          const prevActive = activeTab?.id ?? null;
                          void window.priva.tabs.switch(splitTabId);
                          setSplitTabId(prevActive);
                        }
                      }}
                      className="text-[11px] font-semibold text-[#8B5CF6]"
                    >
                      Swap
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitTabId(null)}
                      className="text-[11px] font-semibold text-red-400"
                    >
                      Close Split
                    </button>
                  </div>
                </div>
              );
            })()}
            {activeTab?.error ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-4 max-w-sm mx-auto">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center border"
                  style={{ backgroundColor: 'var(--st-error-container)', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                >
                  <Shield className="w-6 h-6 text-red-400" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Page Could Not Load</p>
                  <p className="text-xs text-[var(--st-text-muted)] break-words">{activeTab.error}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => activeTab && void window.priva.tabs.reload(activeTab.id)}
                    className="h-11 px-5 rounded-xl bg-[#8B5CF6] text-[#0A0A0D] text-xs font-semibold mobile-touch"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('offline')}
                    className="h-11 px-4 rounded-xl st-card text-xs font-semibold mobile-touch"
                  >
                    Open Offline Archive
                  </button>
                </div>
              </div>
            ) : !hasRealWebView ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 text-xs text-[var(--st-text-muted)]">
                <Globe className="w-8 h-8 text-[#8B5CF6]" />
                <p className="font-semibold text-[var(--st-text)]">{activeUrl}</p>
                <p>Live WebView renders natively on Android or PC Mobile Preview.</p>
              </div>
            ) : null}
          </div>

          {/* Auto-Fading / Collapsible Translucent Bottom Bar (Stitch v2) */}
          {browserControlsVisible ? (
            <footer
              className="shrink-0 px-2.5 pt-1 pb-2 mobile-safe-bottom bg-transparent transition-opacity duration-300 max-w-2xl mx-auto w-full"
              onMouseMove={() => bumpBrowserControls()}
              onTouchStart={() => bumpBrowserControls()}
            >
              <div className="flex justify-center pb-1.5">
                <button
                  type="button"
                  onClick={() => setBrowserControlsVisible(false)}
                  aria-label="Collapse browser bar for distraction-free reading"
                  className="w-10 h-1.5 rounded-full bg-white/25 hover:bg-[#8B5CF6] transition-colors"
                />
              </div>

              <div className="rounded-2xl st-dock-glass overflow-hidden p-2 space-y-1.5">
                <div className="h-11 px-1.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setView('privacy')}
                    aria-label="Shields"
                    className="relative w-10 h-10 rounded-lg bg-transparent hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors st-shield-pulse mobile-touch"
                  >
                    <Shield className="w-4 h-4 text-[#8B5CF6]" />
                    {siteBlockedCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#8B5CF6] text-[#0A0A0D] text-[9px] font-bold flex items-center justify-center tabular-nums">
                        {siteBlockedCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onTouchStart={(e) => {
                      const x = e.touches[0]?.clientX ?? 0;
                      (e.currentTarget as HTMLButtonElement).dataset.swipeX = String(x);
                    }}
                    onTouchEnd={(e) => {
                      const startX = Number((e.currentTarget as HTMLButtonElement).dataset.swipeX || '0');
                      const endX = e.changedTouches[0]?.clientX ?? startX;
                      const dx = endX - startX;
                      if (Math.abs(dx) > 48 && tabs.length > 1 && activeTab) {
                        const idx = tabs.findIndex((t) => t.id === activeTab.id);
                        if (idx >= 0) {
                          const nextIdx = dx < 0 ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
                          const target = tabs[nextIdx];
                          if (target) {
                            navigator.vibrate?.(10);
                            void window.priva.tabs.switch(target.id);
                            showToast(dx < 0 ? 'Next tab' : 'Previous tab');
                          }
                        }
                      }
                    }}
                    onClick={() => {
                      setQuery(activeUrl);
                      setOmniboxOpen(true);
                    }}
                    className="flex-1 min-w-0 h-9 px-2 rounded-lg bg-transparent flex items-center gap-1.5 text-left"
                  >
                    {activeTab && !isInternalUrl(activeUrl) && (
                      <span className="st-favicon-pill">
                        <SiteFavicon
                          url={activeUrl}
                          favicon={activeTab.favicon}
                          title={activeTab.title}
                          size={13}
                          fallbackClassName="w-3.5 h-3.5 rounded-sm bg-[#1E1438] text-[#B59EFF] text-[8px] font-bold flex items-center justify-center shrink-0"
                        />
                      </span>
                    )}
                    <Lock className={`w-3 h-3 shrink-0 ${activeTab?.securityState === 'insecure' ? 'text-red-400' : 'text-emerald-400'}`} />
                    <span className="text-xs st-mono font-medium truncate flex-1 text-white/90">
                      {currentHost || activeUrl}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      bumpBrowserControls();
                      void handleToggleBookmark();
                    }}
                    aria-label="Bookmark"
                    className="w-8 h-8 rounded-lg bg-transparent hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Star className={`w-3.5 h-3.5 ${existingBookmark ? 'text-[#8B5CF6] fill-[#8B5CF6]' : 'text-white/75'}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      bumpBrowserControls();
                      if (activeTab) {
                        void (activeTab.isLoading ? window.priva.tabs.stop(activeTab.id) : window.priva.tabs.reload(activeTab.id));
                      }
                    }}
                    aria-label="Reload"
                    className="w-8 h-8 rounded-lg bg-transparent hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${activeTab?.isLoading ? 'animate-spin text-[#8B5CF6]' : 'text-white/80'}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePanicWipe()}
                    aria-label="Panic Wipe"
                    className="w-8 h-8 rounded-lg bg-transparent hover:bg-red-500/20 text-orange-400 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Flame className="w-3.5 h-3.5 st-fire-icon" />
                  </button>
                </div>

                {(/(^|\.)youtube\.com$/i.test(currentHost) || activeTab?.isAudible || pureAudio || radioQueue.length > 0) && (
                  <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-xl bg-white/[0.04] border border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        bumpBrowserControls();
                        handleRadioPrev();
                      }}
                      aria-label="Previous video or track"
                      className="w-9 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/80"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        bumpBrowserControls();
                        if (activeTab) void window.priva.tabs.execMedia?.(activeTab.id, { action: 'toggle-play' });
                      }}
                      aria-label={activeTab?.isAudible ? 'Pause media' : 'Play media'}
                      className="w-9 h-8 rounded-lg bg-[#8B5CF6]/25 border border-[#8B5CF6]/40 flex items-center justify-center text-[#DDD6FE]"
                    >
                      {activeTab?.isAudible ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        bumpBrowserControls();
                        handleRadioNext();
                      }}
                      aria-label="Next video or track"
                      className="w-9 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/80"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        bumpBrowserControls();
                        const next = !pureAudio;
                        setPureAudio(next);
                        if (activeTab) {
                          if (next && !activeTab.backgroundPlay) {
                            void window.priva.tabs.setBackgroundPlay?.(activeTab.id, true);
                          }
                          void window.priva.tabs.execMedia?.(activeTab.id, { action: 'toggle-pure-audio', value: next });
                        }
                        showToast(next ? 'Pure Audio On' : 'Pure Audio Off');
                      }}
                      aria-label="Toggle Pure Audio"
                      className="w-9 h-8 rounded-lg flex items-center justify-center transition-colors"
                      style={
                        pureAudio
                          ? { backgroundColor: 'var(--st-primary)', color: '#0A0A0D' }
                          : { color: 'rgba(255,255,255,0.8)' }
                      }
                    >
                      <Headphones className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeTab && !activeTab.backgroundPlay) {
                          void window.priva.tabs.setBackgroundPlay?.(activeTab.id, true);
                        }
                        setDjSheetOpen(true);
                      }}
                      aria-label="Audio DJ and PRIVA Radio"
                      className="w-9 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-[#B59EFF]"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => enterLockMode('curtain')}
                      aria-label="Stealth Curtain OLED Blackout"
                      className="w-9 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/80"
                    >
                      <Moon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => enterLockMode('pocket')}
                      aria-label="Pocket Guard Touch Lock"
                      className="w-9 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/80"
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!activeTab) return;
                        if (!activeTab.backgroundPlay) {
                          void window.priva.tabs.setBackgroundPlay?.(activeTab.id, true);
                        }
                        setSplitTabId(null);
                        setBubbleTabId(activeTab.id);
                        setView('home');
                        showToast('Minimized to Floating Bubble');
                      }}
                      aria-label="Minimize to Floating Bubble"
                      className="w-9 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/80"
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <nav className="flex items-center justify-between px-2">
                  <button
                    type="button"
                    disabled={!activeTab?.canGoBack}
                    onClick={() => {
                      bumpBrowserControls();
                      if (activeTab) void window.priva.tabs.back(activeTab.id);
                    }}
                    aria-label="Back"
                    className="w-9 h-9 rounded-lg bg-transparent hover:bg-white/10 flex items-center justify-center disabled:opacity-25 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!activeTab?.canGoForward}
                    onClick={() => {
                      bumpBrowserControls();
                      if (activeTab) void window.priva.tabs.forward(activeTab.id);
                    }}
                    aria-label="Forward"
                    className="w-9 h-9 rounded-lg bg-transparent hover:bg-white/10 flex items-center justify-center disabled:opacity-25 transition-colors"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void window.priva.tabs.create({ url: 'priva://newtab', active: true });
                      setView('home');
                    }}
                    aria-label="New Tab"
                    className="w-9 h-9 rounded-lg bg-transparent hover:bg-white/10 flex items-center justify-center transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('tabs')}
                    aria-label="Tabs"
                    className="w-9 h-9 rounded-lg bg-transparent hover:bg-white/10 flex items-center justify-center transition-colors"
                  >
                    <span className="st-tab-badge min-w-[20px] h-5 px-1 rounded border border-white/65 text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {tabs.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('tools')}
                    aria-label="Tools"
                    className="w-9 h-9 rounded-lg bg-transparent hover:bg-white/10 flex items-center justify-center transition-colors"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                </nav>
              </div>
            </footer>
          ) : (
            <div className="shrink-0 py-1.5 flex justify-center bg-transparent mobile-safe-bottom">
              <button
                type="button"
                onClick={() => bumpBrowserControls()}
                onMouseEnter={() => bumpBrowserControls()}
                aria-label="Expand browser toolbar"
                className="min-h-8 px-3 rounded-full bg-[#111115]/85 backdrop-blur-md border border-white/12 text-[var(--st-text-muted)] hover:text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                <span className="text-[11px] st-mono truncate max-w-[140px]">{currentHost || 'priva'}</span>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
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
          <StitchHeader title="Tool Center" subtitle="Obsidian Glass Suite • Offline-first" onBack={() => setView(isExternal ? 'browser' : 'home')} onHome={() => setView('home')} />
          <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll p-4 space-y-5 max-w-3xl mx-auto w-full">
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--st-text-muted)]">Documents &amp; PDF Studio</h2>
              <div className="grid grid-cols-2 min-[340px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                {(
                  [
                    { id: 'scan', label: 'PDF Scanner', icon: <ScanLine className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'merge', label: 'Merge PDF', icon: <Layers className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'split', label: 'Split PDF', icon: <Scissors className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'compress', label: 'Compress', icon: <Minimize2 className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'img2pdf', label: 'Img to PDF', icon: <FileImage className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'sign', label: 'Sign PDF', icon: <PenTool className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'watermark', label: 'Watermark', icon: <Stamp className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'scrub', label: 'Scrub Meta', icon: <ShieldCheck className="w-4 h-4 text-[#8B5CF6]" /> },
                    { id: 'protect', label: 'Lock / Unlock', icon: <Lock className="w-4 h-4 text-[#8B5CF6]" /> },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setDocsTool(item.id); setView('docs'); }}
                    className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 text-left mobile-touch"
                  >
                    {item.icon}
                    <span className="text-xs font-medium">{item.label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    if (isNative) {
                      void PrivaNativeBrowser.buildDarkModePdf({ tabId: activeTab?.id, title: activeTab?.title });
                    } else if (activeTab && !isInternalUrl(activeTab.url)) {
                      void window.priva.tabs.saveAsPdf(activeTab.id).then((res) => {
                        if (res?.saved) showToast('Saved Dark PDF');
                      });
                    } else {
                      window.print();
                    }
                  }}
                  className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 text-left mobile-touch"
                >
                  <Printer className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Dark PDF</span>
                </button>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--st-text-muted)]">Browsing &amp; Media</h2>
              <div className="grid grid-cols-2 min-[340px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                <button type="button" onClick={() => void handleOpenReader()} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <FileText className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Reader</span>
                </button>
                <button type="button" onClick={() => { setShowFindBar(true); setView('browser'); }} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Search className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Find</span>
                </button>
                <button type="button" onClick={() => activeTab && void window.priva.tabs.setDesktopMode(activeTab.id, !activeTab.desktopMode)} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Monitor className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">{activeTab?.desktopMode ? 'Mobile Site' : 'Desktop'}</span>
                </button>
                <button type="button" onClick={() => { void handleToggleZap(); setView('browser'); }} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Wand2 className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">{zapActive ? 'Save Zap' : 'Element Zap'}</span>
                </button>
                <button type="button" onClick={() => void handleToggleTiltVeil()} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <EyeOff className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">{tiltVeilEnabled ? 'Tilt Veil On' : 'Tilt Veil'}</span>
                </button>
                <button type="button" onClick={() => setPrivacyVeilActive(true)} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Eye className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Privacy Veil</span>
                </button>
                <button type="button" onClick={() => setView('player')} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Play className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Video Player</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!activeTab) return;
                    const nextBg = !activeTab.backgroundPlay;
                    await window.priva.tabs.setBackgroundPlay?.(activeTab.id, nextBg);
                    showToast(nextBg ? 'Background Play On' : 'Background Play Off');
                  }}
                  className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch"
                  style={activeTab?.backgroundPlay ? { borderColor: 'var(--st-primary)' } : undefined}
                >
                  <Play className="w-4 h-4 text-[#22C55E]" />
                  <span className="text-xs font-medium">{activeTab?.backgroundPlay ? 'Bg Play: On' : 'Bg Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void window.priva.downloads.list().then((d) => setLibraryDownloads(d)).catch(() => {});
                    setView('library');
                  }}
                  className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch"
                >
                  <Archive className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Library Hub</span>
                </button>
                <button type="button" onClick={() => isNative && void PrivaNativeBrowser.enterPipMode()} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <PictureInPicture2 className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">PiP Mode</span>
                </button>
                <button type="button" onClick={() => setQrOpen(true)} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <QrCode className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">QR Tools</span>
                </button>
                <button type="button" onClick={() => isNative && void PrivaNativeBrowser.captureFullPageScreenshot({ tabId: activeTab?.id }).then((r) => showToast(r.saved ? 'Screenshot saved' : 'Open a page first'))} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Camera className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Screenshot</span>
                </button>
                <button type="button" onClick={() => isNative && isExternal && void PrivaNativeBrowser.addToHomeScreen({ title: activeTab?.title || currentHost, url: activeUrl })} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Smartphone className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Add to Home</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('browser');
                    setDjSheetOpen(true);
                  }}
                  className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch"
                >
                  <Wand2 className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">DJ &amp; Radio</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('browser');
                    setCurtainOpen(true);
                  }}
                  className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch"
                >
                  <EyeOff className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Stealth Curtain</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('browser');
                    setPocketGuardOpen(true);
                  }}
                  className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch"
                >
                  <Lock className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Pocket Guard</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (splitTabId) {
                      setSplitTabId(null);
                      showToast('Split Screen closed');
                      return;
                    }
                    setBubbleTabId(null);
                    const other = tabs.find((t) => t.id !== activeTab?.id && !isInternalUrl(t.url));
                    if (other) {
                      setSplitTabId(other.id);
                      setView('browser');
                      showToast(`Split Screen with ${other.title || 'Tab'}`);
                    } else {
                      const created = await window.priva.tabs.create({ url: 'https://duckduckgo.com', active: false });
                      setSplitTabId(created.id);
                      setView('browser');
                      showToast('Split Screen opened');
                    }
                  }}
                  className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch"
                  style={splitTabId ? { borderColor: 'var(--st-primary)' } : undefined}
                >
                  <Layers className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">{splitTabId ? 'Exit Split' : 'Split Screen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!activeTab) return;
                    setSplitTabId(null);
                    setBubbleTabId(activeTab.id);
                    setView('home');
                    showToast('Minimized to Floating Bubble');
                  }}
                  className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch"
                >
                  <Minimize2 className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Float Bubble</span>
                </button>
                <button type="button" onClick={() => isNative && void PrivaNativeBrowser.shareUrl({ url: activeUrl, title: activeTab?.title })} className="st-tile rounded-2xl p-3 flex flex-col items-start gap-2 mobile-touch">
                  <Share2 className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-medium">Share</span>
                </button>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--st-text-muted)]">Privacy, Vault &amp; Archive</h2>
              <div className="grid grid-cols-1 min-[340px]:grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button type="button" onClick={() => setView('privacy')} className="st-card rounded-2xl p-3.5 flex items-center gap-2.5 mobile-touch">
                  <Shield className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-semibold">Privacy Center</span>
                </button>
                <button type="button" onClick={() => void openVault()} className="st-card rounded-2xl p-3.5 flex items-center gap-2.5 mobile-touch">
                  <Fingerprint className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-semibold">Biometric Vault</span>
                </button>
                <button type="button" onClick={() => void openOfflineArchive()} className="st-card rounded-2xl p-3.5 flex items-center gap-2.5 mobile-touch">
                  <Archive className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-semibold">Offline Archive</span>
                </button>
                <button type="button" onClick={() => setView('settings')} className="st-card rounded-2xl p-3.5 flex items-center gap-2.5 mobile-touch">
                  <Settings className="w-4 h-4 text-[#8B5CF6]" />
                  <span className="text-xs font-semibold">Settings</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => void handlePanicWipe()}
                className="w-full rounded-2xl p-3.5 flex items-center justify-center gap-2 border mobile-touch st-panic-btn"
                style={{
                  backgroundColor: 'var(--st-error-container)',
                  borderColor: 'rgba(239, 68, 68, 0.45)',
                  color: 'var(--st-on-error-container)',
                }}
              >
                <Flame className="w-4 h-4 text-orange-400 st-fire-icon" />
                <span className="text-xs font-semibold">Panic Wipe</span>
              </button>
            </section>
          </main>
        </div>
      )}

      {view === 'library' && (
        <div className="flex-1 min-h-0 flex flex-col st-fade-in">
          <StitchHeader title="Library Hub" subtitle="Bookmarks, History, Downloads & PDFs" onBack={() => setView(isExternal ? 'browser' : 'home')} onHome={() => setView('home')} />
          <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-6 space-y-4 max-w-3xl mx-auto w-full">
            <div className="h-10 px-3.5 rounded-full st-card flex items-center gap-2">
              <Search className="w-4 h-4 text-[var(--st-text-muted)]" />
              <input
                type="search"
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                placeholder="Search library, downloads, PDFs..."
                className="flex-1 bg-transparent text-sm focus:outline-none text-[var(--st-text)]"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(['all', 'bookmarks', 'downloads', 'history', 'pdfs'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setLibraryFilter(cat)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium capitalize shrink-0 border"
                  style={
                    libraryFilter === cat
                      ? { backgroundColor: 'var(--st-primary-container)', borderColor: 'var(--st-primary)', color: 'var(--st-on-primary-container)' }
                      : { backgroundColor: 'var(--st-surface-low)', borderColor: 'var(--st-border)', color: 'var(--st-text-muted)' }
                  }
                >
                  {cat}
                </button>
              ))}
            </div>

            {(libraryFilter === 'all' || libraryFilter === 'bookmarks') && (
              <section className="space-y-2">
                <div className="text-xs font-semibold text-[var(--st-text-muted)]">Bookmarks ({bookmarks.length})</div>
                <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
                  {bookmarks
                    .filter((b) => !libraryQuery || `${b.title} ${b.url}`.toLowerCase().includes(libraryQuery.toLowerCase()))
                    .slice(0, 8)
                    .map((b) => (
                      <button key={b.id} type="button" onClick={() => void navigateTo(b.url)} className="w-full flex items-center gap-3 px-4 py-3 text-left mobile-touch">
                        <SiteFavicon url={b.url} favicon={b.favicon} title={b.title} size={18} />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{b.title}</div>
                          <div className="text-[11px] st-mono text-[var(--st-text-muted)] truncate">{getHostnameSafe(b.url) || b.url}</div>
                        </div>
                      </button>
                    ))}
                  {bookmarks.length === 0 && <div className="p-4 text-xs text-[var(--st-text-muted)] text-center">No bookmarks yet.</div>}
                </div>
              </section>
            )}

            {(libraryFilter === 'all' || libraryFilter === 'downloads' || libraryFilter === 'pdfs') && (
              <section className="space-y-2">
                <div className="text-xs font-semibold text-[var(--st-text-muted)]">
                  {libraryFilter === 'pdfs' ? 'Saved PDFs' : 'Downloads'}
                </div>
                <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
                  {libraryDownloads
                    .filter((d) => (libraryFilter === 'pdfs' ? /\.pdf$/i.test(d.filename) : true))
                    .filter((d) => !libraryQuery || d.filename.toLowerCase().includes(libraryQuery.toLowerCase()))
                    .slice(0, 8)
                    .map((d) => (
                      <button key={d.id} type="button" onClick={() => void window.priva.downloads.openFile(d.id)} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left mobile-touch">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{d.filename}</div>
                          <div className="text-[11px] st-mono text-[var(--st-text-muted)]">{d.state}</div>
                        </div>
                        <span className="text-[11px] text-[var(--st-primary)] shrink-0">Open</span>
                      </button>
                    ))}
                  {libraryDownloads.length === 0 && <div className="p-4 text-xs text-[var(--st-text-muted)] text-center">No files yet.</div>}
                </div>
              </section>
            )}

            {(libraryFilter === 'all' || libraryFilter === 'history') && (
              <section className="space-y-2">
                <div className="text-xs font-semibold text-[var(--st-text-muted)]">Recent History</div>
                <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
                  {recentHistory
                    .filter((h) => !libraryQuery || `${h.title} ${h.url}`.toLowerCase().includes(libraryQuery.toLowerCase()))
                    .slice(0, 8)
                    .map((h) => (
                      <button key={h.id} type="button" onClick={() => void navigateTo(h.url)} className="w-full flex items-center gap-3 px-4 py-3 text-left mobile-touch">
                        <SiteFavicon url={h.url} favicon={h.favicon} title={h.title} size={16} />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate">{h.title || h.url}</div>
                          <div className="text-[11px] st-mono text-[var(--st-text-muted)] truncate">{getHostnameSafe(h.url) || h.url}</div>
                        </div>
                      </button>
                    ))}
                  {recentHistory.length === 0 && <div className="p-4 text-xs text-[var(--st-text-muted)] text-center">No history yet.</div>}
                </div>
              </section>
            )}
          </main>
        </div>
      )}

      {/* 5. REAL STITCH SUBPAGES */}
      {view === 'docs' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <StitchHeader title="PDF & Docs Studio" subtitle="Offline edge scan, OCR, merge, split & AES lock" onBack={() => setView(isExternal ? 'browser' : 'home')} onHome={() => setView('home')} />
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><DocsPage initialTool={docsTool} activeUrl={activeUrl} /></Suspense></div>
        </div>
      )}
      {view === 'privacy' && stats && (
        <StitchPrivacyView
          stats={stats}
          settings={settings}
          currentHost={currentHost}
          siteBlockedCount={siteBlockedCount}
          onUpdateSettings={async (patch) => {
            const updated = await window.priva.settings.update(patch);
            setSettings(updated);
          }}
          onBack={() => setView(isExternal ? 'browser' : 'home')}
          onHome={() => setView('home')}
          onToast={showToast}
        />
      )}
      {view === 'bookmarks' && (
        <StitchBookmarksView
          bookmarks={bookmarks}
          onOpenUrl={(u) => void navigateTo(u)}
          onRefresh={async () => {
            setBookmarks(await window.priva.bookmarks.list());
          }}
          onBack={() => setView(isExternal ? 'browser' : 'home')}
          onHome={() => setView('home')}
          onToast={showToast}
        />
      )}
      {view === 'history' && (
        <StitchHistoryView
          history={recentHistory}
          onOpenUrl={(u) => void navigateTo(u)}
          onRefresh={async () => {
            setRecentHistory(await window.priva.history.list(30));
          }}
          onBack={() => setView(isExternal ? 'browser' : 'home')}
          onHome={() => setView('home')}
          onToast={showToast}
        />
      )}
      {view === 'downloads' && (
        <StitchDownloadsView
          onBack={() => setView(isExternal ? 'browser' : 'home')}
          onHome={() => setView('home')}
          onToast={showToast}
        />
      )}
      {view === 'player' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <StitchHeader title="PRIVA Media Player" onBack={() => setView(isExternal ? 'browser' : 'home')} onHome={() => setView('home')} />
          <div className="flex-1 min-h-0 overflow-hidden"><Suspense fallback={<PageLoadingFallback />}><VideoPlayerPage /></Suspense></div>
        </div>
      )}
      {view === 'settings' && (
        <StitchSettingsView
          settings={settings}
          bgPresetId={bgPresetId}
          onChangeBgPreset={handleChangeBgPreset}
          onUpdateSettings={async (patch) => {
            if (patch.appearance?.theme) {
              try {
                localStorage.setItem('priva.mobile.themeChosen.v1', '1');
              } catch {
                // ignore
              }
            }
            const updated = await window.priva.settings.update(patch);
            setSettings(updated);
          }}
          onPanicWipe={handlePanicWipe}
          onToast={showToast}
          onBack={() => setView(isExternal ? 'browser' : 'home')}
          onHome={() => setView('home')}
        />
      )}

      {/* 6. BIOMETRIC VAULT VIEW (Stitch 18) */}
      {view === 'vault' && (
        <div className="flex-1 min-h-0 flex flex-col st-fade-in">
          <StitchHeader
            title="Biometric Vault"
            subtitle="Zero-Knowledge Local Store"
            onBack={() => setView(isExternal ? 'browser' : 'home')}
            onHome={() => setView('home')}
            rightSlot={
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold border"
                style={{
                  backgroundColor: 'var(--st-primary-container)',
                  borderColor: 'var(--st-private-border)',
                  color: 'var(--st-on-primary-container)',
                }}
              >
                AES-256
              </span>
            }
          />
          <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-6 space-y-4">
            {/* Biometric Status Card */}
            <div className="st-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-full border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--st-primary-container)',
                    borderColor: 'var(--st-primary)',
                  }}
                >
                  <Fingerprint className="w-5 h-5 text-[#8B5CF6]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    {vaultUnlocked ? 'Biometric Vault Unlocked' : 'Biometric Lock Active'}
                  </div>
                  <div className="text-xs text-[var(--st-text-muted)] truncate">
                    Local-only credential storage
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void openVault()}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0"
                style={{
                  color: vaultUnlocked ? 'var(--st-success)' : 'var(--st-primary)',
                  borderColor: vaultUnlocked ? 'rgba(34, 197, 94, 0.35)' : 'var(--st-private-border)',
                  backgroundColor: vaultUnlocked ? 'rgba(34, 197, 94, 0.08)' : 'var(--st-primary-container)',
                }}
              >
                {vaultUnlocked ? 'Unlocked' : 'Unlock'}
              </button>
            </div>

            {/* Access Protection */}
            <section className="space-y-2">
              <div className="text-xs font-semibold text-[var(--st-text-muted)] px-0.5">Access Protection</div>
              <div className="st-card rounded-2xl divide-y divide-[var(--st-border)]">
                <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">Lock Private Tabs</div>
                    <div className="text-xs text-[var(--st-text-muted)]">Require fingerprint or face unlock</div>
                  </div>
                  <StitchSwitch
                    checked={Boolean(settings.privacy.biometricPrivateLock)}
                    onChange={async (v) => {
                      const updated = await window.priva.settings.update({
                        privacy: { ...settings.privacy, biometricPrivateLock: v },
                      });
                      setSettings(updated);
                    }}
                    label="Lock Private Tabs"
                  />
                </div>
              </div>
            </section>

            {vaultUnlocked && (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!vaultSite || !vaultPass) return;
                    const next = [{ id: `v-${Date.now()}`, site: vaultSite, username: vaultUser, password: vaultPass }, ...vaultCreds];
                    setVaultCreds(next);
                    localStorage.setItem('priva.vault.credentials.v1', await encryptVaultData(next));
                    setVaultSite(''); setVaultUser(''); setVaultPass('');
                    showToast('Encrypted & saved to local vault');
                  }}
                  className="st-card rounded-2xl p-3.5 space-y-2"
                >
                  <input type="text" value={vaultSite} onChange={(e) => setVaultSite(e.target.value)} placeholder="Website (e.g. github.com)" className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs" />
                  <input type="text" value={vaultUser} onChange={(e) => setVaultUser(e.target.value)} placeholder="Username / Email" className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs" />
                  <input type="password" value={vaultPass} onChange={(e) => setVaultPass(e.target.value)} placeholder="Password" className="w-full px-3 py-2 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs" />
                  <button type="submit" className="w-full py-2.5 rounded-xl bg-[#8B5CF6] text-[#0A0A0D] text-xs font-semibold">Save to Local Vault</button>
                </form>

                <section className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--st-text-muted)] px-0.5">Passwords &amp; Passkeys</div>
                  {vaultCreds.length === 0 ? (
                    <div className="st-card rounded-2xl p-4 text-center text-xs text-[var(--st-text-muted)]">
                      No saved credentials yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {vaultCreds.map((c) => {
                        const shown = revealedIds.has(c.id);
                        return (
                          <div key={c.id} className="st-card rounded-2xl p-3.5 flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate">{c.site} · {c.username || 'Account'}</p>
                              <p className="text-xs st-mono text-[var(--st-text-muted)] mt-0.5">{shown ? c.password : '••••••••••••'}</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={shown ? 'Hide password' : 'Reveal password'}
                                onClick={async () => {
                                  if (!shown && isNative) {
                                    const res = await PrivaNativeBrowser.authenticateBiometric().catch(() => ({ authenticated: false }));
                                    if (!res.authenticated) {
                                      showToast('Biometric verification required to reveal');
                                      return;
                                    }
                                  }
                                  setRevealedIds((p) => {
                                    const n = new Set(p);
                                    if (n.has(c.id)) n.delete(c.id);
                                    else n.add(c.id);
                                    return n;
                                  });
                                }}
                                className="w-11 h-11 rounded-xl st-card flex items-center justify-center mobile-touch"
                              >
                                {shown ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                              <button
                                type="button"
                                aria-label="Copy password"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(c.password);
                                  const clearSec = settings.privacy.clipboardAutoClearSec ?? 30;
                                  showToast(`Password copied · auto-clears in ${clearSec}s`);
                                  window.setTimeout(() => {
                                    void navigator.clipboard?.writeText('').catch(() => {});
                                  }, clearSec * 1000);
                                }}
                                className="w-11 h-11 rounded-xl st-card flex items-center justify-center mobile-touch"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete credential"
                                onClick={async () => {
                                  const next = vaultCreds.filter((x) => x.id !== c.id);
                                  setVaultCreds(next);
                                  localStorage.setItem('priva.vault.credentials.v1', await encryptVaultData(next));
                                }}
                                className="w-11 h-11 rounded-xl st-card flex items-center justify-center text-red-400 mobile-touch"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}
          </main>
        </div>
      )}

      {/* 7. OFFLINE READING ARCHIVE VIEW (Stitch 19) */}
      {view === 'offline' && (
        <div className="flex-1 min-h-0 flex flex-col st-fade-in">
          <StitchHeader
            title="Offline Reading"
            subtitle="Saved Page Archive"
            onBack={() => setView(isExternal ? 'browser' : 'home')}
            onHome={() => setView('home')}
            rightSlot={
              isExternal && isNative ? (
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
                  className="h-9 px-3.5 rounded-full bg-[#8B5CF6] text-[#0A0A0D] text-xs font-semibold mobile-touch"
                >
                  Save Page
                </button>
              ) : null
            }
          />
          <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-6 space-y-3">
            {offlineItems.length > 0 && (
              <div className="flex items-center gap-2.5 px-3.5 h-11 rounded-full st-card">
                <Search className="w-4 h-4 text-[var(--st-text-muted)] shrink-0" />
                <input
                  type="search"
                  value={offlineQuery}
                  onChange={(e) => setOfflineQuery(e.target.value)}
                  placeholder="Search saved pages..."
                  className="flex-1 bg-transparent text-sm focus:outline-none text-[var(--st-text)]"
                />
              </div>
            )}
            {offlineItems.length >= 20 && (
              <div
                className="rounded-2xl px-4 py-3 border text-xs flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--st-error-container)',
                  borderColor: 'rgba(245, 158, 11, 0.35)',
                  color: 'var(--st-on-error-container)',
                }}
              >
                <span>Storage quota notice: {offlineItems.length} offline pages saved. Remove old snapshots to free space.</span>
              </div>
            )}
            {(() => {
              const q = offlineQuery.trim().toLowerCase();
              const filteredOffline = q
                ? offlineItems.filter(
                    (it) => it.title.toLowerCase().includes(q) || it.url.toLowerCase().includes(q)
                  )
                : offlineItems;
              if (filteredOffline.length === 0) {
                return (
                  <div className="st-card rounded-2xl p-6 text-center text-xs text-[var(--st-text-muted)]">
                    {offlineItems.length === 0
                      ? 'No offline snapshots yet. Open any webpage and tap Save Page.'
                      : 'No matching offline snapshots.'}
                  </div>
                );
              }
              return filteredOffline.map((it) => (
                <div key={it.id} className="st-card rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] st-mono text-[#8B5CF6] truncate">{getHostnameSafe(it.url) || it.url}</div>
                      <p className="text-sm font-semibold mt-0.5 line-clamp-2">{it.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await PrivaNativeBrowser.deleteOfflineArchive({ id: it.id });
                        setOfflineItems((p) => p.filter((x) => x.id !== it.id));
                      }}
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--st-text-muted)] hover:text-red-400 mobile-touch shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--st-border)] text-xs">
                    <span className="text-emerald-400 font-medium">Offline Ready</span>
                    <button
                      type="button"
                      onClick={() => void navigateTo(`file://${it.path}`)}
                      className="font-semibold text-[#8B5CF6] min-h-[44px] px-2 flex items-center"
                    >
                      Read Now
                    </button>
                  </div>
                </div>
              ));
            })()}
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
                className="flex-1 px-3 py-2.5 rounded-xl bg-[var(--st-surface)] border border-[#8B5CF6]/50 text-sm focus:outline-none"
                enterKeyHint="go"
              />
              <button type="submit" className="px-3.5 py-2.5 rounded-xl bg-[#8B5CF6] text-white text-xs font-semibold">Go</button>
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
                <span className="px-2 py-0.5 rounded-full bg-[#1E1438] text-[#DDD6FE] border border-[#433175] font-semibold">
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
                <button type="button" onClick={() => { const u = peekTarget.url; setPeekTarget(null); void navigateTo(u); }} className="flex-1 py-2.5 rounded-xl bg-[#8B5CF6] text-white text-xs font-semibold">Open Tab</button>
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
              <EyeOff className="w-10 h-10 text-[#8B5CF6] mx-auto" />
              <h2 className="text-base font-bold">Privacy Veil Active</h2>
              <p className="text-xs text-[var(--st-text-muted)]">Your active tab is hidden locally.</p>
              <button type="button" onClick={() => setPrivacyVeilActive(false)} className="w-full py-2.5 rounded-xl bg-[#8B5CF6] text-white text-xs font-semibold">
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
                    downloadDir === dir ? 'bg-[#8B5CF6] border-[#8B5CF6] text-[#0A0A0D]' : 'st-card'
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
                className="flex-1 py-2.5 rounded-xl bg-[#8B5CF6] text-white text-xs font-semibold"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full st-card border-[#8B5CF6]/40 text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}

      <FireSweepOverlay active={fireSweep} />
      {djSheetOpen && (
        <DjAndRadioSheet
          pureAudio={pureAudio}
          speed={djSpeed}
          eqPreset={djEq}
          gain={djGain}
          sleepMinutes={sleepMinutes}
          queue={radioQueue}
          queueIndex={radioIndex}
          shuffle={radioShuffle}
          repeatOne={radioRepeatOne}
          activeTitle={activeTab?.title || currentHost || 'Current Tab'}
          activeUrl={activeUrl}
          onTogglePureAudio={() => {
            const next = !pureAudio;
            setPureAudio(next);
            if (activeTab) {
              void window.priva.tabs.execMedia?.(activeTab.id, { action: 'toggle-pure-audio', value: next });
            }
            showToast(next ? 'Pure Audio Mode On' : 'Pure Audio Mode Off');
          }}
          onSetSpeed={(s) => {
            setDjSpeed(s);
            if (activeTab) void window.priva.tabs.execMedia?.(activeTab.id, { action: 'set-speed', value: s });
            showToast(`Speed ${s}x`);
          }}
          onSetEq={(eq) => {
            setDjEq(eq);
            if (activeTab) void window.priva.tabs.execMedia?.(activeTab.id, { action: 'set-eq', value: eq });
            showToast(`EQ: ${eq}`);
          }}
          onSetGain={(g) => {
            setDjGain(g);
            if (activeTab) void window.priva.tabs.execMedia?.(activeTab.id, { action: 'set-gain', value: g });
            document.querySelectorAll('video,audio').forEach((el) => {
              try {
                const m = el as HTMLMediaElement & { __privaEq?: { gainNode: GainNode } };
                if (m.__privaEq?.gainNode) m.__privaEq.gainNode.gain.value = g;
              } catch {
                // Ignore AudioContext errors
              }
            });
            showToast(`Loudness ${Math.round(g * 100)}%`);
          }}
          onSetSleep={(m) => {
            setSleepMinutes(m);
            showToast(m > 0 ? `Sleep timer set for ${m}m` : 'Sleep timer off');
          }}
          onAddCurrentToQueue={() => {
            if (!activeUrl.startsWith('http')) return;
            setRadioQueue((prev) => [
              ...prev,
              { id: `rq-${Date.now()}`, title: activeTab?.title || currentHost || activeUrl, url: activeUrl },
            ]);
            showToast('Added to PRIVA Radio');
          }}
          onPlayTrackAt={(idx) => {
            setRadioIndex(idx);
            const tr = radioQueue[idx];
            if (tr && activeTab) {
              void window.priva.tabs.navigate(activeTab.id, tr.url);
              setDjSheetOpen(false);
            }
          }}
          onRemoveTrack={(id) => setRadioQueue((prev) => prev.filter((x) => x.id !== id))}
          onNextTrack={handleRadioNext}
          onPrevTrack={handleRadioPrev}
          onToggleShuffle={() => setRadioShuffle((p) => !p)}
          onToggleRepeatOne={() => setRadioRepeatOne((p) => !p)}
          onOpenCurtain={() => enterLockMode('curtain')}
          onClose={() => setDjSheetOpen(false)}
        />
      )}
      {curtainOpen && (
        <StealthCurtainOverlay
          title={activeTab?.title || currentHost || 'Background Audio'}
          isPlaying={Boolean(activeTab?.isAudible)}
          onTogglePlay={() => activeTab && void window.priva.tabs.execMedia?.(activeTab.id, { action: 'toggle-play' })}
          onPrev={handleRadioPrev}
          onNext={handleRadioNext}
          onUnlock={exitLockMode}
        />
      )}
      {pocketGuardOpen && !curtainOpen && (
        <PocketGuardOverlay onUnlock={exitLockMode} />
      )}
      {bubbleTabId && view !== 'browser' && !curtainOpen && !pocketGuardOpen && (() => {
        const bTab = tabs.find((t) => t.id === bubbleTabId);
        if (!bTab) return null;
        return (
          <FloatingTabBubble
            tab={bTab}
            onRestore={() => {
              void window.priva.tabs.switch(bTab.id);
              setBubbleTabId(null);
              setView('browser');
            }}
            onClose={() => setBubbleTabId(null)}
          />
        );
      })()}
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
