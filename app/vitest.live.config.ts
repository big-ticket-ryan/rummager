import { defineConfig } from 'vitest/config';

/** Tests against the local database emulator. Start them with `npm test` in ../backend. */
export default defineConfig({ test: { include: ['tests/live/**/*.test.ts'], fileParallelism: false, testTimeout: 20_000 } });
