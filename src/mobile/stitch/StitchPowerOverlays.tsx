import React, { useEffect, useRef, useState } from 'react';
import {
  Disc3,
  Headphones,
  Lock,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Timer,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { TabInfo } from '../../shared/types';
import { getHostnameSafe } from '../../shared/url';
import { SiteFavicon } from '../../renderer/components/SiteFavicon';

export interface RadioTrack {
  id: string;
  title: string;
  url: string;
}

export type EqPreset = 'off' | 'warm' | 'bass' | 'vocal';

/**
 * #2 Stealth Curtain (AMOLED Blackout Mode) + #43 Pocket Guard Hold-to-Unlock.
 */
export function StealthCurtainOverlay({
  title,
  isPlaying,
  onTogglePlay,
  onPrev,
  onNext,
  onUnlock,
}: {
  title: string;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onUnlock: () => void;
}) {
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimer = useRef<number | null>(null);
  const [nowText, setNowText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const t = window.setInterval(() => {
      setNowText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 15_000);
    return () => window.clearInterval(t);
  }, []);

  const startHold = () => {
    if (holdTimer.current) window.clearInterval(holdTimer.current);
    const start = Date.now();
    holdTimer.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / 900) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdTimer.current) window.clearInterval(holdTimer.current);
        holdTimer.current = null;
        onUnlock();
      }
    }, 30);
  };

  const cancelHold = () => {
    if (holdTimer.current) {
      window.clearInterval(holdTimer.current);
      holdTimer.current = null;
    }
    setHoldProgress(0);
  };

  return (
    <div
      role="dialog"
      aria-label="Stealth Curtain OLED Blackout"
      className="fixed inset-0 z-[70] bg-black text-white/75 flex flex-col items-center justify-between py-14 px-6 select-none"
    >
      <div className="text-center space-y-1">
        <div className="text-4xl font-light tracking-tight tabular-nums text-white/60">{nowText}</div>
        <div className="text-[11px] uppercase tracking-widest text-[#8B5CF6]/80 font-semibold">
          Stealth Curtain · OLED Saver
        </div>
      </div>

      <div className="w-full max-w-xs text-center space-y-6">
        <p className="text-sm font-medium text-white/70 truncate px-2">{title || 'Background Audio'}</p>
        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous track"
            className="w-12 h-12 rounded-full border border-white/10 flex items-center justify-center text-white/60 active:scale-95"
          >
            <SkipBack className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-16 h-16 rounded-full border border-[#8B5CF6]/40 bg-[#1E1438]/50 flex items-center justify-center text-[#B59EFF] active:scale-95"
          >
            {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next track"
            className="w-12 h-12 rounded-full border border-white/10 flex items-center justify-center text-white/60 active:scale-95"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </div>

      <button
        type="button"
        onPointerDown={startHold}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        className="relative overflow-hidden h-12 px-6 rounded-full border border-white/15 bg-white/[0.03] flex items-center gap-2 text-xs font-medium text-white/65"
      >
        <span
          className="absolute inset-y-0 left-0 bg-[#8B5CF6]/30 transition-none"
          style={{ width: `${holdProgress}%` }}
        />
        <Unlock className="w-4 h-4 relative z-10 text-[#B59EFF]" />
        <span className="relative z-10">Hold 1s to Unlock</span>
      </button>
    </div>
  );
}

/**
 * #43 Standalone Pocket Guard touch-lock overlay.
 */
export function PocketGuardOverlay({ onUnlock }: { onUnlock: () => void }) {
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimer = useRef<number | null>(null);

  const startHold = () => {
    if (holdTimer.current) window.clearInterval(holdTimer.current);
    const start = Date.now();
    holdTimer.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / 900) * 100);
      setHoldProgress(pct);
      if (pct >= 100) {
        if (holdTimer.current) window.clearInterval(holdTimer.current);
        holdTimer.current = null;
        onUnlock();
      }
    }, 30);
  };

  const cancelHold = () => {
    if (holdTimer.current) {
      window.clearInterval(holdTimer.current);
      holdTimer.current = null;
    }
    setHoldProgress(0);
  };

  return (
    <div
      role="dialog"
      aria-label="Pocket Guard Touch Lock"
      className="fixed inset-0 z-[65] bg-black flex flex-col items-center justify-end pb-14 px-6 select-none"
    >
      <div className="rounded-2xl border border-white/10 bg-[#0A0A0D] px-4 py-3 mb-4 flex items-center gap-2 text-xs text-white/60">
        <Lock className="w-4 h-4 text-[#8B5CF6]" />
        <span>Pocket Guard · OLED Ultra-Low Battery + Audio Only</span>
      </div>
      <button
        type="button"
        onPointerDown={startHold}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        className="relative overflow-hidden h-12 px-6 rounded-full border border-white/15 bg-white/[0.03] flex items-center gap-2 text-xs font-semibold text-white/75"
      >
        <span
          className="absolute inset-y-0 left-0 bg-[#8B5CF6]/40 transition-none"
          style={{ width: `${holdProgress}%` }}
        />
        <Unlock className="w-4 h-4 relative z-10 text-[#B59EFF]" />
        <span className="relative z-10">Hold 1s to Unlock Screen</span>
      </button>
    </div>
  );
}

/**
 * #33 Picture-in-Picture Floating Browser Bubble ("Chat-Head Tab").
 */
export function FloatingTabBubble({
  tab,
  onRestore,
  onClose,
}: {
  tab: TabInfo;
  onRestore: () => void;
  onClose: () => void;
}) {
  const [pos, setPos] = useState({ x: 16, y: 120 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  return (
    <div
      className="fixed z-[55] flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-full st-dock-glass border border-[#433175] select-none touch-none"
      style={{ right: pos.x, bottom: pos.y }}
      onPointerDown={(e) => {
        dragRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          origX: pos.x,
          origY: pos.y,
          moved: false,
        };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
        setPos({
          x: Math.max(8, Math.min(window.innerWidth - 180, dragRef.current.origX - dx)),
          y: Math.max(70, Math.min(window.innerHeight - 90, dragRef.current.origY - dy)),
        });
      }}
      onPointerUp={() => {
        const moved = dragRef.current?.moved;
        dragRef.current = null;
        if (!moved) onRestore();
      }}
    >
      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 ml-1" />
      <span className="st-favicon-pill">
        <SiteFavicon url={tab.url} favicon={tab.favicon} title={tab.title} size={14} />
      </span>
      <span className="text-[11px] font-semibold max-w-[100px] truncate text-white">
        {tab.title || getHostnameSafe(tab.url) || 'Tab'}
      </span>
      <button
        type="button"
        aria-label="Close floating tab bubble"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="w-7 h-7 rounded-full flex items-center justify-center text-white/60 hover:text-white"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

/**
 * #4 YouTube Pure Audio + DJ Controls + #42 PRIVA Radio Queue Sheet.
 */
export function DjAndRadioSheet({
  pureAudio,
  speed,
  eqPreset,
  gain,
  sleepMinutes,
  queue,
  queueIndex,
  shuffle,
  repeatOne,
  activeTitle,
  activeUrl,
  onTogglePureAudio,
  onSetSpeed,
  onSetEq,
  onSetGain,
  onSetSleep,
  onAddCurrentToQueue,
  onPlayTrackAt,
  onRemoveTrack,
  onNextTrack,
  onPrevTrack,
  onToggleShuffle,
  onToggleRepeatOne,
  onOpenCurtain,
  onClose,
}: {
  pureAudio: boolean;
  speed: number;
  eqPreset: EqPreset;
  gain: number;
  sleepMinutes: number;
  queue: RadioTrack[];
  queueIndex: number;
  shuffle: boolean;
  repeatOne: boolean;
  activeTitle: string;
  activeUrl: string;
  onTogglePureAudio: () => void;
  onSetSpeed: (s: number) => void;
  onSetEq: (eq: EqPreset) => void;
  onSetGain: (g: number) => void;
  onSetSleep: (mins: number) => void;
  onAddCurrentToQueue: () => void;
  onPlayTrackAt: (idx: number) => void;
  onRemoveTrack: (id: string) => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onToggleShuffle: () => void;
  onToggleRepeatOne: () => void;
  onOpenCurtain: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-label="Audio DJ & PRIVA Radio"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl st-card border border-[var(--st-border)] p-4 space-y-4 max-h-[85vh] overflow-y-auto mobile-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#8B5CF6]" />
            <h2 className="text-base font-semibold">Audio DJ &amp; PRIVA Radio</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Audio DJ"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--st-text-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pure Audio + Stealth Curtain */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onTogglePureAudio}
            className="h-12 px-3 rounded-2xl border flex items-center justify-center gap-2 text-xs font-semibold mobile-touch"
            style={
              pureAudio
                ? { backgroundColor: 'var(--st-primary)', borderColor: 'var(--st-primary)', color: '#0A0A0D' }
                : { backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)' }
            }
          >
            <Headphones className="w-4 h-4" />
            <span>{pureAudio ? 'Pure Audio On' : 'Pure Audio'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCurtain();
            }}
            className="h-12 px-3 rounded-2xl bg-[var(--st-surface)] border border-[var(--st-border)] flex items-center justify-center gap-2 text-xs font-semibold mobile-touch"
          >
            <Moon className="w-4 h-4 text-[#8B5CF6]" />
            <span>Stealth Curtain</span>
          </button>
        </div>

        {/* Playback Speed */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[var(--st-text-muted)]">Playback Speed</div>
          <div className="grid grid-cols-6 gap-1.5">
            {[0.75, 1, 1.25, 1.5, 2, 2.5].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSetSpeed(s)}
                className="h-10 rounded-xl text-xs font-semibold border"
                style={
                  speed === s
                    ? { backgroundColor: 'var(--st-primary-container)', borderColor: 'var(--st-primary)', color: 'var(--st-on-primary-container)' }
                    : { backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)', color: 'var(--st-text-muted)' }
                }
              >
                {s}x
              </button>
            ))}
          </div>
        </div>

        {/* Bass Boost / EQ */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[var(--st-text-muted)]">Equalizer Preset</div>
          <div className="grid grid-cols-4 gap-1.5">
            {([
              { id: 'off', label: 'Flat' },
              { id: 'warm', label: 'Warm' },
              { id: 'bass', label: 'Bass+' },
              { id: 'vocal', label: 'Vocal' },
            ] as const).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSetEq(p.id)}
                className="h-10 rounded-xl text-xs font-semibold border"
                style={
                  eqPreset === p.id
                    ? { backgroundColor: 'var(--st-primary-container)', borderColor: 'var(--st-primary)', color: 'var(--st-on-primary-container)' }
                    : { backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)', color: 'var(--st-text-muted)' }
                }
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loudness Boost (100%-200% Gain) */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[var(--st-text-muted)]">Loudness Boost (Songs &amp; Video)</div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { v: 1, label: '100%' },
              { v: 1.25, label: '125%' },
              { v: 1.5, label: '150%' },
              { v: 2, label: '200%' },
            ].map((g) => (
              <button
                key={g.v}
                type="button"
                onClick={() => onSetGain(g.v)}
                className="h-10 rounded-xl text-xs font-semibold border"
                style={
                  gain === g.v
                    ? { backgroundColor: 'var(--st-primary-container)', borderColor: 'var(--st-primary)', color: 'var(--st-on-primary-container)' }
                    : { backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)', color: 'var(--st-text-muted)' }
                }
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sleep Timer */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--st-text-muted)]">
            <Timer className="w-3.5 h-3.5" />
            <span>Sleep Timer</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 15, 30, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSetSleep(m)}
                className="h-10 rounded-xl text-xs font-semibold border"
                style={
                  sleepMinutes === m
                    ? { backgroundColor: 'var(--st-primary-container)', borderColor: 'var(--st-primary)', color: 'var(--st-on-primary-container)' }
                    : { backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)', color: 'var(--st-text-muted)' }
                }
              >
                {m === 0 ? 'Off' : `${m}m`}
              </button>
            ))}
          </div>
        </div>

        {/* #42 PRIVA Radio Queue */}
        <div className="space-y-2 pt-2 border-t border-[var(--st-border)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-[#8B5CF6]" />
              <span className="text-xs font-semibold">PRIVA Radio Queue ({queue.length})</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPrevTrack}
                aria-label="Previous queue track"
                className="w-9 h-9 rounded-lg bg-[var(--st-surface)] border border-[var(--st-border)] flex items-center justify-center"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onNextTrack}
                aria-label="Next queue track"
                className="w-9 h-9 rounded-lg bg-[var(--st-surface)] border border-[var(--st-border)] flex items-center justify-center"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Shuffle queue"
                className="w-9 h-9 rounded-lg border flex items-center justify-center"
                style={
                  shuffle
                    ? { backgroundColor: 'var(--st-primary-container)', borderColor: 'var(--st-primary)', color: 'var(--st-on-primary-container)' }
                    : { backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)', color: 'var(--st-text-muted)' }
                }
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleRepeatOne}
                aria-label="Repeat one"
                className="w-9 h-9 rounded-lg border flex items-center justify-center"
                style={
                  repeatOne
                    ? { backgroundColor: 'var(--st-primary-container)', borderColor: 'var(--st-primary)', color: 'var(--st-on-primary-container)' }
                    : { backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)', color: 'var(--st-text-muted)' }
                }
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {activeUrl.startsWith('http') && (
            <button
              type="button"
              onClick={onAddCurrentToQueue}
              className="w-full h-10 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#8B5CF6]" />
              <span className="truncate max-w-[240px]">Queue: {activeTitle || getHostnameSafe(activeUrl)}</span>
            </button>
          )}

          {queue.length === 0 ? (
            <p className="text-[11px] text-[var(--st-text-muted)] text-center py-2">
              Open any YouTube video or audio page and tap Queue above to build your ad-free radio mix.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto mobile-scroll">
              {queue.map((tr, idx) => (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                  style={
                    idx === queueIndex
                      ? { backgroundColor: 'var(--st-primary-container)', borderColor: 'var(--st-primary)' }
                      : { backgroundColor: 'var(--st-surface)', borderColor: 'var(--st-border)' }
                  }
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrackAt(idx)}
                    className="flex-1 min-w-0 text-left text-xs font-medium truncate"
                  >
                    {idx === queueIndex ? '▶ ' : ''}{tr.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveTrack(tr.id)}
                    aria-label="Remove from queue"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--st-text-muted)] hover:text-red-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
