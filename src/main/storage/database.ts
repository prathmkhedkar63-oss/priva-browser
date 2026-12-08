import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { runMigrations } from './migrations';

/**
 * Lightweight SQLite wrapper around Node's built-in `node:sqlite` (`DatabaseSync`).
 * Enables WAL mode and foreign keys, and runs schema migrations on startup.
 */
export class PrivaDatabase {
  private readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath?: string) {
    if (dbPath) {
      this.dbPath = dbPath;
    } else {
      // Lazy-require electron so unit tests using ':memory:' can run without Electron runtime
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { app } = require('electron') as typeof import('electron');
      this.dbPath = path.join(app.getPath('userData'), 'priva.db');
    }

    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(this.dbPath);

    if (this.dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');

    runMigrations(this.db);
  }

  /**
   * Returns the underlying `DatabaseSync` instance for advanced queries.
   */
  public get raw(): DatabaseSync {
    return this.db;
  }

  /**
   * Executes one or more SQL statements without returning rows.
   */
  public exec(sql: string): void {
    this.db.exec(sql);
  }

  /**
   * Executes a parameterized INSERT/UPDATE/DELETE statement.
   */
  public run(
    sql: string,
    ...params: SQLInputValue[]
  ): { changes: number | bigint; lastInsertRowid: number | bigint } {
    const stmt = this.db.prepare(sql);
    return stmt.run(...params);
  }

  /**
   * Fetches a single row or `undefined` if no row matches.
   */
  public get<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
    const stmt = this.db.prepare(sql);
    return stmt.get(...params) as T | undefined;
  }

  /**
   * Fetches all matching rows as an array.
   */
  public all<T>(sql: string, ...params: SQLInputValue[]): T[] {
    const stmt = this.db.prepare(sql);
    return stmt.all(...params) as T[];
  }

  /**
   * Runs `fn` inside an atomic SQLite transaction.
   */
  public transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Closes the SQLite database connection.
   */
  public close(): void {
    this.db.close();
  }
}
