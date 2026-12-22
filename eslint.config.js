const js = require('@eslint/js');
const typescript = require('@typescript-eslint/eslint-plugin');
const typescriptParser = require('@typescript-eslint/parser');
const react = require('eslint-plugin-react');
const reactHooks = require('eslint-plugin-react-hooks');
const nextPlugin = require('@next/eslint-plugin-next');

module.exports = [
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      parser: typescriptParser,
      parserOptions: {
        ecmaVersion: 2021,
        sourceType: 'module',
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        window: 'readonly',
        document: 'readonly',
        console: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        global: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        module: 'readonly',
        require: 'readonly',
        exports: 'readonly',
      },
    },
    plugins: {
      '@typescript-eslint': typescript,
      react: react,
      'react-hooks': reactHooks,
      '@next/next': nextPlugin,
    },
    rules: {
      // TypeScript rules
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',

      // React rules
      'react/no-unescaped-entities': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',

      // Next.js rules
      '@next/next/no-img-element': 'off',
      '@next/next/no-html-link-for-pages': 'off',

      // General rules
      'no-console': 'off',
      'no-debugger': 'error',
      'prefer-const': 'off',
      'no-var': 'error',
      'no-undef': 'off',
      'no-unused-vars': 'off',
      'no-control-regex': 'off',
      'no-constant-condition': 'off',
      'no-useless-escape': 'off',
      'no-case-declarations': 'off',
    },
  },
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: 'module',
      globals: {
        window: 'readonly',
        document: 'readonly',
        console: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        global: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        module: 'readonly',
        require: 'readonly',
        exports: 'readonly',
      },
    },
  },
  {
    // Server and shared code log through lib/logger.ts (.kiro/rules.md,
    // "Logging"). A warning, not an error: existing calls are migrated as
    // files are touched, and lint-staged shows it in every file you edit.
    files: [
      'app/**/*.{ts,tsx}',
      'lib/**/*.{ts,tsx}',
      'services/**/*.{ts,tsx}',
      'components/**/*.{ts,tsx}',
      'hooks/**/*.{ts,tsx}',
      'middleware.ts',
    ],
    // lib/accessibility.ts is a dev-time audit that prints grouped output
    // with console.group; it is not application logging.
    ignores: ['lib/logger.ts', 'lib/accessibility.ts'],
    rules: {
      'no-console': 'warn',
    },
  },
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'out/**',
      'dist/**',
      'build/**',
      'coverage/**',
      '*.config.js',
      '*.config.ts',
      'jest.config.*',
      'playwright.config.*',
      'tailwind.config.*',
      'postcss.config.*',
      'next.config.*',
      'vercel.json',
      'yarn.lock',
      'package-lock.json',
      'pnpm-lock.yaml',
      '**/*.test.*',
      '**/*.spec.*',
      '**/__tests__/**',
      '**/tests/**',
      '**/test/**',
    ],
  },
];
