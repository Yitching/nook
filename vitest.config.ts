import { defineConfig } from 'vitest/config';

// Unit tests. The Firebase tests need the emulators: see vitest.firebase.config.ts.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.firebase.test.ts'],
  },
});
