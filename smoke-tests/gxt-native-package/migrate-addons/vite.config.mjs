// @ts-check
import { loadTranslations } from '@ember-intl/vite';
import { defineConfig } from 'vite';
import { babel } from '@rollup/plugin-babel';
import { buildMacros } from '@embroider/macros/babel';
import { setConfig } from '@warp-drive/core/build-config';
import { appEmberSatisfiesMacro, emberAddons, emberGxtNative } from 'ember-source/vite';

// The v2 addons the app depends on: the ones the tests use, among others.
// Their code may call the build-time macros of @embroider/macros.
const ADDONS = emberAddons();

// The Babel plugins that evaluate those macros (`macroCondition`,
// `isDevelopingApp`, `dependencySatisfies`, …), as a Babel preset: Babel asks
// for them when it compiles the first file. By then NODE_ENV says whether
// the build is for development, which is what the macros go by.
/** @type {ReturnType<typeof buildMacros>['babelMacros'] | undefined} */
let macros;
const macroPlugins = () => ({
  // `appEmberSatisfiesMacro` first: it answers the macro that asks for the
  // app's Ember version, which @embroider/macros cannot read from a package
  // that is not named `ember-source`.
  plugins: [appEmberSatisfiesMacro, ...(macros ??= buildMacros({ configure }).babelMacros)],
});

// The build configuration of WarpDrive, which its packages read through the
// macros: what `setConfig()` got in ember-cli-build.mjs.
/** @param {object} config */
function configure(config) {
  setConfig(config, { compatWith: '5.8' });
}

export default defineConfig({
  plugins: [
    // Resolves Ember into the package, compiles .gjs / .gts files, and turns
    // off Vite's own transform of TypeScript: Babel (below) compiles the
    // app's .js and .ts files.
    emberGxtNative(),
    // The app's own files: TypeScript syntax and decorators (`@tracked`,
    // `@service`) in .js / .ts, and the macros in those and in compiled
    // .gjs / .gts files.
    babel({
      babelHelpers: 'bundled',
      extensions: ['.js', '.ts', '.gjs', '.gts'],
      include: ['app/**', 'tests/**'],
      configFile: false,
      babelrc: false,
      plugins: [
        // ember-concurrency: makes a task of `task(async () => { … })`.
        'ember-concurrency/async-arrow-task-transform',
        [
          '@babel/plugin-transform-typescript',
          { allowDeclareFields: true, onlyRemoveTypeImports: true },
        ],
        ['module:decorator-transforms', { runtime: { import: 'decorator-transforms/runtime' } }],
      ],
      presets: [macroPlugins],
    }),
    // The macros in the addons, and in the runtime of @embroider/macros.
    babel({
      babelHelpers: 'bundled',
      include: [...ADDONS, '@embroider/macros'].map((name) => new RegExp(`/node_modules/${name}/`)),
      configFile: false,
      babelrc: false,
      presets: [macroPlugins],
    }),
    // ember-intl: the files of translations/ as the modules
    // `virtual:ember-intl/translations/<locale>`.
    loadTranslations(),
  ],
});
