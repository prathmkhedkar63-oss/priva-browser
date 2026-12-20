import React, { useEffect, useState } from 'react';
import {
  Download,
  Pause,
  Play,
  X,
  FolderOpen,
  ExternalLink,
  Trash2,
  EyeOff,
} from 'lucide-react';
import type { DownloadItemInfo } from '../../shared/types';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export const DownloadsPage: React.FC = () => {
  const [downloads, setDownloads] = useState<DownloadItemInfo[]>([]);

  useEffect(() => {
    void window.priva.downloads.list().then(setDownloads).catch(() => {});
    const unsub = window.priva.downloads.onUpdated(setDownloads);
    return unsub;
  }, []);

  return (
    <div className="h-full w-full overflow-y-auto bg-[var(--priva-bg)] text-[var(--priva-text)] p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-600/15 border border-purple-500/25 flex items-center justify-center">
              <Download className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Downloads</h1>
              <p className="text-xs text-[var(--priva-text-muted)]">
                {downloads.length} {downloads.length === 1 ? 'item' : 'items'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void window.priva.downloads.clearHistory()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--priva-border)] bg-[var(--priva-surface)] hover:border-purple-500/40 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5 text-[var(--priva-text-muted)]" />
            Clear History
          </button>
        </div>

        {downloads.length === 0 ? (
          <div className="p-12 text-center rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] text-xs text-[var(--priva-text-muted)]">
            No downloads yet.
          </div>
        ) : (
          <div className="space-y-3">
            {downloads.map((dl) => {
              const percent =
                dl.totalBytes > 0
                  ? Math.min(100, Math.round((dl.receivedBytes / dl.totalBytes) * 100))
                  : dl.state === 'completed'
                  ? 100
                  : 0;

              return (
                <div
                  key={dl.id}
                  className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold truncate">{dl.filename}</p>
                        {dl.isPrivate && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-600/20 text-purple-300">
                            <EyeOff className="w-2.5 h-2.5" />
                            Private
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--priva-text-muted)] truncate mt-0.5">
                        {dl.url}
                      </p>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase shrink-0 ${
                        dl.state === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : dl.state === 'progressing'
                          ? 'bg-purple-600/20 text-purple-400'
                          : dl.state === 'paused'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-red-500/15 text-red-400'
                      }`}
                    >
                      {dl.state}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  {(dl.state === 'progressing' || dl.state === 'paused') && (
                    <div className="w-full h-1.5 rounded-full bg-[var(--priva-bg)] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#7C3AED] to-[#A855F7] transition-all"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--priva-text-muted)]">
                    <div>
                      {formatBytes(dl.receivedBytes)}
                      {dl.totalBytes > 0 && ` / ${formatBytes(dl.totalBytes)} (${percent}%)`}
                      {dl.state === 'progressing' &&
                        dl.speedBytesPerSec > 0 &&
                        ` • ${formatBytes(dl.speedBytesPerSec)}/s`}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {dl.state === 'progressing' && (
                        <button
                          type="button"
                          onClick={() => void window.priva.downloads.pause(dl.id)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--priva-bg)] hover:bg-[var(--priva-surface-elevated)] text-[var(--priva-text)]"
                        >
                          <Pause className="w-3 h-3" />
                          Pause
                        </button>
                      )}
                      {dl.state === 'paused' && dl.canResume && (
                        <button
                          type="button"
                          onClick={() => void window.priva.downloads.resume(dl.id)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600/20 text-purple-300 hover:bg-purple-600/30"
                        >
                          <Play className="w-3 h-3" />
                          Resume
                        </button>
                      )}
                      {(dl.state === 'progressing' || dl.state === 'paused') && (
                        <button
                          type="button"
                          onClick={() => void window.priva.downloads.cancel(dl.id)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25"
                        >
                          <X className="w-3 h-3" />
                          Cancel
                        </button>
                      )}
                      {dl.state === 'completed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void window.priva.downloads.openFile(dl.id)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600/20 text-purple-300 hover:bg-purple-600/30"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={() => void window.priva.downloads.showInFolder(dl.id)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--priva-bg)] hover:bg-[var(--priva-surface-elevated)] text-[var(--priva-text)]"
                          >
                            <FolderOpen className="w-3 h-3" />
                            Reveal in Explorer
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default DownloadsPage;
