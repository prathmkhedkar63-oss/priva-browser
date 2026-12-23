import React, { useMemo, useState } from 'react';
import { Check, EyeOff, Flame, Link2, Plus, RotateCcw, Search, Share2, Shield, X } from 'lucide-react';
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
  onClose,
  onSwitchTab,
  onCloseTab,
  onCreateTab,
  onRestoreClosed,
  onCloseAllTabs,
}) => {
  const [tabSearch, setTabSearch] = useState('');
  const [tabFilter, setTabFilter] = useState<'all' | 'normal' | 'private'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
    <div
      className="fixed inset-0 z-40 flex flex-col st-fade-in"
      style={{ backgroundColor: 'var(--st-surface)', color: 'var(--st-text)' }}
    >
      {/* Header */}
      <header className="shrink-0 flex items-center justify-between px-4 pt-3 pb-2 max-w-4xl mx-auto w-full">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight">
            {tabs.length} {tabs.length === 1 ? 'Tab' : 'Tabs'}
          </h2>
          <p className="text-xs text-[var(--st-text-muted)]">Tap a card to switch or close</p>
        </div>
        <button
          type="button"
          onClick={onRestoreClosed}
          className="h-9 px-3 rounded-full st-card text-xs font-medium text-[var(--st-text-muted)] flex items-center gap-1.5 mobile-touch"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Closed</span>
        </button>
      </header>

      {/* Search */}
      <div className="shrink-0 px-4 pb-3 max-w-4xl mx-auto w-full">
        <div className="flex items-center gap-2.5 px-3.5 h-10 rounded-full st-card">
          <Search className="w-4 h-4 text-[var(--st-text-muted)] shrink-0" />
          <input
            type="text"
            value={tabSearch}
            onChange={(e) => setTabSearch(e.target.value)}
            placeholder="Search tabs or URLs..."
            className="flex-1 bg-transparent text-xs text-[var(--st-text)] placeholder:text-[var(--st-text-muted)] focus:outline-none"
          />
          {tabSearch && (
            <button
              type="button"
              onClick={() => setTabSearch('')}
              aria-label="Clear tab search"
              className="text-[var(--st-text-muted)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Responsive Tab Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-4">
        <div className="grid grid-cols-1 min-[340px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-w-4xl mx-auto w-full">
          {visibleTabs.length === 0 && (
            <p className="col-span-2 py-12 text-center text-xs text-[var(--st-text-muted)]">
              No matching tabs
            </p>
          )}
          {visibleTabs.map((tab) => {
            const tabInternal = isInternalUrl(tab.url);
            const tabHost = getHostnameSafe(tab.url);
            const cardBg = tab.isPrivate ? 'var(--st-private-surface)' : 'var(--st-surface-low)';
            const cardBorder = tab.active
              ? 'var(--st-primary)'
              : tab.isPrivate
              ? 'var(--st-private-border)'
              : 'var(--st-border)';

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
                className="st-safari-card flex flex-col rounded-2xl border overflow-hidden text-left min-h-[156px]"
                style={{
                  backgroundColor: cardBg,
                  borderColor: cardBorder,
                  boxShadow: tab.active ? '0 0 0 1px var(--st-primary), 0 10px 24px rgba(0,0,0,0.65)' : '0 8px 18px rgba(0,0,0,0.55)',
                }}
              >
                {/* Card Header */}
                <div
                  className="flex items-center justify-between gap-2 px-3 py-2.5 border-b"
                  style={{
                    borderColor: tab.isPrivate ? 'var(--st-private-border)' : 'var(--st-border)',
                    backgroundColor: tab.isPrivate ? 'var(--st-private-container)' : 'var(--st-surface-card)',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {tab.isPrivate ? (
                      <EyeOff className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--st-secondary)' }} />
                    ) : tabInternal ? (
                      <Shield className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--st-primary)' }} />
                    ) : (
                      <SiteFavicon url={tab.url} favicon={tab.favicon} title={tab.title} size={14} />
                    )}
                    <span className="text-xs font-semibold truncate">
                      {tab.title || (tabInternal ? 'New Tab' : tabHost || 'Tab')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    aria-label="Close tab"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--st-text-muted)] hover:text-[var(--st-text)] shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Card Body */}
                <div className="flex-1 p-3 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    {tab.active && (
                      <div className="text-[11px] font-semibold" style={{ color: 'var(--st-primary)' }}>
                        Active
                      </div>
                    )}
                    {tab.isPrivate && !tab.active && (
                      <div className="text-[11px] font-semibold" style={{ color: 'var(--st-secondary)' }}>
                        Private session
                      </div>
                    )}
                    <p className="text-xs text-[var(--st-text-muted)] line-clamp-2">
                      {tabInternal ? 'PRIVA Start Page' : tab.title || tab.url}
                    </p>
                  </div>
                  <div className="text-[11px] st-mono text-[var(--st-text-subtle)] truncate">
                    {tabHost || 'priva://newtab'}
                  </div>
                </div>

                {/* Stitch Tab Quick Actions */}
                <div
                  className="px-2 py-1 border-t flex items-center justify-around"
                  style={{
                    borderColor: tab.isPrivate ? 'var(--st-private-border)' : 'var(--st-border)',
                    backgroundColor: tab.isPrivate ? 'var(--st-private-container)' : 'var(--st-surface-card)',
                  }}
                >
                  <button
                    type="button"
                    aria-label="Copy link"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (navigator.clipboard?.writeText) {
                        void navigator.clipboard.writeText(tab.url).catch(() => {});
                      }
                      setCopiedId(tab.id);
                      window.setTimeout(() => setCopiedId((prev) => (prev === tab.id ? null : prev)), 1400);
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--st-text-muted)] hover:text-[var(--st-primary)]"
                  >
                    {copiedId === tab.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    aria-label="Share link"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (navigator.share) {
                        void navigator.share({ title: tab.title, url: tab.url }).catch(() => {});
                      } else if (navigator.clipboard?.writeText) {
                        void navigator.clipboard.writeText(tab.url).catch(() => {});
                        setCopiedId(tab.id);
                        window.setTimeout(() => setCopiedId((prev) => (prev === tab.id ? null : prev)), 1400);
                      }
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--st-text-muted)] hover:text-[var(--st-primary)]"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stitch Bottom Bar */}
      <footer
        className="shrink-0 border-t mobile-safe-bottom"
        style={{ backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)' }}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 max-w-4xl mx-auto w-full">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onCreateTab(tabFilter === 'private')}
            aria-label="New tab"
            className="w-10 h-10 rounded-full st-card flex items-center justify-center mobile-touch"
          >
            <Plus className="w-4 h-4" />
          </button>
          {onCloseAllTabs && (
            <button
              type="button"
              onClick={onCloseAllTabs}
              aria-label="Close all tabs"
              className="w-10 h-10 rounded-full border flex items-center justify-center mobile-touch st-panic-btn"
              style={{
                backgroundColor: 'var(--st-error-container)',
                borderColor: 'rgba(239, 68, 68, 0.45)',
              }}
            >
              <Flame className="w-4 h-4 text-orange-400 st-fire-icon" />
            </button>
          )}
        </div>

        <div className="flex items-center p-1 rounded-full st-card">
          {(['all', 'normal', 'private'] as const).map((filterId) => {
            const active = tabFilter === filterId;
            return (
              <button
                key={filterId}
                type="button"
                onClick={() => setTabFilter(filterId)}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium capitalize transition-colors"
                style={
                  active
                    ? { backgroundColor: 'var(--st-primary-container)', color: 'var(--st-on-primary-container)' }
                    : { color: 'var(--st-text-muted)' }
                }
              >
                {filterId}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-10 px-4 rounded-full text-xs font-semibold text-[#0A0A0D] mobile-touch"
          style={{ backgroundColor: 'var(--st-primary)' }}
        >
          Done
        </button>
        </div>
      </footer>
    </div>
  );
};
