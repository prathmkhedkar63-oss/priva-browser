import React, { useCallback, useEffect, useState } from 'react';
import {
  Film,
  FolderOpen,
  History,
  Link2,
  PlayCircle,
  ShieldCheck,
  Subtitles,
  Trash2,
} from 'lucide-react';
import { DEFAULT_SETTINGS } from '../../shared/defaults';
import type { MediaSourcePayload, PrivaSettings } from '../../shared/types';
import { VideoPlayer } from './VideoPlayer';
import { SHORTCUT_HINTS } from './mediaShortcuts';

export interface VideoPlayerPageProps {
  initialMedia?: MediaSourcePayload | null;
  playerSettings?: PrivaSettings['player'];
}

interface RecentMediaItem {
  url: string;
  title: string;
  subtitleUrl?: string;
  addedAt: number;
}

const RECENT_STORAGE_KEY = 'priva:player:recent';
const MAX_RECENT_ITEMS = 8;

function isSafeMediaUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('blob:')
  );
}

function inferTitleFromUrl(url: string): string {
  try {
    const clean = url.split('?')[0];
    const parts = clean.split('/').filter(Boolean);
    const last = parts[parts.length - 1];
    return last ? decodeURIComponent(last) : url;
  } catch {
    return url;
  }
}

function loadRecentMedia(): RecentMediaItem[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecentMedia(items: RecentMediaItem[]): void {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export const VideoPlayerPage: React.FC<VideoPlayerPageProps> = ({
  initialMedia,
  playerSettings,
}) => {
  const [settings, setSettings] = useState<PrivaSettings['player']>(
    playerSettings ?? DEFAULT_SETTINGS.player
  );
  const [activeMedia, setActiveMedia] = useState<MediaSourcePayload | null>(
    initialMedia ?? null
  );
  const [urlInput, setUrlInput] = useState<string>(initialMedia?.url ?? '');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [recentItems, setRecentItems] = useState<RecentMediaItem[]>(() => loadRecentMedia());

  // Sync player settings from prop or IPC
  useEffect(() => {
    if (playerSettings) {
      setSettings(playerSettings);
      return;
    }
    window.priva?.settings
      ?.get()
      .then((all) => {
        if (all?.player) setSettings(all.player);
      })
      .catch(() => {});
  }, [playerSettings]);

  // Sync initialMedia prop updates
  useEffect(() => {
    if (initialMedia?.url) {
      setActiveMedia(initialMedia);
      setUrlInput(initialMedia.url);
    }
  }, [initialMedia]);

  const addToRecent = useCallback((payload: MediaSourcePayload) => {
    const entry: RecentMediaItem = {
      url: payload.url,
      title: payload.title || inferTitleFromUrl(payload.url),
      subtitleUrl: payload.subtitleUrl,
      addedAt: Date.now(),
    };
    setRecentItems((prev) => {
      const next = [entry, ...prev.filter((item) => item.url !== entry.url)].slice(
        0,
        MAX_RECENT_ITEMS
      );
      saveRecentMedia(next);
      return next;
    });
  }, []);

  const openMedia = useCallback((payload: MediaSourcePayload) => {
    setActiveMedia(payload);
    setUrlInput(payload.url);
    setUrlError(null);
    addToRecent(payload);
  }, [addToRecent]);

  // Subscribe to openInPlayer events from main process
  useEffect(() => {
    if (!window.priva?.media?.onOpenInPlayer) return;
    return window.priva.media.onOpenInPlayer((payload) => {
      if (payload?.url && isSafeMediaUrl(payload.url)) {
        openMedia(payload);
      }
    });
  }, [openMedia]);

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!isSafeMediaUrl(trimmed)) {
      setUrlError('Enter a valid http://, https://, or file:// video URL.');
      return;
    }
    openMedia({
      url: trimmed,
      title: inferTitleFromUrl(trimmed),
      subtitleUrl: activeMedia?.subtitleUrl,
    });
  };

  const handlePickLocalVideo = async () => {
    const fileUrl = await window.priva?.media?.pickLocalFile();
    if (!fileUrl) return;
    openMedia({
      url: fileUrl,
      title: inferTitleFromUrl(fileUrl),
    });
  };

  const handlePickSubtitles = async () => {
    const subUrl = await window.priva?.media?.pickSubtitleFile();
    if (!subUrl) return;
    setActiveMedia((prev) =>
      prev
        ? { ...prev, subtitleUrl: subUrl }
        : { url: '', title: 'Subtitles Ready', subtitleUrl: subUrl }
    );
  };

  const handleClearRecent = () => {
    setRecentItems([]);
    saveRecentMedia([]);
  };

  return (
    <div className="min-h-full w-full bg-[#09090B] text-zinc-100 px-6 py-6 overflow-y-auto">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#A855F7] flex items-center justify-center shadow-[0_0_24px_rgba(124,58,237,0.4)]">
              <Film className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-white">
                PRIVA Media Player
              </h1>
              <p className="text-xs text-zinc-400">
                Private HTML5 &amp; local video playback with WebVTT/SRT subtitles
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePickLocalVideo}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#A855F7] text-white text-xs font-medium transition-colors shadow-lg shadow-purple-950/40"
            >
              <FolderOpen className="w-4 h-4" />
              Open Local Video
            </button>

            <button
              type="button"
              onClick={handlePickSubtitles}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-200 text-xs font-medium transition-colors"
            >
              <Subtitles className="w-4 h-4 text-[#A855F7]" />
              Load Subtitles (.vtt/.srt)
            </button>
          </div>
        </header>

        {/* URL Input Bar */}
        <form onSubmit={handleLoadUrl} className="space-y-1.5">
          <div className="flex items-center gap-2 bg-zinc-900/90 border border-white/10 focus-within:border-[#A855F7]/70 rounded-xl px-3.5 py-2 transition-colors">
            <Link2 className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="Paste an MP4, WebM, or local file:// video URL..."
              className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-[#7C3AED]/90 hover:bg-[#A855F7] text-white text-xs font-medium transition-colors"
            >
              Load Stream
            </button>
          </div>
          {urlError && <p className="text-xs text-rose-400 pl-1">{urlError}</p>}
        </form>

        {/* Video Stage or Empty State */}
        {activeMedia?.url ? (
          <VideoPlayer
            src={activeMedia.url}
            title={activeMedia.title}
            subtitleUrl={activeMedia.subtitleUrl}
            defaultSpeed={settings.defaultSpeed}
            autoplay={settings.autoplay}
            subtitlesEnabled={settings.subtitlesEnabled}
          />
        ) : (
          <div className="w-full aspect-video max-h-[60vh] rounded-2xl border border-dashed border-white/15 bg-zinc-950/80 flex flex-col items-center justify-center p-8 text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#7C3AED]/15 border border-[#A855F7]/30 flex items-center justify-center">
              <PlayCircle className="w-8 h-8 text-[#A855F7]" />
            </div>
            <div className="space-y-1 max-w-md">
              <h2 className="text-base font-medium text-zinc-100">
                No video loaded
              </h2>
              <p className="text-xs text-zinc-400">
                Open a local video file or paste a direct HTML5 video URL (MP4, WebM, Ogg) above.
                Playback positions are saved locally for seamless resuming.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePickLocalVideo}
              className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#A855F7] text-white text-xs font-medium transition-colors"
            >
              Choose Video File
            </button>
          </div>
        )}

        {/* Bottom Info Grid: Recent Media & Keyboard Shortcuts */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Recent Media */}
          <section className="rounded-2xl bg-zinc-900/60 border border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <History className="w-3.5 h-3.5 text-[#A855F7]" />
                Recent Playback
              </div>
              {recentItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearRecent}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            {recentItems.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                Recently played videos will appear here for quick access.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {recentItems.map((item) => (
                  <li key={item.url}>
                    <button
                      type="button"
                      onClick={() => openMedia(item)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors flex items-center justify-between gap-2 ${
                        activeMedia?.url === item.url
                          ? 'bg-[#7C3AED]/25 border border-[#A855F7]/40 text-white'
                          : 'bg-zinc-950/60 hover:bg-zinc-800/80 text-zinc-300 border border-transparent'
                      }`}
                    >
                      <span className="truncate font-medium">{item.title}</span>
                      <span className="text-[11px] text-zinc-500 shrink-0">Play</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Keyboard Shortcuts & Privacy Note */}
          <section className="rounded-2xl bg-zinc-900/60 border border-white/10 p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Keyboard Shortcuts
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              {SHORTCUT_HINTS.map((hint) => (
                <div key={hint.keys} className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">{hint.action}</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-white/10 font-mono text-[11px] text-zinc-200">
                    {hint.keys}
                  </kbd>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-white/10 flex items-center gap-2 text-[11px] text-zinc-400">
              <ShieldCheck className="w-3.5 h-3.5 text-[#A855F7] shrink-0" />
              <span>
                Plays standard HTML5 &amp; local media locally. DRM-protected streams are never bypassed.
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
