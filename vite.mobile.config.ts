import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

function mobileHtmlEntryPlugin(): Plugin {
  return {
    name: 'priva-mobile-html-entry',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist-mobile');
      const mobileHtml = path.join(outDir, 'index.mobile.html');
      const indexHtml = path.join(outDir, 'index.html');
      if (fs.existsSync(mobileHtml)) {
        fs.renameSync(mobileHtml, indexHtml);
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), mobileHtmlEntryPlugin()],
  base: './',
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'src/shared'),
      '@renderer': path.resolve(__dirname, 'src/renderer'),
      '@mobile': path.resolve(__dirname, 'src/mobile'),
    },
  },
  build: {
    outDir: 'dist-mobile',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'index.mobile.html'),
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/lucide-react/')) return 'icons';
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
