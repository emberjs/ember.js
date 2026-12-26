/*
  This babel config governs how Ember gets built for publication. Features that
  remain un-transpiled until used by an app are not handled here.

  See babel.test.config.mjs for the extension to this config that governs our
  test suite.
*/

import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// The classic template pass: it compiles `precompileTemplate` calls so they
// don't survive into the runtime bundle (which would throw at module
// evaluation time).
//
// The gxt builds skip it: their `precompileTemplate` call sites are left for
// the gxt compiler, which compiles them at build time into template makers for
// their own `@ember/template-compilation` — the native dist
// (`EMBER_RENDER_BACKEND=gxt-native`: rollup.config.mjs gxtNativeCompiler) and
// the compat dist (`EMBER_RENDER_BACKEND=gxt`: rollup.config.mjs
// gxtCompatTemplates). Neither has wire-format templates. Rollup selects the
// build by EMBER_RENDER_BACKEND alone, never by GXT_MODE (see
// scripts/gxt-alias-map.mjs `isGxtEnabled`), and so does this config: with
// GXT_MODE=true, rollup still builds classic Ember, which needs the pass.
// babel.test.config.mjs drops it for the Vite harness's GXT modes.
export const templateCompilation = [
  'babel-plugin-ember-template-compilation',
  {
    compilerPath: resolve(
      dirname(fileURLToPath(import.meta.url)),
      './broccoli/glimmer-template-compiler.mjs'
    ),
  },
];
const gxtBuild =
  process.env.EMBER_RENDER_BACKEND === 'gxt' || process.env.EMBER_RENDER_BACKEND === 'gxt-native';

export default {
  plugins: [
    [
      '@babel/plugin-transform-typescript',
      {
        allowDeclareFields: true,
      },
    ],
    // VITE_STABLE_DECORATORS selects how decorators get compiled:
    //   unset        - babel's legacy decorators, via decorator-transforms
    //   "typescript" - TypeScript's own emit (see vite.config.mjs), so no
    //                  decorators remain by the time babel sees the code
    //   anything else - babel's 2023-11 (stage 3) decorators
    ...(process.env.VITE_STABLE_DECORATORS === 'typescript'
      ? []
      : process.env.VITE_STABLE_DECORATORS
        ? [['@babel/plugin-proposal-decorators', { version: '2023-11' }]]
        : [
            [
              'module:decorator-transforms',
              {
                runEarly: true,
                runtime: { import: 'decorator-transforms/runtime' },
              },
            ],
          ]),
    ...(gxtBuild ? [] : [templateCompilation]),
  ],
};
