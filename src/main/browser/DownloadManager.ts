import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { app, shell, type BrowserWindow, type DownloadItem, type Session } from 'electron';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { DownloadItemInfo, DownloadState } from '../../shared/types';
import type { PrivaDatabase } from '../storage/database';
import type { SettingsService } from './SettingsService';

interface DownloadRow {
  id: string;
  filename: string;
  url: string;
  save_path: string;
  received_bytes: number;
  total_bytes: number;
  state: string;
  started_at: number;
  completed_at: number | null;
}

function rowToDownload(row: DownloadRow): DownloadItemInfo {
  return {
    id: row.id,
    filename: row.filename,
    url: row.url,
    savePath: row.save_path,
    receivedBytes: row.received_bytes,
    totalBytes: row.total_bytes,
    speedBytesPerSec: 0,
    state: row.state as DownloadState,
    startedAt: row.started_at,
    completedAt: row.completed_at ?? undefined,
    isPrivate: false,
    canResume: false,
  };
}

function resolveUniqueFilePath(dir: string, filename: string): string {
  const safeName = path.basename(filename) || 'download';
  const ext = path.extname(safeName);
  const base = path.basename(safeName, ext);
  let candidate = path.join(dir, safeName);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${counter})${ext}`);
    counter += 1;
  }
  return candidate;
}

/**
 * Manages file downloads across normal and private Electron sessions.
 * Normal downloads are persisted to SQLite; private downloads are kept in memory only.
 */
export class DownloadManager {
  private readonly attachedSessions = new WeakSet<Session>();
  private readonly activeItems = new Map<string, DownloadItem>();
  private readonly liveInfo = new Map<string, DownloadItemInfo>();
  private mainWindow: BrowserWindow | null = null;
  private emitTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: PrivaDatabase,
    private readonly settingsService: SettingsService
  ) {}

  public setMainWindow(win: BrowserWindow | null): void {
    this.mainWindow = win;
  }

  public attachSession(sess: Session, isPrivate: boolean): void {
    if (this.attachedSessions.has(sess)) return;
    this.attachedSessions.add(sess);

    sess.on('will-download', (_event, item) => {
      this.handleWillDownload(item, isPrivate);
    });
  }

  private handleWillDownload(item: DownloadItem, isPrivate: boolean): void {
    const id = crypto.randomUUID();
    const settings = this.settingsService.get();
    const configuredDir = settings.general.downloadDirectory.trim();
    const downloadDir =
      configuredDir && fs.existsSync(configuredDir) ? configuredDir : app.getPath('downloads');

    const filename = item.getFilename() || 'download';
    if (!settings.general.askWhereToSave) {
      const targetPath = resolveUniqueFilePath(downloadDir, filename);
      item.setSavePath(targetPath);
    } else {
      item.setSaveDialogOptions({
        defaultPath: path.join(downloadDir, path.basename(filename)),
      });
    }

    const info: DownloadItemInfo = {
      id,
      filename,
      url: item.getURL(),
      savePath: item.getSavePath(),
      receivedBytes: item.getReceivedBytes(),
      totalBytes: item.getTotalBytes(),
      speedBytesPerSec: 0,
      state: 'progressing',
      startedAt: Date.now(),
      isPrivate,
      canResume: item.canResume(),
    };

    this.activeItems.set(id, item);
    this.liveInfo.set(id, info);
    if (!isPrivate) {
      this.persistDownload(info);
    }
    this.emitUpdated(true);

    let lastBytes = info.receivedBytes;
    let lastTime = Date.now();

    item.on('updated', (_ev, state) => {
      const now = Date.now();
      const elapsedSec = Math.max((now - lastTime) / 1000, 0.1);
      const currentBytes = item.getReceivedBytes();

      info.savePath = item.getSavePath() || info.savePath;
      if (info.savePath) {
        info.filename = path.basename(info.savePath);
      }
      info.receivedBytes = currentBytes;
      info.totalBytes = item.getTotalBytes();
      info.canResume = item.canResume();

      if (state === 'interrupted') {
        info.state = 'interrupted';
        info.speedBytesPerSec = 0;
      } else if (item.isPaused()) {
        info.state = 'paused';
        info.speedBytesPerSec = 0;
      } else {
        info.state = 'progressing';
        if (now - lastTime >= 250) {
          info.speedBytesPerSec = Math.max(0, Math.round((currentBytes - lastBytes) / elapsedSec));
          lastBytes = currentBytes;
          lastTime = now;
        }
      }

      if (!isPrivate) {
        this.persistDownload(info);
      }
      this.emitUpdated(false);
    });

    item.once('done', (_ev, state) => {
      info.savePath = item.getSavePath() || info.savePath;
      if (info.savePath) {
        info.filename = path.basename(info.savePath);
      }
      info.receivedBytes = item.getReceivedBytes();
      info.totalBytes = item.getTotalBytes();
      info.speedBytesPerSec = 0;
      info.completedAt = Date.now();
      info.canResume = item.canResume();

      if (state === 'completed') {
        info.state = 'completed';
        this.activeItems.delete(id);
      } else if (state === 'cancelled') {
        info.state = 'cancelled';
        this.activeItems.delete(id);
      } else {
        info.state = 'interrupted';
        if (!info.canResume) {
          this.activeItems.delete(id);
        }
      }

      if (!isPrivate) {
        this.persistDownload(info);
      }
      this.emitUpdated(true);
    });
  }

  private persistDownload(info: DownloadItemInfo): void {
    if (info.isPrivate) return;
    this.db.run(
      `INSERT INTO downloads (id, filename, url, save_path, received_bytes, total_bytes, state, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         filename = excluded.filename,
         save_path = excluded.save_path,
         received_bytes = excluded.received_bytes,
         total_bytes = excluded.total_bytes,
         state = excluded.state,
         completed_at = excluded.completed_at`,
      info.id,
      info.filename,
      info.url,
      info.savePath,
      info.receivedBytes,
      info.totalBytes,
      info.state,
      info.startedAt,
      info.completedAt ?? null
    );
  }

  public list(): DownloadItemInfo[] {
    const rows = this.db.all<DownloadRow>(
      `SELECT id, filename, url, save_path, received_bytes, total_bytes, state, started_at, completed_at
       FROM downloads
       ORDER BY started_at DESC
       LIMIT 500`
    );

    const byId = new Map<string, DownloadItemInfo>();
    for (const row of rows) {
      byId.set(row.id, rowToDownload(row));
    }
    for (const [id, info] of this.liveInfo.entries()) {
      byId.set(id, { ...info });
    }

    return Array.from(byId.values()).sort((a, b) => b.startedAt - a.startedAt);
  }

  public pause(id: string): boolean {
    const item = this.activeItems.get(id);
    if (!item || item.isPaused()) return false;
    item.pause();
    const info = this.liveInfo.get(id);
    if (info) {
      info.state = 'paused';
      info.speedBytesPerSec = 0;
      if (!info.isPrivate) this.persistDownload(info);
      this.emitUpdated(true);
    }
    return true;
  }

  public resume(id: string): boolean {
    const item = this.activeItems.get(id);
    if (!item || !item.canResume()) return false;
    item.resume();
    const info = this.liveInfo.get(id);
    if (info) {
      info.state = 'progressing';
      if (!info.isPrivate) this.persistDownload(info);
      this.emitUpdated(true);
    }
    return true;
  }

  public cancel(id: string): boolean {
    const item = this.activeItems.get(id);
    if (!item) return false;
    item.cancel();
    this.activeItems.delete(id);
    const info = this.liveInfo.get(id);
    if (info) {
      info.state = 'cancelled';
      info.speedBytesPerSec = 0;
      info.completedAt = Date.now();
      if (!info.isPrivate) this.persistDownload(info);
      this.emitUpdated(true);
    }
    return true;
  }

  public async openFile(id: string): Promise<string> {
    const info = this.findDownload(id);
    if (!info || !info.savePath) return 'Download not found';
    return shell.openPath(info.savePath);
  }

  public showInFolder(id: string): boolean {
    const info = this.findDownload(id);
    if (!info || !info.savePath) return false;
    shell.showItemInFolder(info.savePath);
    return true;
  }

  public clearHistory(): void {
    this.db.run("DELETE FROM downloads WHERE state != 'progressing'");
    for (const [id, info] of this.liveInfo.entries()) {
      if (info.state !== 'progressing' && info.state !== 'paused') {
        this.liveInfo.delete(id);
      }
    }
    this.emitUpdated(true);
  }

  public clearPrivateDownloads(): void {
    let changed = false;
    for (const [id, info] of this.liveInfo.entries()) {
      if (info.isPrivate) {
        const active = this.activeItems.get(id);
        if (active) {
          try {
            active.cancel();
          } catch {
            // ignore already finished
          }
          this.activeItems.delete(id);
        }
        this.liveInfo.delete(id);
        changed = true;
      }
    }
    if (changed) {
      this.emitUpdated(true);
    }
  }

  private findDownload(id: string): DownloadItemInfo | undefined {
    const live = this.liveInfo.get(id);
    if (live) return live;
    const row = this.db.get<DownloadRow>(
      `SELECT id, filename, url, save_path, received_bytes, total_bytes, state, started_at, completed_at
       FROM downloads WHERE id = ?`,
      id
    );
    return row ? rowToDownload(row) : undefined;
  }

  private emitUpdated(immediate: boolean): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;

    const send = () => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        this.mainWindow.webContents.send(IPC_CHANNELS.DOWNLOAD_UPDATED, this.list());
      }
    };

    if (immediate) {
      if (this.emitTimer) {
        clearTimeout(this.emitTimer);
        this.emitTimer = null;
      }
      send();
      return;
    }

    if (!this.emitTimer) {
      this.emitTimer = setTimeout(() => {
        this.emitTimer = null;
        send();
      }, 150);
    }
  }
}
