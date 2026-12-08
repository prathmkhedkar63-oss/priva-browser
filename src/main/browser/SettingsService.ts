import { DEFAULT_SETTINGS, DEFAULT_SHORTCUTS } from '../../shared/defaults';
import { isValidHttpOrInternalUrl } from '../../shared/ipc';
import type { PrivaSettings, ShortcutItem } from '../../shared/types';
import type { PrivaDatabase } from '../storage/database';

const SETTINGS_KEY = 'priva_settings';
const SHORTCUTS_INIT_KEY = 'shortcuts_initialized';

interface SettingRow {
  key: string;
  value: string;
  updated_at: number;
}

interface ShortcutRow {
  id: string;
  title: string;
  url: string;
  sort_order: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Recursively merges `source` into a clone of `target`, preserving `target`'s shape.
 */
export function deepMergeSettings<T extends Record<string, unknown>>(
  target: T,
  source: Record<string, unknown>
): T {
  const result: Record<string, unknown> = { ...target };
  for (const key of Object.keys(target)) {
    const targetVal = target[key];
    const sourceVal = source[key];
    if (sourceVal === undefined) continue;

    if (isPlainObject(targetVal) && isPlainObject(sourceVal)) {
      result[key] = deepMergeSettings(targetVal, sourceVal);
    } else if (typeof targetVal === typeof sourceVal) {
      result[key] = sourceVal;
    }
  }
  return result as T;
}

function cloneDefaultSettings(): PrivaSettings {
  return structuredClone(DEFAULT_SETTINGS);
}

/**
 * Persists PRIVA settings (with deep-merge & JSON import/export) and New Tab shortcuts.
 */
export class SettingsService {
  constructor(private readonly db: PrivaDatabase) {}

  public get(): PrivaSettings {
    const row = this.db.get<SettingRow>(
      'SELECT key, value, updated_at FROM settings WHERE key = ?',
      SETTINGS_KEY
    );
    if (!row) {
      return cloneDefaultSettings();
    }
    try {
      const parsed = JSON.parse(row.value) as unknown;
      if (!isPlainObject(parsed)) {
        return cloneDefaultSettings();
      }
      return deepMergeSettings(
        cloneDefaultSettings() as unknown as Record<string, unknown>,
        parsed
      ) as unknown as PrivaSettings;
    } catch {
      return cloneDefaultSettings();
    }
  }

  public update(patch: Record<string, unknown>): PrivaSettings {
    if (!isPlainObject(patch)) {
      throw new Error('Settings patch must be a plain object');
    }
    const current = this.get();
    const merged = deepMergeSettings(
      current as unknown as Record<string, unknown>,
      patch
    ) as unknown as PrivaSettings;
    this.saveSettings(merged);
    return merged;
  }

  public reset(): PrivaSettings {
    const defaults = cloneDefaultSettings();
    this.saveSettings(defaults);
    return defaults;
  }

  public exportJson(): string {
    return JSON.stringify(this.get(), null, 2);
  }

  public importJson(json: string): PrivaSettings {
    const parsed = JSON.parse(json) as unknown;
    if (!isPlainObject(parsed)) {
      throw new Error('Invalid settings JSON');
    }
    const merged = deepMergeSettings(
      cloneDefaultSettings() as unknown as Record<string, unknown>,
      parsed
    ) as unknown as PrivaSettings;
    this.saveSettings(merged);
    return merged;
  }

  private saveSettings(settings: PrivaSettings): void {
    const now = Date.now();
    this.db.run(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      SETTINGS_KEY,
      JSON.stringify(settings),
      now
    );
  }

  public getShortcuts(): ShortcutItem[] {
    const initRow = this.db.get<SettingRow>(
      'SELECT key, value, updated_at FROM settings WHERE key = ?',
      SHORTCUTS_INIT_KEY
    );

    if (!initRow) {
      this.saveShortcuts(DEFAULT_SHORTCUTS);
      return DEFAULT_SHORTCUTS.map((s) => ({ ...s }));
    }

    const rows = this.db.all<ShortcutRow>(
      'SELECT id, title, url, sort_order FROM shortcuts ORDER BY sort_order ASC'
    );
    return rows.map((r) => ({ id: r.id, title: r.title, url: r.url }));
  }

  public saveShortcuts(items: ShortcutItem[]): ShortcutItem[] {
    const sanitized: ShortcutItem[] = [];
    for (const item of items) {
      if (!item || typeof item.title !== 'string' || !isValidHttpOrInternalUrl(item.url)) {
        continue;
      }
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `sc-${sanitized.length}-${Date.now()}`;
      sanitized.push({
        id,
        title: item.title.trim().slice(0, 128) || item.url,
        url: item.url,
      });
    }

    const now = Date.now();
    this.db.transaction(() => {
      this.db.run('DELETE FROM shortcuts');
      sanitized.forEach((sc, index) => {
        this.db.run(
          'INSERT INTO shortcuts (id, title, url, sort_order) VALUES (?, ?, ?, ?)',
          sc.id,
          sc.title,
          sc.url,
          index
        );
      });
      this.db.run(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, '1', ?)
         ON CONFLICT(key) DO UPDATE SET value = '1', updated_at = excluded.updated_at`,
        SHORTCUTS_INIT_KEY,
        now
      );
    });

    return sanitized;
  }
}
