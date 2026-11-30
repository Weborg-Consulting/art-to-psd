import { RuleConfigSeverity } from '@commitlint/types'

/**
 * Conventional Commits, checked by the commit-msg hook and in PR CI.
 *
 * @type {import('@commitlint/types').UserConfig}
 */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Bodies and footers carry co-author trailers; don't police their length.
    'body-max-line-length': [RuleConfigSeverity.Disabled, 'always'],
    'footer-max-line-length': [RuleConfigSeverity.Disabled, 'always'],
  },
}
