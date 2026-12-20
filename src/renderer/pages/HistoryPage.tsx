import React, { useEffect, useState } from 'react';
import { Download, History, Search, Trash2, Upload } from 'lucide-react';
import type { HistoryEntry } from '../../shared/types';
import { SiteFavicon } from '../components/SiteFavicon';

export interface HistoryPageProps {
  activeTabId?: string;
  onNavigate?: (url: string) => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({ activeTabId, onNavigate }) => {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  const loadHistory = async (searchQuery = '') => {
    try {
      const list = searchQuery.trim()
        ? await window.priva.history.search(searchQuery.trim())
        : await window.priva.history.list(200);
      setEntries(list);
    } catch {
      setEntries([]);
    }
  };

  useEffect(() => {
    void loadHistory(query);
  }, [query]);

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

  const handleDelete = async (id: string) => {
    await window.priva.history.delete(id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleClearRange = async (range: 'hour' | 'day' | 'week' | 'all') => {
    try {
      await window.priva.history.clearRange(range);
      setNotice(null);
      await loadHistory(query);
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : 'Could not clear browsing history.',
        error: true,
      });
    }
  };

  const handleImport = async () => {
    try {
      const { imported } = await window.priva.history.importJson();
      setNotice({
        text: imported
          ? `Imported ${imported} ${imported === 1 ? 'history entry' : 'history entries'}.`
          : 'No new history entries were imported.',
        error: false,
      });
      await loadHistory(query);
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : 'Could not import browsing history.',
        error: true,
      });
    }
  };

  const handleExport = async () => {
    try {
      const { exported } = await window.priva.history.exportJson();
      setNotice(
        exported
          ? { text: 'Browsing history exported.', error: false }
          : { text: 'History export was cancelled.', error: false }
      );
    } catch (error) {
      setNotice({
        text: error instanceof Error ? error.message : 'Could not export browsing history.',
        error: true,
      });
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[var(--priva-bg)] text-[var(--priva-text)] p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-600/15 border border-purple-500/25 flex items-center justify-center">
              <History className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold">History</h1>
              <p className="text-xs text-[var(--priva-text-muted)]">
                {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleImport()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-surface)] hover:border-purple-500/40 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-surface)] hover:border-purple-500/40 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            {(['hour', 'day', 'week', 'all'] as const).map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => void handleClearRange(range)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  range === 'all'
                    ? 'border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                    : 'border-[var(--priva-border)] bg-[var(--priva-surface)] hover:border-purple-500/40'
                }`}
              >
                {range === 'hour'
                  ? 'Clear Last Hour'
                  : range === 'day'
                  ? 'Clear 24h'
                  : range === 'week'
                  ? 'Clear 7d'
                  : 'Clear All'}
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <p
            role={notice.error ? 'alert' : 'status'}
            className={`text-xs ${notice.error ? 'text-red-400' : 'text-[var(--priva-text-muted)]'}`}
          >
            {notice.text}
          </p>
        )}

        {/* Search */}
        <div className="flex items-center gap-2.5 px-3.5 h-10 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
          <Search className="w-4 h-4 text-[var(--priva-text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search history by title or URL..."
            className="flex-1 bg-transparent text-xs focus:outline-none"
          />
        </div>

        {/* List */}
        {entries.length === 0 ? (
          <div className="p-10 text-center rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] text-xs text-[var(--priva-text-muted)]">
            No browsing history found.
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] divide-y divide-[var(--priva-border)]">
            {entries.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--priva-bg)]/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => void navigate(item.url)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <SiteFavicon
                    url={item.url}
                    favicon={item.favicon}
                    title={item.title}
                    size={16}
                    className="w-4 h-4 rounded object-contain shrink-0"
                    fallbackClassName="w-4 h-4 rounded bg-purple-600/20 text-purple-300 text-[10px] font-semibold flex items-center justify-center shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">
                      {item.title || item.url}
                    </p>
                    <p className="text-[11px] text-[var(--priva-text-muted)] truncate">
                      {item.url}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11px] text-[var(--priva-text-muted)] hidden sm:inline">
                    {new Date(item.visitedAt).toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    title="Delete entry"
                    className="p-1.5 rounded-lg text-[var(--priva-text-muted)] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default HistoryPage;
