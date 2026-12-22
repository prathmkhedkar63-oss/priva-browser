import React, { useEffect, useState } from 'react';
import { Activity, Cpu, HardDrive, Layers, Server } from 'lucide-react';
import type { PerformanceMetrics } from '../../shared/types';

export const PerformancePage: React.FC = () => {
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [history, setHistory] = useState<PerformanceMetrics[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const poll = async () => {
      try {
        const data = await window.priva.performance.getMetrics();
        if (!active) return;
        setError(null);
        setMetrics(data);
        setHistory((prev) => [...prev.slice(-29), data]);
      } catch (caught) {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Unable to load performance metrics.');
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const buildSparklinePoints = (values: number[], maxVal: number) => {
    if (values.length < 2) return '0,40 100,40';
    const safeMax = Math.max(1, maxVal);
    return values
      .map((v, idx) => {
        const x = (idx / (values.length - 1)) * 100;
        const y = 40 - Math.min(38, (v / safeMax) * 36);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const cpuValues = history.map((h) => h.cpuPercent);
  const memValues = history.map((h) => h.memoryMB);
  const maxMem = Math.max(256, ...memValues);

  return (
    <div className="h-full w-full overflow-y-auto bg-[var(--priva-bg)] text-[var(--priva-text)] p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-600/15 border border-purple-500/25 flex items-center justify-center">
            <Activity className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Performance Monitor</h1>
            <p className="text-xs text-[var(--priva-text-muted)]">
              Live browser resource usage updated every 2 seconds
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            Performance data unavailable: {error}
          </p>
        )}

        {/* Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Cpu className="w-4 h-4 text-purple-400" />
              <span>CPU Usage</span>
            </div>
            <div className="text-2xl font-bold mt-2 text-purple-400">
              {metrics
                ? metrics.cpuAvailable === false
                  ? 'N/A'
                  : `${metrics.cpuPercent.toFixed(1)}%`
                : '--'}
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <HardDrive className="w-4 h-4 text-violet-400" />
              <span>
                {metrics?.cpuAvailable === false ? 'JavaScript Heap' : 'Memory (Working Set)'}
              </span>
            </div>
            <div className="text-2xl font-bold mt-2 text-violet-400">
              {metrics?.memoryAvailable === false
                ? 'N/A'
                : metrics
                  ? `${Math.round(metrics.memoryMB)} MB`
                  : '--'}
            </div>
            {metrics?.memoryAvailable !== false && metrics && (
              <p className="text-[10px] text-[var(--priva-text-muted)] mt-1">
                {metrics.memorySource === 'js-heap' ? 'Total heap' : 'Private'}:{' '}
                {Math.round(metrics.totalPrivateMemoryMB)} MB
              </p>
            )}
          </div>

          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Active Tabs</span>
            </div>
            <div className="text-2xl font-bold mt-2 text-emerald-400">
              {metrics ? metrics.activeTabs : '--'}
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center gap-2 text-xs text-[var(--priva-text-muted)]">
              <Server className="w-4 h-4 text-amber-400" />
              <span>Processes</span>
            </div>
            <div className="text-2xl font-bold mt-2 text-amber-400">
              {metrics ? metrics.processCount : '--'}
            </div>
          </div>
        </div>

        {/* Live Sparklines */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--priva-text-muted)]">
                CPU History (%)
              </h2>
              <span className="text-xs font-mono text-purple-400">
                {metrics ? `${metrics.cpuPercent.toFixed(1)}%` : '--'}
              </span>
            </div>
            {metrics?.cpuAvailable === false ? (
              <p className="py-8 text-center text-xs text-[var(--priva-text-muted)]">
                CPU metrics are not exposed by the Android WebView.
              </p>
            ) : (
              <svg viewBox="0 0 100 44" className="w-full h-24 overflow-visible">
                <polyline
                  fill="none"
                  stroke="var(--priva-accent)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={buildSparklinePoints(cpuValues, 100)}
                />
              </svg>
            )}
          </div>

          <div className="p-5 rounded-2xl border border-[var(--priva-border)] bg-[var(--priva-surface)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--priva-text-muted)]">
                Memory History (MB)
              </h2>
              <span className="text-xs font-mono text-violet-400">
                {metrics ? `${Math.round(metrics.memoryMB)} MB` : '--'}
              </span>
            </div>
            {metrics?.memoryAvailable === false ? (
              <p className="py-8 text-center text-xs text-[var(--priva-text-muted)]">
                JavaScript heap metrics are not exposed by this WebView.
              </p>
            ) : (
              <svg viewBox="0 0 100 44" className="w-full h-24 overflow-visible">
                <polyline
                  fill="none"
                  stroke="var(--priva-success)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={buildSparklinePoints(memValues, maxMem)}
                />
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PerformancePage;
