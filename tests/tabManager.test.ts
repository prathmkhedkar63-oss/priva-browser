import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrowserWindow } from 'electron';

const mockSessions = new Map<string, ReturnType<typeof createMockSession>>();

function createMockSession() {
  return {
    clearStorageData: vi.fn().mockResolvedValue(undefined),
    clearCache: vi.fn().mockResolvedValue(undefined),
  };
}

vi.mock('electron', () => {
  class MockWebContentsView {
    public webContents = {
      on: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      loadURL: vi.fn().mockResolvedValue(undefined),
      setAudioMuted: vi.fn(),
      executeJavaScript: vi.fn().mockResolvedValue(undefined),
      isDestroyed: vi.fn(() => false),
      close: vi.fn(),
      stop: vi.fn(),
      reload: vi.fn(),
      openDevTools: vi.fn(),
      getURL: vi.fn(() => 'https://example.com'),
      navigationHistory: {
        canGoBack: vi.fn(() => false),
        canGoForward: vi.fn(() => false),
        goBack: vi.fn(),
        goForward: vi.fn(),
      },
    };
    public setBounds = vi.fn();
    public setVisible = vi.fn();
  }

  return {
    WebContentsView: MockWebContentsView,
    session: {
      fromPartition: vi.fn((partition: string) => {
        let sess = mockSessions.get(partition);
        if (!sess) {
          sess = createMockSession();
          mockSessions.set(partition, sess);
        }
        return sess;
      }),
    },
    Menu: {
      buildFromTemplate: vi.fn(() => ({ popup: vi.fn() })),
    },
    clipboard: {
      writeText: vi.fn(),
    },
  };
});

import { HistoryService } from '../src/main/browser/HistoryService';
import { SettingsService } from '../src/main/browser/SettingsService';
import { TabManager } from '../src/main/browser/TabManager';
import type { DownloadManager } from '../src/main/browser/DownloadManager';
import { PrivaDatabase } from '../src/main/storage/database';

function createMockMainWindow(): BrowserWindow {
  return {
    isDestroyed: () => false,
    contentView: {
      addChildView: vi.fn(),
      removeChildView: vi.fn(),
    },
    webContents: {
      isDestroyed: () => false,
      send: vi.fn(),
    },
  } as unknown as BrowserWindow;
}

describe('TabManager', () => {
  let db: PrivaDatabase;
  let manager: TabManager;

  beforeEach(() => {
    mockSessions.clear();
    db = new PrivaDatabase(':memory:');
    const historyService = new HistoryService(db);
    const settingsService = new SettingsService(db);
    const downloadManager = {
      attachSession: vi.fn(),
      clearPrivateDownloads: vi.fn(),
    } as unknown as DownloadManager;

    manager = new TabManager({
      mainWindow: createMockMainWindow(),
      historyService,
      settingsService,
      downloadManager,
    });
  });

  afterEach(() => {
    db.close();
  });

  it('creates tabs, switches active tab, and creates a fallback newtab when closing the last tab', () => {
    const t1 = manager.create({ url: 'priva://newtab' });
    const t2 = manager.create({ url: 'https://example.com' });

    expect(manager.list()).toHaveLength(2);
    expect(manager.getActiveTab()?.id).toBe(t2.id);

    manager.switch(t1.id);
    expect(manager.getActiveTab()?.id).toBe(t1.id);

    manager.close(t1.id);
    expect(manager.list()).toHaveLength(1);
    expect(manager.getActiveTab()?.id).toBe(t2.id);

    manager.close(t2.id);
    expect(manager.list()).toHaveLength(1);
    expect(manager.getActiveTab()?.url).toBe('priva://newtab');
  });

  it('restores closed non-private external tabs and ignores private tabs', () => {
    const t1 = manager.create({ url: 'https://eff.org' });
    const priv = manager.create({ url: 'https://private.example.com', isPrivate: true });

    expect(priv.isPrivate).toBe(true);
    manager.close(priv.id);
    manager.close(t1.id);

    const restored = manager.restoreClosed();
    expect(restored).not.toBeNull();
    expect(restored?.url).toBe('https://eff.org/');
    expect(restored?.isPrivate).toBe(false);

    // Private tab was not pushed onto closedTabs
    expect(manager.restoreClosed()).toBeNull();
  });

  it('supports pinning (grouped left), muting, duplicating, and reordering', () => {
    const t1 = manager.create({ url: 'priva://newtab' });
    const t2 = manager.create({ url: 'https://example.com' });
    const t3 = manager.create({ url: 'https://duckduckgo.com' });

    // Pin t3 -> should move to index 0
    const afterPin = manager.pin(t3.id);
    expect(afterPin[0].id).toBe(t3.id);
    expect(afterPin[0].isPinned).toBe(true);

    // Mute t2
    const afterMute = manager.mute(t2.id);
    expect(afterMute.find((t) => t.id === t2.id)?.isMuted).toBe(true);

    // Duplicate t2
    const dup = manager.duplicate(t2.id);
    expect(dup).not.toBeNull();
    expect(dup?.url).toBe('https://example.com/');
    expect(dup?.id).not.toBe(t2.id);

    // Reorder index 1 to index 2
    const beforeReorder = manager.list().map((t) => t.id);
    const afterReorder = manager.reorder(1, 2).map((t) => t.id);
    expect(afterReorder[2]).toBe(beforeReorder[1]);
    expect(afterReorder[1]).toBe(beforeReorder[2]);
    expect(t1.id).toBeTruthy();
  });

  it('isolates private sessions from normal sessions', () => {
    const normalSess = manager.getNormalSession();
    const privateSess = manager.getPrivateSession();

    expect(normalSess).not.toBe(privateSess);
    expect(mockSessions.has('persist:priva-default')).toBe(true);
    const privateKeys = Array.from(mockSessions.keys()).filter((k) =>
      k.startsWith('priva-private-')
    );
    expect(privateKeys).toHaveLength(1);
  });

  it('destroys WebContentsView on internal navigation and mutes/pauses background tabs on switch', () => {
    const t1 = manager.create({ url: 'https://www.youtube.com/watch?v=1', active: true });
    const t2 = manager.create({ url: 'https://example.com', active: false });

    const views = (manager as unknown as {
      views: Map<string, { webContents: { setAudioMuted: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn>; executeJavaScript: ReturnType<typeof vi.fn> } }>;
    }).views;
    const v1 = views.get(t1.id)!;

    // Switching away from t1 mutes and pauses media
    manager.switch(t2.id);
    expect(v1.webContents.setAudioMuted).toHaveBeenCalledWith(true);
    expect(v1.webContents.executeJavaScript).toHaveBeenCalled();

    // Switching back unmutes t1
    manager.switch(t1.id);
    expect(v1.webContents.setAudioMuted).toHaveBeenLastCalledWith(false);

    // Navigating t1 to internal priva://newtab (e.g. Panic Wipe) destroys the WebContentsView
    manager.navigate(t1.id, 'priva://newtab');
    expect(v1.webContents.stop).toHaveBeenCalled();
    expect(v1.webContents.close).toHaveBeenCalled();
    expect(views.has(t1.id)).toBe(false);
  });
});
