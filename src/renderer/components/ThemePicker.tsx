import React, { useRef, useState } from 'react';
import type { PrivaSettings, ThemeMode } from '../../shared/types';
import {
  CUSTOM_WALLPAPER_STORAGE,
  GRADIENTS,
  PHOTOS,
  SOLIDS,
  fileToWallpaperDataUrl,
  photoUrl,
} from '../../shared/themes';

interface Props {
  settings: PrivaSettings;
  onChange: (patch: Partial<PrivaSettings>) => Promise<void> | void;
}

const CLEAN_THEMES: Array<{ id: ThemeMode; label: string; bg: string; fg: string }> = [
  { id: 'light', label: 'Light', bg: '#ffffff', fg: '#111113' },
  { id: 'safari', label: 'Safari Light', bg: '#f5f5f7', fg: '#007aff' },
  { id: 'dark', label: 'Dark', bg: '#0d0d0f', fg: '#a78bfa' },
  { id: 'amoled', label: 'AMOLED Black', bg: '#000000', fg: '#a78bfa' },
  { id: 'system', label: 'Match System', bg: 'linear-gradient(90deg,#ffffff 50%,#0d0d0f 50%)', fg: '#0A84FF' },
];

const H: React.FC<{ children: React.ReactNode; hint?: string }> = ({ children, hint }) => (
  <div className="mb-2">
    <h3 className="text-xs font-bold">{children}</h3>
    {hint && <p className="text-[11px] text-[var(--priva-text-muted)]">{hint}</p>}
  </div>
);

export const ThemePicker: React.FC<Props> = ({ settings, onChange }) => {
  const current = settings.appearance.wallpaper;
  const fileRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');

  const setWallpaper = (wallpaper: string) =>
    void onChange({ appearance: { ...settings.appearance, wallpaper } });
  const ring = (active: boolean) =>
    active ? 'ring-2 ring-[var(--priva-accent)] ring-offset-2 ring-offset-[var(--priva-bg)]' : '';

  const handleUpload = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setErr('');
    try {
      const data = await fileToWallpaperDataUrl(f);
      localStorage.setItem(CUSTOM_WALLPAPER_STORAGE, data);
      setWallpaper('custom');
    } catch {
      setErr('Could not use that image. Try a JPG or PNG.');
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <H hint="Pick how the app looks. Changes apply instantly.">Clean themes</H>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {CLEAN_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => void onChange({ appearance: { ...settings.appearance, theme: t.id } })}
              className={`rounded-2xl border border-[var(--priva-border)] overflow-hidden text-left ${ring(settings.appearance.theme === t.id)}`}
            >
              <div className="h-14 flex items-center justify-center" style={{ background: t.bg }}>
                <span className="w-6 h-1.5 rounded-full" style={{ background: t.fg }} />
              </div>
              <p className="px-2 py-1.5 text-[11px] font-semibold">{t.label}</p>
            </button>
          ))}
        </div>
      </section>

      <section>
        <H hint="Used behind the New Tab page.">Solid colours</H>
        <div className="grid grid-cols-6 gap-2.5">
          {SOLIDS.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.label}
              aria-label={s.label}
              onClick={() => setWallpaper(`solid:${s.color}`)}
              className={`aspect-square rounded-full border border-[var(--priva-border-strong)] ${ring(current === `solid:${s.color}`)}`}
              style={{ background: s.color }}
            />
          ))}
          <label
            title="Custom colour"
            className="aspect-square rounded-full border border-dashed border-[var(--priva-border-strong)] flex items-center justify-center text-[10px] cursor-pointer overflow-hidden relative"
          >
            +
            <input
              type="color"
              aria-label="Custom colour"
              className="absolute inset-0 opacity-0 cursor-pointer"
              onChange={(e) => setWallpaper(`solid:${e.target.value}`)}
            />
          </label>
        </div>
      </section>

      <section>
        <H>Gradients</H>
        <div className="grid grid-cols-5 gap-2.5">
          {GRADIENTS.map((g) => (
            <button
              key={g.id}
              type="button"
              title={g.label}
              aria-label={g.label}
              onClick={() => setWallpaper(`grad:${g.id}`)}
              className={`aspect-[3/4] rounded-xl border border-[var(--priva-border)] ${ring(current === `grad:${g.id}`)}`}
              style={{ backgroundImage: g.css }}
            />
          ))}
        </div>
      </section>

      <section>
        <H hint="Nature photos from Wikimedia Commons (free licences). They load when you pick one.">
          Photos
        </H>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
          {PHOTOS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={`${p.label} · ${p.credit}`}
              onClick={() => setWallpaper(`photo:${p.id}`)}
              className={`relative aspect-[3/4] rounded-xl overflow-hidden border border-[var(--priva-border)] bg-[var(--priva-surface)] ${ring(current === `photo:${p.id}`)}`}
            >
              <img
                src={photoUrl(p, 240)}
                alt={p.label}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <span className="absolute inset-x-0 bottom-0 px-1.5 py-1 text-[10px] font-semibold text-white bg-gradient-to-t from-black/70 to-transparent text-left">
                {p.label}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <H hint="Best for tall phone photos. Stays on this device.">Your photo</H>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleUpload(e.target.files)}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--priva-accent)] text-white"
          >
            Choose from gallery
          </button>
          <button
            type="button"
            onClick={() => setWallpaper('aurora')}
            className="px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--priva-border)]"
          >
            Reset wallpaper
          </button>
        </div>
        {err && <p className="text-[11px] text-red-400 mt-1.5">{err}</p>}
      </section>
    </div>
  );
};
