import React, { useEffect, useState } from 'react';
import { getFaviconUrl, getSiteInitial } from '../../shared/favicons';

export interface SiteFaviconProps {
  url: string;
  favicon?: string;
  title?: string;
  size?: number;
  className?: string;
  fallbackClassName?: string;
}

export const SiteFavicon: React.FC<SiteFaviconProps> = ({
  url,
  favicon,
  title,
  size = 16,
  className = 'w-4 h-4 rounded-sm object-contain shrink-0',
  fallbackClassName = 'w-4 h-4 rounded-sm bg-purple-600/20 text-purple-300 text-[10px] font-semibold flex items-center justify-center shrink-0',
}) => {
  const src = getFaviconUrl(url, favicon, Math.max(32, size * 2));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span className={fallbackClassName} aria-hidden="true">
        {getSiteInitial(title || url)}
      </span>
    );
  }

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
};

export default SiteFavicon;
