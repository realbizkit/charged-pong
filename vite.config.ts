import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages serves the project under /charged-pong/; override with BASE_PATH if needed.
  base: process.env.BASE_PATH ?? '/',
  plugins: [vue()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
