import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Search,
  Plus,
  Pencil,
  Trash2,
  Download,
  Upload,
  Folder,
  Check,
  X,
} from 'lucide-react';
import type { BookmarkItem } from '../../shared/types';
import { SiteFavicon } from '../components/SiteFavicon';

export interface BookmarksPageProps {
  activeTabId?: string;
  onNavigate?: (url: string) => void;
}

export const BookmarksPage: React.FC<BookmarksPageProps> = ({
  activeTabId,
  onNavigate,
}) => {
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [query, setQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newFolder, setNewFolder] = useState('General');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const loadBookmarks = async () => {
    try {
      const list = await window.priva.bookmarks.list();
      setBookmarks(list);
    } catch {
      setBookmarks([]);
    }
  };

  useEffect(() => {
    void loadBookmarks();
  }, []);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3000);
  };

  const navigate = async (url: string) => {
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

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) return;
    const url =
      newUrl.startsWith('http://') || newUrl.startsWith('https://')
        ? newUrl.trim()
        : `https://${newUrl.trim()}`;
    await window.priva.bookmarks.add({
      title: newTitle.trim(),
      url,
      folder: newFolder.trim() || 'General',
    });
    setNewTitle('');
    setNewUrl('');
    setNewFolder('General');
    setShowAdd(false);
    await loadBookmarks();
  };

  const handleSaveEdit = async (id: string) => {
    await window.priva.bookmarks.update(id, {
      title: editTitle.trim(),
      url: editUrl.trim(),
      folder: editFolder.trim() || 'General',
    });
    setEditingId(null);
    await loadBookmarks();
  };

  const handleDelete = async (id: string) => {
    await window.priva.bookmarks.delete(id);
    await loadBookmarks();
  };

  const folders = ['All', ...Array.from(new Set(bookmarks.map((b) => b.folder || 'General')))];

  const filtered = bookmarks.filter((b) => {
    const matchesFolder =
      selectedFolder === 'All' || (b.folder || 'General') === selectedFolder;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q || b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q);
    return matchesFolder && matchesQuery;
  });

  return (
    <div className="h-full w-full overflow-y-auto bg-[var(--priva-bg)] text-[var(--priva-text)] p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-600/15 border border-purple-500/25 flex items-center justify-center">
              <Bookmark className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Bookmarks</h1>
              <p className="text-xs text-[var(--priva-text-muted)]">
                {bookmarks.length} saved {bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusMsg && (
              <span className="text-xs text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/10">
                {statusMsg}
              </span>
            )}
            <button
              type="button"
              onClick={async () => {
                const res = await window.priva.bookmarks.importHtml();
                await loadBookmarks();
                showToast(`Imported ${res.imported} bookmarks.`);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-surface)] hover:border-purple-500/40"
            >
              <Upload className="w-3.5 h-3.5 text-purple-400" />
              Import HTML
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await window.priva.bookmarks.exportHtml();
                if (res.exported) showToast('Bookmarks exported.');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-surface)] hover:border-purple-500/40"
            >
              <Download className="w-3.5 h-3.5 text-purple-400" />
              Export HTML
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((p) => !p)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0A84FF] hover:bg-[#5AA9FF] text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Bookmark
            </button>
          </div>
        </div>

        {showAdd && (
          <form
            onSubmit={(e) => void handleAdd(e)}
            className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              placeholder="Title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
            />
            <input
              type="text"
              placeholder="URL (https://...)"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
            />
            <input
              type="text"
              placeholder="Folder"
              value={newFolder}
              onChange={(e) => setNewFolder(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)] focus:outline-none focus:border-purple-500"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0A84FF] hover:bg-[#5AA9FF] text-white"
            >
              Save Bookmark
            </button>
          </form>
        )}

        <div className="flex flex-col md:flex-row gap-4">
          {/* Folder Filter */}
          <div className="w-full md:w-48 shrink-0 flex md:flex-col gap-1 overflow-x-auto">
            {folders.map((folder) => (
              <button
                key={folder}
                type="button"
                onClick={() => setSelectedFolder(folder)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedFolder === folder
                    ? 'bg-purple-600/20 text-purple-400 border border-purple-500/30'
                    : 'text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] border border-transparent'
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                <span className="truncate">{folder}</span>
              </button>
            ))}
          </div>

          {/* Search + Bookmarks List */}
          <div className="flex-1 space-y-3">
            <div className="flex items-center gap-2.5 px-3.5 h-10 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
              <Search className="w-4 h-4 text-[var(--priva-text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search bookmarks..."
                className="flex-1 bg-transparent text-xs focus:outline-none"
              />
            </div>

            {filtered.length === 0 ? (
              <div className="p-10 text-center rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] text-xs text-[var(--priva-text-muted)]">
                No bookmarks match your filter.
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] divide-y divide-[var(--priva-border)]">
                {filtered.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--priva-bg)]/40"
                  >
                    {editingId === bm.id ? (
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                        />
                        <input
                          type="text"
                          value={editUrl}
                          onChange={(e) => setEditUrl(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                        />
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={editFolder}
                            onChange={(e) => setEditFolder(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-[var(--priva-bg)] border border-[var(--priva-border)]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(bm.id)}
                            className="p-1.5 rounded-lg bg-emerald-600/20 text-emerald-400"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="p-1.5 rounded-lg bg-[var(--priva-surface-elevated)]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void navigate(bm.url)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <SiteFavicon
                            url={bm.url}
                            favicon={bm.favicon}
                            title={bm.title}
                            size={16}
                            className="w-4 h-4 rounded object-contain shrink-0"
                            fallbackClassName="w-4 h-4 rounded bg-purple-600/20 text-purple-300 text-[10px] font-semibold flex items-center justify-center shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium truncate">{bm.title}</p>
                            <p className="text-[11px] text-[var(--priva-text-muted)] truncate">
                              {bm.url}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-600/15 text-purple-400">
                            {bm.folder || 'General'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(bm.id);
                              setEditTitle(bm.title);
                              setEditUrl(bm.url);
                              setEditFolder(bm.folder || 'General');
                            }}
                            title="Edit bookmark"
                            className="p-1.5 rounded-lg text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(bm.id)}
                            title="Delete bookmark"
                            className="p-1.5 rounded-lg text-[var(--priva-text-muted)] hover:text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookmarksPage;
