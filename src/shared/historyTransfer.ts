import type { HistoryEntry } from './types';
import { getFaviconUrl } from './favicons';

const MAX_HISTORY_IMPORT_ENTRIES = 10_000;

export type ImportedHistoryEntry = Omit<HistoryEntry, 'id'>;

export function parseHistoryImport(json: string, now = Date.now()): ImportedHistoryEntry[] {
  const parsed: unknown = JSON.parse(json);
  if (!Array.isArray(parsed)) {
    throw new Error('History backup must be a JSON array.');
  }
  if (parsed.length > MAX_HISTORY_IMPORT_ENTRIES) {
    throw new Error(`History backup exceeds the ${MAX_HISTORY_IMPORT_ENTRIES.toLocaleString()} entry limit.`);
  }

  const entries: ImportedHistoryEntry[] = [];
  const seenUrls = new Set<string>();
  for (const value of parsed) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const candidate = value as Record<string, unknown>;
    if (typeof candidate.url !== 'string') continue;

    let url: URL;
    try {
      url = new URL(candidate.url);
    } catch {
      continue;
    }
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || seenUrls.has(url.href)) continue;
    seenUrls.add(url.href);

    const favicon =
      typeof candidate.favicon === 'string'
        ? getFaviconUrl(url.href, candidate.favicon) || undefined
        : undefined;
    const visitedAt =
      typeof candidate.visitedAt === 'number' &&
      Number.isFinite(candidate.visitedAt) &&
      candidate.visitedAt > 0 &&
      candidate.visitedAt <= now
        ? Math.floor(candidate.visitedAt)
        : now;
    const visitCount =
      typeof candidate.visitCount === 'number' &&
      Number.isFinite(candidate.visitCount) &&
      candidate.visitCount > 0
        ? Math.min(1_000_000, Math.floor(candidate.visitCount))
        : 1;

    entries.push({
      url: url.href,
      title:
        typeof candidate.title === 'string'
          ? candidate.title.trim().slice(0, 512) || url.href
          : url.href,
      favicon,
      visitedAt,
      visitCount,
    });
  }
  return entries;
}

export function exportHistoryJson(entries: HistoryEntry[]): string {
  return JSON.stringify(entries, null, 2);
}
