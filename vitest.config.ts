import { defineConfig } from 'vitest/config'

// Two projects, one per test level, so each CI job reports its own count.
//   unit        pure functions, no I/O, colocated as src/**/*.test.ts
//   integration the whole converter on real Blobs, checked by an independent PSD reader
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          environment: 'node',
          testTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // The I/O edges are covered by the integration and system tests, not unit tests.
      exclude: [
        'src/**/*.test.ts',
        'src/main.ts',
        'src/ui/dom.ts',
        'src/art/reader.ts',
        'src/convert.ts',
        'src/core/yield.ts',
      ],
    },
  },
})
