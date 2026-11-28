import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC giữ decorator metadata, cần cho dependency injection của NestJS.
// Test unit: không cần Postgres hay Redis. Test cần DB nằm ở *.int.test.ts (vitest.int.config.ts).
export default defineConfig({
  oxc: false,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
    exclude: ['**/*.int.test.ts', '**/node_modules/**'],
  },
});
