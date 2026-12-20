import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import type { FindResult } from '../../shared/types';

export interface FindBarProps {
  isOpen: boolean;
  tabId?: string;
  onClose: () => void;
}

export const FindBar: React.FC<FindBarProps> = ({ isOpen, tabId, onClose }) => {
  const [query, setQuery] = useState('');
  const [activeMatch, setActiveMatch] = useState(0);
  const [totalMatches, setTotalMatches] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 20);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  useEffect(() => {
    const unsub = window.priva.tabs.onFindResult((result: FindResult) => {
      if (!tabId || result.tabId !== tabId) return;
      setActiveMatch(result.activeMatchOrdinal);
      setTotalMatches(result.matches);
    });
    return unsub;
  }, [tabId]);

  const handleClose = useCallback(() => {
    if (tabId) {
      void window.priva.tabs.stopFindInPage(tabId).catch(() => {});
    }
    setActiveMatch(0);
    setTotalMatches(0);
    onClose();
  }, [tabId, onClose]);

  const runFind = useCallback(
    (value: string, opts?: { forward?: boolean; findNext?: boolean }) => {
      if (!tabId) return;
      const trimmed = value.trim();
      if (!trimmed) {
        void window.priva.tabs.stopFindInPage(tabId).catch(() => {});
        setActiveMatch(0);
        setTotalMatches(0);
        return;
      }
      void window.priva.tabs.findInPage(tabId, value, opts).catch(() => {});
    },
    [tabId]
  );

  const handleChange = (value: string) => {
    setQuery(value);
    runFind(value, { forward: true, findNext: false });
  };

  const handleNext = () => {
    if (!query.trim()) return;
    runFind(query, { forward: true, findNext: true });
  };

  const handlePrev = () => {
    if (!query.trim()) return;
    runFind(query, { forward: false, findNext: true });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleClose();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) {
        handlePrev();
      } else {
        handleNext();
      }
    }
  };

  if (!isOpen) return null;

  const hasQuery = query.trim().length > 0;
  const noMatches = hasQuery && totalMatches === 0;

  return (
    <div
      role="dialog"
      aria-label="Find in page"
      className="fixed right-4 top-[118px] z-50 flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/90 backdrop-blur-md shadow-2xl text-[var(--priva-text)]"
    >
      <Search className="w-3.5 h-3.5 text-[var(--priva-text-muted)] shrink-0 ml-0.5" />

      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Find in page..."
        aria-label="Find in page query"
        className={`w-48 sm:w-56 px-2 py-1 rounded-lg text-xs bg-[var(--priva-bg)]/80 border focus:outline-none ${
          noMatches
            ? 'border-red-500/60 focus:border-red-500'
            : 'border-[var(--priva-border)] focus:border-purple-500'
        }`}
      />

      <span
        className={`min-w-[46px] text-center text-[11px] font-mono tabular-nums px-1 ${
          noMatches ? 'text-red-400' : 'text-[var(--priva-text-muted)]'
        }`}
      >
        {hasQuery ? `${activeMatch} / ${totalMatches}` : '0 / 0'}
      </span>

      <div className="h-4 w-px bg-[var(--priva-border)]" />

      <button
        type="button"
        onClick={handlePrev}
        disabled={!hasQuery}
        title="Previous match (Shift+Enter)"
        aria-label="Previous match"
        className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)] disabled:opacity-35 transition-colors"
      >
        <ChevronUp className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={handleNext}
        disabled={!hasQuery}
        title="Next match (Enter)"
        aria-label="Next match"
        className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)] disabled:opacity-35 transition-colors"
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={handleClose}
        title="Close (Escape)"
        aria-label="Close find bar"
        className="w-6 h-6 rounded-lg flex items-center justify-center text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)] transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export default FindBar;
