import { defineConfig } from 'vitest/config';
import path from 'node:path';
export default defineConfig({
  resolve: {
    alias: {
      '@fi/shared': path.resolve(__dirname, 'shared/src/index.ts'),
      '@fi/match-engine': path.resolve(__dirname, 'match-engine/src/index.ts'),
    },
  },
  test: { include: ['tests/**/*.test.{ts,tsx}', '*/tests/**/*.test.ts'], testTimeout: 120000 },
});
