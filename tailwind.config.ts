import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './index.html',
    './index.mobile.html',
    './src/mobile/**/*.{ts,tsx}',
    './src/renderer/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        purple: {
          50: '#fff4f1', 100: '#ffe6e1', 200: '#ffd0ca', 300: '#f5aaa7', 400: '#eb7e80',
          500: '#e65562', 600: '#d94a58', 700: '#bd3b4b', 800: '#9b3341', 900: '#762e38', 950: '#51262d',
        },
        violet: {
          50: '#fff4f1', 100: '#ffe6e1', 200: '#ffd0ca', 300: '#f5aaa7', 400: '#eb7e80',
          500: '#e65562', 600: '#d94a58', 700: '#bd3b4b', 800: '#9b3341', 900: '#762e38', 950: '#51262d',
        },
        fuchsia: {
          50: '#fff4f1', 100: '#ffe6e1', 200: '#ffd0ca', 300: '#f5aaa7', 400: '#eb7e80',
          500: '#e65562', 600: '#d94a58', 700: '#bd3b4b', 800: '#9b3341', 900: '#762e38', 950: '#51262d',
        },
        priva: {
          purple: 'var(--priva-accent)',
          violet: 'var(--priva-accent-hover)',
          bg: 'var(--priva-bg)',
          surface: 'var(--priva-surface)',
          white: 'var(--priva-text)',
          gray: 'var(--priva-text-muted)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace'],
      },
      borderRadius: {
        priva: 'var(--priva-radius-lg)',
      },
      boxShadow: {
        'priva-1': 'var(--priva-elevation-1)',
        'priva-2': 'var(--priva-elevation-2)',
        'priva-3': 'var(--priva-elevation-3)',
      },
    },
  },
  plugins: [],
};

export default config;
