import React, { useMemo, useState } from 'react';
import { EyeOff, Plus, RotateCcw, Search, Shield, Trash2, X } from 'lucide-react';
import type { TabInfo } from '../../shared/types';
import { getHostnameSafe, isInternalUrl } from '../../shared/url';
import { SiteFavicon } from '../../renderer/components/SiteFavicon';

export interface MobileTabGridProps {
  tabs: TabInfo[];
  isPrivate: boolean;
  onClose: () => void;
  onSwitchTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCreateTab: (isPrivate: boolean) => void;
  onRestoreClosed: () => void;
  onCloseAllTabs?: () => void;
}

export const MobileTabGrid: React.FC<MobileTabGridProps> = ({
  tabs,
  isPrivate,
  onClose,
  onSwitchTab,
  onCloseTab,
  onCreateTab,
  onRestoreClosed,
  onCloseAllTabs,
}) => {
  const [tabSearch, setTabSearch] = useState('');
  const [tabFilter, setTabFilter] = useState<'all' | 'normal' | 'private'>('all');

  const visibleTabs = useMemo(() => {
    const q = tabSearch.trim().toLowerCase();
    return tabs.filter((t) => {
      if (tabFilter === 'private' && !t.isPrivate) return false;
      if (tabFilter === 'normal' && t.isPrivate) return false;
      if (!q) return true;
      return (t.title || '').toLowerCase().includes(q) || (t.url || '').toLowerCase().includes(q);
    });
  }, [tabs, tabSearch, tabFilter]);

  return (
    <div className="mobile-overlay">
      <div className="mobile-tab-switcher mobile-tab-grid">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--priva-border)]">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold">Open Tabs ({tabs.length})</h2>
            {isPrivate && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-600/20 text-purple-300 border border-purple-500/30">
                <EyeOff className="w-2.5 h-2.5" />
                Private
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRestoreClosed}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-surface)] text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tab switcher"
              className="mobile-tap-target rounded-xl bg-[var(--priva-surface)] border border-[var(--priva-border)] mobile-touch"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-[var(--priva-border)] space-y-2.5">
          <div className="flex items-center gap-2 px-3 h-9 rounded-xl bg-[var(--priva-surface)] border border-[var(--priva-border)]">
            <Search className="w-3.5 h-3.5 text-[var(--priva-text-muted)] shrink-0" />
            <input
              type="text"
              value={tabSearch}
              onChange={(e) => setTabSearch(e.target.value)}
              placeholder="Search open tabs..."
              className="flex-1 bg-transparent text-xs text-[var(--priva-text)] placeholder:text-[var(--priva-text-muted)] focus:outline-none"
            />
            {tabSearch && (
              <button
                type="button"
                onClick={() => setTabSearch('')}
                aria-label="Clear tab search"
                className="mobile-tap-target text-[var(--priva-text-muted)] mobile-touch"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {(['all', 'normal', 'private'] as const).map((filterId) => (
              <button
                key={filterId}
                type="button"
                onClick={() => setTabFilter(filterId)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold capitalize mobile-touch transition-colors ${
                  tabFilter === filterId
                    ? 'bg-[#0A84FF] text-white'
                    : 'bg-[var(--priva-surface)] border border-[var(--priva-border)] text-[var(--priva-text-muted)]'
                }`}
              >
                {filterId}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto mobile-scroll p-4">
          <div className="grid grid-cols-2 gap-3">
            {visibleTabs.length === 0 && (
              <p className="col-span-2 py-10 text-center text-xs text-[var(--priva-text-muted)]">
                No matching tabs
              </p>
            )}
            {visibleTabs.map((tab) => {
              const tabInternal = isInternalUrl(tab.url);
              const tabHost = getHostnameSafe(tab.url);
              return (
                <div
                  key={tab.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSwitchTab(tab.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSwitchTab(tab.id);
                    }
                  }}
                  className={`mobile-tab-card relative flex flex-col justify-between p-3 rounded-2xl border text-left mobile-touch transition-all ${
                    tab.isPrivate
                      ? tab.active
                        ? 'bg-purple-950/50 border-purple-500 text-purple-100 mobile-private-glow'
                        : 'bg-purple-950/25 border-purple-500/30 text-purple-200'
                      : tab.active
                      ? 'bg-[var(--priva-surface)] border-purple-500 text-[var(--priva-text)] shadow-lg'
                      : 'bg-[var(--priva-surface)]/80 border-[var(--priva-border)] text-[var(--priva-text)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {tab.isPrivate ? (
                        <EyeOff className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      ) : tabInternal ? (
                        <Shield className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                      ) : (
                        <SiteFavicon
                          url={tab.url}
                          favicon={tab.favicon}
                          title={tab.title}
                          size={16}
                          className="w-4 h-4 rounded-sm object-contain shrink-0"
                          fallbackClassName="w-4 h-4 rounded-sm bg-purple-600/20 text-purple-300 text-[9px] font-semibold flex items-center justify-center shrink-0"
                        />
                      )}
                      <span className="text-xs font-semibold truncate">
                        {tab.title || 'New Tab'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(tab.id);
                      }}
                      aria-label={`Close ${tab.title || 'tab'}`}
                      className="mobile-tap-target rounded-lg bg-[var(--priva-bg)]/70 text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] mobile-touch shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    {tab.thumbnail && (
                      <div className="w-full h-16 rounded-xl overflow-hidden border border-[var(--priva-border)] bg-black/30">
                        <img
                          src={tab.thumbnail}
                          alt={tab.title || 'Tab preview'}
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                    )}
                    {tab.isPrivate && (
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-600/30 text-purple-200">
                        Private Tab
                      </span>
                    )}
                    <p className="text-[11px] text-[var(--priva-text-muted)] truncate">
                      {tabInternal ? tab.url : tabHost || tab.url}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-3 border-t border-[var(--priva-border)] flex items-center gap-2 bg-[var(--priva-bg)] mobile-safe-bottom">
          <button
            type="button"
            onClick={() => onCreateTab(false)}
            className="flex-1 py-3 px-3 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] text-xs font-semibold flex items-center justify-center gap-1.5 mobile-touch"
          >
            <Plus className="w-4 h-4 text-purple-400" />
            <span>New Tab</span>
          </button>
          <button
            type="button"
            onClick={() => onCreateTab(true)}
            className="flex-1 py-3 px-3 rounded-2xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold flex items-center justify-center gap-1.5 mobile-touch"
          >
            <EyeOff className="w-4 h-4" />
            <span>Private</span>
          </button>
          {onCloseAllTabs && tabs.length > 1 && (
            <button
              type="button"
              onClick={onCloseAllTabs}
              aria-label="Close all tabs"
              className="py-3 px-3 rounded-2xl border border-red-500/35 bg-red-600/10 text-red-300 text-xs font-semibold flex items-center justify-center gap-1 mobile-touch shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default MobileTabGrid;
