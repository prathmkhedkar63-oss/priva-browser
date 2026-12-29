import { IPC_CHANNELS } from '../shared/ipc';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, nativeTheme } from 'electron';
import type {
  FilterListInfo,
  PermissionType,
  SitePermissionRecord,
  SitePrivacySettings,
} from '../shared/types';
import { BookmarkService } from './browser/BookmarkService';
import { DownloadManager } from './browser/DownloadManager';
import { HistoryService } from './browser/HistoryService';
import { registerBrowserIpcHandlers } from './browser/ipcHandlers';
import { SettingsService } from './browser/SettingsService';
import { TabManager } from './browser/TabManager';
import { PermissionManager, type PermissionStorageAdapter } from './privacy/PermissionManager';
import { PrivacyManager, type PrivacyStorageAdapter } from './privacy/PrivacyManager';
import { registerPrivacyIpc } from './privacy/privacyIpc';
import { PrivaDatabase } from './storage/database';

function createPermissionStorage(db: PrivaDatabase): PermissionStorageAdapter {
  return {
    listPermissions(): SitePermissionRecord[] {
      const rows = db.all<{
        id: string;
        origin: string;
        permission: string;
        decision: string;
        updated_at: number;
      }>('SELECT id, origin, permission, decision, updated_at FROM site_permissions ORDER BY updated_at DESC');
      return rows.map((r) => ({
        id: r.id,
        origin: r.origin,
        permission: r.permission as PermissionType,
        decision: r.decision === 'allow' ? 'allow' : 'deny',
        updatedAt: r.updated_at,
      }));
    },
    upsertPermission(origin, permission, decision) {
      const now = Date.now();
      const existing = db.get<{ id: string }>(
        'SELECT id FROM site_permissions WHERE origin = ? AND permission = ?',
        origin,
        permission
      );
      if (existing) {
        db.run(
          'UPDATE site_permissions SET decision = ?, updated_at = ? WHERE id = ?',
          decision,
          now,
          existing.id
        );
      } else {
        db.run(
          'INSERT INTO site_permissions (id, origin, permission, decision, updated_at) VALUES (?, ?, ?, ?, ?)',
          crypto.randomUUID(),
          origin,
          permission,
          decision,
          now
        );
      }
      return this.listPermissions();
    },
    deletePermission(id: string) {
      db.run('DELETE FROM site_permissions WHERE id = ?', id);
      return this.listPermissions();
    },
  };
}

function createPrivacyStorage(
  db: PrivaDatabase,
  historyService: HistoryService,
  downloadManager: DownloadManager
): PrivacyStorageAdapter {
  const filterCacheDir = path.join(app.getPath('userData'), 'filters');
  fs.mkdirSync(filterCacheDir, { recursive: true });

  return {
    getSiteSettings(origin: string): SitePrivacySettings | null {
      const row = db.get<{
        origin: string;
        shields_enabled: number;
        block_ads: number;
        block_trackers: number;
        block_third_party_cookies: number;
      }>('SELECT * FROM site_privacy WHERE origin = ?', origin);
      if (!row) return null;
      return {
        origin: row.origin,
        shieldsEnabled: row.shields_enabled === 1,
        blockAds: row.block_ads === 1,
        blockTrackers: row.block_trackers === 1,
        blockThirdPartyCookies: row.block_third_party_cookies === 1,
      };
    },
    setSiteSettings(s: SitePrivacySettings): SitePrivacySettings {
      db.run(
        `INSERT INTO site_privacy (origin, shields_enabled, block_ads, block_trackers, block_third_party_cookies)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(origin) DO UPDATE SET
           shields_enabled = excluded.shields_enabled,
           block_ads = excluded.block_ads,
           block_trackers = excluded.block_trackers,
           block_third_party_cookies = excluded.block_third_party_cookies`,
        s.origin,
        s.shieldsEnabled ? 1 : 0,
        s.blockAds ? 1 : 0,
        s.blockTrackers ? 1 : 0,
        s.blockThirdPartyCookies ? 1 : 0
      );
      return s;
    },
    getAllowlist(): string[] {
      const rows = db.all<{ origin: string }>('SELECT origin FROM allowlist ORDER BY origin ASC');
      return rows.map((r) => r.origin);
    },
    setAllowlist(origins: string[]): void {
      const now = Date.now();
      db.transaction(() => {
        db.run('DELETE FROM allowlist');
        for (const origin of origins) {
          db.run('INSERT OR IGNORE INTO allowlist (origin, created_at) VALUES (?, ?)', origin, now);
        }
      });
    },
    getFilterLists(): FilterListInfo[] | null {
      const rows = db.all<{
        id: string;
        name: string;
        description: string;
        url: string;
        enabled: number;
        rule_count: number;
        last_updated: number;
        is_custom: number;
      }>('SELECT * FROM filter_lists');
      if (rows.length === 0) return null;
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        url: r.url,
        enabled: r.enabled === 1,
        ruleCount: r.rule_count,
        lastUpdated: r.last_updated,
        isCustom: r.is_custom === 1,
      }));
    },
    saveFilterLists(lists: FilterListInfo[]): void {
      db.transaction(() => {
        db.run('DELETE FROM filter_lists');
        for (const list of lists) {
          db.run(
            `INSERT INTO filter_lists (id, name, description, url, enabled, rule_count, last_updated, is_custom)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            list.id,
            list.name,
            list.description,
            list.url,
            list.enabled ? 1 : 0,
            list.ruleCount,
            list.lastUpdated,
            list.isCustom ? 1 : 0
          );
        }
      });
    },
    getFilterListContent(id: string): string | null {
      const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filePath = path.join(filterCacheDir, `${safeId}.txt`);
      if (!fs.existsSync(filePath)) return null;
      return fs.readFileSync(filePath, 'utf-8');
    },
    saveFilterListContent(id: string, text: string): void {
      const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filePath = path.join(filterCacheDir, `${safeId}.txt`);
      fs.writeFileSync(filePath, text, 'utf-8');
    },
    clearHistory() {
      historyService.clearRange('all');
    },
    clearDownloads() {
      downloadManager.clearHistory();
    },
  };
}

let mainWindow: BrowserWindow | null = null;
let db: PrivaDatabase | null = null;
let tabManager: TabManager | null = null;
let wipeOnExit: (() => Promise<void>) | null = null;
let wiped = false;

// Disable QUIC/HTTP3 to prevent UDP media chunk drops and buffering loops on Windows Electron
app.commandLine.appendSwitch('disable-quic');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    nativeTheme.themeSource = 'dark';
    db = new PrivaDatabase();
    const bookmarkService = new BookmarkService(db);
    const historyService = new HistoryService(db);
    const settingsService = new SettingsService(db);
    const downloadManager = new DownloadManager(db, settingsService);

    const permissionManager = new PermissionManager({
      storage: createPermissionStorage(db),
    });
    const privacyManager = new PrivacyManager({
      settings: settingsService.get(),
      permissionManager,
      storage: createPrivacyStorage(db, historyService, downloadManager),
    });

    wipeOnExit = async () => {
      if (!settingsService.get().privacy.wipeOnExit) return;
      await privacyManager.clearBrowsingData({
        history: true,
        cookies: true,
        cache: true,
        downloads: true,
      });
    };

    privacyManager.configureDnsOverHttps(app);

    const isMobilePreview =
      process.argv.includes('--mobile-preview') || process.env.PRIVA_MOBILE_PREVIEW === '1';

    mainWindow = new BrowserWindow({
      width: isMobilePreview ? 420 : 1360,
      height: isMobilePreview ? 880 : 860,
      minWidth: isMobilePreview ? 360 : 900,
      minHeight: isMobilePreview ? 640 : 600,
      frame: false,
      titleBarStyle: 'hidden',
      autoHideMenuBar: isMobilePreview ? true : false,
      title: isMobilePreview ? 'PRIVA Mobile Browser' : 'PRIVA',
      backgroundColor: '#000000',
      icon: path.join(__dirname, '../../assets/priva-icon.png'),
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });

    const emitToRenderer = (channel: string, payload: unknown) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channel, payload);
      }
    };

    permissionManager.setRendererEmitter(emitToRenderer);
    privacyManager.setRendererEmitter(emitToRenderer);
    downloadManager.setMainWindow(mainWindow);

    tabManager = new TabManager({
      mainWindow,
      historyService,
      settingsService,
      downloadManager,
      mobileMode: isMobilePreview,
      onSessionCreated: (sess, isPrivate) => {
        privacyManager.attachToSession(sess, { isPrivate });
      },
      shouldAllowPopup: (origin) => {
        const settings = settingsService.get();
        if (!settings.security.blockPopups) return true;
        return permissionManager.checkPermission(null, 'popups', origin);
      },
    });

    privacyManager.attachCertificateErrorHandler(app);

    app.on('web-contents-created', (_event, contents) => {
      if (mainWindow && contents.id === mainWindow.webContents.id) return;
      privacyManager.applyWebPreferencesToWebContents(contents);
    });

    registerBrowserIpcHandlers({
      mainWindow,
      tabManager,
      bookmarkService,
      historyService,
      settingsService,
      downloadManager,
      onSettingsUpdated: (nextSettings) => {
        privacyManager.updateSettings(nextSettings, app);
      },
    });

    registerPrivacyIpc(privacyManager, permissionManager);

    // Auto-update enabled HTTPS filter lists if older than 7 days
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const needsFilterRefresh = privacyManager
      .getFilterLists()
      .some((l) => l.enabled && l.url.startsWith('https://') && Date.now() - (l.lastUpdated || 0) > sevenDaysMs);
    if (needsFilterRefresh) {
      void privacyManager.updateFilterLists().catch(() => {});
    }

    const devServerUrl = process.env.VITE_DEV_SERVER_URL;
    if (isMobilePreview) {
      mainWindow.setMenuBarVisibility(false);
      mainWindow.setMenu(null);
      await mainWindow.loadFile(path.join(__dirname, '../../dist-mobile/index.html'), {
        query: { mobilePreview: '1' },
      });
    } else if (devServerUrl) {
      await mainWindow.loadURL(devServerUrl);
    } else {
      await mainWindow.loadFile(path.join(__dirname, '../../dist-renderer/index.html'));
    }

    mainWindow.once('ready-to-show', () => {
      mainWindow?.show();
    });

    const initialSettings = settingsService.get();
    const initialUrl =
      initialSettings.general.startupMode === 'homepage'
        ? initialSettings.general.homepage || 'priva://newtab'
        : 'priva://newtab';
    tabManager.getAllowlist = () => privacyManager.getAllowlist().map((o) => o.toLowerCase());
    tabManager.onYouTubeStatus = (status, message) => {
      privacyManager.recordYouTubePlayerStatus(status, message);
    };
    const lastToast: Record<string, number> = {};
    tabManager.onPageEvent = (kind) => {
      if (kind === 'ad') return;
      const now = Date.now();
      if (now - (lastToast[kind] ?? 0) < 8000) return;
      lastToast[kind] = now;
      emitToRenderer(IPC_CHANNELS.APP_NOTIFICATION, {
        id: `pg-${now}`,
        type: 'success',
        title: 'Cookie banner rejected',
        message: 'Consent prompt declined.',
        timestamp: now,
      });
    };
    await wipeOnExit?.().catch(() => {}); // clears leftovers after a crash/kill
    const restored =
      initialSettings.general.startupMode === 'restore' ? tabManager.restoreSessionTabs() : false;
    if (!restored) {
      await tabManager.create({ url: initialUrl, active: true });
    }
    setTimeout(() => {
      tabManager?.warmUpNormalSession();
    }, 350);
  });

  app.on('before-quit', async (event) => {
    if (wipeOnExit && !wiped) {
      wiped = true;
      event.preventDefault();
      try {
        await tabManager?.cleanup();
        await wipeOnExit();
      } catch {
        // Ignore wipe errors on exit
      }
      app.quit();
      return;
    }
    try {
      await tabManager?.cleanup();
    } catch {
      // Ignore cleanup errors on exit
    }
    try {
      db?.close();
    } catch {
      // Ignore DB close errors on exit
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
