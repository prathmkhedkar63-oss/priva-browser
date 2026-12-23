import React, { useEffect, useState } from 'react';
import { getFaviconUrl, getSiteInitial } from '../../shared/favicons';
import { getHostnameSafe } from '../../shared/url';

export interface SiteFaviconProps {
  url: string;
  favicon?: string;
  title?: string;
  size?: number;
  className?: string;
  fallbackClassName?: string;
}

function renderBuiltinBrandLogo(url: string, size: number): React.ReactNode {
  const host = getHostnameSafe(url).toLowerCase();
  if (!host) return null;

  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <rect x="1.5" y="4.5" width="21" height="15" rx="4.2" fill="#FF0000" />
        <path d="M10 8.8L16 12L10 15.2V8.8Z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (host === 'google.com' || host.endsWith('.google.com')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <path d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.3Z" fill="#4285F4" />
        <path d="M12 22c2.7 0 5-.9 6.7-2.5l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-4.9-1.8-5.7-4.2H3v2.6C4.7 19.8 8.1 22 12 22Z" fill="#34A853" />
        <path d="M6.3 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.6H3C2.4 8.9 2 10.4 2 12s.4 3.1 1 4.4l3.3-2.6Z" fill="#FBBC05" />
        <path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8C17 3.1 14.7 2 12 2 8.1 2 4.7 4.2 3 7.6l3.3 2.6C7.1 7.8 9.3 6 12 6Z" fill="#EA4335" />
      </svg>
    );
  }

  if (host === 'duckduckgo.com' || host.endsWith('.duckduckgo.com')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <circle cx="12" cy="12" r="10.5" fill="#DE5833" />
        <path d="M12.2 6.5c-2.6 0-4.5 1.8-4.5 4.3 0 1.4.6 2.5 1.4 3.3l-.7 3.4h7l-.5-2.6c1-.8 1.7-2.1 1.7-3.7 0-2.7-1.8-4.7-4.4-4.7Z" fill="#FFFFFF" />
        <circle cx="10.6" cy="10.3" r="0.9" fill="#1D1D1F" />
        <path d="M12.8 11.4c1.2 0 2.7.3 2.7 1.1 0 .8-1.4 1-2.6 1-1 0-1.6-.4-1.6-1 0-.6.6-1.1 1.5-1.1Z" fill="#F59E0B" />
      </svg>
    );
  }

  if (host === 'github.com' || host.endsWith('.github.com')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <circle cx="12" cy="12" r="10.5" fill="#18181B" />
        <path
          fill="#F5F5F7"
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 4.5a7.5 7.5 0 0 0-2.37 14.62c.38.07.52-.16.52-.36v-1.28c-2.1.46-2.54-1.01-2.54-1.01-.34-.87-.84-1.1-.84-1.1-.69-.47.05-.46.05-.46.76.05 1.16.78 1.16.78.68 1.16 1.78.83 2.21.63.07-.49.26-.83.48-1.02-1.68-.19-3.44-.84-3.44-3.73 0-.82.29-1.5.78-2.03-.08-.19-.34-.96.07-2 0 0 .64-.2 2.08.78a7.2 7.2 0 0 1 3.78 0c1.44-.98 2.08-.78 2.08-.78.41 1.04.15 1.81.07 2 .49.53.78 1.21.78 2.03 0 2.9-1.77 3.54-3.45 3.73.27.23.51.69.51 1.4v2.07c0 .2.14.43.52.36A7.5 7.5 0 0 0 12 4.5Z"
        />
      </svg>
    );
  }

  if (host === 'wikipedia.org' || host.endsWith('.wikipedia.org')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <circle cx="12" cy="12" r="10.5" fill="#F4F4F5" />
        <path d="M6.2 8.2h2.4l2.1 5.6 1.4-3.6-.8-2h2.2l.7 1.8.8-1.8h2.6l-2.3 5.2 1.3 3.2 2.5-8.4h1.7l-3.4 9.8h-1.6l-1.4-3.5-1.5 3.5H11L7.3 8.2H6.2Z" fill="#18181B" />
      </svg>
    );
  }

  if (host === 'eff.org' || host.endsWith('.eff.org')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <rect x="2" y="2" width="20" height="20" rx="5" fill="#DC2626" />
        <text x="12" y="15.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">EFF</text>
      </svg>
    );
  }

  if (host === 'search.brave.com' || host === 'brave.com') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <path d="M12 2.5L19.5 6v6c0 4.8-3.2 8.4-7.5 9.5C7.7 20.4 4.5 16.8 4.5 12V6L12 2.5Z" fill="#FB542B" />
        <path d="M12 6.5l4 2.2-.8 5.8L12 17l-3.2-2.5L8 8.7l4-2.2Z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (host === 'startpage.com' || host.endsWith('.startpage.com')) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <circle cx="12" cy="12" r="10.5" fill="#6573FF" />
        <circle cx="11" cy="11" r="4" stroke="#FFFFFF" strokeWidth="2.2" fill="none" />
        <path d="M14.2 14.2L17.5 17.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  return null;
}

export const SiteFavicon: React.FC<SiteFaviconProps> = ({
  url,
  favicon,
  title,
  size = 16,
  className = 'w-4 h-4 rounded-sm object-contain shrink-0',
  fallbackClassName = 'w-4 h-4 rounded-sm bg-purple-600/20 text-purple-300 text-[10px] font-semibold flex items-center justify-center shrink-0',
}) => {
  const src = getFaviconUrl(url, favicon);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={className}
        onError={() => setFailed(true)}
      />
    );
  }

  const brandLogo = renderBuiltinBrandLogo(url, size);
  if (brandLogo) {
    return <>{brandLogo}</>;
  }

  return (
    <span className={fallbackClassName} aria-hidden="true">
      {getSiteInitial(title || url)}
    </span>
  );
};

export default SiteFavicon;
