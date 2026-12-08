import type { DatabaseSync } from 'node:sqlite';

/**
 * Runs idempotent schema migrations for the PRIVA SQLite database.
 */
export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      folder TEXT NOT NULL DEFAULT 'Bookmarks Bar',
      favicon TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_bookmarks_folder ON bookmarks(folder);
    CREATE INDEX IF NOT EXISTS idx_bookmarks_created_at ON bookmarks(created_at);

    CREATE TABLE IF NOT EXISTS history (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      favicon TEXT,
      visited_at INTEGER NOT NULL,
      visit_count INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_history_visited_at ON history(visited_at DESC);
    CREATE INDEX IF NOT EXISTS idx_history_url ON history(url);

    CREATE TABLE IF NOT EXISTS downloads (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      url TEXT NOT NULL,
      save_path TEXT NOT NULL,
      received_bytes INTEGER NOT NULL DEFAULT 0,
      total_bytes INTEGER NOT NULL DEFAULT 0,
      state TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      completed_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_downloads_started_at ON downloads(started_at DESC);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shortcuts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS site_permissions (
      id TEXT PRIMARY KEY,
      origin TEXT NOT NULL,
      permission TEXT NOT NULL,
      decision TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(origin, permission)
    );

    CREATE INDEX IF NOT EXISTS idx_site_permissions_origin ON site_permissions(origin);

    CREATE TABLE IF NOT EXISTS site_privacy (
      origin TEXT PRIMARY KEY,
      shields_enabled INTEGER NOT NULL DEFAULT 1,
      block_ads INTEGER NOT NULL DEFAULT 1,
      block_trackers INTEGER NOT NULL DEFAULT 1,
      block_third_party_cookies INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS filter_lists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      url TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      rule_count INTEGER NOT NULL DEFAULT 0,
      last_updated INTEGER NOT NULL DEFAULT 0,
      is_custom INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS allowlist (
      origin TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL
    );
  `);
}
