import React, { useState } from 'react';
import { ChevronRight, Flame, Lock, Palette, RefreshCw, Upload } from 'lucide-react';
import type { DnsProviderId, PrivaSettings, SearchEngineId, ThemeMode } from '../../shared/types';
import { SEARCH_ENGINES } from '../../shared/defaults';
import { StitchHeader, StitchSwitch } from './StitchControls';
import wallpaperMountains from '../assets/wallpapers/mountains.png';
import wallpaperSunset from '../assets/wallpapers/sunset.png';
import wallpaperLandscape from '../assets/wallpapers/landscape.png';
import wallpaperAurora from '../assets/wallpapers/aurora.png';

export type MobileBgPreset = {
  id: string;
  label: string;
  type: 'solid' | 'gradient' | 'wallpaper';
  value: string;
  image?: string;
};

export const SOLID_THEMES: MobileBgPreset[] = [
  { id: 'solid-amoled', label: 'Pure Black', type: 'solid', value: '#000000' },
  { id: 'solid-navy', label: 'Midnight Navy', type: 'solid', value: '#0b1020' },
  { id: 'solid-forest', label: 'Deep Forest', type: 'solid', value: '#0a1813' },
  { id: 'solid-crimson', label: 'Obsidian Wine', type: 'solid', value: '#1a0c12' },
  { id: 'solid-slate', label: 'Graphite', type: 'solid', value: '#141418' },
];

export const GRADIENT_THEMES: MobileBgPreset[] = [
  {
    id: 'grad-nebula',
    label: 'Nebula Violet',
    type: 'gradient',
    value: 'linear-gradient(135deg, #1b0f36 0%, #090612 100%)',
  },
  {
    id: 'grad-sunset',
    label: 'Sunset Dusk',
    type: 'gradient',
    value: 'linear-gradient(135deg, #321024 0%, #0e0914 100%)',
  },
  {
    id: 'grad-ocean',
    label: 'Ocean Abyss',
    type: 'gradient',
    value: 'linear-gradient(135deg, #0b2239 0%, #050a14 100%)',
  },
  {
    id: 'grad-aurora',
    label: 'Aurora Mist',
    type: 'gradient',
    value: 'linear-gradient(135deg, #0d2b2a 0%, #14172b 100%)',
  },
];

export const STOCK_WALLPAPERS: MobileBgPreset[] = [
  { id: 'wp-mountains', label: 'Mountains', type: 'wallpaper', value: wallpaperMountains, image: wallpaperMountains },
  { id: 'wp-sunset', label: 'Sunset', type: 'wallpaper', value: wallpaperSunset, image: wallpaperSunset },
  { id: 'wp-landscape', label: 'Landscape', type: 'wallpaper', value: wallpaperLandscape, image: wallpaperLandscape },
  { id: 'wp-aurora', label: 'Aurora', type: 'wallpaper', value: wallpaperAurora, image: wallpaperAurora },
];

export const ALL_BG_PRESETS = [...SOLID_THEMES, ...GRADIENT_THEMES, ...STOCK_WALLPAPERS];

export function StitchSettingsView({
  settings,
  bgPresetId,
  onChangeBgPreset,
  onUpdateSettings,
  onPanicWipe,
  onBack,
  onHome,
  onToast,
}: {
  settings: PrivaSettings;
  bgPresetId: string;
  onChangeBgPreset: (id: string) => void;
  onUpdateSettings: (patch: Partial<PrivaSettings>) => Promise<void>;
  onPanicWipe: () => Promise<void>;
  onBack: () => void;
  onHome: () => void;
  onToast: (msg: string) => void;
}) {
  const activeBg = ALL_BG_PRESETS.find((p) => p.id === bgPresetId) || SOLID_THEMES[0];

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: '2.0.0',
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `priva-backup-${new Date().toISOString().slice(0, 10)}.priva`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Backup exported');
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { settings?: Partial<PrivaSettings> };
      if (!parsed.settings) throw new Error('Invalid backup');
      await onUpdateSettings(parsed.settings);
      onToast('Backup restored');
    } catch {
      onToast('Invalid .priva backup file');
    } finally {
      e.target.value = '';
    }
  };

  const themes: { id: ThemeMode; label: string }[] = [
    { id: 'amoled', label: 'AMOLED' },
    { id: 'dark', label: 'Dark' },
    { id: 'light', label: 'Light' },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col st-fade-in">
      <StitchHeader title="Settings" onBack={onBack} onHome={onHome} />
      <main className="flex-1 min-h-0 overflow-y-auto mobile-scroll px-4 pb-8 space-y-5 max-w-3xl mx-auto w-full">
        {/* Appearance & Themes */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-xs font-semibold text-[var(--st-text-muted)]">Appearance &amp; Themes</span>
            <span className="text-[11px] font-medium" style={{ color: 'var(--st-primary)' }}>
              {activeBg.label}
            </span>
          </div>

          <div className="st-card rounded-2xl overflow-hidden divide-y divide-[var(--st-border)]">
            {/* Live Preview */}
            <div className="p-3.5">
              <div
                className={`relative h-24 rounded-xl border border-[var(--st-border)] overflow-hidden flex items-end p-2.5 bg-cover bg-center ${activeBg.type === 'gradient' ? 'st-gradient-drift' : ''}`}
                style={
                  activeBg.type === 'wallpaper'
                    ? { backgroundImage: `url(${activeBg.value})` }
                    : { background: activeBg.value }
                }
              >
                <div className="w-full h-8 rounded-full bg-black/65 backdrop-blur-md border border-white/10 px-3 flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 text-white font-medium">
                    <Palette className="w-3.5 h-3.5" style={{ color: 'var(--st-primary)' }} />
                    <span>{settings.appearance.theme.toUpperCase()} · {activeBg.label}</span>
                  </span>
                  <span style={{ color: 'var(--st-primary)' }} className="font-semibold">
                    New Tab
                  </span>
                </div>
              </div>
            </div>

            {/* Base Mode */}
            <div className="p-3.5 space-y-2">
              <div className="text-xs font-semibold">Base Mode</div>
              <div role="radiogroup" aria-label="Theme mode" className="grid grid-cols-3 gap-2">
                {themes.map((t) => {
                  const selected = settings.appearance.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        void onUpdateSettings({ appearance: { ...settings.appearance, theme: t.id } })
                      }
                      className="h-9 rounded-xl text-xs font-semibold border transition-colors mobile-touch"
                      style={
                        selected
                          ? {
                              backgroundColor: 'var(--st-primary)',
                              borderColor: 'var(--st-primary)',
                              color: '#0A0A0D',
                            }
                          : {
                              backgroundColor: 'var(--st-surface)',
                              borderColor: 'var(--st-border)',
                              color: 'var(--st-text-muted)',
                            }
                      }
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Solid Color Themes */}
            <div className="p-3.5 space-y-2">
              <div className="text-xs font-semibold">Solid Color Themes</div>
              <div className="grid grid-cols-5 gap-2">
                {SOLID_THEMES.map((s) => {
                  const active = bgPresetId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={s.label}
                      onClick={() => onChangeBgPreset(s.id)}
                      className="h-10 rounded-xl border-2 transition-transform active:scale-95"
                      style={{
                        backgroundColor: s.value,
                        borderColor: active ? 'var(--st-primary)' : 'var(--st-border)',
                      }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Gradient Themes */}
            <div className="p-3.5 space-y-2">
              <div className="text-xs font-semibold">Gradient Themes</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {GRADIENT_THEMES.map((g) => {
                  const active = bgPresetId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onChangeBgPreset(g.id)}
                      className="st-gradient-drift h-12 rounded-xl px-3 flex items-end pb-2 text-left text-[11px] font-semibold text-white border transition-transform active:scale-95"
                      style={{
                        background: g.value,
                        borderColor: active ? 'var(--st-primary)' : 'var(--st-border)',
                      }}
                    >
                      {g.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4K Stock Wallpapers */}
            <div className="p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">4K Stock Wallpapers</span>
                <span className="text-[11px] text-[var(--st-text-muted)]">Landscapes</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {STOCK_WALLPAPERS.map((wp) => {
                  const active = bgPresetId === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onChangeBgPreset(wp.id)}
                      className="relative h-20 rounded-xl overflow-hidden border text-left transition-transform active:scale-95"
                      style={{
                        borderColor: active ? 'var(--st-primary)' : 'var(--st-border)',
                      }}
                    >
                      <img src={wp.image} alt={wp.label} className="w-full h-full object-cover" />
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-bold text-white">
                        4K
                      </span>
                      <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-medium text-white">
                        {wp.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Force Dark Sites */}
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="text-sm font-medium">Force Dark Sites</div>
                <div className="text-xs text-[var(--st-text-muted)]">Adapt light webpages for OLED</div>
              </div>
              <StitchSwitch
                checked={settings.appearance.forceDarkSites}
                onChange={(v) =>
                  void onUpdateSettings({ appearance: { ...settings.appearance, forceDarkSites: v } })
                }
                label="Force Dark Sites"
              />
            </div>
          </div>
        </section>

        {/* Search */}
        <section className="space-y-2">
          <div className="text-xs font-semibold text-[var(--st-text-muted)] px-0.5">Search</div>
          <div className="st-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-medium">Default Search Engine</div>
              <div className="text-xs" style={{ color: 'var(--st-primary)' }}>
                {SEARCH_ENGINES[settings.general.searchEngine]?.name || 'Google'}
              </div>
            </div>
            <select
              value={settings.general.searchEngine}
              onChange={(e) =>
                void onUpdateSettings({
                  general: { ...settings.general, searchEngine: e.target.value as SearchEngineId },
                })
              }
              className="px-3 py-1.5 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs"
            >
              {(Object.keys(SEARCH_ENGINES) as SearchEngineId[]).map((id) => (
                <option key={id} value={id}>
                  {SEARCH_ENGINES[id].name}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Privacy & Security */}
        <section className="space-y-2">
          <div className="text-xs font-semibold text-[var(--st-text-muted)] px-0.5">Privacy &amp; Security</div>
          <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5">
              <span className="text-sm font-medium">Ad Blocking</span>
              <StitchSwitch
                checked={settings.privacy.adBlocking}
                onChange={(v) => void onUpdateSettings({ privacy: { ...settings.privacy, adBlocking: v } })}
                label="Ad Blocking"
              />
            </div>
            <div className="flex items-center justify-between px-4 py-3.5">
              <span className="text-sm font-medium">Tracker Blocking</span>
              <StitchSwitch
                checked={settings.privacy.trackerBlocking}
                onChange={(v) => void onUpdateSettings({ privacy: { ...settings.privacy, trackerBlocking: v } })}
                label="Tracker Blocking"
              />
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-sm font-medium">DNS-over-HTTPS</span>
              <select
                value={settings.privacy.dnsProvider}
                onChange={(e) =>
                  void onUpdateSettings({
                    privacy: { ...settings.privacy, dnsProvider: e.target.value as DnsProviderId },
                  })
                }
                className="px-3 py-1.5 rounded-xl bg-[var(--st-surface)] border border-[var(--st-border)] text-xs"
              >
                <option value="cloudflare">Cloudflare</option>
                <option value="quad9">Quad9</option>
                <option value="mullvad">Mullvad</option>
                <option value="system">System DNS</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void onPanicWipe()}
              className="w-full flex items-center justify-between px-4 py-3.5 text-left mobile-touch"
              style={{ backgroundColor: 'var(--st-error-container)', color: 'var(--st-on-error-container)' }}
            >
              <span className="text-sm font-semibold">Panic Wipe</span>
              <Flame className="w-5 h-5 text-orange-400 st-fire-icon" />
            </button>
          </div>
        </section>

        {/* Media & Hardware Controls */}
        <section className="space-y-2">
          <div className="text-xs font-semibold text-[var(--st-text-muted)] px-0.5">Media &amp; Hardware Controls</div>
          <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="text-sm font-medium">Double-Click Volume Skip</div>
                <div className="text-xs text-[var(--st-text-muted)]">
                  Double-press Vol+ / Vol- for Next / Previous video or audio
                </div>
              </div>
              <StitchSwitch
                checked={settings.general.volumeDoubleClickSkip !== false}
                onChange={(v) =>
                  void onUpdateSettings({ general: { ...settings.general, volumeDoubleClickSkip: v } })
                }
                label="Double-Click Volume Skip"
              />
            </div>
          </div>
        </section>

        {/* Backup & About */}
        <section className="space-y-2">
          <div className="text-xs font-semibold text-[var(--st-text-muted)] px-0.5">Browser &amp; About</div>
          <div className="st-card rounded-2xl divide-y divide-[var(--st-border)] overflow-hidden">
            <button
              type="button"
              onClick={handleExportBackup}
              className="w-full flex items-center justify-between px-4 py-3.5 text-left mobile-touch"
            >
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4" style={{ color: 'var(--st-primary)' }} />
                <span className="text-sm font-medium">Export .priva Backup</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--st-text-muted)]" />
            </button>
            <label className="w-full flex items-center justify-between px-4 py-3.5 cursor-pointer mobile-touch">
              <div className="flex items-center gap-2.5">
                <Upload className="w-4 h-4" style={{ color: 'var(--st-primary)' }} />
                <span className="text-sm font-medium">Restore .priva Backup</span>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--st-text-muted)]" />
              <input type="file" accept=".priva,.json" onChange={(e) => void handleRestoreBackup(e)} className="hidden" />
            </label>
            <div className="flex items-center justify-between px-4 py-3.5">
              <span className="text-sm font-medium">PRIVA Version</span>
              <span className="text-xs st-mono text-[var(--st-text-muted)]">v2.0.2 · Local Only</span>
            </div>
            <UpdateCheckerRow onToast={onToast} />
          </div>
        </section>
      </main>
    </div>
  );
}

function UpdateCheckerRow({ onToast }: { onToast: (msg: string) => void }) {
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<string>('Check GitHub Releases');

  const checkUpdates = async () => {
    setChecking(true);
    try {
      const res = await fetch('https://api.github.com/repos/prathmkhedkar63-oss/priva-browser/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) throw new Error('Release check failed');
      const data = (await res.json()) as { tag_name?: string; html_url?: string };
      const latest = data.tag_name || 'v2.0.2';
      if (latest !== 'v2.0.2' && data.html_url) {
        setStatus(`Update available: ${latest}`);
        onToast(`New release ${latest} available`);
        void window.priva.tabs.create({ url: data.html_url });
      } else {
        setStatus('Up to date (v2.0.2)');
        onToast('PRIVA is up to date');
      }
    } catch {
      setStatus('Check failed (offline)');
      onToast('Could not check releases');
    } finally {
      setChecking(false);
    }
  };

  return (
    <button
      type="button"
      disabled={checking}
      onClick={() => void checkUpdates()}
      className="w-full flex items-center justify-between px-4 py-3.5 text-left mobile-touch"
    >
      <div className="flex items-center gap-2.5">
        <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} style={{ color: 'var(--st-primary)' }} />
        <span className="text-sm font-medium">Check for Updates</span>
      </div>
      <span className="text-xs text-[var(--st-text-muted)]">{status}</span>
    </button>
  );
}
