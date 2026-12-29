import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { app, dialog, ipcMain, type BrowserWindow } from 'electron';
import { SEARCH_ENGINES } from '../../shared/defaults';
import { exportHistoryJson, parseHistoryImport } from '../../shared/historyTransfer';
import { IPC_CHANNELS, isValidHttpOrInternalUrl } from '../../shared/ipc';
import type {
  PerformanceMetrics,
  PrivaSettings,
  SearchSuggestion,
  ShortcutItem,
} from '../../shared/types';
import type { BookmarkService } from './BookmarkService';
import type { DownloadManager } from './DownloadManager';
import type { HistoryService } from './HistoryService';
import type { SettingsService } from './SettingsService';
import type { TabManager } from './TabManager';

export interface BrowserIpcDeps {
  mainWindow: BrowserWindow;
  tabManager: TabManager;
  bookmarkService: BookmarkService;
  historyService: HistoryService;
  settingsService: SettingsService;
  downloadManager: DownloadManager;
  onSettingsUpdated?: (settings: PrivaSettings) => void;
}

function isNonEmptyString(value: unknown, maxLength = 4096): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Registers all browser-engine IPC handlers for window, views, tabs, search,
 * bookmarks, history, downloads, settings, shortcuts, media pickers, and performance.
 */
export function registerBrowserIpcHandlers(deps: BrowserIpcDeps): void {
  const {
    mainWindow,
    tabManager,
    bookmarkService,
    historyService,
    settingsService,
    downloadManager,
    onSettingsUpdated,
  } = deps;

  // Window controls
  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    mainWindow.minimize();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_MAXIMIZE, () => {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return mainWindow.isMaximized();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, () => {
    mainWindow.close();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_IS_MAXIMIZED, () => {
    return mainWindow.isMaximized();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_TOGGLE_FULLSCREEN, () => {
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
    return mainWindow.isFullScreen();
  });

  // WebContentsView layout bounds
  ipcMain.handle(IPC_CHANNELS.VIEW_SET_BOUNDS, (_event, bounds: unknown) => {
    if (!isPlainObject(bounds)) return;
    const { x, y, width, height } = bounds;
    if (
      typeof x === 'number' &&
      typeof y === 'number' &&
      typeof width === 'number' &&
      typeof height === 'number'
    ) {
      tabManager.setBounds({ x, y, width, height });
    }
  });

  ipcMain.handle(IPC_CHANNELS.VIEW_SET_VISIBLE, (_event, visible: unknown) => {
    if (typeof visible === 'boolean') {
      tabManager.setVisible(visible);
    }
  });

  ipcMain.handle(IPC_CHANNELS.VIEW_SET_SPLIT, (_event, tabId: unknown) => {
    if (tabId === null || typeof tabId === 'string') {
      tabManager.setSplitTab(tabId);
    }
  });

  ipcMain.handle(IPC_CHANNELS.TAB_EXEC_MEDIA, (_event, tabId: unknown, cmd: unknown) => {
    if (typeof tabId !== 'string' || !isPlainObject(cmd)) return false;
    const action = cmd.action;
    if (
      action !== 'toggle-pure-audio' &&
      action !== 'set-speed' &&
      action !== 'set-eq' &&
      action !== 'set-gain' &&
      action !== 'next-track' &&
      action !== 'prev-track' &&
      action !== 'toggle-play' &&
      action !== 'pause'
    ) {
      return false;
    }
    const value =
      typeof cmd.value === 'string' || typeof cmd.value === 'number' || typeof cmd.value === 'boolean'
        ? cmd.value
        : undefined;
    return tabManager.executeMediaCommand(tabId, { action, value });
  });

  // Tab management
  ipcMain.handle(IPC_CHANNELS.TAB_LIST, () => tabManager.list());

  ipcMain.handle(
    IPC_CHANNELS.TAB_CREATE,
    (_event, opts?: { url?: unknown; isPrivate?: unknown; active?: unknown }) => {
      const safeOpts: { url?: string; isPrivate?: boolean; active?: boolean } = {};
      if (opts && isPlainObject(opts)) {
        if (opts.url !== undefined && isValidHttpOrInternalUrl(opts.url)) {
          safeOpts.url = opts.url;
        }
        if (typeof opts.isPrivate === 'boolean') {
          safeOpts.isPrivate = opts.isPrivate;
        }
        if (typeof opts.active === 'boolean') {
          safeOpts.active = opts.active;
        }
      }
      return tabManager.create(safeOpts);
    }
  );

  ipcMain.handle(IPC_CHANNELS.TAB_CLOSE, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.close(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_SWITCH, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.switch(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_REORDER, (_event, fromIndex: unknown, toIndex: unknown) => {
    if (
      typeof fromIndex !== 'number' ||
      typeof toIndex !== 'number' ||
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex)
    ) {
      return tabManager.list();
    }
    return tabManager.reorder(fromIndex, toIndex);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_DUPLICATE, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return null;
    return tabManager.duplicate(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_PIN, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.pin(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_MUTE, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.mute(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_RESTORE_CLOSED, () => tabManager.restoreClosed());

  ipcMain.handle(IPC_CHANNELS.TAB_NAVIGATE, (_event, tabId: unknown, input: unknown) => {
    if (!isNonEmptyString(tabId, 128) || !isNonEmptyString(input, 4096)) {
      return tabManager.list();
    }
    return tabManager.navigate(tabId, input);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_BACK, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.back(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_FORWARD, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.forward(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_RELOAD, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.reload(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_STOP, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.stop(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_HOME, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    return tabManager.home(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_DEVTOOLS, (_event, tabId: unknown) => {
    if (isNonEmptyString(tabId, 128)) {
      tabManager.openDevTools(tabId);
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.TAB_FIND,
    (
      _event,
      tabId: unknown,
      query: unknown,
      opts?: { forward?: unknown; findNext?: unknown }
    ) => {
      if (!isNonEmptyString(tabId, 128) || typeof query !== 'string') return;
      const safeOpts = isPlainObject(opts)
        ? {
            forward: typeof opts.forward === 'boolean' ? opts.forward : undefined,
            findNext: typeof opts.findNext === 'boolean' ? opts.findNext : undefined,
          }
        : undefined;
      tabManager.findInPage(tabId, query, safeOpts);
    }
  );

  ipcMain.handle(IPC_CHANNELS.TAB_STOP_FIND, (_event, tabId: unknown) => {
    if (isNonEmptyString(tabId, 128)) {
      tabManager.stopFindInPage(tabId);
    }
  });

  ipcMain.handle(IPC_CHANNELS.TAB_SET_ZOOM, (_event, tabId: unknown, zoomFactor: unknown) => {
    if (!isNonEmptyString(tabId, 128) || typeof zoomFactor !== 'number' || !Number.isFinite(zoomFactor)) {
      return tabManager.list();
    }
    return tabManager.setZoom(tabId, zoomFactor);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_PRINT, (_event, tabId: unknown) => {
    if (isNonEmptyString(tabId, 128)) {
      tabManager.printPage(tabId);
    }
  });

  ipcMain.handle(IPC_CHANNELS.TAB_SAVE_PDF, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return { cancelled: true };
    return tabManager.saveAsPdf(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_SET_GROUP, (_event, tabId: unknown, group: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return tabManager.list();
    if (group === null || group === undefined) {
      return tabManager.setGroup(tabId, null);
    }
    if (
      isPlainObject(group) &&
      isNonEmptyString(group.id, 128) &&
      typeof group.name === 'string' &&
      typeof group.color === 'string'
    ) {
      return tabManager.setGroup(tabId, {
        id: group.id,
        name: group.name.slice(0, 64),
        color: group.color.slice(0, 32),
      });
    }
    return tabManager.list();
  });

  ipcMain.handle(IPC_CHANNELS.TAB_READER_EXTRACT, (_event, tabId: unknown) => {
    if (!isNonEmptyString(tabId, 128)) return null;
    return tabManager.extractReader(tabId);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_SET_DESKTOP_MODE, (_event, tabId: unknown, enabled: unknown) => {
    if (!isNonEmptyString(tabId, 128) || typeof enabled !== 'boolean') {
      return tabManager.list();
    }
    return tabManager.setDesktopMode(tabId, enabled);
  });

  ipcMain.handle(IPC_CHANNELS.TAB_SET_BACKGROUND_PLAY, (_event, tabId: unknown, enabled: unknown) => {
    if (!isNonEmptyString(tabId, 128) || typeof enabled !== 'boolean') {
      return tabManager.list();
    }
    return tabManager.setBackgroundPlay(tabId, enabled);
  });

  // Search suggestions (local bookmarks + history + DuckDuckGo autocomplete)
  ipcMain.handle(IPC_CHANNELS.SEARCH_SUGGESTIONS, async (_event, query: unknown) => {
    if (typeof query !== 'string') return [];
    const trimmed = query.trim().slice(0, 512);
    if (!trimmed) return [];

    const suggestions: SearchSuggestion[] = [];
    const seenUrls = new Set<string>();

    for (const bm of bookmarkService.search(trimmed, 4)) {
      if (!seenUrls.has(bm.url)) {
        seenUrls.add(bm.url);
        suggestions.push({ type: 'bookmark', title: bm.title, url: bm.url });
      }
    }

    for (const hist of historyService.search(trimmed, 5)) {
      if (!seenUrls.has(hist.url)) {
        seenUrls.add(hist.url);
        suggestions.push({ type: 'history', title: hist.title, url: hist.url });
      }
    }

    const settings = settingsService.get();
    const engine = SEARCH_ENGINES[settings.general.searchEngine];
    if (settings.privacy.searchSuggestions && engine?.id === 'duckduckgo' && engine.suggestUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);
        const suggestUrl = engine.suggestUrl.replace('{query}', encodeURIComponent(trimmed));
        const res = await fetch(suggestUrl, { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          const data = (await res.json()) as unknown;
          if (Array.isArray(data) && Array.isArray(data[1])) {
            for (const item of data[1].slice(0, 5)) {
              if (typeof item === 'string' && item.trim()) {
                const searchUrl = engine.searchUrl.replace('{query}', encodeURIComponent(item));
                if (!seenUrls.has(searchUrl)) {
                  seenUrls.add(searchUrl);
                  suggestions.push({ type: 'search', title: item, url: searchUrl });
                }
              }
            }
          }
        }
      } catch {
        // Offline or timed out — return local suggestions only
      }
    }

    return suggestions.slice(0, 10);
  });

  // Bookmarks
  ipcMain.handle(IPC_CHANNELS.BOOKMARK_LIST, () => bookmarkService.list());

  ipcMain.handle(
    IPC_CHANNELS.BOOKMARK_ADD,
    (_event, item: { title?: unknown; url?: unknown; folder?: unknown; favicon?: unknown }) => {
      if (!isPlainObject(item) || !isValidHttpOrInternalUrl(item.url)) {
        throw new Error('Invalid bookmark payload');
      }
      return bookmarkService.add({
        title: typeof item.title === 'string' ? item.title : item.url,
        url: item.url,
        folder: typeof item.folder === 'string' ? item.folder : undefined,
        favicon: typeof item.favicon === 'string' ? item.favicon : undefined,
      });
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BOOKMARK_UPDATE,
    (_event, id: unknown, patch: { title?: unknown; url?: unknown; folder?: unknown }) => {
      if (!isNonEmptyString(id, 128) || !isPlainObject(patch)) return null;
      if (patch.url !== undefined && !isValidHttpOrInternalUrl(patch.url)) {
        throw new Error('Invalid bookmark URL');
      }
      return bookmarkService.update(id, {
        title: typeof patch.title === 'string' ? patch.title : undefined,
        url: typeof patch.url === 'string' ? patch.url : undefined,
        folder: typeof patch.folder === 'string' ? patch.folder : undefined,
      });
    }
  );

  ipcMain.handle(IPC_CHANNELS.BOOKMARK_DELETE, (_event, id: unknown) => {
    if (!isNonEmptyString(id, 128)) return false;
    return bookmarkService.delete(id);
  });

  ipcMain.handle(IPC_CHANNELS.BOOKMARK_IMPORT, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Bookmarks (HTML)',
      filters: [{ name: 'HTML Bookmarks', extensions: ['html', 'htm'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { imported: [], cancelled: true };
    }
    const html = await fs.readFile(result.filePaths[0], 'utf8');
    const imported = bookmarkService.importFromHtml(html);
    return { imported, cancelled: false };
  });

  ipcMain.handle(IPC_CHANNELS.BOOKMARK_EXPORT, async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Bookmarks (HTML)',
      defaultPath: 'priva-bookmarks.html',
      filters: [{ name: 'HTML Bookmarks', extensions: ['html'] }],
    });
    if (result.canceled || !result.filePath) {
      return { cancelled: true };
    }
    await fs.writeFile(result.filePath, bookmarkService.exportToHtml(), 'utf8');
    return { filePath: result.filePath, cancelled: false };
  });

  // History
  ipcMain.handle(IPC_CHANNELS.HISTORY_LIST, (_event, limit?: unknown) => {
    const safeLimit = typeof limit === 'number' && Number.isFinite(limit) ? limit : 500;
    return historyService.list(safeLimit);
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_SEARCH, (_event, query: unknown) => {
    if (typeof query !== 'string') return [];
    return historyService.search(query);
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_DELETE, (_event, id: unknown) => {
    if (!isNonEmptyString(id, 128)) return false;
    return historyService.delete(id);
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_CLEAR_RANGE, (_event, range: unknown) => {
    if (range !== 'hour' && range !== 'day' && range !== 'week' && range !== 'all') {
      return 0;
    }
    return historyService.clearRange(range);
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_IMPORT, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Browsing History (JSON)',
      filters: [{ name: 'JSON History Backup', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return { imported: 0 };

    const filePath = result.filePaths[0];
    const { size } = await fs.stat(filePath);
    if (size > 10 * 1024 * 1024) {
      throw new Error('History backup exceeds the 10 MB import limit.');
    }
    const json = await fs.readFile(filePath, 'utf8');
    const entries = parseHistoryImport(json);
    return { imported: historyService.importEntries(entries) };
  });

  ipcMain.handle(IPC_CHANNELS.HISTORY_EXPORT, async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Browsing History (JSON)',
      defaultPath: 'priva-history.json',
      filters: [{ name: 'JSON History Backup', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { exported: false };

    await fs.writeFile(result.filePath, exportHistoryJson(historyService.exportEntries()), 'utf8');
    return { exported: true, path: result.filePath };
  });

  // Downloads
  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_LIST, () => downloadManager.list());

  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_PAUSE, (_event, id: unknown) => {
    if (!isNonEmptyString(id, 128)) return false;
    return downloadManager.pause(id);
  });

  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_RESUME, (_event, id: unknown) => {
    if (!isNonEmptyString(id, 128)) return false;
    return downloadManager.resume(id);
  });

  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_CANCEL, (_event, id: unknown) => {
    if (!isNonEmptyString(id, 128)) return false;
    return downloadManager.cancel(id);
  });

  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_OPEN_FILE, (_event, id: unknown) => {
    if (!isNonEmptyString(id, 128)) return 'Invalid download ID';
    return downloadManager.openFile(id);
  });

  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_SHOW_IN_FOLDER, (_event, id: unknown) => {
    if (!isNonEmptyString(id, 128)) return false;
    return downloadManager.showInFolder(id);
  });

  ipcMain.handle(IPC_CHANNELS.DOWNLOAD_CLEAR_HISTORY, () => {
    downloadManager.clearHistory();
  });

  // Settings & Shortcuts
  const notifySettingsUpdated = (next: PrivaSettings): void => {
    onSettingsUpdated?.(next);
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.SETTINGS_UPDATED, next);
    }
  };

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => settingsService.get());

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, (_event, patch: unknown) => {
    if (!isPlainObject(patch)) {
      throw new Error('Settings patch must be an object');
    }
    const updated = settingsService.update(patch);
    tabManager.applyPageScriptToAllTabs();
    notifySettingsUpdated(updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET, () => {
    const reset = settingsService.reset();
    notifySettingsUpdated(reset);
    return reset;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_EXPORT, async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export PRIVA Settings',
      defaultPath: 'priva-settings.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) {
      return { cancelled: true };
    }
    await fs.writeFile(result.filePath, settingsService.exportJson(), 'utf8');
    return { filePath: result.filePath, cancelled: false };
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_IMPORT, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import PRIVA Settings',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true };
    }
    const json = await fs.readFile(result.filePaths[0], 'utf8');
    const imported = settingsService.importJson(json);
    notifySettingsUpdated(imported);
    return { settings: imported, cancelled: false };
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SELECT_DOWNLOAD_DIR, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Download Directory',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { cancelled: true };
    }
    const dir = result.filePaths[0];
    const updated = settingsService.update({ general: { downloadDirectory: dir } });
    notifySettingsUpdated(updated);
    return { path: dir, cancelled: false };
  });

  ipcMain.handle(IPC_CHANNELS.SHORTCUTS_GET, () => settingsService.getShortcuts());

  ipcMain.handle(IPC_CHANNELS.SHORTCUTS_SAVE, (_event, items: unknown) => {
    if (!Array.isArray(items)) return settingsService.getShortcuts();
    return settingsService.saveShortcuts(items as ShortcutItem[]);
  });

  // Media file pickers
  ipcMain.handle(IPC_CHANNELS.MEDIA_PICK_LOCAL_FILE, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Open Media File',
      properties: ['openFile'],
      filters: [
        {
          name: 'Media Files',
          extensions: ['mp4', 'webm', 'mkv', 'mov', 'avi', 'ogv', 'mp3', 'wav', 'ogg', 'flac'],
        },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return pathToFileURL(result.filePaths[0]).toString();
  });

  ipcMain.handle(IPC_CHANNELS.MEDIA_PICK_SUBTITLE_FILE, async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Open Subtitle File',
      properties: ['openFile'],
      filters: [{ name: 'Subtitles', extensions: ['vtt', 'srt'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return pathToFileURL(result.filePaths[0]).toString();
  });

  // Performance metrics
  ipcMain.handle(IPC_CHANNELS.PERFORMANCE_GET_METRICS, (): PerformanceMetrics => {
    const metrics = app.getAppMetrics();
    let cpuPercent = 0;
    let totalWorkingSetKB = 0;
    let totalPrivateKB = 0;

    for (const proc of metrics) {
      cpuPercent += proc.cpu.percentCPUUsage;
      totalWorkingSetKB += proc.memory.workingSetSize;
      totalPrivateKB += proc.memory.privateBytes ?? proc.memory.workingSetSize;
    }

    return {
      cpuPercent: Math.round(cpuPercent * 10) / 10,
      memoryMB: Math.round((totalWorkingSetKB / 1024) * 10) / 10,
      totalPrivateMemoryMB: Math.round((totalPrivateKB / 1024) * 10) / 10,
      activeTabs: tabManager.list().length,
      processCount: metrics.length,
      timestamp: Date.now(),
    };
  });
}
