import emberInternal from 'eslint-plugin-ember-internal';
import emberEslintParser from 'ember-eslint-parser';
import emberLocal from './eslint-rules/index.cjs';
import importPlugin from 'eslint-plugin-import';
import qunitPluginRecommended from 'eslint-plugin-qunit/configs/recommended';
import disableFeatures from 'eslint-plugin-disable-features';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import nodePlugin from 'eslint-plugin-n';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pluginJs from '@eslint/js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default [
  {
    ignores: [
      'blueprints/*/*files/**/*.js',
      'blueprints/*/*files/**/*.ts',
      'blueprints/*/*files/**/*.gjs',
      'blueprints/*/*files/**/*.gts',
      'tests/node-blueprints/tests/fixtures/**/*.js',
      'tests/node-blueprints/tests/fixtures/**/*.gjs',
      'tests/node-blueprints/tests/fixtures/**/*.gts',
      'docs/',
      '**/.*',
      '**/dist/',
      '**/dist-prod/',
      '**/tmp/',
      '**/smoke-tests/',
      '**/types/',
      '**/type-tests/',
      'internal-docs/guides/**',
      'packages/@glimmer-workspace/**',
      'packages/@handlebars/parser/lib/parser.js',
      'packages/@handlebars/parser/src/**',
      'tracerbench-testing/',
      'scripts/gxt-test-runner/**',
      // Assembled ember-source-gxt package output (git-ignored build artifact;
      // scripts/build-gxt-package.mjs) — lint the sources, not the dist.
      'dist-gxt-package/',
      'dist-gxt-native-package/',
      // Type declarations shipped by the gxt-native package; not part of the
      // root tsconfig project that typed linting uses.
      'scripts/gxt-native-package/*.d.ts',
    ],
  },
  pluginJs.configs.recommended,
  importPlugin.flatConfigs.errors,
  importPlugin.flatConfigs.typescript,
  qunitPluginRecommended,
  {
    plugins: {
      'ember-internal': emberInternal,
      'ember-local': emberLocal,
      'disable-features': disableFeatures,
    },

    linterOptions: {
      reportUnusedDisableDirectives: true,
    },

    languageOptions: {
      parser: tseslint.parser,
    },

    settings: {
      'import/core-modules': ['require', 'backburner', 'router', '@glimmer/interfaces'],

      'import/resolver': {
        node: {
          extensions: ['.js', '.ts', '.d.ts'],
          paths: [path.resolve('./packages/')],
        },
      },
    },

    rules: {
      'no-console': 'error',
      'no-implicit-coercion': 'error',
      'no-new-wrappers': 'error',
      'no-unused-vars': 'error',
      'no-throw-literal': 'error',
      'no-var': 'error',

      'qunit/no-assert-equal': 'off',
      'qunit/no-commented-tests': 'off',
      'qunit/require-expect': 'off',

      'disable-features/disable-generator-functions': 'error',
      // Doesn't work with package.json#exports
      'import/no-unresolved': 'off',
    },
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: ['**/*.ts', '**/*.gts'],
  })),
  {
    // tsconfig.json only includes .ts files, so .gts gets the rules below but
    // not type information.
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: __dirname,
      },
    },
  },
  {
    files: ['**/*.ts', '**/*.gts'],
    languageOptions: {
      ecmaVersion: 5,
      sourceType: 'module',
    },

    rules: {
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/ban-types': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/no-this-alias': 'off',
      '@typescript-eslint/no-var-requires': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',

      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          // these are the settings recommended by typescript-eslint to follow
          // typescript's own default unused variable naming policies.
          args: 'all',
          argsIgnorePattern: '^_',
          caughtErrors: 'all',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],

      // these default to 'warn' in @typescript-eslint/recommended. But
      // warnings just get ignored and allowed to generate noise. We should
      // either commit to making them errors or leave them off.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',

      // TODO: Enable and fix these rules
      // Typescript provides better types with these rules enabled
      'prefer-spread': 'off',
      'prefer-const': 'off',
      'prefer-rest-params': 'off',

      // TODO: Disabled when upgrading typescript-eslint from 5 to 8
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-unsafe-declaration-merging': 'off',
    },
  },
  {
    // After the TypeScript blocks, so that it also sets the parser for .gts.
    files: ['**/*.gjs', '**/*.gts'],
    languageOptions: {
      parser: emberEslintParser,
    },
  },
  {
    // TODO: files: ['packages/**/*.[jt]s'],
    files: ['packages/**/*.js', 'packages/**/*.gjs'],

    languageOptions: {
      globals: {
        // A safe subset of 'browser:true':
        window: true,
        document: true,
        setTimeout: true,
        clearTimeout: true,
        setInterval: true,
        clearInterval: true,
        console: true,
        Map: true,
        Set: true,
        Symbol: true,
        WeakMap: true,
        Event: true,
        MouseEvent: true,
        KeyboardEvent: true,
        DOMRect: true,
        DOMRectList: true,
        globalThis: true,
        // Build-time constant: inlined to true/false by the vite/rollup GXT
        // wiring (see scripts/gxt-alias-map.mjs consumers); declared ambiently
        // for TS in types/gxt-ambient.d.ts.
        __GXT_MODE__: true,
      },

      ecmaVersion: 2017,
      sourceType: 'module',
    },

    rules: {
      'ember-internal/require-yuidoc-access': 'error',
      'ember-internal/no-const-outside-module-scope': 'error',
    },
  },
  {
    files: ['packages/@handlebars/**/*.js'],

    languageOptions: {
      ecmaVersion: 2017,
      sourceType: 'module',
    },

    rules: {
      'ember-internal/require-yuidoc-access': 'off',
      'ember-internal/no-const-outside-module-scope': 'off',
      'disable-features/disable-async-await': 'off',
      'disable-features/disable-generator-functions': 'off',
      'no-implicit-coercion': 'off',
      'no-unused-vars': 'off',
      'import/namespace': 'off',
    },
  },
  {
    files: ['packages/@handlebars/parser/spec/**/*.js'],

    languageOptions: {
      globals: {
        ...globals.mocha,
      },
    },
  },
  {
    files: [
      'packages/*/tests/**/*.{js,ts,gjs,gts}',
      'packages/@ember/*/tests/**/*.{js,ts,gjs,gts}',
      'packages/@ember/-internals/*/tests/**/*.{js,ts,gjs,gts}',
      'packages/internal-test-helpers/**/*.[jt]s',
      // The QUnit tests of the GXT backends.
      'packages/@ember/-internals/gxt-backend/**/__tests__/**/*.{js,ts,gjs,gts}',
      'packages/@glimmer/component-gxt/__tests__/**/*.{js,ts,gjs,gts}',
    ],

    languageOptions: {
      globals: {
        ...globals.qunit,
        expectAssertion: true,
        expectDeprecation: true,
        expectDeprecationAsync: true,
        expectNoDeprecation: true,
        expectWarning: true,
        expectNoWarning: true,
        ignoreAssertion: true,
        ignoreDeprecation: true,
      },
    },

    rules: {
      'disable-features/disable-async-await': 'off',
      'disable-features/disable-generator-functions': 'off',
    },
  },
  {
    // The .gjs files are all tests, so their comments aren't API docs.
    files: ['packages/**/*.gjs'],
    rules: {
      'ember-internal/require-yuidoc-access': 'off',
    },
  },
  {
    ...nodePlugin.configs['flat/recommended'],
    files: [
      '**/rollup.config.mjs',
      '**/babel.config.mjs',
      '**/babel.test.config.mjs',
      '**/vite.config.mjs',
      'scripts/**/*.mjs',
      'tests/node-blueprints/**/*.js',
      'smoke-tests/node-template/**/*.js',
      'blueprints/**/*.js',
      'bin/**/*.mjs',
      'server/**/*.js',
      'broccoli/**/*.*',
      '**/ember-cli-build.*',
      '**/*.cjs',
    ],
  },
  {
    files: ['bin/changelog.*'],
    rules: {
      'n/hashbang': 'off',
    },
  },
  {
    files: [
      '**/rollup.config.mjs',
      '**/babel.config.mjs',
      '**/babel.test.config.mjs',
      '**/vite.config.mjs',
      'scripts/**/*.mjs',
      'tests/node-blueprints/**/*.js',
      'smoke-tests/node-template/**/*.js',
      'blueprints/**/*.js',
      '**/ember-cli-build.*',
      '**/*.cjs',
    ],

    languageOptions: {
      globals: {
        ...globals.node,
      },

      ecmaVersion: 2018,
      sourceType: 'commonjs',
    },

    rules: {
      'no-throw-literal': 'error',
      'disable-features/disable-async-await': 'off',
      'disable-features/disable-generator-functions': 'off',
    },
  },
  {
    files: ['**/vite.config.mjs', 'scripts/**/*.mjs'],
    rules: {
      'no-console': 'off',
      'n/no-process-exit': 'off',
      'n/hashbang': 'off',
      'n/no-unpublished-bin': 'off',
    },
  },
  {
    files: ['tests/node-blueprints/**/*.js'],

    languageOptions: {
      globals: {
        ...globals.mocha,
      },
    },
  },
  {
    files: ['tests/docs/**/*.cjs', 'tests/node/**/*.cjs'],

    languageOptions: {
      globals: {
        ...globals.qunit,
      },
    },
  },

  ...tseslint.configs.recommendedTypeChecked.map((config) => {
    return {
      ...config,
      files: ['packages/@glimmer/**/*.ts'],
    };
  }),
  {
    files: ['packages/@glimmer/**/*.{ts,js}'],
    rules: {
      'ember-internal/require-yuidoc-access': 'off',
      'ember-internal/no-const-outside-module-scope': 'off',
    },
  },
  {
    files: ['packages/@glimmer/**/*.ts'],
    rules: {
      'prefer-const': 'off',
      'qunit/no-conditional-assertions': 'off',
      'disable-features/disable-generator-functions': 'off',
      '@typescript-eslint/no-deprecated': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/restrict-template-expressions': 'off',
      '@typescript-eslint/restrict-plus-operands': 'error',
      '@typescript-eslint/no-unnecessary-type-arguments': 'error',
      '@typescript-eslint/naming-convention': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-confusing-void-expression': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
    },
  },
  {
    files: ['packages/@glimmer/constants/**/*.ts'],
    rules: {
      '@typescript-eslint/naming-convention': 'off',
    },
  },
  {
    files: ['packages/@glimmer/global-context/**/*.ts'],
    rules: {
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
    },
  },
  {
    files: ['packages/@glimmer/component/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-declaration-merging': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: ['packages/@glimmer/debug/**/*.ts'],
    rules: {
      'no-fallthrough': 'off',
      'no-implicit-coercion': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
    },
  },
  {
    files: ['packages/@glimmer/debug-util/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-extraneous-class': 'off',
    },
  },
  {
    files: ['packages/@glimmer/local-debug-flags/**/*.ts'],
    rules: {
      'no-implicit-coercion': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
    },
  },
  {
    files: ['packages/@glimmer/interfaces/**/*.ts'],
    rules: {
      'import/export': 'off',
      '@typescript-eslint/naming-convention': 'off',
    },
  },
  {
    files: ['packages/@glimmer/encoder/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unnecessary-condition': 'off',
    },
  },
  {
    files: ['packages/@glimmer/vm/**/*.ts'],
    rules: {
      '@typescript-eslint/naming-convention': 'off',
    },
  },
  {
    files: ['packages/@glimmer/compiler/**/*.ts'],
    rules: {
      'no-implicit-coercion': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['packages/@glimmer/opcode-compiler/**/*.ts'],
    rules: {
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/naming-convention': 'off',
      // TypeError: Cannot read properties of undefined (reading 'range')
      '@typescript-eslint/no-unnecessary-type-arguments': 'off',
    },
  },
  {
    files: ['packages/@glimmer/destroyable/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unnecessary-condition': 'off',
    },
  },
  {
    files: ['packages/@glimmer/reference/**/*.ts'],
    rules: {
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
    },
  },
  {
    files: ['packages/@glimmer/manager/**/*.ts'],
    rules: {
      'no-implicit-coercion': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
    },
  },
  {
    files: ['packages/@glimmer/node/**/*.ts'],
    rules: {
      '@typescript-eslint/naming-convention': 'off',
    },
  },
  {
    files: ['packages/@glimmer/runtime/**/*.ts'],
    rules: {
      'no-implicit-coercion': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
    },
  },
  {
    files: ['packages/@glimmer/validator/**/*.ts'],
    rules: {
      '@typescript-eslint/no-deprecated': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
    },
  },
  {
    files: ['packages/@glimmer/syntax/**/*.ts'],
    rules: {
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
    },
  },
  {
    files: ['packages/@glimmer/wire-format/**/*.ts'],
    rules: {
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
    },
  },
  {
    files: ['packages/@glimmer/**/test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-function-type': 'off',
      '@typescript-eslint/no-unnecessary-type-arguments': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/restrict-template-expressions': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/naming-convention': 'off',
    },
  },
  {
    files: ['packages/@ember/**/*.{ts,js}', 'packages/@glimmer/**/*.{ts,js}'],
    ignores: ['packages/@ember/**/tests/**', 'packages/@glimmer/**/test/**'],
    rules: {
      'ember-local/no-barrel-imports': 'error',
    },
  },
  {
    files: [
      'packages/@ember/-internals/gxt-backend/**/*.{ts,js}',
      'packages/@glimmer/component-gxt/**/*.ts',
    ],
    rules: {
      // The GXT builds alias exact barrel specifiers (`@glimmer/validator`,
      // `@glimmer/manager`, ...; scripts/gxt-alias-map.mjs): a deep import
      // would bypass the alias and load the classic module. The tests import
      // the public modules, as an app does.
      'ember-local/no-barrel-imports': 'off',
      // A catch block handles, reports or rethrows what it caught; a block with
      // no statements (empty or comment-only) would hide the error.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CatchClause > BlockStatement[body.length=0]',
          message: 'Handle, report or rethrow the caught error.',
        },
      ],
    },
  },
  {
    // These tests assert on whichever build- or compile-dependent shape they
    // find: a debug-only export, a template's compiled form.
    files: [
      'packages/@ember/-internals/gxt-backend/__tests__/destroyable-test.ts',
      'packages/@ember/-internals/gxt-backend/__tests__/integration-test.ts',
    ],
    rules: {
      'qunit/no-assert-logical-expression': 'off',
      'qunit/no-conditional-assertions': 'off',
      'qunit/no-early-return': 'off',
    },
  },
  {
    files: ['tests/node-blueprints/**/*'],
    rules: {
      // This package is not published, so we don't care about the extraneous check
      'n/no-extraneous-require': 'off',
    },
  },
  {
    ...nodePlugin.configs['flat/recommended'],
    files: ['tests/node-vitest/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      ecmaVersion: 2026,
      sourceType: 'module',
    },
    rules: {
      'no-throw-literal': 'error',
      'disable-features/disable-async-await': 'off',
      'disable-features/disable-generator-functions': 'off',
    },
  },
  {
    ...nodePlugin.configs['flat/recommended'],
    files: ['tests/memory/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
        // lib/setup.js puts a happy-dom window on globalThis
        document: 'readonly',
      },
      ecmaVersion: 2026,
      sourceType: 'module',
    },
    rules: {
      // the scripts report their results on the console
      'no-console': 'off',
      'disable-features/disable-async-await': 'off',
    },
  },
];
