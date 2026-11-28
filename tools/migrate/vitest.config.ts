import { defineConfig } from 'vitest/config';

// Test unit: không cần Postgres. Test cần DB nằm ở test/*.int.test.ts (vitest.int.config.ts).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    exclude: ['**/*.int.test.ts', '**/node_modules/**'],
    testTimeout: 20_000,
  },
});
