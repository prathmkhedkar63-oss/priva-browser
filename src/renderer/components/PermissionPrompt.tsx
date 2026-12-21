import React, { useEffect, useState } from 'react';
import {
  Camera,
  Mic,
  MapPin,
  Bell,
  Clipboard,
  ExternalLink,
  Download,
  PlayCircle,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { PermissionDecision, PermissionRequestPayload, PermissionType } from '../../shared/types';

export interface PermissionPromptProps {
  request?: PermissionRequestPayload | null;
  onRespond?: (id: string, decision: PermissionDecision) => void;
  onVisibilityChange?: (visible: boolean) => void;
}

const PERMISSION_META: Record<PermissionType, { label: string; icon: React.ReactNode }> = {
  camera: { label: 'access your camera', icon: <Camera className="w-4 h-4 text-purple-600 dark:text-purple-400" /> },
  microphone: { label: 'access your microphone', icon: <Mic className="w-4 h-4 text-purple-600 dark:text-purple-400" /> },
  geolocation: { label: 'know your location', icon: <MapPin className="w-4 h-4 text-purple-600 dark:text-purple-400" /> },
  notifications: { label: 'show notifications', icon: <Bell className="w-4 h-4 text-purple-600 dark:text-purple-400" /> },
  clipboard: { label: 'read your clipboard', icon: <Clipboard className="w-4 h-4 text-purple-600 dark:text-purple-400" /> },
  popups: { label: 'open pop-up windows', icon: <ExternalLink className="w-4 h-4 text-purple-600 dark:text-purple-400" /> },
  downloads: { label: 'download multiple files', icon: <Download className="w-4 h-4 text-purple-600 dark:text-purple-400" /> },
  media: { label: 'play protected media', icon: <PlayCircle className="w-4 h-4 text-purple-600 dark:text-purple-400" /> },
};

export const PermissionPrompt: React.FC<PermissionPromptProps> = ({
  request: propRequest,
  onRespond,
  onVisibilityChange,
}) => {
  const [queue, setQueue] = useState<PermissionRequestPayload[]>([]);

  useEffect(() => {
    if (propRequest !== undefined) return;
    const unsub = window.priva.permissions.onPrompt((req) => {
      setQueue((prev) => [...prev, req]);
    });
    return unsub;
  }, [propRequest]);

  const activeRequest = propRequest !== undefined ? propRequest : queue[0] ?? null;

  useEffect(() => {
    onVisibilityChange?.(Boolean(activeRequest));
  }, [activeRequest, onVisibilityChange]);

  if (!activeRequest) return null;

  const meta = PERMISSION_META[activeRequest.permission] ?? {
    label: `use ${activeRequest.permission}`,
    icon: <ShieldAlert className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
  };

  const handleDecision = async (decision: PermissionDecision) => {
    if (onRespond) {
      onRespond(activeRequest.id, decision);
    } else {
      await window.priva.permissions.respond(activeRequest.id, decision);
    }
    if (propRequest === undefined) {
      setQueue((prev) => prev.filter((item) => item.id !== activeRequest.id));
    }
  };

  return (
    <div className="fixed top-[calc(env(safe-area-inset-top)+1rem)] md:top-24 left-1/2 -translate-x-1/2 z-50 w-[380px] max-w-[92vw] max-h-[80dvh] overflow-y-auto rounded-2xl border border-purple-500/30 bg-[var(--priva-surface)]/95 backdrop-blur-md shadow-2xl p-4 text-[var(--priva-text)] transition-all">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-purple-600/15 border border-purple-500/25 flex items-center justify-center shrink-0">
            {meta.icon}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{activeRequest.origin}</p>
            <p className="text-xs text-[var(--priva-text-muted)] mt-0.5">
              wants to {meta.label}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => handleDecision('deny')}
          aria-label="Close permission prompt"
          className="min-h-11 min-w-11 text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] rounded-lg transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center justify-end gap-2 mt-4">
        <button
          type="button"
          onClick={() => handleDecision('deny')}
          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--priva-border)] text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)] transition-colors"
        >
          Deny
        </button>
        <button
          type="button"
          onClick={() => handleDecision('allow-once')}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--priva-surface-elevated)] hover:bg-purple-600/20 text-[var(--priva-text)] border border-[var(--priva-border)] transition-colors"
        >
          Allow once
        </button>
        <button
          type="button"
          onClick={() => handleDecision('allow')}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#7C3AED] hover:bg-[#A855F7] text-white transition-colors shadow-sm shadow-purple-500/25"
        >
          Allow for this site
        </button>
      </div>
    </div>
  );
};

export default PermissionPrompt;
