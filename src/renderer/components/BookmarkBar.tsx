import React, { useEffect, useState } from 'react';
import { ExternalLink, Trash2, Bookmark } from 'lucide-react';
import type { BookmarkItem } from '../../shared/types';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { SiteFavicon } from './SiteFavicon';

export interface BookmarkBarProps {
  activeTabId?: string;
  bookmarks?: BookmarkItem[];
  onNavigate?: (url: string) => void;
  onMenuOpenChange?: (open: boolean) => void;
}

export const BookmarkBar: React.FC<BookmarkBarProps> = ({
  activeTabId,
  bookmarks: propBookmarks,
  onNavigate,
  onMenuOpenChange,
}) => {
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(propBookmarks ?? []);
  const [menu, setMenu] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    item: BookmarkItem | null;
  }>({ isOpen: false, x: 0, y: 0, item: null });

  const loadBookmarks = async () => {
    try {
      const list = await window.priva.bookmarks.list();
      setBookmarks(list);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    onMenuOpenChange?.(menu.isOpen);
  }, [menu.isOpen, onMenuOpenChange]);

  useEffect(() => {
    if (propBookmarks) {
      setBookmarks(propBookmarks);
      return;
    }
    void loadBookmarks();
  }, [propBookmarks]);

  const handleClick = async (url: string) => {
    if (onNavigate) {
      onNavigate(url);
      return;
    }
    if (activeTabId) {
      await window.priva.tabs.navigate(activeTabId, url);
      return;
    }
    const tabs = await window.priva.tabs.list();
    const active = tabs.find((t) => t.active) ?? tabs[0];
    if (active) {
      await window.priva.tabs.navigate(active.id, url);
    }
  };

  const handleDelete = async (id: string) => {
    await window.priva.bookmarks.delete(id);
    if (!propBookmarks) {
      await loadBookmarks();
    }
  };

  const contextItems: ContextMenuItem[] = menu.item
    ? [
        {
          id: 'open-new-tab',
          label: 'Open in New Tab',
          icon: <ExternalLink className="w-3.5 h-3.5" />,
          onClick: () => void window.priva.tabs.create({ url: menu.item!.url, active: true }),
        },
        {
          id: 'delete',
          label: 'Delete Bookmark',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          danger: true,
          onClick: () => void handleDelete(menu.item!.id),
        },
      ]
    : [];

  return (
    <div className="h-8 w-full flex items-center gap-1 px-3 border-b border-[var(--priva-border)] bg-[var(--priva-bg)]/90 overflow-x-auto no-scrollbar select-none">
      {bookmarks.length === 0 ? (
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--priva-text-muted)]">
          <Bookmark className="w-3 h-3 text-purple-400/70" />
          <span>Bookmarks bar — click the star in the address bar to save sites here.</span>
        </div>
      ) : (
        bookmarks.map((bm) => (
          <button
            key={bm.id}
            type="button"
            onClick={() => void handleClick(bm.url)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ isOpen: true, x: e.clientX, y: e.clientY, item: bm });
            }}
            title={`${bm.title}\n${bm.url}`}
            className="flex items-center gap-1.5 px-2 py-1 rounded-md text-xs text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors max-w-[160px] shrink-0"
          >
            <SiteFavicon
              url={bm.url}
              favicon={bm.favicon}
              title={bm.title}
              size={14}
              className="w-3.5 h-3.5 rounded-sm object-contain shrink-0"
              fallbackClassName="w-3.5 h-3.5 rounded-sm bg-purple-600/20 text-purple-300 text-[9px] font-semibold flex items-center justify-center shrink-0"
            />
            <span className="truncate">{bm.title || bm.url}</span>
          </button>
        ))
      )}

      <ContextMenu
        isOpen={menu.isOpen}
        x={menu.x}
        y={menu.y}
        items={contextItems}
        onClose={() => setMenu((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default BookmarkBar;
