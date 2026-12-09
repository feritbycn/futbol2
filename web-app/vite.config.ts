import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { cpSync, existsSync, mkdirSync } from 'node:fs';

// Varlıkları (assets/) public/assets altına kopyalar; böylece web ve Capacitor aynı dosyaları kullanır.
function copyAssets() {
  return {
    name: 'copy-assets',
    buildStart() {
      const src = path.resolve(__dirname, '../assets'), dst = path.resolve(__dirname, 'public/assets');
      if (existsSync(src)) { mkdirSync(dst, { recursive: true }); cpSync(src, dst, { recursive: true }); }
    },
    configureServer() {
      const src = path.resolve(__dirname, '../assets'), dst = path.resolve(__dirname, 'public/assets');
      if (existsSync(src) && !existsSync(dst)) { mkdirSync(dst, { recursive: true }); cpSync(src, dst, { recursive: true }); }
    },
  };
}
export default defineConfig({
  plugins: [react(), copyAssets()],
  base: process.env.VITE_BASE || './',
  resolve: { alias: { '@fi/shared': path.resolve(__dirname, '../shared/src/index.ts'), '@fi/match-engine': path.resolve(__dirname, '../match-engine/src/index.ts') } },
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
});
