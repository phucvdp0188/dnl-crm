import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC giữ decorator metadata, cần cho dependency injection của NestJS.
export default defineConfig({
  oxc: false,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: { include: ['test/**/*.test.ts', 'src/**/*.test.ts'] },
});
