import React, { type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--priva-accent)] text-white hover:opacity-90',
  secondary:
    'border border-[var(--priva-border-strong)] bg-[var(--priva-surface)] text-[var(--priva-text)] hover:bg-[var(--priva-surface-elevated)]',
  ghost: 'text-[var(--priva-text-muted)] hover:bg-[var(--priva-surface-elevated)] hover:text-[var(--priva-text)]',
  danger: 'bg-red-500/15 text-red-400 hover:bg-red-500/25',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps): React.ReactElement {
  const sizes = { sm: 'min-h-9 px-3 text-xs', md: 'min-h-11 px-4 text-sm', lg: 'min-h-12 px-5 text-base' };
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-[var(--priva-radius-md)] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--priva-accent)] disabled:cursor-not-allowed disabled:opacity-50 ${buttonVariants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> & {
  'aria-label': string;
};

export function IconButton({
  className = '',
  type = 'button',
  ...props
}: IconButtonProps): React.ReactElement {
  return (
    <button
      type={type}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--priva-radius-md)] text-[var(--priva-text-muted)] transition-colors hover:bg-[var(--priva-surface-elevated)] hover:text-[var(--priva-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--priva-accent)] ${className}`}
      {...props}
    />
  );
}

export function Chip({
  className = '',
  ...props
}: HTMLAttributes<HTMLSpanElement>): React.ReactElement {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-[var(--priva-border)] bg-[var(--priva-surface)] px-2.5 py-1 text-xs text-[var(--priva-text-muted)] ${className}`}
      {...props}
    />
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
    >
      <span
        className={`flex h-8 w-14 items-center rounded-full p-1 transition-colors duration-300 ${checked ? 'bg-[var(--priva-accent)]' : 'bg-[var(--priva-border-strong)]'}`}
      >
        <span
          className={`h-6 w-6 rounded-full bg-white shadow-md transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-active:w-7 ${checked ? 'translate-x-6 group-active:translate-x-5' : 'translate-x-0'}`}
        />
      </span>
    </button>
  );
}

export function Card({
  className = '',
  ...props
}: HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      className={`rounded-[var(--priva-radius-lg)] border border-[var(--priva-border)] bg-[var(--priva-surface)] shadow-priva-1 ${className}`}
      {...props}
    />
  );
}

export function Sheet({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLElement> & { children: ReactNode }): React.ReactElement {
  return (
    <section
      className={`rounded-t-[var(--priva-radius-xl)] border border-[var(--priva-border)] bg-[var(--priva-surface)] shadow-priva-3 ${className}`}
      {...props}
    >
      {children}
    </section>
  );
}

export function Popover({
  className = '',
  ...props
}: HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      role="dialog"
      className={`rounded-[var(--priva-radius-lg)] border border-[var(--priva-border-strong)] bg-[var(--priva-surface)] shadow-priva-2 ${className}`}
      {...props}
    />
  );
}

export function Dialog({
  title,
  children,
  className = '',
}: {
  title: string;
  children: ReactNode;
  className?: string;
}): React.ReactElement {
  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`rounded-[var(--priva-radius-xl)] border border-[var(--priva-border-strong)] bg-[var(--priva-surface)] p-5 shadow-priva-3 ${className}`}
    >
      {children}
    </section>
  );
}

export function Toast({
  children,
  role = 'status',
  className = '',
}: {
  children: ReactNode;
  role?: 'status' | 'alert';
  className?: string;
}): React.ReactElement {
  return (
    <div
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      className={`rounded-[var(--priva-radius-md)] border border-[var(--priva-border-strong)] bg-[var(--priva-surface-elevated)] px-4 py-3 text-sm text-[var(--priva-text)] shadow-priva-2 ${className}`}
    >
      {children}
    </div>
  );
}

export function Tabs({
  items,
  value,
  onChange,
  label,
}: {
  items: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  label: string;
}): React.ReactElement {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 rounded-xl bg-[var(--priva-bg)] p-1">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          onClick={() => onChange(item.value)}
          className={`min-h-10 flex-1 rounded-lg px-3 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--priva-accent)] ${value === item.value ? 'bg-[var(--priva-surface-elevated)] text-[var(--priva-text)] shadow-priva-1' : 'text-[var(--priva-text-muted)]'}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function ListRow({
  className = '',
  ...props
}: HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      className={`flex min-h-11 items-center gap-3 border-b border-[var(--priva-border)] px-3 py-2 last:border-b-0 ${className}`}
      {...props}
    />
  );
}

export function Skeleton({ className = '' }: { className?: string }): React.ReactElement {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[var(--priva-radius-md)] bg-[var(--priva-surface-elevated)] ${className}`}
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
  className = '',
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}): React.ReactElement {
  return (
    <div className={`flex min-h-40 flex-col items-center justify-center gap-2 p-8 text-center ${className}`}>
      <h2 className="text-sm font-semibold text-[var(--priva-text)]">{title}</h2>
      {description && <p className="max-w-sm text-xs text-[var(--priva-text-muted)]">{description}</p>}
      {action}
    </div>
  );
}

export function Tooltip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}): React.ReactElement {
  return (
    <span title={label} className="inline-flex">
      {children}
    </span>
  );
}

export function Badge({
  className = '',
  ...props
}: HTMLAttributes<HTMLSpanElement>): React.ReactElement {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-[var(--priva-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--priva-accent)] ${className}`}
      {...props}
    />
  );
}

export function SegmentedControl({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}): React.ReactElement {
  return <Tabs items={items} value={value} onChange={onChange} label={label} />;
}
