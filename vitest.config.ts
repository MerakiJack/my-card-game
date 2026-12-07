import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tests/engine/**/*.test.ts', 'tests/sim/**/*.test.ts', 'tests/meta/**/*.test.ts'], testTimeout: 600000, pool: 'forks' } });
