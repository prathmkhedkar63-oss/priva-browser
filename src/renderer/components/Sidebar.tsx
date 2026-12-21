import React, { useState } from 'react';
import {
  Plus,
  EyeOff,
  Shield,
  Bookmark,
  History,
  Download,
  Play,
  FileText,
  Activity,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { InternalPage } from '../../shared/types';

export interface SidebarProps {
  activeUrl?: string;
  activeTabId?: string;
  position?: 'left' | 'right';
  collapsed?: boolean;
  onNavigate?: (url: string) => void;
}

interface SidebarNavItem {
  id: string;
  label: string;
  url?: InternalPage;
  icon: React.ReactNode;
  action?: () => void;
  accent?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeUrl = '',
  activeTabId,
  position = 'left',
  collapsed: initialCollapsed = false,
  onNavigate,
}) => {
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  const navigateTo = async (url: InternalPage) => {
    if (onNavigate) {
      onNavigate(url);
      return;
    }
    if (activeTabId) {
      await window.priva.tabs.navigate(activeTabId, url);
      return;
    }
    const tabs = await window.priva.tabs.list();
    const active = tabs.find((t) => t.active) ?? tabs[0];
    if (active) {
      await window.priva.tabs.navigate(active.id, url);
    }
  };

  const items: SidebarNavItem[] = [
    {
      id: 'newtab',
      label: 'New Tab',
      icon: <Plus className="w-4 h-4" />,
      action: () => void window.priva.tabs.create({ url: 'priva://newtab', active: true }),
    },
    {
      id: 'private',
      label: 'New Private Tab',
      icon: <EyeOff className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      action: () => void window.priva.tabs.create({ isPrivate: true, active: true }),
      accent: true,
    },
    {
      id: 'privacy',
      label: 'Privacy Dashboard',
      url: 'priva://privacy',
      icon: <Shield className="w-4 h-4" />,
    },
    {
      id: 'bookmarks',
      label: 'Bookmarks',
      url: 'priva://bookmarks',
      icon: <Bookmark className="w-4 h-4" />,
    },
    {
      id: 'history',
      label: 'History',
      url: 'priva://history',
      icon: <History className="w-4 h-4" />,
    },
    {
      id: 'downloads',
      label: 'Downloads',
      url: 'priva://downloads',
      icon: <Download className="w-4 h-4" />,
    },
    {
      id: 'player',
      label: 'PRIVA Player',
      url: 'priva://player',
      icon: <Play className="w-4 h-4" />,
    },
    {
      id: 'docs',
      label: 'PDF & Docs',
      url: 'priva://docs',
      icon: <FileText className="w-4 h-4" />,
    },
    {
      id: 'performance',
      label: 'Performance',
      url: 'priva://performance',
      icon: <Activity className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      url: 'priva://settings',
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  return (
    <aside
      className={`h-full flex flex-col justify-between py-2 px-1.5 bg-[var(--priva-bg)] ${
        position === 'left' ? 'border-r' : 'border-l'
      } border-[var(--priva-border)] transition-all duration-200 select-none ${
        collapsed ? 'w-12' : 'w-44'
      }`}
    >
      <div className="flex flex-col gap-1">
        {items.map((item) => {
          const isActive = item.url ? activeUrl.startsWith(item.url) : false;

          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              onClick={() => {
                if (item.action) {
                  item.action();
                } else if (item.url) {
                  void navigateTo(item.url);
                }
              }}
              style={
                isActive
                  ? {
                      borderColor: 'var(--priva-accent)',
                      color: 'var(--priva-accent)',
                    }
                  : undefined
              }
              className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-all ${
                collapsed ? 'justify-center' : 'justify-start'
              } ${
                isActive
                  ? 'bg-purple-600/15 border'
                  : item.accent
                  ? 'text-purple-600 dark:text-purple-300 hover:bg-purple-600/15 border border-transparent'
                  : 'text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] border border-transparent'
              }`}
            >
              <span className="shrink-0">{item.icon}</span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className="flex items-center justify-center gap-2 p-2 rounded-xl text-xs text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
      >
        {collapsed ? (
          position === 'left' ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )
        ) : (
          <>
            {position === 'left' ? (
              <ChevronLeft className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
            <span>Collapse</span>
          </>
        )}
      </button>
    </aside>
  );
};

export default Sidebar;
