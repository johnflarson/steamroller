import { defineConfig } from 'vitest/config';

// Relative base: the build runs from any folder, such as /games/steamroller/.
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  test: { include: ['tests/**/*.test.ts'] },
});
