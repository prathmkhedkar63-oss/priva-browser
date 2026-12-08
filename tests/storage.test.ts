import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/defaults';
import { BookmarkService } from '../src/main/browser/BookmarkService';
import { HistoryService } from '../src/main/browser/HistoryService';
import { SettingsService } from '../src/main/browser/SettingsService';
import { PrivaDatabase } from '../src/main/storage/database';

describe('SQLite Storage & Services (:memory:)', () => {
  let db: PrivaDatabase;

  beforeEach(() => {
    db = new PrivaDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  describe('PrivaDatabase', () => {
    it('supports transactions with commit and rollback', () => {
      const bookmarks = new BookmarkService(db);

      expect(() =>
        db.transaction(() => {
          bookmarks.add({ title: 'Temp', url: 'https://example.com' });
          throw new Error('force rollback');
        })
      ).toThrow('force rollback');

      expect(bookmarks.list()).toHaveLength(0);
    });
  });

  describe('BookmarkService', () => {
    it('performs CRUD, search, and rejects unsafe URLs', () => {
      const service = new BookmarkService(db);

      expect(() =>
        service.add({ title: 'XSS', url: 'javascript:alert(1)' })
      ).toThrow('Invalid bookmark URL');

      const created = service.add({
        title: 'EFF',
        url: 'https://www.eff.org',
        folder: 'Privacy',
      });
      expect(created.id).toBeTruthy();
      expect(service.list()).toHaveLength(1);

      const updated = service.update(created.id, { title: 'Electronic Frontier Foundation' });
      expect(updated?.title).toBe('Electronic Frontier Foundation');

      expect(service.search('Frontier')).toHaveLength(1);
      expect(service.delete(created.id)).toBe(true);
      expect(service.list()).toHaveLength(0);
    });

    it('exports and imports Netscape HTML bookmarks while skipping unsafe links', () => {
      const service = new BookmarkService(db);
      service.add({ title: 'DuckDuckGo', url: 'https://duckduckgo.com', folder: 'Search' });
      service.add({ title: 'PRIVA Player', url: 'priva://player', folder: 'Internal' });

      const html = service.exportToHtml();
      expect(html).toContain('<!DOCTYPE NETSCAPE-Bookmark-file-1>');
      expect(html).toContain('https://duckduckgo.com');
      expect(html).toContain('Search');

      const db2 = new PrivaDatabase(':memory:');
      try {
        const service2 = new BookmarkService(db2);
        const maliciousHtml =
          html + '\n<DT><A HREF="javascript:evil()">Evil</A>';
        const imported = service2.importFromHtml(maliciousHtml);
        expect(imported).toHaveLength(2);
        expect(imported.some((b) => b.url.startsWith('javascript:'))).toBe(false);
      } finally {
        db2.close();
      }
    });
  });

  describe('HistoryService', () => {
    it('records visits, increments visitCount, skips internal URLs, and searches', () => {
      const service = new HistoryService(db);

      expect(service.record({ url: 'priva://settings', title: 'Settings' })).toBeNull();

      const first = service.record({ url: 'https://example.com', title: 'Example' });
      expect(first?.visitCount).toBe(1);

      const second = service.record({ url: 'https://example.com', title: 'Example Updated' });
      expect(second?.visitCount).toBe(2);
      expect(second?.title).toBe('Example Updated');

      service.record({ url: 'https://github.com', title: 'GitHub' });
      expect(service.list()).toHaveLength(2);
      expect(service.search('git')).toHaveLength(1);

      if (first) {
        expect(service.delete(first.id)).toBe(true);
      }
      expect(service.list()).toHaveLength(1);
    });

    it('clears history by time range', () => {
      const service = new HistoryService(db);
      const recent = service.record({ url: 'https://recent.example.com', title: 'Recent' });
      const old = service.record({ url: 'https://old.example.com', title: 'Old' });

      // Backdate the old entry by 10 days
      if (old) {
        db.run(
          'UPDATE history SET visited_at = ? WHERE id = ?',
          Date.now() - 10 * 24 * 60 * 60 * 1000,
          old.id
        );
      }

      const clearedHour = service.clearRange('hour');
      expect(clearedHour).toBe(1);
      expect(service.list().map((h) => h.id)).not.toContain(recent?.id);
      expect(service.list()).toHaveLength(1);

      const clearedAll = service.clearRange('all');
      expect(clearedAll).toBe(1);
      expect(service.list()).toHaveLength(0);
    });
  });

  describe('SettingsService', () => {
    it('returns defaults, merges partial updates, exports/imports, and resets', () => {
      const service = new SettingsService(db);

      expect(service.get()).toEqual(DEFAULT_SETTINGS);

      const updated = service.update({
        privacy: { webrtcPolicy: 'default' },
        player: { defaultSpeed: 1.5 },
      });
      expect(updated.privacy.webrtcPolicy).toBe('default');
      expect(updated.privacy.adBlocking).toBe(true);
      expect(updated.player.defaultSpeed).toBe(1.5);

      const exported = service.exportJson();
      const reset = service.reset();
      expect(reset).toEqual(DEFAULT_SETTINGS);

      const reimported = service.importJson(exported);
      expect(reimported.player.defaultSpeed).toBe(1.5);
    });
  });
});
