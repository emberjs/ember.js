/*
  This babel config governs Ember's test suite. It transpiles some things that
  our published build should not (because those things are left for apps to
  decide).

  See babel.config.mjs for the base config that's used for building for
  publication.
*/

import { createRequire } from 'node:module';
import baseConfig, { templateCompilation } from './babel.config.mjs';
import { buildMacros } from '@embroider/macros/babel';
import { isGxtEnabled, isGxtNative } from './scripts/gxt-alias-map.mjs';

// eslint-disable-next-line no-redeclare
const require = createRequire(import.meta.url);
const buildDebugMacroPlugin = require('./broccoli/build-debug-macro-plugin.cjs');
const appEmberSatisfiesPlugin = require('./broccoli/app-ember-satisfies-plugin.cjs');
const isProduction = process.env.EMBER_ENV === 'production';
// The Vite harness runs GXT with GXT_MODE=true or EMBER_RENDER_BACKEND=gxt /
// gxt-native (vite.config.mjs), and there the gxt compiler owns template
// compilation: the classic template pass of babel.config.mjs is dropped.
const viteGxt = isGxtEnabled() || isGxtNative();

// @ember/test-helpers, @ember/test-waiters and ember-qunit use @embroider/macros.
//
// buildMacros() reads NODE_ENV, but our builds select the mode with EMBER_ENV.
const macros = buildMacros({
  setConfig: {
    // index.html loads the QUnit styles, and tests render into #qunit-fixture.
    'ember-qunit': { theme: 'none', disableContainerStyles: true },
  },
  configure(config) {
    if (!isProduction) {
      config.enablePackageDevelopment(process.cwd());
    }
  },
});

export default {
  ...baseConfig,

  presets: [
    [
      '@babel/preset-env',
      {
        targets: require('./config/targets.cjs'),
      },
    ],
  ],

  plugins: [
    ...baseConfig.plugins.filter((plugin) => !(viteGxt && plugin === templateCompilation)),
    appEmberSatisfiesPlugin,
    ...macros.babelMacros,
    ...buildDebugMacroPlugin(!isProduction),
  ],
};
