/**
 * Flat ESLint configuration (ESLint v9+) for Shivam Explains.
 * Enforces clean ESM code across browser modules, Service Worker, Node scripts, and tests.
 */
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      '.lighthouseci/**',
      'src/_data/assets.json',
    ],
  },
  js.configs.recommended,
  {
    // Shared baseline rules
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  {
    // Browser ES modules (engine, UI, API, auth)
    files: ['src/js/**/*.js'],
    ignores: ['src/js/sw.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
  },
  {
    // Service Worker context
    files: ['src/js/sw.js'],
    languageOptions: {
      globals: {
        ...globals.serviceworker,
      },
    },
  },
  {
    // Build scripts, Eleventy config, and Eleventy _data files (Node runtime)
    files: ['scripts/**/*.js', '.eleventy.js', 'src/_data/**/*.js', '*.config.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    // Unit, rules, and E2E tests
    files: ['tests/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
];
