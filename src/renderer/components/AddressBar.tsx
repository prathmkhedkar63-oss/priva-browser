import React, { useEffect, useRef, useState } from 'react';
import {
  Lock,
  ShieldCheck,
  AlertTriangle,
  Unlock,
  X,
  Search,
  Globe,
  History,
  Bookmark,
  ChevronDown,
} from 'lucide-react';
import { displayHost } from '../../shared/url';
import type { SearchEngineId, SearchSuggestion, TabInfo } from '../../shared/types';
import { SEARCH_ENGINES } from '../../shared/defaults';

export interface AddressBarProps {
  activeTab?: TabInfo;
  searchEngine?: SearchEngineId;
  onNavigate?: (input: string) => void;
  onSearchEngineChange?: (engine: SearchEngineId) => void;
}

export const AddressBar: React.FC<AddressBarProps> = ({
  activeTab,
  searchEngine: propSearchEngine,
  onNavigate,
  onSearchEngineChange,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showSecurityPopover, setShowSecurityPopover] = useState(false);
  const [showEngineMenu, setShowEngineMenu] = useState(false);
  const [engineId, setEngineId] = useState<SearchEngineId>(propSearchEngine ?? 'duckduckgo');

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (propSearchEngine) {
      setEngineId(propSearchEngine);
      return;
    }
    void window.priva.settings.get().then((s) => {
      setEngineId(s.general.searchEngine);
    });
  }, [propSearchEngine]);

  useEffect(() => {
    if (!isFocused) {
      const url = activeTab?.url ?? '';
      setInputValue(url === 'priva://newtab' ? '' : url);
    }
  }, [activeTab?.url, isFocused]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
        setShowSecurityPopover(false);
        setShowEngineMenu(false);
      }
    };
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') ||
        (e.altKey && e.key.toLowerCase() === 'd')
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, []);

  const fetchSuggestions = (query: string) => {
    if (debounceRef.current) {
      window.clearTimeout(debounceRef.current);
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setSelectedIndex(-1);
      return;
    }
    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await window.priva.search.getSuggestions(trimmed);
        setSuggestions(res.slice(0, 8));
        setSelectedIndex(-1);
      } catch {
        setSuggestions([]);
      }
    }, 120);
  };

  const navigateTo = async (target: string) => {
    const trimmed = target.trim();
    if (!trimmed) return;
    setShowSuggestions(false);
    setSelectedIndex(-1);
    inputRef.current?.blur();

    if (onNavigate) {
      onNavigate(trimmed);
      return;
    }
    if (activeTab?.id) {
      await window.priva.tabs.navigate(activeTab.id, trimmed);
      return;
    }
    const tabs = await window.priva.tabs.list();
    const active = tabs.find((t) => t.active) ?? tabs[0];
    if (active) {
      await window.priva.tabs.navigate(active.id, trimmed);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setShowSuggestions(true);
        setSelectedIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setShowSuggestions(true);
        setSelectedIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (showSuggestions && selectedIndex >= 0 && suggestions[selectedIndex]) {
        void navigateTo(suggestions[selectedIndex].url);
      } else {
        void navigateTo(inputValue);
      }
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setSelectedIndex(-1);
      const url = activeTab?.url ?? '';
      setInputValue(url === 'priva://newtab' ? '' : url);
      inputRef.current?.blur();
    }
  };

  const handleSelectEngine = async (id: SearchEngineId) => {
    setEngineId(id);
    setShowEngineMenu(false);
    if (onSearchEngineChange) {
      onSearchEngineChange(id);
    } else {
      const current = await window.priva.settings.get();
      await window.priva.settings.update({
        general: { ...current.general, searchEngine: id },
      });
    }
  };

  const securityState = activeTab?.securityState ?? 'internal';
  const currentEngine = SEARCH_ENGINES[engineId] ?? SEARCH_ENGINES.duckduckgo;

  const renderSecurityIcon = () => {
    switch (securityState) {
      case 'secure':
        return <Lock className="w-3.5 h-3.5 text-emerald-400" />;
      case 'internal':
        return <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />;
      case 'warning':
        return <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />;
      case 'insecure':
        return <Unlock className="w-3.5 h-3.5 text-red-400" />;
    }
  };

  const renderSuggestionIcon = (type: SearchSuggestion['type']) => {
    switch (type) {
      case 'history':
        return <History className="w-3.5 h-3.5 text-[var(--priva-text-muted)]" />;
      case 'bookmark':
        return <Bookmark className="w-3.5 h-3.5 text-purple-400" />;
      case 'url':
        return <Globe className="w-3.5 h-3.5 text-emerald-400" />;
      default:
        return <Search className="w-3.5 h-3.5 text-purple-400" />;
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1 max-w-3xl mx-auto">
      <div
        className={`flex items-center gap-1.5 h-9 px-3 rounded-full border transition-all focus-within:border-[var(--priva-accent)] ${
          isFocused
            ? 'border-[var(--priva-accent)] bg-[var(--priva-surface)] ring-2 ring-purple-500/20'
            : 'border-[var(--priva-border)] bg-[var(--priva-surface)]/75 hover:bg-[var(--priva-surface)]'
        }`}
      >
        {/* Security Indicator Button */}
        <button
          type="button"
          onClick={() => {
            setShowSecurityPopover((prev) => !prev);
            setShowEngineMenu(false);
          }}
          title="Connection & security details"
          className="p-1 rounded-lg hover:bg-[var(--priva-surface-elevated)] transition-colors shrink-0"
        >
          {renderSecurityIcon()}
        </button>

        {/* Search Engine Pill (only while editing) */}
        {(isFocused || showEngineMenu) && (
        <div className="relative shrink-0" onMouseDown={(e) => e.preventDefault()}>
          <button
            type="button"
            onClick={() => {
              setShowEngineMenu((prev) => !prev);
              setShowSecurityPopover(false);
            }}
            title={`Search engine: ${currentEngine.name}`}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-purple-600/15 text-purple-400 hover:bg-purple-600/25 transition-colors"
          >
            <span className="truncate max-w-[78px]">{currentEngine.name}</span>
            <ChevronDown className="w-3 h-3 opacity-75" />
          </button>

          {showEngineMenu && (
            <div className="absolute left-0 top-9 z-50 w-44 py-1 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)] shadow-2xl">
              {Object.values(SEARCH_ENGINES).map((eng) => (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => void handleSelectEngine(eng.id)}
                  className={`w-full flex items-center justify-between px-3 py-1.5 text-xs transition-colors ${
                    eng.id === engineId
                      ? 'bg-purple-600/20 text-purple-400 font-semibold'
                      : 'text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)]'
                  }`}
                >
                  <span>{eng.name}</span>
                  {eng.id === engineId && <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />}
                </button>
              ))}
            </div>
          )}
        </div>
        )}

        {/* URL / Search Input */}
        <input
          ref={inputRef}
          type="text"
          value={isFocused ? inputValue : displayHost(inputValue)}
          onFocus={(e) => {
            setIsFocused(true);
            e.currentTarget.select();
            if (inputValue.trim()) {
              setShowSuggestions(true);
              fetchSuggestions(inputValue);
            }
          }}
          onBlur={() => {
            window.setTimeout(() => setIsFocused(false), 180);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setInputValue(val);
            setShowSuggestions(true);
            fetchSuggestions(val);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search or enter address"
          className="flex-1 min-w-0 bg-transparent text-xs text-[var(--priva-text)] placeholder:text-[var(--priva-text-muted)] focus:outline-none"
          spellCheck={false}
          autoComplete="off"
        />

        {/* Clear Button */}
        {inputValue && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setInputValue('');
              setSuggestions([]);
              inputRef.current?.focus();
            }}
            aria-label="Clear address bar"
            className="p-1 rounded-md text-[var(--priva-text-muted)] hover:text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)] transition-colors shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Security / Certificate Popover */}
      {showSecurityPopover && (
        <div className="absolute left-0 top-10 z-50 w-72 p-3.5 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/95 backdrop-blur-md shadow-2xl text-[var(--priva-text)] transition-all duration-150">
          <div className="flex items-center gap-2 mb-2">
            {renderSecurityIcon()}
            <span className="text-xs font-semibold">
              {securityState === 'secure'
                ? 'Connection is secure (HTTPS)'
                : securityState === 'internal'
                ? 'PRIVA Internal Page'
                : securityState === 'warning'
                ? 'Connection has security warnings'
                : 'Connection is not secure (HTTP)'}
            </span>
          </div>

          {activeTab?.certificateInfo ? (
            <div className="space-y-1 text-[11px] text-[var(--priva-text-muted)] border-t border-[var(--priva-border)] pt-2 mt-2">
              <p className="truncate">
                <span className="text-[var(--priva-text)] font-medium">Subject:</span>{' '}
                {activeTab.certificateInfo.subjectName}
              </p>
              <p className="truncate">
                <span className="text-[var(--priva-text)] font-medium">Issuer:</span>{' '}
                {activeTab.certificateInfo.issuerName}
              </p>
              <p>
                <span className="text-[var(--priva-text)] font-medium">Expires:</span>{' '}
                {new Date(activeTab.certificateInfo.validExpiry * 1000).toLocaleDateString()}
              </p>
            </div>
          ) : (
            <p className="text-[11px] text-[var(--priva-text-muted)]">
              {securityState === 'internal'
                ? 'This page is rendered locally by PRIVA Browser.'
                : securityState === 'insecure'
                ? 'Data sent to this site is not encrypted. Avoid entering sensitive information.'
                : 'TLS certificate verified for this origin.'}
            </p>
          )}
        </div>
      )}

      {/* Search Suggestions Dropdown */}
      {showSuggestions && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-10 z-50 py-1.5 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)]/95 backdrop-blur-md shadow-2xl overflow-hidden transition-all duration-150">
          {suggestions.map((s, idx) => (
            <button
              key={`${s.type}-${s.url}-${idx}`}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                void navigateTo(s.url);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                idx === selectedIndex
                  ? 'bg-purple-600/20 text-purple-300'
                  : 'text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)]'
              }`}
            >
              <span className="shrink-0">{renderSuggestionIcon(s.type)}</span>
              <span className="font-medium truncate">{s.title}</span>
              <span className="text-[11px] text-[var(--priva-text-muted)] truncate ml-auto max-w-[45%]">
                {s.url}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default AddressBar;
