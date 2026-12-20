import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bookmark,
  BookOpen,
  Download,
  EyeOff,
  FileDown,
  Globe,
  History,
  Maximize2,
  Moon,
  PanelLeft,
  Play,
  Plus,
  Printer,
  Rows3,
  Search,
  Settings,
  Shield,
  Sun,
  Trash2,
} from 'lucide-react';
import type { BookmarkItem, PrivaSettings, TabInfo } from '../../shared/types';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  tabs: TabInfo[];
  activeTab?: TabInfo;
  settings: PrivaSettings;
  onNavigate: (url: string) => void;
  onOpenFind: () => void;
  onOpenReader: () => void;
  onToggleFullscreen: () => void;
  onToggleSidebar: () => void;
  onPanicWipe: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Tabs' | 'Actions' | 'Bookmarks';
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.ReactNode;
  danger?: boolean;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  tabs,
  activeTab,
  settings,
  onNavigate,
  onOpenFind,
  onOpenReader,
  onToggleFullscreen,
  onToggleSidebar,
  onPanicWipe,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    void window.priva.bookmarks.list().then(setBookmarks).catch(() => {});
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [];

    for (const tab of tabs) {
      items.push({
        id: `tab-${tab.id}`,
        group: 'Tabs',
        title: tab.title || 'New Tab',
        subtitle: tab.url,
        icon: tab.isPrivate ? (
          <EyeOff className="w-3.5 h-3.5 text-purple-500" />
        ) : (
          <Globe className="w-3.5 h-3.5 text-[var(--priva-text-muted)]" />
        ),
        run: () => {
          void window.priva.tabs.switch(tab.id);
        },
      });
    }

    const isExternal = activeTab && !activeTab.url.startsWith('priva://');

    items.push(
      {
        id: 'act-new-tab',
        group: 'Actions',
        title: 'New Tab',
        shortcut: 'Ctrl+T',
        icon: <Plus className="w-3.5 h-3.5" />,
        run: () => void window.priva.tabs.create({ url: 'priva://newtab', active: true }),
      },
      {
        id: 'act-new-private',
        group: 'Actions',
        title: 'New Private Tab',
        shortcut: 'Ctrl+Shift+N',
        icon: <EyeOff className="w-3.5 h-3.5" />,
        run: () =>
          void window.priva.tabs.create({ url: 'priva://newtab', isPrivate: true, active: true }),
      },
      {
        id: 'act-find',
        group: 'Actions',
        title: 'Find in Page',
        shortcut: 'Ctrl+F',
        icon: <Search className="w-3.5 h-3.5" />,
        run: () => onOpenFind(),
      },
      {
        id: 'act-tab-layout',
        group: 'Actions',
        title:
          settings.appearance.tabLayout === 'vertical'
            ? 'Switch to Horizontal Tabs'
            : 'Switch to Vertical Tabs',
        icon: <Rows3 className="w-3.5 h-3.5" />,
        run: () =>
          void window.priva.settings.update({
            appearance: {
              ...settings.appearance,
              tabLayout: settings.appearance.tabLayout === 'vertical' ? 'horizontal' : 'vertical',
            },
          }),
      },
      {
        id: 'act-sidebar',
        group: 'Actions',
        title: 'Toggle Sidebar',
        icon: <PanelLeft className="w-3.5 h-3.5" />,
        run: () => onToggleSidebar(),
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title:
          settings.appearance.theme === 'light'
            ? 'Switch to Dark Theme'
            : settings.appearance.theme === 'dark'
            ? 'Switch to AMOLED Theme'
            : 'Switch to Light Theme',
        icon:
          settings.appearance.theme === 'light' ? (
            <Moon className="w-3.5 h-3.5" />
          ) : (
            <Sun className="w-3.5 h-3.5" />
          ),
        run: () =>
          void window.priva.settings.update({
            appearance: {
              ...settings.appearance,
              theme:
                settings.appearance.theme === 'light'
                  ? 'dark'
                  : settings.appearance.theme === 'dark'
                  ? 'amoled'
                  : 'light',
            },
          }),
      },
      {
        id: 'act-fullscreen',
        group: 'Actions',
        title: 'Toggle Fullscreen',
        shortcut: 'F11',
        icon: <Maximize2 className="w-3.5 h-3.5" />,
        run: () => onToggleFullscreen(),
      }
    );

    if (isExternal && activeTab) {
      items.push(
        {
          id: 'act-reader',
          group: 'Actions',
          title: 'Open Reader Mode',
          icon: <BookOpen className="w-3.5 h-3.5" />,
          run: () => onOpenReader(),
        },
        {
          id: 'act-print',
          group: 'Actions',
          title: 'Print Page',
          shortcut: 'Ctrl+P',
          icon: <Printer className="w-3.5 h-3.5" />,
          run: () => void window.priva.tabs.printPage(activeTab.id),
        },
        {
          id: 'act-pdf',
          group: 'Actions',
          title: 'Save Page as PDF',
          icon: <FileDown className="w-3.5 h-3.5" />,
          run: () => void window.priva.tabs.saveAsPdf(activeTab.id),
        }
      );
    }

    items.push(
      {
        id: 'nav-privacy',
        group: 'Actions',
        title: 'Privacy Dashboard',
        subtitle: 'priva://privacy',
        icon: <Shield className="w-3.5 h-3.5" />,
        run: () => onNavigate('priva://privacy'),
      },
      {
        id: 'nav-bookmarks',
        group: 'Actions',
        title: 'Bookmarks',
        subtitle: 'priva://bookmarks',
        icon: <Bookmark className="w-3.5 h-3.5" />,
        run: () => onNavigate('priva://bookmarks'),
      },
      {
        id: 'nav-history',
        group: 'Actions',
        title: 'History',
        subtitle: 'priva://history',
        icon: <History className="w-3.5 h-3.5" />,
        run: () => onNavigate('priva://history'),
      },
      {
        id: 'nav-downloads',
        group: 'Actions',
        title: 'Downloads',
        subtitle: 'priva://downloads',
        icon: <Download className="w-3.5 h-3.5" />,
        run: () => onNavigate('priva://downloads'),
      },
      {
        id: 'nav-player',
        group: 'Actions',
        title: 'PRIVA Player',
        subtitle: 'priva://player',
        icon: <Play className="w-3.5 h-3.5" />,
        run: () => onNavigate('priva://player'),
      },
      {
        id: 'nav-perf',
        group: 'Actions',
        title: 'Performance Monitor',
        subtitle: 'priva://performance',
        icon: <Activity className="w-3.5 h-3.5" />,
        run: () => onNavigate('priva://performance'),
      },
      {
        id: 'nav-settings',
        group: 'Actions',
        title: 'Settings',
        subtitle: 'priva://settings',
        icon: <Settings className="w-3.5 h-3.5" />,
        run: () => onNavigate('priva://settings'),
      },
      {
        id: 'act-panic',
        group: 'Actions',
        title: 'Panic Wipe (Close All & Erase Data)',
        shortcut: 'Ctrl+Shift+Backspace',
        icon: <Trash2 className="w-3.5 h-3.5 text-red-400" />,
        danger: true,
        run: () => onPanicWipe(),
      }
    );

    for (const bm of bookmarks.slice(0, 12)) {
      items.push({
        id: `bm-${bm.id}`,
        group: 'Bookmarks',
        title: bm.title,
        subtitle: bm.url,
        icon: <Bookmark className="w-3.5 h-3.5 text-[var(--priva-accent)]" />,
        run: () => onNavigate(bm.url),
      });
    }

    return items;
  }, [
    tabs,
    activeTab,
    settings,
    bookmarks,
    onNavigate,
    onOpenFind,
    onOpenReader,
    onToggleFullscreen,
    onToggleSidebar,
    onPanicWipe,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 14);
    return allItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const execute = (item?: PaletteItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        execute(filtered[selectedIndex]);
      } else if (query.trim()) {
        onClose();
        onNavigate(query.trim());
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Command Palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="priva-popover w-full max-w-xl rounded-xl border border-[var(--priva-border-strong)] bg-[var(--priva-surface)]/95 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-[var(--priva-border)]">
          <Search className="w-4 h-4 text-[var(--priva-text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to tab, command, bookmark, or enter URL..."
            className="flex-1 min-w-0 bg-transparent text-sm text-[var(--priva-text)] placeholder:text-[var(--priva-text-muted)] focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded text-[10px] font-mono text-[var(--priva-text-muted)] border border-[var(--priva-border)] bg-[var(--priva-bg)]">
            Esc
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate(query.trim());
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-left text-xs text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)]"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--priva-accent)]" />
              <span>Navigate or search for &ldquo;{query.trim()}&rdquo;</span>
            </button>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => execute(item)}
                className={`w-full flex items-center gap-3 px-3.5 py-2 text-left text-xs ${
                  idx === selectedIndex
                    ? 'bg-[var(--priva-surface-elevated)] text-[var(--priva-text)]'
                    : 'text-[var(--priva-text)]'
                }`}
              >
                <span className="shrink-0 text-[var(--priva-text-muted)]">{item.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className={`truncate font-medium ${item.danger ? 'text-red-400' : ''}`}>
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div className="truncate text-[10px] text-[var(--priva-text-muted)]">
                      {item.subtitle}
                    </div>
                  )}
                </div>
                <span className="text-[10px] text-[var(--priva-text-muted)] shrink-0">
                  {item.shortcut ?? item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default CommandPalette;
