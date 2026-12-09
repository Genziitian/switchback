import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const relateVersion = JSON.parse(readFileSync(new URL('./node_modules/@relate/relate-wasm/package.json', import.meta.url), 'utf8')).version;

// base must match the GitHub repo name for Pages: https://<user>.github.io/switchback/
export default defineConfig({
  base: process.env.VITE_BASE ?? '/switchback/',
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  define: { __RELATE_VERSION__: JSON.stringify(relateVersion) },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@relate/relate-wasm'] },
});
