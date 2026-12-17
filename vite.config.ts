import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const target = process.env.VITE_API_URL || 'http://127.0.0.1:4019';
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: '127.0.0.1', proxy: { '/api': target, '/auth': target } },
  preview: { port: 5173, host: '127.0.0.1', proxy: { '/api': target, '/auth': target } },
});
