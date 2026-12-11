import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['apps/service/vitest.config.ts', 'apps/client/vitest.config.ts'],
  },
});
