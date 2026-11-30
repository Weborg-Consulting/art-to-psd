import { defineConfig } from 'eslint/config'
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import playwright from 'eslint-plugin-playwright'
import eslintConfigPrettier from 'eslint-config-prettier'
import globals from 'globals'

// Calls that pause for a fixed time or for a page "state" rather than for the
// thing the test or user is actually waiting on. A test that sleeps passes on a
// fast machine and flakes on a slow one; app code that sleeps hides a race.
const FORCED_WAITS = [
  {
    selector: "CallExpression[callee.property.name='waitForTimeout']",
    message: 'No fixed waits. Wait for the condition itself with a web-first assertion.',
  },
  {
    selector: "CallExpression[callee.property.name='waitForLoadState']",
    message: 'No load-state waits. Assert on the element or response you need.',
  },
  {
    selector: "Property[key.name='waitUntil']",
    message: 'No waitUntil. Navigation already waits for load; assert on what the test needs next.',
  },
  {
    selector: "CallExpression[callee.name='setTimeout'][arguments.length>=2]",
    message: 'No timed delays. React to the event you are waiting for.',
  },
]

export default defineConfig(
  {
    ignores: [
      'dist/',
      'coverage/',
      'playwright-report/',
      'test-results/',
      'node_modules/',
      '.tmp/',
    ],
  },

  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: ['*.js', '*.cjs'] } },
      globals: { ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-restricted-syntax': ['error', ...FORCED_WAITS],
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-param-reassign': 'error',
      'no-console': ['error', { allow: ['error'] }],
    },
  },

  // Size and shape limits, counting code not comments, as in the org's other
  // repos: a ceiling on how much one file or function may be responsible for.
  {
    files: ['**/*.ts'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 15],
      'max-depth': ['error', 4],
      'max-params': ['error', 5],
    },
  },

  // Pure modules: everything under src/ except the DOM and Blob edges must not
  // reach for globals that do I/O, so the logic stays unit-testable without mocks.
  {
    files: ['src/**/*.ts'],
    ignores: ['src/main.ts', 'src/ui/dom.ts', 'src/art/reader.ts', 'src/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'document', message: 'DOM access belongs in src/ui/dom.ts.' },
        { name: 'window', message: 'DOM access belongs in src/ui/dom.ts.' },
        { name: 'navigator', message: 'Pass browser details in as arguments.' },
        { name: 'fetch', message: 'No network access: the converter never uploads anything.' },
        { name: 'XMLHttpRequest', message: 'No network access.' },
        { name: 'localStorage', message: 'No storage access in pure modules.' },
      ],
    },
  },

  // System tests: Playwright's own rules, with the forced-wait bans as errors.
  {
    ...playwright.configs['flat/recommended'],
    files: ['e2e/**/*.ts'],
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-wait-for-selector': 'error',
      'playwright/no-wait-for-navigation': 'error',
      'playwright/no-networkidle': 'error',
      'playwright/no-force-option': 'error',
      'playwright/no-element-handle': 'error',
      'playwright/no-eval': 'error',
      'playwright/no-page-pause': 'error',
      'playwright/no-skipped-test': 'error',
      'playwright/no-focused-test': 'error',
      'playwright/no-conditional-in-test': 'error',
      'playwright/no-conditional-expect': 'error',
      'playwright/prefer-web-first-assertions': 'error',
      'playwright/prefer-locator': 'error',
      'playwright/no-raw-locators': ['error', { allowed: ['input[type=file]'] }],
      'playwright/expect-expect': 'error',
      'playwright/valid-expect': 'error',
    },
  },

  // Node-side code: configs, tools and tests run under Node.
  {
    files: ['*.ts', '*.js', '*.cjs', 'tools/**/*.ts', 'tests/**/*.ts', 'e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },

  // Tests may be longer per function: a describe block is a list of cases.
  {
    files: ['**/*.test.ts', 'e2e/**/*.spec.ts'],
    rules: { 'max-lines-per-function': 'off' },
  },

  // Must be last: turns off formatting rules that would fight Prettier.
  eslintConfigPrettier,
)
