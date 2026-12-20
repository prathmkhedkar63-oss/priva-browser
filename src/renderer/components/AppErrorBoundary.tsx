import React from 'react';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
  onRecover: () => void;
  message?: string;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div
        role="alert"
        className="min-h-full w-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-[var(--priva-bg)] text-[var(--priva-text)]"
      >
        <h1 className="text-lg font-semibold">This page ran into a problem</h1>
        <p className="max-w-md text-sm text-[var(--priva-text-muted)]">
          {this.props.message ?? 'Your browsing data is safe. Return to the PRIVA home page and try again.'}
        </p>
        <button
          type="button"
          onClick={this.props.onRecover}
          className="min-h-11 px-4 rounded-xl bg-purple-600 text-white font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400"
        >
          Return to safety
        </button>
      </div>
    );
  }
}
