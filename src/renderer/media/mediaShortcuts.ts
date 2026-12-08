export const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export interface MediaShortcutHandlers {
  togglePlay: () => void;
  seekBy: (seconds: number) => void;
  adjustVolume: (delta: number) => void;
  toggleMute: () => void;
  toggleFullscreen: () => void;
  togglePiP: () => void;
  stepSpeed: (direction: -1 | 1) => void;
}

export interface ShortcutHint {
  keys: string;
  action: string;
}

export const SHORTCUT_HINTS: ShortcutHint[] = [
  { keys: 'Space / K', action: 'Play / Pause' },
  { keys: '← / J', action: 'Rewind 10s' },
  { keys: '→ / L', action: 'Forward 10s' },
  { keys: '↑ / ↓', action: 'Volume Up / Down' },
  { keys: 'M', action: 'Mute / Unmute' },
  { keys: 'F', action: 'Fullscreen' },
  { keys: 'P', action: 'Picture-in-Picture' },
  { keys: '[ / ]', action: 'Playback Speed' },
];

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return target.isContentEditable;
}

/**
 * Handles keyboard shortcuts for the PRIVA HTML5 Video Player.
 * Returns true if the event matched a shortcut and was handled.
 */
export function handleMediaKeyDown(
  event: KeyboardEvent,
  handlers: MediaShortcutHandlers
): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return false;
  }

  if (isEditableTarget(event.target)) {
    return false;
  }

  const key = event.key.toLowerCase();

  switch (key) {
    case ' ':
    case 'k':
      event.preventDefault();
      handlers.togglePlay();
      return true;

    case 'arrowleft':
    case 'j':
      event.preventDefault();
      handlers.seekBy(-10);
      return true;

    case 'arrowright':
    case 'l':
      event.preventDefault();
      handlers.seekBy(10);
      return true;

    case 'arrowup':
      event.preventDefault();
      handlers.adjustVolume(0.05);
      return true;

    case 'arrowdown':
      event.preventDefault();
      handlers.adjustVolume(-0.05);
      return true;

    case 'm':
      event.preventDefault();
      handlers.toggleMute();
      return true;

    case 'f':
      event.preventDefault();
      handlers.toggleFullscreen();
      return true;

    case 'p':
      event.preventDefault();
      handlers.togglePiP();
      return true;

    case '[':
      event.preventDefault();
      handlers.stepSpeed(-1);
      return true;

    case ']':
      event.preventDefault();
      handlers.stepSpeed(1);
      return true;

    default:
      return false;
  }
}
