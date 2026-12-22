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
          50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#8cc4ff', 400: '#5aa9ff',
          500: '#0a84ff', 600: '#0a84ff', 700: '#0770dd', 800: '#0a5bb5', 900: '#0b4688', 950: '#082f5c',
        },
        violet: {
          50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#8cc4ff', 400: '#5aa9ff',
          500: '#0a84ff', 600: '#0a84ff', 700: '#0770dd', 800: '#0a5bb5', 900: '#0b4688', 950: '#082f5c',
        },
        fuchsia: {
          50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#8cc4ff', 400: '#5aa9ff',
          500: '#0a84ff', 600: '#0a84ff', 700: '#0770dd', 800: '#0a5bb5', 900: '#0b4688', 950: '#082f5c',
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
