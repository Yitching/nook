import { defineConfig } from 'vitest/config';

// Run with `npm run test:firebase`, which starts the Firestore and Auth emulators.
export default defineConfig({
  test: {
    include: ['firebase/**/*.test.ts', 'src/**/*.firebase.test.ts', 'server/**/*.firebase.test.ts'],
    testTimeout: 20000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
