import React, { useEffect, useRef, useState } from 'react';

export interface ContextMenuItem {
  id: string;
  label?: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
  onClick?: () => void;
}

export interface ContextMenuProps {
  isOpen: boolean;
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  isOpen,
  x,
  y,
  items,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useEffect(() => {
    if (!isOpen) return;

    const adjustPosition = () => {
      const el = menuRef.current;
      if (!el) {
        setPos({ left: x, top: y });
        return;
      }
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const left = x + rect.width > vw - 8 ? Math.max(8, vw - rect.width - 8) : x;
      const top = y + rect.height > vh - 8 ? Math.max(8, vh - rect.height - 8) : y;
      setPos({ left, top });
    };

    adjustPosition();

    const handleMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', onClose);
    };
  }, [isOpen, x, y, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={menuRef}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-50 min-w-[190px] max-w-[260px] py-1.5 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/95 backdrop-blur-md shadow-2xl text-[var(--priva-text)] select-none transition-all duration-150"
      role="menu"
    >
      {items.map((item) => {
        if (item.divider) {
          return (
            <div
              key={item.id}
              className="my-1 border-t border-[var(--priva-border)]"
              role="separator"
            />
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            onClick={() => {
              if (item.disabled) return;
              item.onClick?.();
              onClose();
            }}
            className={`w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left text-xs font-medium transition-colors ${
              item.disabled
                ? 'opacity-40 cursor-not-allowed'
                : item.danger
                ? 'text-red-500 dark:text-red-400 hover:bg-red-500/15'
                : 'hover:bg-purple-600/15 hover:text-purple-600 dark:hover:text-purple-400'
            }`}
            role="menuitem"
          >
            <span className="flex items-center gap-2.5 truncate">
              {item.icon && <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">{item.icon}</span>}
              <span className="truncate">{item.label}</span>
            </span>
            {item.shortcut && (
              <span className="text-[10px] text-[var(--priva-text-muted)] font-mono shrink-0">
                {item.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default ContextMenu;
