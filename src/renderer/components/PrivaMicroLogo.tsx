import React from 'react';

export const PrivaMicroLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="privaMicroGrad" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#C084FC" />
        <stop offset="55%" stopColor="#7C3AED" />
        <stop offset="100%" stopColor="#4C1D95" />
      </linearGradient>
    </defs>
    <path
      d="M16 2.5L27 6.8V15.2C27 22.1 22.3 27.6 16 29.8C9.7 27.6 5 22.1 5 15.2V6.8L16 2.5Z"
      fill="url(#privaMicroGrad)"
    />
    <path
      d="M12.2 10H17.3C19.6 10 21.1 11.4 21.1 13.6C21.1 15.8 19.6 17.2 17.3 17.2H14.6V22H12.2V10ZM14.6 12.1V15.1H17.1C18.1 15.1 18.7 14.5 18.7 13.6C18.7 12.7 18.1 12.1 17.1 12.1H14.6Z"
      fill="#FAFAFA"
    />
  </svg>
);

export default PrivaMicroLogo;
