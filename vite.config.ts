import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');

  return {
    base: env.VITE_BASE_PATH || '/',
    plugins: [react()],
    server: { host: true, allowedHosts: true, strictPort: false },
    test: { environment: 'jsdom', globals: true, include: ['src/**/*.test.ts'] },
  };
});
