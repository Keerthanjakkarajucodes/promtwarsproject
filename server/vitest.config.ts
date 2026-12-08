import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts', 'src/store/firestoreStore.ts'],
      reporter: ['text-summary', 'lcov'],
      thresholds: { statements: 85, branches: 70, functions: 85, lines: 88 },
    },
  },
});
