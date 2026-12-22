import React from 'react';

export const PrivaMicroLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="2" y="2" width="28" height="28" rx="10" fill="#E65562" />
    <path
      d="M10 24V8h7.3c4.4 0 7 2.4 7 6.1s-2.6 6.1-7 6.1H15v3.8h-5Z"
      fill="#FFF8EF"
    />
    <path d="M15 12h2.2c1.7 0 2.6.7 2.6 2.1s-.9 2.1-2.6 2.1H15V12Z" fill="#E65562" />
    <circle cx="25" cy="25" r="3.5" fill="#1C9A70" stroke="#FFF8EF" strokeWidth="1.8" />
  </svg>
);

export default PrivaMicroLogo;
