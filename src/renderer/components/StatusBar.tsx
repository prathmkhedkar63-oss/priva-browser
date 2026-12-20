import React from 'react';
import { Command, EyeOff, Lock, Shield, Unlock } from 'lucide-react';
import type { PrivacyStats, TabInfo } from '../../shared/types';
import { getOriginSafe, isInternalUrl } from '../../shared/url';

export interface StatusBarProps {
  activeTab?: TabInfo;
  stats: PrivacyStats | null;
  onOpenPalette: () => void;
  onOpenPrivacy: () => void;
  onResetZoom: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  activeTab,
  stats,
  onOpenPalette,
  onOpenPrivacy,
  onResetZoom,
}) => {
  const url = activeTab?.url ?? 'priva://newtab';
  const isInternal = isInternalUrl(url);
  const origin = isInternal ? '' : getOriginSafe(url);
  const site = origin ? stats?.perSite[origin] : undefined;
  const blockedOnSite = site ? site.ads + site.trackers + site.cookies : 0;
  const totalBlocked = stats ? stats.requestsBlocked + stats.cookiesBlocked : 0;
  const zoomPercent = Math.round((activeTab?.zoomFactor ?? 1) * 100);

  return (
    <footer className="h-6 w-full shrink-0 flex items-center justify-between px-3 border-t border-[var(--priva-border)] bg-[var(--priva-chrome)] text-[10px] text-[var(--priva-text-muted)] select-none">
      <div className="flex items-center gap-3 min-w-0">
        <span className="inline-flex items-center gap-1 shrink-0">
          {activeTab?.isPrivate ? (
            <>
              <EyeOff className="w-3 h-3 text-[var(--priva-accent)]" />
              <span className="text-[var(--priva-text)] font-medium">Private Session</span>
            </>
          ) : activeTab?.securityState === 'secure' ? (
            <>
              <Lock className="w-3 h-3 text-emerald-500" />
              <span>HTTPS</span>
            </>
          ) : activeTab?.securityState === 'insecure' ? (
            <>
              <Unlock className="w-3 h-3 text-red-400" />
              <span>HTTP (Insecure)</span>
            </>
          ) : (
            <>
              <Shield className="w-3 h-3 text-[var(--priva-accent)]" />
              <span>PRIVA Local</span>
            </>
          )}
        </span>

        {!isInternal && (
          <span className="truncate max-w-[360px] opacity-80">{origin || url}</span>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
        {zoomPercent !== 100 && (
          <button
            type="button"
            onClick={onResetZoom}
            title="Reset zoom (Ctrl+0)"
            className="px-1.5 py-0.5 rounded hover:bg-[var(--priva-surface-elevated)] hover:text-[var(--priva-text)]"
          >
            {zoomPercent}%
          </button>
        )}

        <button
          type="button"
          onClick={onOpenPrivacy}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--priva-surface-elevated)] hover:text-[var(--priva-text)]"
          title="Open Privacy Dashboard"
        >
          <Shield className="w-3 h-3 text-[var(--priva-accent)]" />
          <span>
            {blockedOnSite > 0 ? `${blockedOnSite} site` : `${totalBlocked} blocked`}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenPalette}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--priva-surface-elevated)] hover:text-[var(--priva-text)]"
          title="Open Command Palette (Ctrl+K)"
        >
          <Command className="w-3 h-3" />
          <span>Ctrl+K</span>
        </button>
      </div>
    </footer>
  );
};

export default StatusBar;
