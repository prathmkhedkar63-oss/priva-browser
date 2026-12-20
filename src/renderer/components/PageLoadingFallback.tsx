import React from 'react';

export function PageLoadingFallback(): React.ReactElement {
  return (
    <div
      role="status"
      className="min-h-full w-full flex items-center justify-center p-6 text-sm text-[var(--priva-text-muted)]"
    >
      Loading page…
    </div>
  );
}
