import React, { useState } from 'react';
import {
  Plus,
  X,
  Pin,
  Loader2,
  Volume2,
  VolumeX,
  Globe,
  Shield,
  EyeOff,
  Copy,
  RotateCw,
  RotateCcw,
} from 'lucide-react';
import type { TabInfo } from '../../shared/types';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';

export interface TabBarProps {
  tabs: TabInfo[];
  compactMode?: boolean;
  onSelectTab?: (tabId: string) => void;
  onCloseTab?: (tabId: string) => void;
  onCreateTab?: (isPrivate?: boolean) => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  compactMode = false,
  onSelectTab,
  onCloseTab,
  onCreateTab,
}) => {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [menuState, setMenuState] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    tab: TabInfo | null;
  }>({ isOpen: false, x: 0, y: 0, tab: null });

  const handleSelect = (tabId: string) => {
    if (onSelectTab) {
      onSelectTab(tabId);
    } else {
      void window.priva.tabs.switch(tabId);
    }
  };

  const handleClose = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    if (onCloseTab) {
      onCloseTab(tabId);
    } else {
      void window.priva.tabs.close(tabId);
    }
  };

  const handleCreate = (isPrivate = false) => {
    if (onCreateTab) {
      onCreateTab(isPrivate);
    } else {
      void window.priva.tabs.create({ isPrivate, active: true });
    }
  };

  const handleMuteToggle = (e: React.MouseEvent, tabId: string) => {
    e.stopPropagation();
    void window.priva.tabs.mute(tabId);
  };

  const handleContextMenu = (e: React.MouseEvent, tab: TabInfo) => {
    e.preventDefault();
    setMenuState({
      isOpen: true,
      x: e.clientX,
      y: e.clientY,
      tab,
    });
  };

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (toIndex: number) => {
    if (draggedIndex !== null && draggedIndex !== toIndex) {
      void window.priva.tabs.reorder(draggedIndex, toIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const menuItems: ContextMenuItem[] = menuState.tab
    ? [
        {
          id: 'reload',
          label: 'Reload',
          icon: <RotateCw className="w-3.5 h-3.5" />,
          onClick: () => void window.priva.tabs.reload(menuState.tab!.id),
        },
        {
          id: 'duplicate',
          label: 'Duplicate',
          icon: <Copy className="w-3.5 h-3.5" />,
          onClick: () => void window.priva.tabs.duplicate(menuState.tab!.id),
        },
        {
          id: 'pin',
          label: menuState.tab.isPinned ? 'Unpin Tab' : 'Pin Tab',
          icon: <Pin className="w-3.5 h-3.5" />,
          onClick: () => void window.priva.tabs.pin(menuState.tab!.id),
        },
        {
          id: 'mute',
          label: menuState.tab.isMuted ? 'Unmute Tab' : 'Mute Tab',
          icon: menuState.tab.isMuted ? (
            <Volume2 className="w-3.5 h-3.5" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" />
          ),
          onClick: () => void window.priva.tabs.mute(menuState.tab!.id),
        },
        { id: 'div-1', divider: true },
        {
          id: 'restore',
          label: 'Restore Closed Tab',
          icon: <RotateCcw className="w-3.5 h-3.5" />,
          onClick: () => void window.priva.tabs.restoreClosed(),
        },
        {
          id: 'close',
          label: 'Close Tab',
          icon: <X className="w-3.5 h-3.5" />,
          danger: true,
          onClick: () => void window.priva.tabs.close(menuState.tab!.id),
        },
      ]
    : [];

  return (
    <div
      className={`w-full flex items-center gap-1 px-2 border-b border-[var(--priva-border)] bg-[var(--priva-bg)] select-none overflow-x-auto ${
        compactMode ? 'h-8' : 'h-10'
      }`}
    >
      <div className="flex items-center gap-1 flex-1 min-w-0 overflow-x-auto no-scrollbar">
        {tabs.map((tab, index) => {
          const isDragOver = dragOverIndex === index && draggedIndex !== index;
          const isInternal = tab.url.startsWith('priva://');

          return (
            <div
              key={tab.id}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDrop={() => handleDrop(index)}
              onDragEnd={handleDragEnd}
              onClick={() => handleSelect(tab.id)}
              onContextMenu={(e) => handleContextMenu(e, tab)}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  void window.priva.tabs.close(tab.id);
                }
              }}
              title={tab.title || tab.url}
              className={`group relative flex items-center gap-2 rounded-xl cursor-pointer transition-all shrink-0 ${
                compactMode ? 'h-6 px-2' : 'h-8 px-2.5'
              } ${
                tab.isPinned ? 'w-10 justify-center' : 'min-w-[130px] max-w-[220px] flex-1'
              } ${
                tab.isPrivate
                  ? tab.active
                    ? 'bg-purple-950/60 border border-purple-500/50 text-purple-100 shadow-sm shadow-purple-500/15'
                    : 'bg-purple-950/25 border border-purple-500/20 text-purple-200/80 hover:bg-purple-950/40'
                  : tab.active
                  ? 'bg-[var(--priva-surface-elevated)] border border-[var(--priva-border)] text-[var(--priva-text)] shadow-md'
                  : 'bg-transparent border border-transparent text-[var(--priva-text-muted)] hover:bg-[var(--priva-surface)]/60 hover:text-[var(--priva-text)]'
              } ${isDragOver ? 'ring-2 ring-purple-500/70' : ''}`}
            >
              {/* Active top accent indicator */}
              {tab.active && (
                <span
                  style={{
                    backgroundColor: tab.isPrivate ? '#A855F7' : 'var(--priva-accent)',
                  }}
                  className="absolute top-0 left-2 right-2 h-[2px] rounded-full"
                />
              )}

              {/* Favicon / Spinner / Private Icon */}
              <div className="w-4 h-4 flex items-center justify-center shrink-0">
                {tab.isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 animate-spin" />
                ) : tab.isPrivate ? (
                  <EyeOff className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                ) : tab.favicon ? (
                  <img
                    src={tab.favicon}
                    alt=""
                    className="w-3.5 h-3.5 rounded-sm object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : isInternal ? (
                  <Shield className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-[var(--priva-text-muted)]" />
                )}
              </div>

              {/* Pin indicator */}
              {tab.isPinned && !tab.isLoading && (
                <Pin className="w-2.5 h-2.5 text-purple-400 absolute bottom-0.5 right-0.5" />
              )}

              {/* Title */}
              {!tab.isPinned && (
                <span className="text-xs font-medium truncate flex-1">
                  {tab.title || 'New Tab'}
                </span>
              )}

              {/* Audio / Mute toggle */}
              {!tab.isPinned && (tab.isAudible || tab.isMuted) && (
                <button
                  type="button"
                  onClick={(e) => handleMuteToggle(e, tab.id)}
                  title={tab.isMuted ? 'Unmute tab' : 'Mute tab'}
                  className="p-0.5 rounded hover:bg-purple-500/20 text-purple-400 shrink-0 transition-colors"
                >
                  {tab.isMuted ? (
                    <VolumeX className="w-3 h-3" />
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                </button>
              )}

              {/* Close button */}
              {!tab.isPinned && (
                <button
                  type="button"
                  onClick={(e) => handleClose(e, tab.id)}
                  title="Close tab"
                  aria-label="Close tab"
                  className="opacity-60 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--priva-surface-elevated)] hover:text-[var(--priva-text)] shrink-0 transition-all"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Create Tab & Create Private Tab */}
      <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-[var(--priva-border)]">
        <button
          type="button"
          onClick={() => handleCreate(false)}
          title="New Tab (Ctrl+T)"
          aria-label="New Tab"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => handleCreate(true)}
          title="New Private Tab (Ctrl+Shift+N)"
          aria-label="New Private Tab"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-purple-600 dark:text-purple-400 hover:text-purple-500 dark:hover:text-purple-300 hover:bg-purple-600/20 transition-colors"
        >
          <EyeOff className="w-3.5 h-3.5" />
        </button>
      </div>

      <ContextMenu
        isOpen={menuState.isOpen}
        x={menuState.x}
        y={menuState.y}
        items={menuItems}
        onClose={() => setMenuState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};

export default TabBar;
