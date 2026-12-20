import crypto from 'node:crypto';
import type { HistoryEntry } from '../../shared/types';
import { isValidHttpOrInternalUrl } from '../../shared/ipc';
import type { ImportedHistoryEntry } from '../../shared/historyTransfer';
import { isInternalUrl } from '../../shared/url';
import type { PrivaDatabase } from '../storage/database';

interface HistoryRow {
  id: string;
  url: string;
  title: string;
  favicon: string | null;
  visited_at: number;
  visit_count: number;
}

function rowToHistory(row: HistoryRow): HistoryEntry {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    favicon: row.favicon ?? undefined,
    visitedAt: row.visited_at,
    visitCount: row.visit_count,
  };
}

/**
 * Manages normal-mode browsing history in SQLite.
 * Internal `priva://` URLs are never recorded.
 */
export class HistoryService {
  constructor(private readonly db: PrivaDatabase) {}

  public list(limit = 500): HistoryEntry[] {
    const safeLimit = Math.max(1, Math.min(limit, 5000));
    const rows = this.db.all<HistoryRow>(
      'SELECT id, url, title, favicon, visited_at, visit_count FROM history ORDER BY visited_at DESC LIMIT ?',
      safeLimit
    );
    return rows.map(rowToHistory);
  }

  public exportEntries(): HistoryEntry[] {
    const rows = this.db.all<HistoryRow>(
      'SELECT id, url, title, favicon, visited_at, visit_count FROM history ORDER BY visited_at DESC'
    );
    return rows.map(rowToHistory);
  }

  /**
   * Records or updates a visit to `url`. Skips `priva://` and invalid URLs.
   */
  public record(entry: { url: string; title: string; favicon?: string }): HistoryEntry | null {
    if (!isValidHttpOrInternalUrl(entry.url) || isInternalUrl(entry.url)) {
      return null;
    }

    const now = Date.now();
    const title = (entry.title || entry.url).trim().slice(0, 512);
    const existing = this.db.get<HistoryRow>(
      'SELECT id, url, title, favicon, visited_at, visit_count FROM history WHERE url = ?',
      entry.url
    );

    if (existing) {
      const nextCount = existing.visit_count + 1;
      const nextFavicon = entry.favicon ?? existing.favicon;
      this.db.run(
        'UPDATE history SET title = ?, favicon = ?, visited_at = ?, visit_count = ? WHERE id = ?',
        title,
        nextFavicon ?? null,
        now,
        nextCount,
        existing.id
      );
      return {
        id: existing.id,
        url: existing.url,
        title,
        favicon: nextFavicon ?? undefined,
        visitedAt: now,
        visitCount: nextCount,
      };
    }

    const id = crypto.randomUUID();
    this.db.run(
      'INSERT INTO history (id, url, title, favicon, visited_at, visit_count) VALUES (?, ?, ?, ?, ?, 1)',
      id,
      entry.url,
      title,
      entry.favicon ?? null,
      now
    );

    return {
      id,
      url: entry.url,
      title,
      favicon: entry.favicon,
      visitedAt: now,
      visitCount: 1,
    };
  }

  public search(query: string, limit = 50): HistoryEntry[] {
    const trimmed = query.trim();
    if (!trimmed) return this.list(limit);
    const safeLimit = Math.max(1, Math.min(limit, 500));
    const pattern = `%${trimmed}%`;
    const rows = this.db.all<HistoryRow>(
      `SELECT id, url, title, favicon, visited_at, visit_count
       FROM history
       WHERE title LIKE ? COLLATE NOCASE OR url LIKE ? COLLATE NOCASE
       ORDER BY visit_count DESC, visited_at DESC
       LIMIT ?`,
      pattern,
      pattern,
      safeLimit
    );
    return rows.map(rowToHistory);
  }

  public delete(id: string): boolean {
    const res = this.db.run('DELETE FROM history WHERE id = ?', id);
    return Number(res.changes) > 0;
  }

  public clearRange(range: 'hour' | 'day' | 'week' | 'all'): number {
    if (range === 'all') {
      const res = this.db.run('DELETE FROM history');
      return Number(res.changes);
    }

    const now = Date.now();
    const offsets: Record<'hour' | 'day' | 'week', number> = {
      hour: 60 * 60 * 1000,
      day: 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000,
    };
    const cutoff = now - offsets[range];
    const res = this.db.run('DELETE FROM history WHERE visited_at >= ?', cutoff);
    return Number(res.changes);
  }

  public importEntries(entries: ImportedHistoryEntry[]): number {
    let imported = 0;
    this.db.transaction(() => {
      for (const entry of entries) {
        if (!isValidHttpOrInternalUrl(entry.url) || isInternalUrl(entry.url)) continue;
        const existing = this.db.get<{ id: string }>(
          'SELECT id FROM history WHERE url = ?',
          entry.url
        );
        if (existing) continue;

        this.db.run(
          'INSERT INTO history (id, url, title, favicon, visited_at, visit_count) VALUES (?, ?, ?, ?, ?, ?)',
          crypto.randomUUID(),
          entry.url,
          entry.title,
          entry.favicon ?? null,
          entry.visitedAt,
          entry.visitCount
        );
        imported += 1;
      }
    });
    return imported;
  }
}
