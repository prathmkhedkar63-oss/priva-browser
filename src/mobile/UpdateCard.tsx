import React, { useEffect, useState } from 'react';
import { isPrivaNativeAvailable, PrivaNativeBrowser } from './privaNativeBrowser';

const RELEASES = 'https://api.github.com/repos/prathmkhedkar63-oss/priva-browser/releases?per_page=15';

interface Found {
  code: number;
  name: string;
  url: string;
}

export const UpdateCard: React.FC = () => {
  const [cur, setCur] = useState<{ versionCode: number; versionName: string } | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState<number | null>(null);

  const check = async (code: number) => {
    setBusy(true);
    setMsg('Checking…');
    try {
      const res = await fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } });
      const rels = (await res.json()) as Array<{
        draft: boolean;
        name: string;
        assets: Array<{ name: string; browser_download_url: string }>;
      }>;
      let best: Found | null = null;
      for (const r of rels) {
        if (r.draft) continue;
        for (const a of r.assets ?? []) {
          const m = /-vc(\d+)-android-debug\.apk$/.exec(a.name);
          if (m && Number(m[1]) > (best?.code ?? code)) {
            best = { code: Number(m[1]), name: r.name || a.name, url: a.browser_download_url };
          }
        }
      }
      setFound(best);
      setMsg(best ? '' : 'You have the latest version.');
    } catch {
      setMsg('Could not check for updates.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!isPrivaNativeAvailable()) return;
    let off: (() => void) | undefined;
    void PrivaNativeBrowser.getAppInfo().then((i) => {
      setCur(i);
      void check(i.versionCode);
    });
    void PrivaNativeBrowser.addListener('updateProgress', (d) => setPct(d.percent)).then(
      (h) => (off = () => void h.remove())
    );
    return () => off?.();
  }, []);

  if (!isPrivaNativeAvailable()) return null;

  const install = async () => {
    if (!found) return;
    setBusy(true);
    setPct(0);
    try {
      await PrivaNativeBrowser.downloadAndInstall({ url: found.url });
      setMsg('Opening installer…');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Update failed.');
    } finally {
      setBusy(false);
      setPct(null);
    }
  };

  return (
    <div className="mb-4 rounded-xl border border-[var(--priva-border)] bg-[var(--priva-surface)] p-4">
      <p className="text-xs font-bold">App updates</p>
      <p className="text-[11px] text-[var(--priva-text-muted)] mt-0.5">
        Installed: {cur ? `${cur.versionName} (${cur.versionCode})` : '…'}
      </p>
      {found && (
        <p className="text-[11px] text-emerald-400 mt-1">Update available: {found.name}</p>
      )}
      {msg && <p className="text-[11px] text-[var(--priva-text-muted)] mt-1">{msg}</p>}
      {pct !== null && (
        <div className="mt-2 h-1.5 rounded-full bg-[var(--priva-surface-elevated)] overflow-hidden">
          <div className="h-full bg-[#7C3AED] transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      <div className="mt-3 flex gap-2">
        {found ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void install()}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#7C3AED] text-white disabled:opacity-50"
          >
            Update now
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || !cur}
            onClick={() => cur && void check(cur.versionCode)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#7C3AED]/15 text-[#A78BFA] disabled:opacity-50"
          >
            Check for updates
          </button>
        )}
      </div>
    </div>
  );
};
