import React, { useEffect, useState } from 'react';
import { BookOpen, Clock, FileDown, Minus, Plus, Type, X } from 'lucide-react';
import type { ReaderArticle } from '../../shared/types';

type ReaderTheme = 'dark' | 'sepia' | 'light';
type ReaderFont = 'serif' | 'sans';

export interface ReaderOverlayProps {
  article: ReaderArticle | null;
  isLoading?: boolean;
  onSavePdf?: () => void;
  onClose: () => void;
}

const THEME_STYLES: Record<
  ReaderTheme,
  { bg: string; bar: string; text: string; muted: string; border: string }
> = {
  dark: {
    bg: 'bg-[#09090B]',
    bar: 'bg-[#18181B]/90',
    text: 'text-[#FAFAFA]',
    muted: 'text-[#A1A1AA]',
    border: 'border-white/10',
  },
  sepia: {
    bg: 'bg-[#F4ECD8]',
    bar: 'bg-[#EAE0C8]/95',
    text: 'text-[#3B2F1E]',
    muted: 'text-[#7A6648]',
    border: 'border-[#3B2F1E]/15',
  },
  light: {
    bg: 'bg-[#FAFAFA]',
    bar: 'bg-white/95',
    text: 'text-[#09090B]',
    muted: 'text-[#52525B]',
    border: 'border-black/10',
  },
};

const READER_PREFS_KEY = 'priva.reader.prefs.v1';

export const ReaderOverlay: React.FC<ReaderOverlayProps> = ({
  article,
  isLoading = false,
  onSavePdf,
  onClose,
}) => {
  const [theme, setTheme] = useState<ReaderTheme>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(READER_PREFS_KEY) || '{}') as { theme?: ReaderTheme };
      return saved.theme === 'sepia' || saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [fontSize, setFontSize] = useState<number>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(READER_PREFS_KEY) || '{}') as { fontSize?: number };
      return typeof saved.fontSize === 'number' && saved.fontSize >= 12 && saved.fontSize <= 28 ? saved.fontSize : 18;
    } catch {
      return 18;
    }
  });
  const [fontFamily, setFontFamily] = useState<ReaderFont>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(READER_PREFS_KEY) || '{}') as { fontFamily?: ReaderFont };
      return saved.fontFamily === 'sans' || saved.fontFamily === 'serif' ? saved.fontFamily : 'serif';
    } catch {
      return 'serif';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(READER_PREFS_KEY, JSON.stringify({ theme, fontSize, fontFamily }));
    } catch {
      // Ignore storage failures
    }
  }, [theme, fontSize, fontFamily]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const styles = THEME_STYLES[theme];

  return (
    <div
      role="dialog"
      aria-label="Reader mode"
      className={`fixed inset-0 z-50 flex flex-col ${styles.bg} ${styles.text} transition-colors duration-200`}
    >
      {/* Top Reader Toolbar */}
      <header
        className={`flex items-center justify-between gap-3 px-4 h-12 border-b ${styles.border} ${styles.bar} backdrop-blur-md shrink-0`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <BookOpen className="w-4 h-4 text-purple-500 shrink-0" />
          <span className="text-xs font-bold tracking-wide shrink-0">Reader Mode</span>
          {article?.siteName && (
            <span className={`text-xs truncate ${styles.muted}`}>• {article.siteName}</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Theme Switcher */}
          <div className={`flex items-center p-0.5 rounded-xl border ${styles.border}`}>
            {(['dark', 'sepia', 'light'] as ReaderTheme[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTheme(t)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-colors ${
                  theme === t
                    ? 'bg-[#0A84FF] text-white'
                    : `${styles.muted} hover:opacity-100 opacity-80`
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Font Size Controls */}
          <div className={`flex items-center gap-0.5 px-1 py-0.5 rounded-xl border ${styles.border}`}>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(14, s - 2))}
              disabled={fontSize <= 14}
              title="Decrease font size"
              aria-label="Decrease font size"
              className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-purple-600/20 disabled:opacity-35 transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className={`text-[11px] font-mono w-8 text-center ${styles.muted}`}>
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(26, s + 2))}
              disabled={fontSize >= 26}
              title="Increase font size"
              aria-label="Increase font size"
              className="w-6 h-6 rounded-lg flex items-center justify-center hover:bg-purple-600/20 disabled:opacity-35 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Serif / Sans Toggle */}
          <button
            type="button"
            onClick={() => setFontFamily((f) => (f === 'serif' ? 'sans' : 'serif'))}
            title="Toggle Serif / Sans font"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${styles.border} text-[11px] font-semibold hover:bg-purple-600/15 transition-colors`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>{fontFamily === 'serif' ? 'Serif' : 'Sans'}</span>
          </button>

          {/* Save as PDF */}
          <button
            type="button"
            onClick={() => (onSavePdf ? onSavePdf() : window.print())}
            title="Save article as PDF"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${styles.border} text-[11px] font-semibold hover:bg-purple-600/15 transition-colors`}
          >
            <FileDown className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">Save PDF</span>
          </button>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            title="Exit Reader Mode (Escape)"
            aria-label="Exit Reader Mode"
            className={`w-8 h-8 rounded-xl border ${styles.border} flex items-center justify-center hover:bg-purple-600/15 transition-colors`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Reading Viewport */}
      <div className="flex-1 overflow-y-auto px-6 py-10">
        {isLoading ? (
          <div className="max-w-2xl mx-auto py-24 text-center space-y-3">
            <div className="w-8 h-8 mx-auto rounded-full border-2 border-purple-500 border-t-transparent animate-spin" />
            <p className={`text-sm ${styles.muted}`}>Extracting clean article view...</p>
          </div>
        ) : !article ? (
          <div className="max-w-md mx-auto py-24 text-center space-y-3">
            <BookOpen className="w-8 h-8 mx-auto text-purple-400 opacity-70" />
            <h2 className="text-base font-bold">Reader view unavailable</h2>
            <p className={`text-xs ${styles.muted}`}>
              PRIVA could not extract a readable article from this page.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-[#0A84FF] hover:bg-[#5AA9FF] text-white text-xs font-semibold transition-colors"
            >
              Return to page
            </button>
          </div>
        ) : (
          <article
            className="max-w-[700px] mx-auto select-text"
            style={{
              fontSize: `${fontSize}px`,
              lineHeight: 1.75,
              fontFamily:
                fontFamily === 'serif'
                  ? 'Georgia, Cambria, "Times New Roman", Times, serif'
                  : 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif',
            }}
          >
            <header className={`pb-6 mb-6 border-b ${styles.border} space-y-3`}>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {article.siteName && (
                  <span className="px-2.5 py-0.5 rounded-full bg-purple-600/15 text-purple-500 font-semibold">
                    {article.siteName}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${styles.border} ${styles.muted} font-medium`}
                >
                  <Clock className="w-3 h-3" />
                  {article.readTimeMin} min read
                </span>
              </div>

              <h1 className="text-[1.9em] font-bold leading-tight tracking-tight">
                {article.title}
              </h1>

              {article.byline && (
                <p className={`text-sm font-medium ${styles.muted}`}>By {article.byline}</p>
              )}
            </header>

            <div
              className="priva-reader-content break-words"
              dangerouslySetInnerHTML={{ __html: article.contentHtml }}
            />
          </article>
        )}
      </div>
    </div>
  );
};

export default ReaderOverlay;
