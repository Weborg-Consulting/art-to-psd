import { defineConfig } from 'vitest/config'

// Used only by the weekly Stryker run (stryker.config.json): the unit tests alone,
// so no integration test (real Blobs, slow) runs once per mutant.
export default defineConfig({
  test: {
    name: 'unit',
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
