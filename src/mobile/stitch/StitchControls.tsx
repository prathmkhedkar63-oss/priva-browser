import React from 'react';
import { ArrowLeft, Home } from 'lucide-react';

export function StitchSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="st-rgb-switch mobile-touch"
    >
      <span className="st-rgb-switch-thumb" />
    </button>
  );
}

export function StitchHeader({
  title,
  subtitle,
  onBack,
  onHome,
  rightSlot,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  onHome?: () => void;
  rightSlot?: React.ReactNode;
}) {
  return (
    <header
      className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 max-w-3xl mx-auto w-full"
      style={{ backgroundColor: 'var(--st-surface)' }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--st-text)] mobile-touch shrink-0 active:scale-95 transition-transform"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-[18px] font-semibold tracking-tight truncate text-[var(--st-text)]">{title}</h1>
          {subtitle && <p className="text-[11px] text-[var(--st-text-muted)] truncate">{subtitle}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {rightSlot}
        {onHome && (
          <button
            type="button"
            onClick={onHome}
            aria-label="Home"
            className="w-10 h-10 rounded-xl st-card flex items-center justify-center text-[var(--st-text-muted)] mobile-touch shrink-0"
          >
            <Home className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
}

export function FireSweepOverlay({ active }: { active: boolean }) {
  if (!active) return null;
  return <div aria-hidden="true" className="st-fire-sweep" />;
}
