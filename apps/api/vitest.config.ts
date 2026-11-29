import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globalSetup: ['./src/__tests__/setup.ts'],
    setupFiles: ['./src/__tests__/setup.ts'],
    // Prisma integration tests share one disposable database and must not race.
    fileParallelism: false,
    testTimeout: 20000,
  },
})
