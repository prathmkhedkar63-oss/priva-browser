import React, { useEffect, useState } from 'react';
import {
  Plus,
  X,
  Pin,
  Loader2,
  Volume2,
  VolumeX,
  Shield,
  EyeOff,
  Copy,
  RotateCw,
  RotateCcw,
  FolderMinus,
  Minus,
  Square,
} from 'lucide-react';
import type { TabInfo } from '../../shared/types';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';
import { SiteFavicon } from './SiteFavicon';
import privaLogo from '../../../assets/priva-logo.svg';

const TAB_GROUPS = [
  { id: 'work', name: 'Work', color: '#3B82F6' },
  { id: 'research', name: 'Research', color: '#10B981' },
  { id: 'personal', name: 'Personal', color: '#A855F7' },
  { id: 'media', name: 'Media', color: '#F59E0B' },
] as const;

export interface TabBarProps {
  tabs: TabInfo[];
  compactMode?: boolean;
  layout?: 'horizontal' | 'vertical';
  unified?: boolean;
  isPrivate?: boolean;
  onSelectTab?: (tabId: string) => void;
  onCloseTab?: (tabId: string) => void;
  onCreateTab?: (isPrivate?: boolean) => void;
  onMenuOpenChange?: (open: boolean) => void;
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  compactMode = false,
  layout = 'horizontal',
  unified = false,
  isPrivate = false,
  onSelectTab,
  onCloseTab,
  onCreateTab,
  onMenuOpenChange,
}) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!unified || layout !== 'horizontal') return;
    let mounted = true;
    const check = () => {
      void window.priva.window
        .isMaximized()
        .then((s) => {
          if (mounted) setMaximized(s);
        })
        .catch(() => {});
    };
    check();
    window.addEventListener('resize', check);
    return () => {
      mounted = false;
      window.removeEventListener('resize', check);
    };
  }, [unified, layout]);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [menuState, setMenuState] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    tab: TabInfo | null;
  }>({ isOpen: false, x: 0, y: 0, tab: null });

  useEffect(() => {
    onMenuOpenChange?.(menuState.isOpen);
  }, [menuState.isOpen, onMenuOpenChange]);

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
        { id: 'div-groups', divider: true },
        ...TAB_GROUPS.map((g) => ({
          id: `group-${g.id}`,
          label: `Group: ${g.name}`,
          icon: (
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: g.color }}
            />
          ),
          onClick: () =>
            void window.priva.tabs.setGroup(menuState.tab!.id, {
              id: g.id,
              name: g.name,
              color: g.color,
            }),
        })),
        ...(menuState.tab.groupName
          ? [
              {
                id: 'group-remove',
                label: 'Remove from Group',
                icon: <FolderMinus className="w-3.5 h-3.5" />,
                onClick: () => void window.priva.tabs.setGroup(menuState.tab!.id, null),
              },
            ]
          : []),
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

  if (layout === 'vertical') {
    return (
      <aside className="w-56 h-full shrink-0 flex flex-col border-r border-[var(--priva-border)] bg-[var(--priva-bg)] select-none">
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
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
                className={`group relative flex items-center gap-2 px-2.5 rounded-xl cursor-pointer transition-all overflow-hidden ${
                  compactMode ? 'h-8' : 'h-9'
                } ${
                  tab.isPrivate
                    ? tab.active
                      ? 'bg-purple-950/60 border border-purple-500/50 text-purple-100 shadow-sm shadow-purple-500/15'
                      : 'bg-purple-950/25 border border-purple-500/20 text-purple-200/80 hover:bg-purple-950/40'
                    : tab.active
                    ? 'bg-[var(--priva-surface)] border border-[var(--priva-border)] text-[var(--priva-text)] shadow-sm'
                    : 'bg-transparent border border-transparent text-[var(--priva-text-muted)] hover:bg-[var(--priva-surface)]/60 hover:text-[var(--priva-text)]'
                } ${isDragOver ? 'ring-2 ring-purple-500/70' : ''}`}
              >
                {tab.active && (
                  <span
                    style={{
                      backgroundColor: tab.isPrivate ? '#A855F7' : 'var(--priva-accent)',
                    }}
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full"
                  />
                )}

                <div className="w-4 h-4 flex items-center justify-center shrink-0">
                  {tab.isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 text-purple-500 animate-spin" />
                  ) : tab.isPrivate ? (
                    <EyeOff className="w-3.5 h-3.5 text-purple-400" />
                  ) : isInternal ? (
                    <Shield className="w-3.5 h-3.5 text-purple-400" />
                  ) : (
                    <SiteFavicon
                      url={tab.url}
                      favicon={tab.favicon}
                      title={tab.title}
                      size={14}
                      className="w-3.5 h-3.5 rounded-sm object-contain"
                      fallbackClassName="w-3.5 h-3.5 rounded-sm bg-purple-600/20 text-purple-300 text-[9px] font-semibold flex items-center justify-center"
                    />
                  )}
                </div>

                {tab.groupName && (
                  <span
                    title={tab.groupName}
                    style={{
                      backgroundColor: `${tab.groupColor ?? '#7C3AED'}28`,
                      color: tab.groupColor ?? '#A855F7',
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold shrink-0"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: tab.groupColor ?? '#A855F7' }}
                    />
                    {tab.groupName}
                  </span>
                )}

                <span className="text-xs font-medium truncate flex-1">
                  {tab.title || 'New Tab'}
                </span>

                {tab.isPinned && !tab.isLoading && (
                  <Pin className="w-3 h-3 text-purple-400 shrink-0" />
                )}

                {(tab.isAudible || tab.isMuted) && (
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

                {!tab.isPinned && (
                  <button
                    type="button"
                    onClick={(e) => handleClose(e, tab.id)}
                    title="Close tab"
                    aria-label="Close tab"
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--priva-surface-elevated)] hover:text-[var(--priva-text)] shrink-0 transition-all"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}

                {tab.isLoading && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] overflow-hidden">
                    <span className="block h-full priva-loading-bar" />
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="p-2 border-t border-[var(--priva-border)] flex flex-col gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleCreate(false)}
            className="w-full h-8 px-2.5 rounded-xl flex items-center gap-2 text-xs font-medium text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] border border-[var(--priva-border)] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Tab</span>
          </button>
          <button
            type="button"
            onClick={() => handleCreate(true)}
            className="w-full h-8 px-2.5 rounded-xl flex items-center gap-2 text-xs font-medium text-purple-400 hover:bg-purple-600/15 border border-purple-500/25 transition-colors"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Private Tab</span>
          </button>
        </div>

        <ContextMenu
          isOpen={menuState.isOpen}
          x={menuState.x}
          y={menuState.y}
          items={menuItems}
          onClose={() => setMenuState((prev) => ({ ...prev, isOpen: false }))}
        />
      </aside>
    );
  }

  return (
    <div
      className={`${unified ? 'app-drag' : ''} w-full flex items-center gap-1.5 px-2 border-b bg-[var(--priva-bg)] select-none overflow-hidden ${
        isPrivate && unified
          ? 'bg-gradient-to-r from-[#140B24] via-[var(--priva-bg)] to-[#140B24] border-purple-500/30'
          : 'border-[var(--priva-border)]'
      } ${compactMode ? 'h-8' : 'h-10'}`}
    >
      {unified && (
        <div className="flex items-center gap-1.5 pr-2 shrink-0">
          <img src={privaLogo} alt="PRIVA" className="w-4 h-4 object-contain" />
          <span className="text-[11px] font-bold tracking-wider bg-gradient-to-r from-[#A855F7] to-[#7C3AED] bg-clip-text text-transparent">
            PRIVA
          </span>
          {isPrivate && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
              <EyeOff className="w-2.5 h-2.5" />
              Private
            </span>
          )}
        </div>
      )}

      <div className={`${unified ? 'app-no-drag' : ''} flex items-center gap-1 flex-1 min-w-0 overflow-x-auto no-scrollbar`}>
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
              className={`group relative flex items-center gap-2 rounded-lg cursor-pointer transition-all shrink-0 overflow-hidden ${
                compactMode ? 'h-6 px-2' : 'h-8 px-2.5'
              } ${
                tab.isPinned ? 'w-10 justify-center' : 'min-w-[84px] sm:min-w-[120px] max-w-[210px] flex-1'
              } ${
                tab.isPrivate
                  ? tab.active
                    ? 'bg-purple-950/60 border border-purple-500/50 text-purple-100 shadow-sm shadow-purple-500/15'
                    : 'bg-purple-950/25 border border-purple-500/20 text-purple-200/80 hover:bg-purple-950/40'
                  : tab.active
                  ? 'bg-[var(--priva-surface)] border border-[var(--priva-border)] text-[var(--priva-text)] shadow-sm'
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
                ) : isInternal ? (
                  <Shield className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                ) : (
                  <SiteFavicon
                    url={tab.url}
                    favicon={tab.favicon}
                    title={tab.title}
                    size={14}
                    className="w-3.5 h-3.5 rounded-sm object-contain"
                    fallbackClassName="w-3.5 h-3.5 rounded-sm bg-purple-600/20 text-purple-300 text-[9px] font-semibold flex items-center justify-center"
                  />
                )}
              </div>

              {/* Group dot/pill */}
              {tab.groupName && !tab.isPinned && (
                <span
                  title={tab.groupName}
                  style={{
                    backgroundColor: `${tab.groupColor ?? '#7C3AED'}26`,
                    color: tab.groupColor ?? '#A855F7',
                  }}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold shrink-0"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: tab.groupColor ?? '#A855F7' }}
                  />
                  {!compactMode && <span className="max-w-[52px] truncate">{tab.groupName}</span>}
                </span>
              )}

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

              {/* Subtle animated loading progress bar */}
              {tab.isLoading && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] overflow-hidden">
                  <span className="block h-full priva-loading-bar" />
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Create Tab & Create Private Tab */}
      <div className={`${unified ? 'app-no-drag' : ''} flex items-center gap-1 shrink-0 pl-1 border-l border-[var(--priva-border)]`}>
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

      {unified && (
        <div className="app-no-drag flex items-center gap-0.5 pl-1.5 ml-0.5 border-l border-[var(--priva-border)] shrink-0">
          <button
            type="button"
            onClick={() => void window.priva.window.minimize()}
            title="Minimize"
            aria-label="Minimize window"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={async () => {
              await window.priva.window.maximize();
              try {
                setMaximized(await window.priva.window.isMaximized());
              } catch {
                setMaximized((prev) => !prev);
              }
            }}
            title={maximized ? 'Restore' : 'Maximize'}
            aria-label={maximized ? 'Restore window' : 'Maximize window'}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
          >
            {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => void window.priva.window.close()}
            title="Close"
            aria-label="Close window"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--priva-text-muted)] hover:text-white hover:bg-red-500/90 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
