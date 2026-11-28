import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts'],
      reporter: ['text-summary'],
      // KE_HOACH mục 7.4 (S4b): logic thuần phải có coverage ≥ 85%.
      thresholds: { lines: 85, functions: 85, branches: 85, statements: 85 },
    },
  },
});
