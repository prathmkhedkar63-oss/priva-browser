import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Settings,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  PLAYBACK_SPEEDS,
  SHORTCUT_HINTS,
  handleMediaKeyDown,
  type PlaybackSpeed,
} from './mediaShortcuts';

export interface VideoQualitySource {
  label: string;
  url: string;
}

export interface VideoPlayerProps {
  src: string;
  title?: string;
  sources?: VideoQualitySource[];
  subtitleUrl?: string;
  defaultSpeed?: number;
  autoplay?: boolean;
  subtitlesEnabled?: boolean;
  onError?: (message: string) => void;
}

const POSITION_STORAGE_PREFIX = 'priva:player:pos:';

export function srtToVtt(srtContent: string): string {
  const normalized = srtContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const converted = normalized.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2'
  );
  return `WEBVTT\n\n${converted}\n`;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${mins}:${pad(secs)}`;
}

function getSavedPosition(url: string): number {
  if (!url) return 0;
  try {
    const raw = localStorage.getItem(`${POSITION_STORAGE_PREFIX}${url}`);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function savePosition(url: string, time: number): void {
  if (!url) return;
  try {
    if (time <= 0) {
      localStorage.removeItem(`${POSITION_STORAGE_PREFIX}${url}`);
    } else {
      localStorage.setItem(`${POSITION_STORAGE_PREFIX}${url}`, String(Math.floor(time)));
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function clampSpeed(speed: number): PlaybackSpeed {
  let closest: PlaybackSpeed = 1;
  let minDiff = Infinity;
  for (const s of PLAYBACK_SPEEDS) {
    const diff = Math.abs(s - speed);
    if (diff < minDiff) {
      minDiff = diff;
      closest = s;
    }
  }
  return closest;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  src,
  title,
  sources,
  subtitleUrl,
  defaultSpeed = 1,
  autoplay = false,
  subtitlesEnabled = true,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const seekBarRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastSavedSecRef = useRef<number>(-1);

  const qualityList = useMemo<VideoQualitySource[]>(() => {
    if (sources && sources.length > 0) return sources;
    return src ? [{ label: 'Auto', url: src }] : [];
  }, [sources, src]);

  const [activeUrl, setActiveUrl] = useState<string>(src);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(() => clampSpeed(defaultSpeed));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPiP, setIsPiP] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(subtitlesEnabled);
  const [resolvedSubtitleUrl, setResolvedSubtitleUrl] = useState<string | undefined>(undefined);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resumedFrom, setResumedFrom] = useState<number | null>(null);

  // Sync activeUrl when src prop changes
  useEffect(() => {
    setActiveUrl(src);
    setErrorMessage(null);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setResumedFrom(null);
    lastSavedSecRef.current = -1;
  }, [src]);

  // Sync default speed & subtitle preference when settings change
  useEffect(() => {
    const next = clampSpeed(defaultSpeed);
    setSpeed(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  }, [defaultSpeed]);

  useEffect(() => {
    setShowSubtitles(subtitlesEnabled);
  }, [subtitlesEnabled]);

  // Convert .srt subtitle tracks into WebVTT blob URLs; pass .vtt through directly
  useEffect(() => {
    let revokedUrl: string | null = null;
    let cancelled = false;

    if (!subtitleUrl) {
      setResolvedSubtitleUrl(undefined);
      return;
    }

    const isSrt = subtitleUrl.toLowerCase().split('?')[0].endsWith('.srt');
    if (!isSrt) {
      setResolvedSubtitleUrl(subtitleUrl);
      return;
    }

    fetch(subtitleUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((srtText) => {
        if (cancelled) return;
        const vtt = srtToVtt(srtText);
        const blob = new Blob([vtt], { type: 'text/vtt' });
        revokedUrl = URL.createObjectURL(blob);
        setResolvedSubtitleUrl(revokedUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedSubtitleUrl(undefined);
        }
      });

    return () => {
      cancelled = true;
      if (revokedUrl) {
        URL.revokeObjectURL(revokedUrl);
      }
    };
  }, [subtitleUrl]);

  // Sync textTrack mode with showSubtitles
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks || video.textTracks.length === 0) return;
    for (let i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = showSubtitles ? 'showing' : 'hidden';
    }
  }, [showSubtitles, resolvedSubtitleUrl]);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    setControlsVisible(true);
    if (isPlaying && !showSettingsMenu) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2600);
    }
  }, [isPlaying, showSettingsMenu]);

  useEffect(() => {
    if (!isPlaying) {
      setControlsVisible(true);
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    } else {
      scheduleHideControls();
    }
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [isPlaying, scheduleHideControls]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !activeUrl) return;
    if (video.paused || video.ended) {
      void video.play().catch(() => {
        // Autoplay or playback blocked
      });
    } else {
      video.pause();
    }
  }, [activeUrl]);

  const seekBy = useCallback((seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    const maxTime = Number.isFinite(video.duration) ? video.duration : Infinity;
    const next = Math.max(0, Math.min(maxTime, video.currentTime + seconds));
    video.currentTime = next;
    setCurrentTime(next);
  }, []);

  const adjustVolume = useCallback((delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.max(0, Math.min(1, Number((video.volume + delta).toFixed(2))));
    video.volume = next;
    video.muted = next === 0;
    setVolume(next);
    setIsMuted(next === 0);
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && video.volume === 0) {
      video.volume = 0.5;
      setVolume(0.5);
    }
  }, []);

  const changeSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    const video = videoRef.current;
    setSpeed(nextSpeed);
    if (video) {
      video.playbackRate = nextSpeed;
    }
  }, []);

  const stepSpeed = useCallback(
    (direction: -1 | 1) => {
      const idx = PLAYBACK_SPEEDS.indexOf(speed);
      const nextIdx = Math.max(0, Math.min(PLAYBACK_SPEEDS.length - 1, idx + direction));
      changeSpeed(PLAYBACK_SPEEDS[nextIdx]);
    },
    [speed, changeSpeed]
  );

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePiP = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture?.().catch(() => {});
    } else if (document.pictureInPictureEnabled && typeof video.requestPictureInPicture === 'function') {
      void video.requestPictureInPicture().catch(() => {});
    }
  }, []);

  // Fullscreen & PiP listeners
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onEnterPiP = () => setIsPiP(true);
    const onLeavePiP = () => setIsPiP(false);
    video.addEventListener('enterpictureinpicture', onEnterPiP);
    video.addEventListener('leavepictureinpicture', onLeavePiP);
    return () => {
      video.removeEventListener('enterpictureinpicture', onEnterPiP);
      video.removeEventListener('leavepictureinpicture', onLeavePiP);
    };
  }, []);

  // Global keyboard shortcuts for player
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      handleMediaKeyDown(e, {
        togglePlay,
        seekBy,
        adjustVolume,
        toggleMute,
        toggleFullscreen,
        togglePiP,
        stepSpeed,
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, seekBy, adjustVolume, toggleMute, toggleFullscreen, togglePiP, stepSpeed]);

  // Save position on unmount
  useEffect(() => {
    const video = videoRef.current;
    const url = activeUrl;
    return () => {
      if (video && url && video.currentTime > 2) {
        savePosition(url, video.currentTime);
      }
    };
  }, [activeUrl]);

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration || 0);
    video.playbackRate = speed;

    // Resume playback position if saved and meaningful
    const saved = getSavedPosition(activeUrl);
    if (saved > 2 && (!video.duration || saved < video.duration - 2)) {
      video.currentTime = saved;
      setCurrentTime(saved);
      setResumedFrom(saved);
    }

    if (autoplay) {
      void video.play().catch(() => {});
    }
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    setCurrentTime(video.currentTime);

    const sec = Math.floor(video.currentTime);
    if (sec !== lastSavedSecRef.current && sec % 3 === 0) {
      lastSavedSecRef.current = sec;
      savePosition(activeUrl, video.currentTime);
    }

    if (video.buffered && video.buffered.length > 0) {
      setBufferedEnd(video.buffered.end(video.buffered.length - 1));
    }
  };

  const handleVideoError = () => {
    const video = videoRef.current;
    const code = video?.error?.code;
    let msg = 'Unable to play this media source.';
    if (code === MediaError.MEDIA_ERR_NETWORK) {
      msg = 'Network error while loading the media stream.';
    } else if (code === MediaError.MEDIA_ERR_DECODE) {
      msg = 'Media decoding failed or codec is unsupported.';
    } else if (code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
      msg = 'Media format not supported or protected by DRM (DRM playback is not bypassed).';
    }
    setErrorMessage(msg);
    onError?.(msg);
  };

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = seekBarRef.current;
    const video = videoRef.current;
    if (!bar || !video || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const target = ratio * duration;
    video.currentTime = target;
    setCurrentTime(target);
  };

  const handleSeekMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = seekBarRef.current;
    if (!bar || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverPercent(ratio * 100);
    setHoverTime(ratio * duration);
  };

  const handleQualitySwitch = (nextUrl: string) => {
    if (nextUrl === activeUrl) return;
    const video = videoRef.current;
    const resumeTime = video ? video.currentTime : 0;
    const wasPlaying = video ? !video.paused : false;
    setActiveUrl(nextUrl);
    setShowSettingsMenu(false);

    window.setTimeout(() => {
      const v = videoRef.current;
      if (!v) return;
      const onReady = () => {
        v.currentTime = resumeTime;
        v.playbackRate = speed;
        if (wasPlaying) {
          void v.play().catch(() => {});
        }
        v.removeEventListener('loadedmetadata', onReady);
      };
      v.addEventListener('loadedmetadata', onReady);
    }, 0);
  };

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPercent = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHideControls}
      onMouseLeave={() => isPlaying && !showSettingsMenu && setControlsVisible(false)}
      className="relative w-full aspect-video max-h-[75vh] bg-black rounded-2xl overflow-hidden border border-white/10 shadow-2xl select-none group"
    >
      {/* HTML5 Video Element */}
      <video
        ref={videoRef}
        src={activeUrl}
        playsInline
        crossOrigin="anonymous"
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          setIsPlaying(false);
          if (videoRef.current) savePosition(activeUrl, videoRef.current.currentTime);
        }}
        onEnded={() => {
          setIsPlaying(false);
          savePosition(activeUrl, 0);
        }}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onProgress={handleTimeUpdate}
        onError={handleVideoError}
        className="w-full h-full object-contain bg-black cursor-pointer"
      >
        {resolvedSubtitleUrl && (
          <track
            kind="subtitles"
            label="Subtitles"
            src={resolvedSubtitleUrl}
            default={showSubtitles}
          />
        )}
      </video>

      {/* Top Title & Resume Badge */}
      <div
        className={`absolute top-0 inset-x-0 px-5 py-3.5 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between transition-opacity duration-200 pointer-events-none ${
          controlsVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-block w-2 h-2 rounded-full bg-[#5AA9FF] shadow-[0_0_10px_#5AA9FF]" />
          <span className="text-sm font-medium text-zinc-100 truncate">
            {title || 'PRIVA Media Player'}
          </span>
        </div>
        {resumedFrom !== null && (
          <span className="text-xs px-2.5 py-1 rounded-full bg-[#0A84FF]/30 border border-[#5AA9FF]/40 text-purple-200">
            Resumed from {formatTime(resumedFrom)}
          </span>
        )}
      </div>

      {/* Center Play Overlay when paused */}
      {!isPlaying && !errorMessage && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#0A84FF]/90 hover:bg-[#5AA9FF] text-white flex items-center justify-center shadow-[0_0_30px_rgba(10,132,255,0.55)] transition-all hover:scale-105"
        >
          <Play className="w-7 h-7 fill-current ml-0.5" />
        </button>
      )}

      {/* Error Overlay */}
      {errorMessage && (
        <div className="absolute inset-0 bg-zinc-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <AlertCircle className="w-10 h-10 text-[#5AA9FF]" />
          <p className="text-sm font-medium text-zinc-100 max-w-md">{errorMessage}</p>
        </div>
      )}

      {/* Settings / Speed / Quality Popover */}
      {showSettingsMenu && (
        <div className="absolute bottom-20 right-4 w-64 rounded-xl bg-zinc-900/95 backdrop-blur-md border border-white/10 p-3 shadow-2xl z-20 text-xs text-zinc-200 space-y-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5 font-semibold">
              Playback Speed
            </div>
            <div className="grid grid-cols-4 gap-1">
              {PLAYBACK_SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => changeSpeed(s)}
                  className={`py-1 rounded-md font-mono transition-colors ${
                    speed === s
                      ? 'bg-[#0A84FF] text-white'
                      : 'bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          {qualityList.length > 1 && (
            <div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-400 mb-1.5 font-semibold">
                Quality
              </div>
              <div className="flex flex-wrap gap-1">
                {qualityList.map((q) => (
                  <button
                    key={q.url}
                    type="button"
                    onClick={() => handleQualitySwitch(q.url)}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      activeUrl === q.url
                        ? 'bg-[#0A84FF] text-white'
                        : 'bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-white/10 pt-2">
            <div className="text-[11px] uppercase tracking-wider text-zinc-400 mb-1 font-semibold">
              Shortcuts
            </div>
            <div className="space-y-0.5 text-[11px] text-zinc-400">
              {SHORTCUT_HINTS.slice(0, 5).map((hint) => (
                <div key={hint.keys} className="flex justify-between">
                  <span>{hint.action}</span>
                  <span className="font-mono text-zinc-300">{hint.keys}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Controls Bar */}
      <div
        className={`absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 pt-8 pb-3 transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Interactive Seek Bar */}
        <div
          ref={seekBarRef}
          onClick={handleSeekClick}
          onMouseMove={handleSeekMove}
          onMouseLeave={() => setHoverTime(null)}
          role="slider"
          aria-label="Seek timeline"
          aria-valuemin={0}
          aria-valuemax={duration || 0}
          aria-valuenow={currentTime}
          className="relative h-2 w-full bg-white/20 rounded-full cursor-pointer mb-3 group/seek flex items-center"
        >
          {/* Buffered progress */}
          <div
            className="absolute left-0 top-0 bottom-0 bg-white/30 rounded-full pointer-events-none"
            style={{ width: `${bufferedPercent}%` }}
          />
          {/* Played progress */}
          <div
            className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-[#0A84FF] to-[#5AA9FF] rounded-full pointer-events-none"
            style={{ width: `${progressPercent}%` }}
          />
          {/* Scrubber thumb */}
          <div
            className="absolute w-3.5 h-3.5 -ml-1.5 rounded-full bg-[#5AA9FF] ring-2 ring-white shadow opacity-0 group-hover/seek:opacity-100 transition-opacity pointer-events-none"
            style={{ left: `${progressPercent}%` }}
          />
          {/* Hover Time Preview */}
          {hoverTime !== null && (
            <div
              className="absolute -top-8 -translate-x-1/2 px-2 py-0.5 rounded bg-zinc-900/95 border border-white/10 text-[11px] font-mono text-zinc-100 pointer-events-none whitespace-nowrap"
              style={{ left: `${hoverPercent}%` }}
            >
              {formatTime(hoverTime)}
            </div>
          )}
        </div>

        {/* Control Buttons Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="p-1.5 rounded-lg hover:bg-white/10 text-white transition-colors"
            >
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="Rewind 10 seconds"
              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-200 transition-colors"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="Forward 10 seconds"
              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-200 transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            {/* Volume & Mute */}
            <div className="flex items-center gap-1.5 ml-1">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-200 transition-colors"
              >
                <VolumeIcon className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                style={{ '--fill': `${(isMuted ? 0 : volume) * 100}%` } as React.CSSProperties}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (videoRef.current) {
                    videoRef.current.volume = next;
                    videoRef.current.muted = next === 0;
                  }
                  setVolume(next);
                  setIsMuted(next === 0);
                }}
                aria-label="Volume"
                className="w-20 accent-[#5AA9FF] cursor-pointer h-1"
              />
            </div>

            {/* Timestamp */}
            <span className="ml-2 text-xs font-mono text-zinc-300">
              {formatTime(currentTime)} <span className="text-zinc-500">/</span> {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Speed badge quick-cycle */}
            <button
              type="button"
              onClick={() => stepSpeed(1)}
              title="Cycle playback speed"
              className="px-2 py-1 rounded-md text-xs font-mono bg-white/10 hover:bg-[#0A84FF]/60 text-zinc-100 transition-colors"
            >
              {speed}x
            </button>

            {/* Subtitles toggle */}
            <button
              type="button"
              onClick={() => setShowSubtitles((v) => !v)}
              disabled={!resolvedSubtitleUrl}
              aria-label="Toggle subtitles"
              title={resolvedSubtitleUrl ? 'Toggle subtitles' : 'No subtitle track loaded'}
              className={`p-1.5 rounded-lg transition-colors ${
                !resolvedSubtitleUrl
                  ? 'text-zinc-600 cursor-not-allowed'
                  : showSubtitles
                    ? 'bg-[#0A84FF]/40 text-[#5AA9FF]'
                    : 'hover:bg-white/10 text-zinc-300'
              }`}
            >
              <Subtitles className="w-4 h-4" />
            </button>

            {/* Settings (Speed & Quality) */}
            <button
              type="button"
              onClick={() => setShowSettingsMenu((v) => !v)}
              aria-label="Player settings"
              className={`p-1.5 rounded-lg transition-colors ${
                showSettingsMenu ? 'bg-[#0A84FF]/40 text-[#5AA9FF]' : 'hover:bg-white/10 text-zinc-200'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Picture-in-Picture */}
            <button
              type="button"
              onClick={togglePiP}
              aria-label="Picture-in-Picture"
              title="Picture-in-Picture (P)"
              className={`p-1.5 rounded-lg transition-colors ${
                isPiP ? 'bg-[#0A84FF]/40 text-[#5AA9FF]' : 'hover:bg-white/10 text-zinc-200'
              }`}
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              title="Fullscreen (F)"
              className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-200 transition-colors"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
