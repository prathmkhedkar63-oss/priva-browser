import crypto from 'node:crypto';
import type { BookmarkItem } from '../../shared/types';
import { isValidHttpOrInternalUrl } from '../../shared/ipc';
import type { PrivaDatabase } from '../storage/database';

interface BookmarkRow {
  id: string;
  title: string;
  url: string;
  folder: string;
  favicon: string | null;
  created_at: number;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeHtml(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function rowToBookmark(row: BookmarkRow): BookmarkItem {
  return {
    id: row.id,
    title: row.title,
    url: row.url,
    folder: row.folder,
    favicon: row.favicon ?? undefined,
    createdAt: row.created_at,
  };
}

/**
 * Manages browser bookmarks persisted in SQLite, including Netscape HTML import/export.
 */
export class BookmarkService {
  constructor(private readonly db: PrivaDatabase) {}

  public list(): BookmarkItem[] {
    const rows = this.db.all<BookmarkRow>(
      'SELECT id, title, url, folder, favicon, created_at FROM bookmarks ORDER BY created_at DESC'
    );
    return rows.map(rowToBookmark);
  }

  public add(input: {
    title: string;
    url: string;
    folder?: string;
    favicon?: string;
  }): BookmarkItem {
    if (!isValidHttpOrInternalUrl(input.url)) {
      throw new Error('Invalid bookmark URL');
    }

    const id = crypto.randomUUID();
    const title = (input.title || input.url).trim().slice(0, 512);
    const folder = (input.folder || 'Bookmarks Bar').trim().slice(0, 128) || 'Bookmarks Bar';
    const createdAt = Date.now();
    const favicon = input.favicon ?? null;

    this.db.run(
      'INSERT INTO bookmarks (id, title, url, folder, favicon, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      id,
      title,
      input.url,
      folder,
      favicon,
      createdAt
    );

    return {
      id,
      title,
      url: input.url,
      folder,
      favicon: input.favicon,
      createdAt,
    };
  }

  public update(
    id: string,
    patch: { title?: string; url?: string; folder?: string; favicon?: string }
  ): BookmarkItem | null {
    const existing = this.db.get<BookmarkRow>(
      'SELECT id, title, url, folder, favicon, created_at FROM bookmarks WHERE id = ?',
      id
    );
    if (!existing) return null;

    if (patch.url !== undefined && !isValidHttpOrInternalUrl(patch.url)) {
      throw new Error('Invalid bookmark URL');
    }

    const nextTitle =
      patch.title !== undefined ? patch.title.trim().slice(0, 512) || existing.title : existing.title;
    const nextUrl = patch.url ?? existing.url;
    const nextFolder =
      patch.folder !== undefined
        ? patch.folder.trim().slice(0, 128) || 'Bookmarks Bar'
        : existing.folder;
    const nextFavicon = patch.favicon !== undefined ? patch.favicon : existing.favicon;

    this.db.run(
      'UPDATE bookmarks SET title = ?, url = ?, folder = ?, favicon = ? WHERE id = ?',
      nextTitle,
      nextUrl,
      nextFolder,
      nextFavicon ?? null,
      id
    );

    return {
      id,
      title: nextTitle,
      url: nextUrl,
      folder: nextFolder,
      favicon: nextFavicon ?? undefined,
      createdAt: existing.created_at,
    };
  }

  public delete(id: string): boolean {
    const res = this.db.run('DELETE FROM bookmarks WHERE id = ?', id);
    return Number(res.changes) > 0;
  }

  public search(query: string, limit = 20): BookmarkItem[] {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const pattern = `%${trimmed}%`;
    const rows = this.db.all<BookmarkRow>(
      `SELECT id, title, url, folder, favicon, created_at
       FROM bookmarks
       WHERE title LIKE ? COLLATE NOCASE OR url LIKE ? COLLATE NOCASE
       ORDER BY created_at DESC
       LIMIT ?`,
      pattern,
      pattern,
      limit
    );
    return rows.map(rowToBookmark);
  }

  /**
   * Exports all bookmarks in standard Netscape Bookmark HTML format.
   */
  public exportToHtml(): string {
    const all = this.list();
    const byFolder = new Map<string, BookmarkItem[]>();
    for (const item of all) {
      const list = byFolder.get(item.folder) ?? [];
      list.push(item);
      byFolder.set(item.folder, list);
    }

    const lines: string[] = [
      '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
      '<!-- This is an automatically generated file.',
      '     It will be read and overwritten.',
      '     DO NOT EDIT! -->',
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
      '<TITLE>Bookmarks</TITLE>',
      '<H1>Bookmarks</H1>',
      '<DL><p>',
    ];

    for (const [folder, items] of byFolder.entries()) {
      lines.push(`    <DT><H3>${escapeHtml(folder)}</H3>`);
      lines.push('    <DL><p>');
      for (const bm of items) {
        const addDate = Math.floor(bm.createdAt / 1000);
        lines.push(
          `        <DT><A HREF="${escapeHtml(bm.url)}" ADD_DATE="${addDate}">${escapeHtml(bm.title)}</A>`
        );
      }
      lines.push('    </DL><p>');
    }

    lines.push('</DL><p>');
    return lines.join('\n');
  }

  /**
   * Imports bookmarks from Netscape Bookmark HTML format.
   * Skips invalid/unsafe URLs and returns the newly created BookmarkItem records.
   */
  public importFromHtml(html: string): BookmarkItem[] {
    const imported: BookmarkItem[] = [];
    const folderStack: string[] = ['Bookmarks Bar'];
    const tokenRegex = /<H3[^>]*>([\s\S]*?)<\/H3>|<A\s+[^>]*HREF="([^"]*)"[^>]*>([\s\S]*?)<\/A>|<\/DL>/gi;

    this.db.transaction(() => {
      let match: RegExpExecArray | null;
      while ((match = tokenRegex.exec(html)) !== null) {
        if (match[0].toUpperCase() === '</DL>') {
          if (folderStack.length > 1) {
            folderStack.pop();
          }
          continue;
        }

        if (match[1] !== undefined) {
          const folderName = unescapeHtml(match[1].replace(/<[^>]+>/g, '')).trim();
          if (folderName) {
            folderStack.push(folderName.slice(0, 128));
          }
          continue;
        }

        if (match[2] !== undefined) {
          const rawUrl = unescapeHtml(match[2]).trim();
          if (!isValidHttpOrInternalUrl(rawUrl)) continue;
          const rawTitle = unescapeHtml((match[3] ?? '').replace(/<[^>]+>/g, '')).trim();
          const title = (rawTitle || rawUrl).slice(0, 512);
          const folder = folderStack[folderStack.length - 1] || 'Bookmarks Bar';
          const id = crypto.randomUUID();
          const createdAt = Date.now();

          this.db.run(
            'INSERT INTO bookmarks (id, title, url, folder, favicon, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            id,
            title,
            rawUrl,
            folder,
            null,
            createdAt
          );

          imported.push({ id, title, url: rawUrl, folder, createdAt });
        }
      }
    });

    return imported;
  }
}
