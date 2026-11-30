import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  // The router plugin must run before React so it can generate src/routeTree.gen.ts first.
  plugins: [
    // Tests load routes eagerly: lazy chunks only slow the first render there.
    tanstackRouter({ target: 'react', autoCodeSplitting: mode !== 'test' }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'),
    },
  },
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
    env: { VITE_API_BASE_URL: 'http://api.test/api/v1' },
  },
}));
