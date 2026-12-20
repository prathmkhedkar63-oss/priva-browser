import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import type { AppNotification } from '../../shared/types';

export const StatusNotification: React.FC = () => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    const unsubscribe = window.priva.notifications.onNotification((n) => {
      setNotifications((prev) => [...prev.slice(-3), n]);
      window.setTimeout(() => {
        setNotifications((prev) => prev.filter((item) => item.id !== n.id));
      }, 4500);
    });
    return unsubscribe;
  }, []);

  if (notifications.length === 0) return null;

  const dismiss = (id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  };

  const getIcon = (type: AppNotification['type']) => {
    switch (type) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
      case 'error':
        return <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
      default:
        return <Info className="w-4 h-4 text-purple-400 shrink-0" />;
    }
  };

  const getBorder = (type: AppNotification['type']) => {
    switch (type) {
      case 'success':
        return 'border-emerald-500/30';
      case 'warning':
        return 'border-amber-500/30';
      case 'error':
        return 'border-red-500/30';
      default:
        return 'border-purple-500/30';
    }
  };

  return (
    <div className="fixed top-[calc(env(safe-area-inset-top)+0.75rem)] left-3 right-3 sm:top-auto sm:left-auto sm:bottom-4 sm:right-4 sm:w-80 z-[60] flex flex-col gap-2 pointer-events-none">
      {notifications.map((n) => (
        <div
          key={n.id}
          className={`pointer-events-auto flex items-start gap-3 p-3 rounded-xl border ${getBorder(
            n.type
          )} bg-[var(--priva-surface)]/95 backdrop-blur-xl shadow-2xl text-[var(--priva-text)] transition-all`}
        >
          <div className="mt-0.5">{getIcon(n.type)}</div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold truncate">{n.title}</p>
            <p className="text-[11px] text-[var(--priva-text-muted)] mt-0.5 break-words">
              {n.message}
            </p>
          </div>
          <button
            type="button"
            onClick={() => dismiss(n.id)}
            aria-label="Dismiss notification"
            className="min-h-11 min-w-11 text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] rounded transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export default StatusNotification;
