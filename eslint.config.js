import js from '@eslint/js';
import i18next from 'eslint-plugin-i18next';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// react-router's useSearchParams hands a functional update the params of the last render, so two
// quick updates lose the first: use src/lib/router/searchParams (same API). Listed in every
// no-restricted-imports block below, since a later block replaces an earlier one's options.
const ROUTER_SEARCH_PARAMS = {
  name: 'react-router',
  importNames: ['useSearchParams'],
  message:
    "Use useSearchParams from '@/lib/router/searchParams': it starts each update from the newest address.",
};

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', 'coverage', 'src/vendor'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    },
  },
  {
    // Every user-visible string must come from src/locales/*. Literal text in JSX is an error.
    files: ['src/**/*.tsx'],
    ignores: ['src/**/*.test.tsx'],
    plugins: { i18next },
    rules: {
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-only',
          'jsx-attributes': { include: ['aria-label', 'title', 'alt', 'placeholder'] },
          // The plugin's defaults, plus `text`: useFormText's lookup (src/features/writing).
          callees: {
            exclude: [
              'i18n(ext)?',
              't',
              'text',
              'require',
              'addEventListener',
              'removeEventListener',
              'postMessage',
              'getElementById',
              'dispatch',
              'commit',
              'includes',
              'indexOf',
              'endsWith',
              'startsWith',
            ],
          },
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/lib/router/searchParams.ts'],
    rules: { 'no-restricted-imports': ['error', { paths: [ROUTER_SEARCH_PARAMS] }] },
  },
  // The type scale (docs/architecture.md, "Type scale"): named sizes (text-title, text-lead, …), no
  // pixel sizes. Enforced where a screen has moved to it; the rest of the panel moves screen by screen.
  {
    files: [
      'src/components/applicant/pathways/**/*.tsx',
      'src/components/ui/AnswerChoices.tsx',
      'src/features/hr/onboarding/**/*.tsx',
    ],
    ignores: ['**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/text-\\[[0-9.]+(px|rem)\\]/]',
          message:
            'Use a size from the type scale (text-title, text-lead, text-body, …), not pixels.',
        },
        {
          selector: 'TemplateElement[value.raw=/text-\\[[0-9.]+(px|rem)\\]/]',
          message:
            'Use a size from the type scale (text-title, text-lead, text-body, …), not pixels.',
        },
      ],
    },
  },
  // Layers (docs/architecture.md): lib + components ← features ← panels ← app.
  // A layer imports only from the layers on its left; tests may import anything.
  {
    files: ['src/lib/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    // searchParams.ts wraps react-router's useSearchParams, so it alone may import it.
    ignores: ['**/*.test.{ts,tsx}', 'src/lib/router/searchParams.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [ROUTER_SEARCH_PARAMS],
          patterns: [
            {
              group: ['@/features/*', '@/panels/*', '@/app/*'],
              message:
                'lib and components are the bottom layer: no imports from features, panels or app.',
            },
          ],
        },
      ],
    },
  },
  // Shared charts take their words, numbers and colours from props: no translations, no feature's types.
  {
    files: ['src/components/charts/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [ROUTER_SEARCH_PARAMS],
          patterns: [
            {
              group: ['@/features/*', '@/panels/*', '@/app/*'],
              message:
                'lib and components are the bottom layer: no imports from features, panels or app.',
            },
            {
              group: ['react-i18next', 'i18next', '@/lib/i18n', '@/lib/i18n/*'],
              message: 'A chart gets its text from props (already translated and formatted).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [ROUTER_SEARCH_PARAMS],
          patterns: [
            {
              group: ['@/features/*'],
              message:
                'A feature never imports another feature: move shared code to src/lib or src/components.',
            },
            {
              group: ['@/panels/*', '@/app/*'],
              message: 'Panels and the app use features, not the other way around.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/panels/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [ROUTER_SEARCH_PARAMS],
          patterns: [
            { group: ['@/app/*'], message: 'The app assembles panels, not the other way around.' },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { '@typescript-eslint/no-floating-promises': 'off' },
  },
  {
    files: ['*.{js,mjs}', 'scripts/**/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
);
