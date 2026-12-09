import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base must match the GitHub repo name for Pages: https://<user>.github.io/switchback/
export default defineConfig({
  base: process.env.VITE_BASE ?? '/switchback/',
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@relate/relate-wasm'] },
});
