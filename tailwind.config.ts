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
        priva: {
          purple: '#7C3AED',
          violet: '#A855F7',
          bg: '#09090B',
          surface: '#18181B',
          white: '#FAFAFA',
          gray: '#A1A1AA',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
