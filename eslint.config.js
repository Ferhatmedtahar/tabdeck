export default [
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        browser: 'readonly', chrome: 'readonly', window: 'readonly', document: 'readonly',
        navigator: 'readonly', location: 'readonly', console: 'readonly', fetch: 'readonly',
        setTimeout: 'readonly', clearTimeout: 'readonly', URL: 'readonly', URLSearchParams: 'readonly',
        OffscreenCanvas: 'readonly', createImageBitmap: 'readonly', btoa: 'readonly',
        Intl: 'readonly', requestAnimationFrame: 'readonly', Option: 'readonly', matchMedia: 'readonly', globalThis: 'readonly'
      }
    },
    rules: { 'no-unused-vars': 'error', 'no-undef': 'error', 'prefer-const': 'error', eqeqeq: ['error', 'smart'] }
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { process: 'readonly', console: 'readonly' } }
  }
];
