import React, { useEffect, useState } from 'react';
import { Minus, Square, Copy, X, EyeOff } from 'lucide-react';
import privaLogo from '../../../assets/priva-logo.svg';

export interface TitleBarProps {
  isPrivate?: boolean;
  activeTabTitle?: string;
  compactMode?: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  isPrivate = false,
  activeTabTitle,
  compactMode = false,
}) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let mounted = true;
    const checkMax = async () => {
      try {
        const state = await window.priva.window.isMaximized();
        if (mounted) setMaximized(state);
      } catch {
        // Ignore if window bridge not ready
      }
    };
    checkMax();

    const handleResize = () => {
      checkMax();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      mounted = false;
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleMinimize = () => {
    void window.priva.window.minimize();
  };

  const handleMaximize = async () => {
    await window.priva.window.maximize();
    try {
      const state = await window.priva.window.isMaximized();
      setMaximized(state);
    } catch {
      setMaximized((prev) => !prev);
    }
  };

  const handleClose = () => {
    void window.priva.window.close();
  };

  return (
    <header
      className={`app-drag ${
        compactMode ? 'h-7' : 'h-9'
      } w-full flex items-center justify-between px-3 select-none border-b transition-colors ${
        isPrivate
          ? 'bg-gradient-to-r from-purple-950/20 via-[var(--priva-bg)] to-purple-950/20 dark:from-[#140B24] dark:via-[var(--priva-bg)] dark:to-[#140B24] border-purple-500/30'
          : 'bg-[var(--priva-bg)] border-[var(--priva-border)]'
      }`}
    >
      {/* Left: PRIVA Brand + Private Mode Badge */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-1.5">
          <img src={privaLogo} alt="PRIVA" className="w-5 h-5 object-contain" />
          <span className="text-xs font-bold tracking-wider bg-gradient-to-r from-[#A855F7] to-[#7C3AED] bg-clip-text text-transparent">
            PRIVA
          </span>
        </div>

        {isPrivate && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
            <EyeOff className="w-2.5 h-2.5" />
            Private Mode
          </span>
        )}

        {activeTabTitle && (
          <span className="hidden sm:inline-block text-[11px] text-[var(--priva-text-muted)] truncate max-w-[260px] ml-1">
            — {activeTabTitle}
          </span>
        )}
      </div>

      {/* Right: Window Controls */}
      <div className="app-no-drag flex items-center gap-0.5">
        <button
          type="button"
          onClick={handleMinimize}
          title="Minimize"
          aria-label="Minimize window"
          className="w-8 h-7 rounded-md flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleMaximize}
          title={maximized ? 'Restore' : 'Maximize'}
          aria-label={maximized ? 'Restore window' : 'Maximize window'}
          className="w-8 h-7 rounded-md flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface)] transition-colors"
        >
          {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
        </button>

        <button
          type="button"
          onClick={handleClose}
          title="Close"
          aria-label="Close window"
          className="w-8 h-7 rounded-md flex items-center justify-center text-[var(--priva-text-muted)] hover:text-white hover:bg-red-500/90 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};

export default TitleBar;
