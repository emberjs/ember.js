// `<package>/vite` — the Vite preset of the gxt-native Ember package.
//
// Source of `vite/index.mjs` in the package that
// scripts/build-gxt-native-package.mjs assembles. It runs from INSIDE the
// installed package (paths are relative to this file), never from the repo.
//
//   import { defineConfig } from 'vite';
//   import { emberGxtNative } from 'ember-source/vite'; // npm alias, or '<package>/vite'
//   export default defineConfig({ plugins: [emberGxtNative(), babel(...)] });
//
// What it does:
//   1. resolves Ember's module namespace into THIS package's dist — exactly the
//      specifiers the dist publishes (its `renamed-modules`), `dist/dev` for a
//      development build / the dev server and `dist/prod` otherwise; with
//      `dist/dev` the build runs with NODE_ENV=development, which the macros
//      of @embroider/macros go by;
//      `@glimmer/component` always resolves to the copy shipped with the
//      package, and `@lifeart/gxt*` to the gxt this package depends on, so the
//      bundle holds ONE copy of each whatever node_modules contains;
//   2. compiles `.gjs` / `.gts` and build-time `precompileTemplate(…)` with the
//      gxt compiler under the NATIVE_FLAGS the dist was built with (read from
//      the package's `dist/gxt-native-contract.json` — app and dist cannot
//      drift); under those flags the decorators it lowers import
//      decorator-transforms' runtime, as an Embroider app's babel config makes
//      them, so the app needs no `dt7948` global. In a .js / .ts file of
//      the app, a template tagged with `hbs` (ember-cli-htmlbars) becomes a
//      `precompileTemplate(…)` call first: the rendering tests of a suite
//      written for ember-cli render such templates. A loose-mode
//      `precompileTemplate(…)` call whose template names `<Input>`,
//      `<Textarea>` or `<LinkTo>` gets the component in its scope, from
//      `@ember/component` or `@ember/routing` (loose-built-ins.mjs): the
//      package registers none of them by name, so only an app that uses one
//      ships it. The curly forms `{{input …}}` and `{{textarea …}}` in such
//      a template fail the build. A template
//      that calls `mut`, `readonly` or `unbound` imports the helper from the
//      keywords module of the dist (the compiler's `keywordRuntime`): the
//      package registers none of them by name either. A module whose
//      templates are in loose mode, have an `{{#each-in}}` or have a
//      `{{debugger}}` imports the dist's module of that feature for its side
//      effect (`byNameRuntime`, `eachInRuntime`, `debuggerRuntime`): resolution
//      by name, the entries of the block's source, the statement's callback.
//      An app whose templates use none of them ships none of the three.
//      The compiler does the same with gxt's own entry for SVG and MathML
//      content rendered into an element outside its template
//      (`@lifeart/gxt/foreign-dom`): a module with an SVG or MathML element
//      in a template imports it, an app with no such element does not ship
//      gxt's dom api for them;
//   3. fails loudly instead of building something subtly wrong: a gxt that
//      lacks an export the dist imports (e.g. the published 0.0.81, which
//      predates the native hooks), a second gxt copy, @embroider/vite's
//      template / resolver plugins in the same build, an import of a Glimmer VM
//      package or of a module this package does not ship, a production build
//      that Vite 7 would leave unminified or would not lower to its
//      `build.target`, a `.hbs` template file in the app, an import of a v1
//      addon, an `hbs` tag where it is not compiled, an install without
//      node_modules directories (Yarn's Plug'n'Play);
//   4. gives `@ember/test-helpers` the two modules it needs in another form
//      (TEST_HELPERS_MODULES below), and exports `appEmberSatisfiesMacro`, the
//      Babel plugin an app lists before the plugins of @embroider/macros;
//   5. keeps the app's v2 addons (`emberAddons()`, also exported) out of the
//      dev server's dependency pre-bundling, which runs no plugin: their
//      modules are served one by one, so the gxt compiler compiles their
//      `precompileTemplate(…)` calls and the app's Babel block evaluates
//      their macros, as in a production build. An import of
//      `@embroider/macros` that is left in a module fails the build. The
//      CommonJS packages that those addons load (a dependency, a peer, a
//      dependency of an ES module package they import) are named for the
//      pre-bundling, and their public assets are served and built. The
//      packages that the app's own modules import are named for it as well
//      (APP_DEPENDENCIES below), so that the first page a dev server serves
//      is final;
//   6. provides what the files of an app made for @embroider/vite name, so
//      that such an app keeps its files (EMBROIDER_APP below): imports of
//      the app by its package name, the module map
//      `@embroider/virtual/compat-modules` (with the components, helpers and
//      modifiers of the addons that a loose-mode template of an addon, or a
//      template tagged with `hbs` in a file of the app, looks up by name),
//      the `{{content-for}}` tags and
//      `/@embroider/virtual/…` URLs of its HTML pages with the configuration
//      of `config/environment.js`, and the test page as a second page of a
//      development build;
//   7. leaves the app's .js / .ts files to Babel: Vite's own transform of
//      TypeScript is off (Oxc; esbuild on Vite 7), a build takes what Babel
//      made of a .ts file as JavaScript, and on Vite 7, where esbuild is also
//      the default minifier, terser minifies;
//   8. leaves an edit on the dev server to Vite: the compiled files hold no
//      code that accepts a hot update, so the page reloads when a module
//      changes, and a style sheet is replaced in the page. A change of the
//      app's config/ files, which no module imports, reloads the page as
//      well.
//   9. gives Ember's build flag `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` the
//      value `false` when the app does not set it (CLASSIC_FEATURES_FLAG
//      below), so that a production build holds one branch of each place
//      Ember reads the flag, not both.
//  10. gives the module through which Ember Inspector loads Ember
//      (`@embroider/legacy-inspector-support`) the capture of the debug
//      render tree with `@ember/debug` (INSPECTOR_MODULES below): a
//      production build has that code in the file that only the Inspector
//      loads.
import {
  createReadStream,
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv, parseAst, version as VITE_VERSION } from 'vite';
import { compiler as gxtCompiler } from '@lifeart/gxt/compiler';
import { mayNameBuiltIns, transformLooseBuiltIns } from './loose-built-ins.mjs';

const PKG_ROOT = fileURLToPath(new URL('..', import.meta.url));
const PKG = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8'));
const CONTRACT = JSON.parse(
  readFileSync(join(PKG_ROOT, 'dist', 'gxt-native-contract.json'), 'utf8')
);
const LABEL = `${PKG.name}@${PKG.version}`;
// Vite 8 bundles with Rolldown and transforms with Oxc; Vite 7 bundles with
// Rollup and transforms with esbuild. The options of the two differ by name.
const ROLLDOWN = Number(VITE_VERSION.split('.')[0]) >= 8;
const OWN_TRANSFORM = ROLLDOWN ? 'oxc' : 'esbuild';
const BUNDLER_OPTIONS = ROLLDOWN ? 'rolldownOptions' : 'rollupOptions';
// Ember reads its build flag `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` as
// `import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES`, in a condition each
// time. An app turns the flag on with a `define` of this key, or with an
// environment variable of that name and an `envPrefix` that lets it through.
// In an app that does neither, Vite replaces `import.meta.env` with an object
// that has no such property: the flag is off, but no minifier knows it, and
// the bundle keeps both the classic branch and the one that drops it
// (the plain classes of the services, routes, controllers and locations next
// to the classic ones they would replace). With the key defined as `false`
// the dead branches fold away, and nothing behaves differently.
const CLASSIC_FEATURES_ENV = 'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES';
const CLASSIC_FEATURES_FLAG = `import.meta.env.${CLASSIC_FEATURES_ENV}`;

// Whether the app itself gives the flag a value: in its `define`, or in the
// environment (a variable of the shell or of a `.env` file of `envDir`).
function appSetsClassicFeaturesFlag(userConfig, root, mode) {
  if (userConfig.define?.[CLASSIC_FEATURES_FLAG] !== undefined) return true;
  const envDir = userConfig.envDir === false ? false : resolve(root, userConfig.envDir ?? '.');
  const env = envDir === false ? process.env : loadEnv(mode, envDir, CLASSIC_FEATURES_ENV);
  return env[CLASSIC_FEATURES_ENV] !== undefined;
}
// @glimmer/component, per dist mode (`{ dev, prod }`).
const glimmerComponentFile = (mode) => join(PKG_ROOT, CONTRACT.glimmerComponent[mode]);

// Plugins that would compile / resolve Ember templates the CLASSIC way in the
// same build (@embroider/vite). Mixing them with the gxt compiler cannot work:
// the native runtime has no Glimmer VM to run wire-format templates.
const CONFLICTING_PLUGINS = new Map([
  ['embroider-template-tag', '@embroider/vite templateTag() / ember()'],
  ['rollup-hbs-plugin', '@embroider/vite hbs()'],
  ['embroider-resolver', '@embroider/vite resolver() / ember()'],
]);

function fail(message) {
  throw new Error(`[${LABEL}] ${message}`);
}

// specifier → file, per dist mode, from the published entry list (the dist's
// renamed-modules keys: `@ember/array/proxy.js`, `@ember/application/index.js`).
function publishedMap(mode) {
  const map = new Map();
  for (const key of CONTRACT.entries) {
    const file = join(PKG_ROOT, 'dist', mode, 'packages', key);
    map.set(key, file);
    const bare = key.replace(/\.js$/, '');
    map.set(bare, file);
    if (bare.endsWith('/index')) map.set(bare.slice(0, -'/index'.length), file);
  }
  return map;
}

// Every specifier the dist publishes, whatever the dist mode.
const PUBLISHED_SPECIFIERS = new Set(publishedMap('prod').keys());

const PUBLISHED_EMBER_PACKAGES = new Set(
  CONTRACT.entries
    .filter((key) => key.startsWith('@ember/') && !key.startsWith('@ember/-internals/'))
    .map((key) => key.split('/').slice(0, 2).join('/'))
);

function packageOf(specifier) {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

// An import this package refuses, with the reason — or null to let the normal
// resolver handle it (other npm packages in the `@ember/` scope such as
// `@ember/test-waiters` / `@ember/string` are NOT part of ember-source).
function refusal(specifier) {
  const pkg = packageOf(specifier);
  if (CONTRACT.droppedEntries.includes(pkg)) {
    return `\`${specifier}\` is a Glimmer VM package; ${PKG.name} runs Ember on @lifeart/gxt and ships no Glimmer VM.`;
  }
  for (const { specifier: pruned, reason } of CONTRACT.prunedEntries) {
    if (specifier === pruned || specifier.startsWith(`${pruned}/`)) {
      return `\`${specifier}\` is not shipped: ${reason}`;
    }
  }
  if (specifier.startsWith('@ember/-internals/') || PUBLISHED_EMBER_PACKAGES.has(pkg)) {
    return `\`${specifier}\` is not a module ${LABEL} publishes (its dist has no such entry).`;
  }
  return null;
}

// Every name an ES module exports (vite's own parser, so no extra dependency).
function exportedNames(file) {
  const names = new Set();
  const ast = parseAst(readFileSync(file, 'utf8'));
  for (const node of ast.body) {
    if (node.type === 'ExportNamedDeclaration') {
      for (const s of node.specifiers) names.add(s.exported.name ?? s.exported.value);
      const d = node.declaration;
      if (d?.id) names.add(d.id.name);
      for (const v of d?.declarations ?? []) if (v.id.type === 'Identifier') names.add(v.id.name);
    } else if (node.type === 'ExportDefaultDeclaration') {
      names.add('default');
    } else if (node.type === 'ExportAllDeclaration') {
      if (node.exported) names.add(node.exported.name);
      else names.add('*'); // unknowable without following it: accept any name
    }
  }
  return names;
}

// The gxt this package depends on (resolved from this file, so a pnpm-strict
// app that does not list @lifeart/gxt itself still gets it).
const PKG_IMPORTER = join(PKG_ROOT, 'package.json');
const gxtFiles = new Map();
function gxtFile(specifier) {
  if (!gxtFiles.has(specifier)) gxtFiles.set(specifier, resolveGxt(specifier));
  return gxtFiles.get(specifier);
}
function resolveGxt(specifier) {
  try {
    return realpathSync(fileURLToPath(import.meta.resolve(specifier)));
  } catch (error) {
    fail(
      `cannot resolve \`${specifier}\` (${error.message}). This package needs @lifeart/gxt ${CONTRACT.gxt.version} — the build the dist was compiled against.`
    );
  }
}

// The dist imports these gxt names; a gxt without them would bundle (or fail at
// runtime in dev) with no hint of the real cause.
function verifyGxt() {
  const missing = [];
  for (const [specifier, names] of Object.entries(CONTRACT.gxt.requiredExports)) {
    const exported = exportedNames(gxtFile(specifier));
    if (exported.has('*')) continue;
    for (const name of names) if (!exported.has(name)) missing.push(`${specifier}#${name}`);
  }
  if (missing.length > 0) {
    fail(
      `the installed @lifeart/gxt does not provide ${missing.length} export(s) this dist imports: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ', …' : ''}. ` +
        `Install the gxt build the package was made with (@lifeart/gxt ${CONTRACT.gxt.version}${CONTRACT.gxt.gitHash ? `, git ${CONTRACT.gxt.gitHash}` : ''}); ` +
        `gxt releases without the Ember native hooks (up to 0.0.81) cannot run this dist.`
    );
  }
}

const isGxtSpecifier = (source) => source === '@lifeart/gxt' || source.startsWith('@lifeart/gxt/');

// What a module of `@ember/test-helpers` gets for two of its imports (any
// other importer gets what every module gets: a refusal for the first, the
// package's entry for the second).
const TEST_HELPERS_MODULES = new Map([
  [
    // The classic renderer's private barrel, which the package does not ship.
    // test-helpers reads `renderSettled` from it: its
    // `dependencySatisfies('ember-source', …)` guard for the public
    // `@ember/renderer` is false in every app, because @embroider/macros
    // answers false for a package the caller lists in neither `dependencies`
    // nor `peerDependencies`. The module has that one export.
    '@ember/-internals/glimmer',
    "export { renderSettled } from '@ember/renderer';\n",
  ],
  [
    // test-helpers calls `precompileTemplate` with template strings at module
    // scope (the empty template every rendering test starts from, among
    // them). On the dev server the gxt compiler does not compile that file,
    // so the strings reach the browser, where the package's
    // `precompileTemplate` has no compiler. This one compiles a string with
    // the package's runtime compiler, as ember.js does on its own native test
    // pages (native/test-support/test-helpers-template-compilation.ts).
    '@ember/template-compilation',
    [
      "import compile from '@ember/template-compiler/runtime';",
      "import { precompileTemplate as compiled } from '@ember/template-compilation';",
      "export * from '@ember/template-compilation';",
      'export function precompileTemplate(template, options) {',
      "  if (typeof template !== 'string') return compiled(template, options);",
      '  const { strictMode, moduleName, scope } = options ?? {};',
      '  return compile(template, { strictMode, moduleName }, scope?.() ?? {});',
      '}',
      '',
    ].join('\n'),
  ],
]);
const TEST_HELPERS_ID = '\0ember-gxt-native:test-helpers:';
const isTestHelpersModule = (id) =>
  typeof id === 'string' && id.split('?')[0].includes('/@ember/test-helpers/');

// What a module of `@embroider/legacy-inspector-support` gets for
// `@ember/debug`: the package's entry, and the debug render tree's capture
// installed. Ember Inspector loads Ember's modules through that package, in a
// file of the build that only it loads, and reads `captureRenderTree` from
// `@ember/debug`. A production build of the package has the module that
// captures the tree in no other place (the renderer of a development build
// has it): with this, the file the Inspector loads holds it, and an app
// ships it only there.
const INSPECTOR_MODULES = new Map([
  [
    '@ember/debug',
    [
      `import { installRenderTreeCapture } from '${CONTRACT.renderTreeModule}';`,
      "export * from '@ember/debug';",
      'installRenderTreeCapture();',
      '',
    ].join('\n'),
  ],
]);
const INSPECTOR_ID = '\0ember-gxt-native:inspector:';
const isInspectorSupportModule = (id) =>
  typeof id === 'string' && id.split('?')[0].includes('/@embroider/legacy-inspector-support/');

// @lifeart/gxt's runtime compiler parses templates with the npm package
// `@glimmer/syntax`, which reads an opcode table from its own dependency
// `@glimmer/wire-format`: for that importer the specifier resolves as
// installed, not as the Glimmer VM package the preset refuses.
const isGlimmerSyntaxModule = (id) =>
  typeof id === 'string' && id.split('?')[0].includes('/node_modules/@glimmer/syntax/');

// The modules a test suite written for ember-cli imports `hbs` from, each with
// the export that is the tag: ember-cli compiles a template tagged with it at
// build time (babel-plugin-ember-template-compilation, `enableLegacyModules`).
const HBS_MODULES = new Map([
  ['ember-cli-htmlbars', 'hbs'],
  ['ember-cli-htmlbars-inline-precompile', 'default'],
  ['htmlbars-inline-precompile', 'default'],
]);
// The files of the app whose `precompileTemplate()` calls the gxt compiler
// compiles (a .gjs / .gts file has its templates in `<template>` tags).
const HBS_FILE = /\.(js|ts)$/;
// The files whose loose-mode `precompileTemplate()` calls get the built-in
// components they name: those of the app, and the modules of its addons.
const LOOSE_TEMPLATE_FILE = /\.(m?js|ts)$/;

// Babel, as the gxt compiler runs it: @lifeart/gxt depends on @babel/core.
let babel = null;
function gxtBabel() {
  return (babel ??= createRequire(gxtFile('@lifeart/gxt/compiler'))('@babel/core'));
}

// @glimmer/syntax, as the gxt compiler loads it: @lifeart/gxt depends on it.
let syntax = null;
function gxtSyntax() {
  return (syntax ??= createRequire(gxtFile('@lifeart/gxt/compiler'))('@glimmer/syntax'));
}

// Babel plugin: a template tagged with the `hbs` of one of HBS_MODULES
// becomes `precompileTemplate("…")` of `@ember/template-compilation`, a
// loose-mode template, and the import of the tag goes. The gxt compiler then
// compiles the call at build time, as it compiles one the file wrote itself.
// The metadata of a file that had such an import says so (`hbs`).
function hbsToPrecompileTemplate({ types: t }) {
  return {
    name: 'ember-gxt-native:hbs',
    visitor: {
      Program(program, state) {
        let precompile = null;
        for (const statement of program.get('body')) {
          if (!statement.isImportDeclaration()) continue;
          const module = statement.node.source.value;
          const tag = HBS_MODULES.get(module);
          if (tag === undefined) continue;
          state.file.metadata.hbs = true;
          for (const specifier of statement.get('specifiers')) {
            const imported = specifier.isImportDefaultSpecifier()
              ? 'default'
              : specifier.isImportSpecifier()
                ? (specifier.node.imported.name ?? specifier.node.imported.value)
                : '*';
            if (imported !== tag) {
              throw specifier.buildCodeFrameError(
                `[${LABEL}] ` +
                  'the preset compiles the `hbs` template tag of `' +
                  module +
                  '` (' +
                  (tag === 'default' ? 'its default export' : 'its export `hbs`') +
                  ') and no other export of that package.'
              );
            }
            const { referencePaths } = program.scope.getBinding(specifier.node.local.name);
            for (const reference of referencePaths) {
              const tagged = reference.parentPath;
              if (!tagged.isTaggedTemplateExpression() || reference.key !== 'tag') {
                throw reference.buildCodeFrameError(
                  `[${LABEL}] ` +
                    '`hbs` is compiled at build time where it is the tag of a template literal, and this is another use of it.'
                );
              }
              const { quasis, expressions } = tagged.node.quasi;
              const template = quasis[0].value.cooked;
              if (expressions.length > 0 || typeof template !== 'string') {
                throw tagged.buildCodeFrameError(
                  `[${LABEL}] ` +
                    'a template tagged with `hbs` is compiled at build time, so it cannot hold a `${}` placeholder (nor an escape sequence that a string cannot hold).'
                );
              }
              precompile ??= program.scope.generateUidIdentifier('precompileTemplate');
              tagged.replaceWith(
                t.callExpression(t.cloneNode(precompile), [t.stringLiteral(template)])
              );
            }
          }
          statement.remove();
        }
        if (precompile !== null) {
          program.unshiftContainer(
            'body',
            t.importDeclaration(
              [t.importSpecifier(precompile, t.identifier('precompileTemplate'))],
              t.stringLiteral('@ember/template-compilation')
            )
          );
        }
      },
    },
  };
}

/**
 * Babel plugin: answers the `appEmberSatisfies(range)` macro of
 * @embroider/macros with the Ember version of this package. An app lists it
 * before the plugins of `buildMacros()`.
 *
 * The macro reads the version of the package named `ember-source` among the
 * app's dependencies. This package is installed as `ember-source` under
 * another name of its own, so the macro finds none and answers false for
 * every range: `@ember/test-helpers` would then render through the
 * `view:-outlet` API, which this Ember version does not have. (ember.js
 * answers the macro in the same way for its own test suite:
 * broccoli/app-ember-satisfies-plugin.cjs.)
 *
 * The range is matched by the `semver` that the app's @embroider/macros
 * depends on, with prereleases included, as the macro matches it.
 */
export function appEmberSatisfiesMacro({ types: t }, _options, dirname) {
  let semver = null;
  return {
    name: 'ember-gxt-native:app-ember-satisfies',
    visitor: {
      Program(program) {
        program.traverse({
          CallExpression(call) {
            if (!call.get('callee').referencesImport('@embroider/macros', 'appEmberSatisfies')) {
              return;
            }
            const [range] = call.node.arguments;
            if (call.node.arguments.length !== 1 || range.type !== 'StringLiteral') {
              throw call.buildCodeFrameError(
                `[${LABEL}] appEmberSatisfies() takes one string literal, a semver range`
              );
            }
            semver ??= semverOfMacros(dirname);
            call.replaceWith(
              t.booleanLiteral(
                semver.satisfies(PKG.version, range.value, { includePrerelease: true })
              )
            );
          },
        });
      },
    },
  };
}

function semverOfMacros(appDir) {
  let macros;
  try {
    macros = createRequire(join(appDir, 'package.json')).resolve('@embroider/macros/babel');
  } catch (error) {
    fail(
      `appEmberSatisfiesMacro cannot resolve \`@embroider/macros/babel\` from ${appDir} (${error.message}). It answers a macro of @embroider/macros: list that package in the app's devDependencies.`
    );
  }
  return createRequire(macros)('semver');
}

// The package `name` as the package in `from` resolves it: the nearest
// `node_modules/<name>` on the way up, by its real path (pnpm links packages
// into its store). null when it is not installed (an optional peer).
function installedPackage(from, name) {
  for (let dir = from; ; dir = dirname(dir)) {
    const manifest = join(dir, 'node_modules', name, 'package.json');
    if (existsSync(manifest)) {
      return {
        dir: realpathSync(dirname(manifest)),
        manifest: JSON.parse(readFileSync(manifest, 'utf8')),
      };
    }
    if (dir === dirname(dir)) return null;
  }
}

// The package of the app in `root`: the nearest `package.json` at or above it.
function appPackage(root, caller) {
  let dir = realpathSync(resolve(root));
  while (!existsSync(join(dir, 'package.json'))) {
    if (dir === dirname(dir)) {
      fail(`${caller} found no package.json at or above ${resolve(root)}`);
    }
    dir = dirname(dir);
  }
  return { dir, manifest: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) };
}

// The v2 addons the app in `root` loads, as `{ name, dir, manifest, chain }`,
// by name: those among its `dependencies` and `devDependencies`, and the v2
// addons these depend on or have as a peer, at any depth. `chain` is the
// names of the packages from a dependency of the app down to the addon, each
// a dependency or a peer of the one before it: the way to the addon's
// directory from the app's, also where the app cannot resolve the addon
// itself (pnpm links only the app's own dependencies into its node_modules).
function addonPackages(root, caller) {
  // Yarn's Plug'n'Play installs no node_modules directory: no addon would be
  // found, and none would be compiled.
  if (process.versions.pnp !== undefined) {
    fail(
      `${caller} finds the v2 addons of the app in node_modules directories, and Yarn's Plug'n'Play installs none: the macros and the templates of the addons would not be compiled. Set \`nodeLinker: node-modules\` in .yarnrc.yml and install again.`
    );
  }
  const addons = new Map();
  const visited = new Set();
  const visit = (dir, manifest, sections, chain) => {
    for (const section of sections) {
      for (const name of Object.keys(manifest[section] ?? {})) {
        const found = installedPackage(dir, name);
        if (found === null || visited.has(found.dir)) continue;
        visited.add(found.dir);
        // This package is a v2 addon by its manifest, and is not one of the
        // app's addons: its modules are the dist the preset resolves. (By
        // name: pnpm can hold it in more than one directory, one for each
        // set of peers it is installed with.)
        if (found.manifest.name === PKG.name) continue;
        if (found.manifest['ember-addon']?.version !== 2) continue;
        if (!addons.has(name)) addons.set(name, { name, ...found, chain: [...chain, name] });
        visit(found.dir, found.manifest, ['dependencies', 'peerDependencies'], [...chain, name]);
      }
    }
  };
  const app = appPackage(root, caller);
  visit(app.dir, app.manifest, ['dependencies', 'devDependencies'], []);
  return [...addons.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

/**
 * The names of the v2 addons the app in `root` (default: the working
 * directory) loads: those among its `dependencies` and `devDependencies`,
 * and the v2 addons these depend on or have as a peer, at any depth. A v2
 * addon is a package whose `package.json` says `"ember-addon": { "version": 2 }`.
 *
 * The preset keeps these packages out of the dev server's dependency
 * pre-bundling. An app passes the list to the Babel block that runs the
 * plugins of `buildMacros()`.
 *
 * @param {string} [root]
 * @returns {string[]}
 */
export function emberAddons(root = process.cwd()) {
  return addonPackages(root, 'emberAddons()').map(({ name }) => name);
}

// Whether a package has CommonJS modules only: nothing in its manifest names
// an ES module (`module`, `jsnext:main` and `jsnext` are the fields that
// Vite reads before `main`).
function isCommonJsPackage(manifest) {
  return (
    manifest.type !== 'module' &&
    esModuleMain(manifest) === undefined &&
    !/"import"|\.mjs"/.test(JSON.stringify(manifest.exports ?? null))
  );
}
const esModuleMain = (manifest) => manifest.module ?? manifest['jsnext:main'] ?? manifest.jsnext;

// An import, an export from, a dynamic import or an `importSync()` of a
// module, with the specifier.
const IMPORT = /(?:\bfrom|\bimport|\bimportSync)\s*\(?\s*['"]([^'"\n]+)['"]/g;
// A specifier that names a module, not a style sheet or another file.
const isModuleSpecifier = (specifier) => !/\.\w+$/.test(specifier) || /\.[cm]?js$/.test(specifier);

// The specifiers by which the ES modules under `dir` (the files of a
// package, without its own node_modules) import a module of one of
// `packages`.
function importsOf(dir, packages, found = new Set()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') importsOf(file, packages, found);
    } else if (/\.m?js$/.test(entry.name)) {
      for (const [, specifier] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
        if (!packages.includes(packageOf(specifier))) continue;
        if (packages.includes(specifier) || isModuleSpecifier(specifier)) found.add(specifier);
      }
    }
  }
  return found;
}

// The file that a path names as a module: the file itself, or with an
// extension, or the index file of a directory. null when there is none.
function moduleFile(path) {
  for (const file of [
    path,
    `${path}.js`,
    `${path}.mjs`,
    join(path, 'index.js'),
    join(path, 'index.mjs'),
  ]) {
    if (existsSync(file) && !lstatSync(file).isDirectory()) return file;
  }
  return null;
}

// What an entry of a package's `exports` names for an ES module import in a
// browser build: the first of its conditions that such an import meets.
function exportTarget(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.map(exportTarget).find((target) => target !== null) ?? null;
  }
  if (value === null || typeof value !== 'object') return null;
  for (const [condition, target] of Object.entries(value)) {
    if (!['browser', 'import', 'module', 'default'].includes(condition)) continue;
    const found = exportTarget(target);
    if (found !== null) return found;
  }
  return null;
}

// The file of the ES module package `pkg` that `specifier` names (the name of
// the package, with or without a path into it), or null.
function packageModule(pkg, specifier) {
  const subpath = `.${specifier.slice(pkg.name.length)}`;
  const { exports, main } = pkg.manifest;
  if (exports === undefined || exports === null) {
    return moduleFile(
      join(pkg.dir, subpath === '.' ? (esModuleMain(pkg.manifest) ?? main ?? 'index.js') : subpath)
    );
  }
  const paths =
    typeof exports === 'object' &&
    !Array.isArray(exports) &&
    Object.keys(exports).some((key) => key.startsWith('.'))
      ? exports
      : { '.': exports };
  let target = exportTarget(paths[subpath]);
  if (target === null) {
    // A pattern (`./*`): the one with the longest part before its `*`.
    let longest = -1;
    for (const [key, value] of Object.entries(paths)) {
      const star = key.indexOf('*');
      if (star < 0 || star <= longest) continue;
      const prefix = key.slice(0, star);
      const suffix = key.slice(star + 1);
      if (
        subpath.length < prefix.length + suffix.length ||
        !subpath.startsWith(prefix) ||
        !subpath.endsWith(suffix)
      ) {
        continue;
      }
      const pattern = exportTarget(value);
      if (pattern === null) continue;
      longest = star;
      target = pattern.replaceAll('*', subpath.slice(star, subpath.length - suffix.length));
    }
  }
  return target === null ? null : moduleFile(join(pkg.dir, target));
}

// The packages that the modules in `files` import, with the specifiers: the
// imports of those modules and of the modules of their package that they
// import by a relative path, at any depth. `seen` holds the files that were
// read.
function importsFrom(files, seen) {
  const found = new Set();
  const queue = [...files];
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file) || !/\.m?js$/.test(file)) continue;
    seen.add(file);
    for (const [, specifier] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      if (specifier.startsWith('.')) {
        const imported = moduleFile(resolve(dirname(file), specifier));
        if (imported !== null) queue.push(imported);
      } else if (BARE_SPECIFIER.test(specifier) && isModuleSpecifier(specifier)) {
        found.add(specifier);
      }
    }
  }
  return found;
}

// `optimizeDeps.include` entries for the CommonJS packages that the modules
// of the app's v2 addons load. The dev server serves the modules of an addon
// one by one, and those of an ES module package that such a module imports,
// and a browser cannot import a CommonJS module: the dev server pre-bundles
// a CommonJS package that a file of the app imports when it meets the
// import, and one that a module in node_modules imports only when it is
// named here. An entry names the packages on the way from the app to the
// CommonJS package, each a dependency or a peer of the one before it
// (`<addon> > <dependency>`, `<addon> > <ES module package> > <dependency>`),
// and ends with the specifier of the import.
function commonJsDependencies(addons) {
  const include = new Set();
  const seen = new Set();
  // The dependencies and the peers of the package `pkg` that `specifiers`
  // name: a CommonJS one is an entry; of an ES module one, the modules that
  // the specifiers name are read for their own imports.
  const collect = (chain, pkg, specifiers) => {
    const modules = new Map();
    for (const specifier of specifiers) {
      const name = packageOf(specifier);
      const dependency = dependencyOf(pkg, name);
      if (dependency === null) continue;
      if (isCommonJsPackage(dependency.manifest)) {
        include.add(`${chain} > ${specifier}`);
        continue;
      }
      const file = packageModule(dependency, specifier);
      if (file === null) continue;
      if (!modules.has(name)) modules.set(name, { dependency, files: [] });
      modules.get(name).files.push(file);
    }
    for (const [name, { dependency, files }] of modules) {
      collect(`${chain} > ${name}`, dependency, importsFrom(files, seen));
    }
  };
  for (const addon of addons) {
    const names = [
      ...Object.keys(addon.manifest.dependencies ?? {}),
      ...Object.keys(addon.manifest.peerDependencies ?? {}),
    ].filter((name) => dependencyOf(addon, name) !== null);
    if (names.length === 0) continue;
    collect(addon.chain.join(' > '), addon, importsOf(addon.dir, names));
  }
  return [...include].sort();
}

// The package `name` as the package `pkg` loads it, when it is a dependency
// or a peer of `pkg` whose modules the dev server may have to pre-bundle;
// null for any other package. A v2 addon and what the preset resolves itself
// (Ember's modules, @glimmer/component, @lifeart/gxt) are served as they
// are, and the macros of @embroider/macros are calls that the app's Babel
// block replaces.
function dependencyOf(pkg, name) {
  const { dependencies, peerDependencies } = pkg.manifest;
  if (dependencies?.[name] === undefined && peerDependencies?.[name] === undefined) return null;
  if (
    name === '@embroider/macros' ||
    name === '@glimmer/component' ||
    isGxtSpecifier(name) ||
    PUBLISHED_SPECIFIERS.has(name)
  ) {
    return null;
  }
  const found = installedPackage(pkg.dir, name);
  if (found === null || found.manifest.name === PKG.name) return null;
  if (found.manifest['ember-addon']?.version === 2) return null;
  return { name, ...found };
}

// URL → file, for the `public-assets` of the app's v2 addons: the files of an
// addon that the app serves, each at the URL the addon names.
function addonPublicAssets(addons) {
  const assets = new Map();
  for (const { dir, manifest } of addons) {
    for (const [file, url] of Object.entries(manifest['ember-addon']['public-assets'] ?? {})) {
      assets.set(url.startsWith('/') ? url : `/${url}`, join(dir, file));
    }
  }
  return assets;
}
const CONTENT_TYPES = {
  '.css': 'text/css',
  '.gif': 'image/gif',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// The `.hbs` files under a directory, by their paths from `base`.
function hbsFiles(dir, base, found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) hbsFiles(file, base, found);
    else if (entry.name.endsWith('.hbs')) found.push(relative(base, file).split(sep).join('/'));
  }
  return found;
}

// A bare specifier: a package name, with or without a path into the package.
const BARE_SPECIFIER = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(?:\/|$)/i;

// Whether the package `name` of the app in `appDir` is a v1 addon: an addon
// that only ember-cli can build. A package with `exports` is importable as it
// is (ember-resolver 13 is an ember-cli addon and a plain package at once).
function isV1Addon(appDir, name) {
  const manifest = installedPackage(appDir, name)?.manifest;
  return (
    manifest !== undefined &&
    Array.isArray(manifest.keywords) &&
    manifest.keywords.includes('ember-addon') &&
    manifest['ember-addon']?.version !== 2 &&
    manifest.exports === undefined
  );
}

// ---------------------------------------------------------------- EMBROIDER_APP
// What an app made for @embroider/vite (Ember's app blueprint) has besides
// its own modules. The preset builds each of these, so that such an app keeps
// its files when it moves to this package.

// The layout of an Ember app, for an app whose package.json has no `exports`.
const EMBER_APP_EXPORTS = { './tests/*': './tests/*', './*': './app/*' };

// The file, without its extension when the import has none, that an import of
// the app by its own package name means, or null for any other specifier.
// Such an import goes through the `exports` of the app's package.json, as in
// Node, where a package can import itself by name: Ember's app blueprint
// writes `"./tests/*": "./tests/*"` and `"./*": "./app/*"` there. Vite
// resolves such an import itself when it names a file, and not when it names
// a directory with an index file (`<app>/tests/helpers`) or when the app has
// no `exports`. With `lenient`, a path that the `exports` do not have is null
// as well.
function selfImport(app, source, lenient = false) {
  const { name } = app.manifest;
  if (typeof name !== 'string' || (source !== name && !source.startsWith(`${name}/`))) {
    return null;
  }
  const subpath = `.${source.slice(name.length)}`;
  const declared = app.manifest.exports ?? EMBER_APP_EXPORTS;
  const map = typeof declared === 'string' ? { '.': declared } : declared;
  const fileOf = (value) => (typeof value === 'string' ? value : (value?.import ?? value?.default));
  if (typeof fileOf(map[subpath]) === 'string') return join(app.dir, fileOf(map[subpath]));
  // A pattern (`./tests/*`): the one with the longest part before its `*`.
  let best = null;
  for (const [key, value] of Object.entries(map)) {
    const star = key.indexOf('*');
    const target = fileOf(value);
    if (star < 0 || typeof target !== 'string') continue;
    const prefix = key.slice(0, star);
    const suffix = key.slice(star + 1);
    if (
      subpath.length >= prefix.length + suffix.length &&
      subpath.startsWith(prefix) &&
      subpath.endsWith(suffix) &&
      (best === null || prefix.length > best.prefix.length)
    ) {
      best = { prefix, target, part: subpath.slice(prefix.length, subpath.length - suffix.length) };
    }
  }
  if (best === null) {
    if (lenient) return null;
    fail(
      '`' +
        source +
        '` is an import of the app by its own name, and the `exports` of its package.json have no entry for `' +
        subpath +
        '`.'
    );
  }
  return join(app.dir, best.target.replaceAll('*', best.part));
}

// The module map an app passes to `ember-resolver` and to
// `ember-load-initializers`. @embroider/vite makes it up; so does the preset.
const COMPAT_MODULES = '@embroider/virtual/compat-modules';
const COMPAT_MODULES_ID = '\0ember-gxt-native:compat-modules';
// The modules of the app in the map: every module under app/ but the app's
// entry, type declarations, assets, and the components, helpers and modifiers
// (a strict-mode template imports those; @embroider/vite leaves them out as
// well, under its `staticInvokables` default).
const COMPAT_MODULE_GLOBS = [
  '/app/**/*.{js,ts,mjs,mts,gjs,gts}',
  '!/app/app.{js,ts,mjs,mts}',
  '!/app/**/*.d.ts',
  '!/app/assets/**',
  '!/app/{components,helpers,modifiers}/**',
  '!/app/templates/components/**',
];
const NOT_IN_COMPAT_MODULES = /^(templates\/components|tests)\//;
const INVOKABLE = /^(components|helpers|modifiers)\/(.+)$/;
const EXTENSION = /\.[^./]+$/;

// A `precompileTemplate()` call with its template, a string literal.
const PRECOMPILE_TEMPLATE =
  /\bprecompileTemplate\(\s*("(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*'|`(?:[^`\\]|\\[^])*`)/g;
// What a loose-mode template may look up by name: the tag of a component
// (`<Foo::Bar>`), the first word of a `{{…}}` or of a `(…)` (a component, a
// helper or a modifier), and the string that the `component`, `helper` and
// `modifier` keywords take.
const NAMED_BY_TAG = /<([A-Z][\w:]*)/g;
const NAMED_BY_WORD = /(?:\{\{[#~]*|\()\s*([a-z][\w/-]*)/g;
const NAMED_BY_STRING = /\b(?:component|helper|modifier)\s+["']([\w/-]+)["']/g;

// The name that a component's tag looks up: `<Foo::BarBaz>` is `foo/bar-baz`.
function nameOfTag(tag) {
  return tag.replace(/[A-Z]|::/g, (part, index) => {
    if (part === '::') return '/';
    return index === 0 || !/[A-Za-z0-9]/.test(tag[index - 1])
      ? part.toLowerCase()
      : `-${part.toLowerCase()}`;
  });
}

// Adds the names that a loose-mode template may look up to `names`: every
// name that `text` writes where a template can name a component, a helper
// or a modifier. `text` is source code as a file writes it, with the
// template in a literal: an escaped quote is the quote, and an escaped line
// break is white space. The names are read off the text, so the set also
// holds words that are no lookup, such as `if` or a block parameter.
function addNamesOfTemplates(text, names) {
  const templates = text.replace(/\\([^])/g, (_escape, char) => (/[nrt]/.test(char) ? ' ' : char));
  for (const [, tag] of templates.matchAll(NAMED_BY_TAG)) names.add(nameOfTag(tag));
  for (const [, word] of templates.matchAll(NAMED_BY_WORD)) names.add(word);
  for (const [, string] of templates.matchAll(NAMED_BY_STRING)) names.add(string);
}

// The names that the loose-mode templates of the app's v2 addons may look
// up: those of their `precompileTemplate()` calls that are not strict-mode
// templates. (A strict-mode template imports what it names.)
function namesInLooseTemplates(addons) {
  const names = new Set();
  const read = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') read(file);
        continue;
      }
      if (!/\.m?js$/.test(entry.name)) continue;
      const source = readFileSync(file, 'utf8');
      for (const call of source.matchAll(PRECOMPILE_TEMPLATE)) {
        // The options of the call, up to the next call.
        const options = source
          .slice(call.index + call[0].length, call.index + call[0].length + 400)
          .split('precompileTemplate(')[0];
        if (/^\s*,\s*\{[^]*?\bstrictMode:\s*true/.test(options)) continue;
        addNamesOfTemplates(call[1].slice(1, -1), names);
      }
    }
  };
  for (const { dir } of addons) read(dir);
  return names;
}

// The names that the loose-mode templates of the app's own files may look
// up: those of the .js / .ts files under app/ and, with `tests`, under
// tests/ that have such a template (a file that imports the `hbs` tag, as a
// rendering test of a suite written for ember-cli does, or that calls
// `precompileTemplate()`). Such a file is read whole, comments and code
// included: where its templates start and end is not looked for.
function namesInAppTemplates(root, tests) {
  const names = new Set();
  const marks = [...HBS_MODULES.keys(), 'precompileTemplate('];
  const read = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') read(file);
        continue;
      }
      if (!HBS_FILE.test(entry.name)) continue;
      const source = readFileSync(file, 'utf8');
      if (marks.some((mark) => source.includes(mark))) addNamesOfTemplates(source, names);
    }
  };
  read(join(root, 'app'));
  if (tests) read(join(root, 'tests'));
  return names;
}

// The source of the module map: `<prefix>/<path under app/, no extension>` →
// module, for the modules COMPAT_MODULE_GLOBS names and for the `app-js`
// modules of the app's v2 addons (what an addon puts into the app, such as a
// service the addon looks up by name). A module of the app replaces the
// addon module of the same name.
//
// Of the components, helpers and modifiers that the addons put into the
// app, the map holds the ones that a loose-mode template of an addon or of
// the app may look up (`names`): such a template finds them by name when it
// renders, through the app's resolver. @embroider/vite resolves those names
// when it builds; the gxt compiler leaves them to the resolver. The app's own
// component, helper or modifier of such a name takes the place of the
// addon's, as it does in an ember-cli build.
function compatModulesSource(prefix, addons, root, names) {
  const imports = [];
  const entries = [];
  for (const { dir, manifest } of addons) {
    for (const [name, file] of Object.entries(manifest['ember-addon']['app-js'] ?? {})) {
      const module = name.replace(/^\.\//, '').replace(EXTENSION, '');
      if (NOT_IN_COMPAT_MODULES.test(module)) continue;
      let source = join(dir, file);
      const invokable = INVOKABLE.exec(module);
      if (invokable !== null) {
        if (!names.has(invokable[2])) continue;
        source =
          ['js', 'ts', 'gjs', 'gts']
            .map((extension) => join(root, 'app', `${module}.${extension}`))
            .find((own) => existsSync(own)) ?? source;
      }
      const local = `addon${imports.length}`;
      imports.push(`import * as ${local} from ${JSON.stringify(source.split(sep).join('/'))};`);
      entries.push(`  ${JSON.stringify(`${prefix}/${module}`)}: ${local},`);
    }
  }
  return [
    ...imports,
    `const files = import.meta.glob(${JSON.stringify(COMPAT_MODULE_GLOBS)}, { eager: true });`,
    'const modules = {',
    ...entries,
    '};',
    'for (const [file, module] of Object.entries(files)) {',
    `  modules[${JSON.stringify(`${prefix}/`)} + file.slice('/app/'.length).replace(${EXTENSION}, '')] = module;`,
    '}',
    'export default modules;',
    '',
  ].join('\n');
}

// The configuration of an ember-cli app for an environment: what the function
// that `config/environment.js` exports returns. null for an app without that
// file.
function environmentConfig(root, environment) {
  const file = join(root, 'config', 'environment.js');
  if (!existsSync(file)) return null;
  const require = createRequire(file);
  // Loaded again for every page, so that the dev server follows the file.
  delete require.cache[require.resolve(file)];
  const loaded = require(file);
  const build = typeof loaded === 'function' ? loaded : loaded?.default;
  if (typeof build !== 'function') {
    fail(
      `${file} does not export a function that takes the name of the environment and returns the configuration.`
    );
  }
  const config = build(environment);
  if (typeof config?.modulePrefix !== 'string') {
    fail(`the configuration that ${file} returns for \`${environment}\` has no \`modulePrefix\`.`);
  }
  return config;
}

// The `EmberENV` flags that the app's config/ directory sets: the `EmberENV`
// of its configuration, and the one optional feature this Ember version
// still reads from there, which @ember/optional-features (a v1 addon) takes
// from `config/optional-features.json`.
function emberEnv(root, config) {
  const env = { ...config.EmberENV };
  const file = join(root, 'config', 'optional-features.json');
  if (existsSync(file)) {
    const features = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof features['default-async-observers'] === 'boolean') {
      env._DEFAULT_ASYNC_OBSERVERS = features['default-async-observers'];
    }
  }
  return env;
}

// `{{content-for "head"}}` and the like: the places of an HTML page of an
// ember-cli app that the build fills.
const CONTENT_FOR = /\{\{content-for\s+(['"])([\w-]+)\1\s*\}\}/g;
// A `<link>` or `<script>` tag of such a page whose URL is one of the files
// @embroider/vite makes up (`/@embroider/virtual/vendor.js`, …).
const VIRTUAL_TAG =
  /<(?:link|script)\b[^>]*?\s(?:href|src)=(['"])\/@embroider\/virtual\/([\w.-]+)\1[^>]*>(?:\s*<\/script>)?/g;
// What `/@embroider/virtual/test-support.js` does in an app without v1
// addons: on the test page, the `isTesting()` macro of @embroider/macros
// answers true (in a development build, where the macro is a call).
const TEST_SUPPORT_SCRIPT =
  '<script>(window._embroider_macros_runtime_config ||= []).push((m) => m.setGlobalConfig("@embroider/macros", { ...m.getGlobalConfig()["@embroider/macros"], isTesting: true }));</script>';

// An HTML page of an app made for @embroider/vite, as that build serves it:
//   - `{{content-for "head"}}` is the `<meta>` tag with the app's
//     configuration, which `@embroider/config-meta-loader` reads (the `test`
//     environment for a page under tests/, as in ember-cli); nothing fills
//     the other `{{content-for}}` tags, which are for v1 addons;
//   - `/@embroider/virtual/app.css` is app/styles/app.css;
//   - `/@embroider/virtual/vendor.js` sets `EmberENV`, and
//     `/@embroider/virtual/test-support.js` the `isTesting()` macro;
//   - `/@embroider/virtual/vendor.css` and `…/test-support.css` hold the styles
//     of v1 addons: the tags go.
// A page without these is returned as it is.
function embroiderHtml(html, root, filename, production) {
  if (!html.includes('{{content-for') && !html.includes('/@embroider/virtual/')) return html;
  const page = relative(root, filename).split(sep).join('/');
  const environment = page.startsWith('tests/')
    ? 'test'
    : production
      ? 'production'
      : 'development';
  const config = environmentConfig(root, environment);
  const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  return html
    .replace(CONTENT_FOR, (_tag, _quote, name) =>
      name === 'head' && config !== null
        ? `<meta name="${config.modulePrefix}/config/environment" content="${encodeURIComponent(JSON.stringify(config))}" />`
        : ''
    )
    .replace(VIRTUAL_TAG, (tag, _quote, name) => {
      switch (name) {
        case 'app.css':
          return existsSync(join(root, 'app', 'styles', 'app.css'))
            ? tag.replace('/@embroider/virtual/app.css', '/app/styles/app.css')
            : '';
        case 'vendor.js':
          return config === null
            ? ''
            : `<script>window.EmberENV = Object.assign(window.EmberENV || {}, ${json(emberEnv(root, config))});</script>`;
        case 'test-support.js':
          return TEST_SUPPORT_SCRIPT;
        case 'vendor.css':
        case 'test-support.css':
          return '';
        default:
          return fail(
            page +
              ' loads `/@embroider/virtual/' +
              name +
              '`, a file that @embroider/vite makes up and this package does not. Remove the tag.'
          );
      }
    });
}

// ---------------------------------------------------------------- APP_DEPENDENCIES
// The packages that the app's own modules import, for the dev server's
// dependency pre-bundling (`optimizeDeps.include`). Vite looks for them
// before the server starts, in the files as they are written, and does not
// find all of them: it does not read .gjs / .gts files, nor a module that
// only such a file or the module map imports, and no file names the modules
// that compiled code imports (the runtime of decorator-transforms, the
// runtime of @embroider/macros). A package it meets later is pre-bundled
// then, and the page, which is loading, is reloaded; a request for a
// pre-bundled file that is on its way meanwhile is answered with 504.
// With every package named beforehand, the first page is final.
//
// The modules are read as Vite's own scan reads them: from the HTML pages,
// along the imports. A module that no page reaches is not read (a Node
// script under tests/, for one, whose packages are not for a browser).

// The extensions of an app's modules, in the order an import without an
// extension tries them.
const APP_MODULE_EXTENSIONS = ['.js', '.ts', '.gjs', '.gts', '.mjs', '.mts'];
const APP_MODULE = /\.(?:m?js|m?ts|gjs|gts)$/;
// An import or an export of types only: it loads no module.
const TYPE_ONLY_IMPORT = /\b(?:import|export)\s+type\s[^'";]*?\bfrom\s*['"][^'"\n]+['"]/g;
// An `import.meta.glob()` call, with its patterns: a string, or an array of
// strings.
const GLOB_CALL = /\bimport\.meta\.glob\(\s*(\[[^\]]*\]|'[^']*'|"[^"]*")/g;
const SCRIPT_TAG = /<script\b([^>]*)>([^]*?)<\/script>/gi;
const SCRIPT_SRC = /\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s'">]+))/i;
// What the files that Babel and the gxt compiler have compiled import and
// their source does not name: the runtime that lowered decorators call, and
// the one that the macros of @embroider/macros which a development build
// answers in the browser (`isTesting()`, …) become calls of.
const DECORATORS_RUNTIME = 'decorator-transforms/runtime';
const MACROS_RUNTIME = '@embroider/macros/src/addon/runtime';

// The file that a path names as a module of the app: the file itself, or
// with an extension (`./clicks.js` also names clicks.ts, as TypeScript
// writes it), or the index file of a directory. null when there is none.
function appModuleFile(path) {
  const candidates = [
    path,
    ...APP_MODULE_EXTENSIONS.map((extension) => `${path}${extension}`),
    ...(path.endsWith('.js') ? [`${path.slice(0, -'.js'.length)}.ts`] : []),
    ...APP_MODULE_EXTENSIONS.map((extension) => join(path, `index${extension}`)),
  ];
  for (const file of candidates) {
    if (existsSync(file) && !lstatSync(file).isDirectory()) return file;
  }
  return null;
}

// A pattern of `import.meta.glob()`, as a regular expression over a path
// with `/` separators: `**/` is any number of directories, `*` any part of a
// name, `{a,b}` one of the alternatives.
function globPattern(glob) {
  const literal = (text) => text.replace(/[.+^$()|[\]\\*?{}]/g, '\\$&');
  const source = glob.replace(/\*\*\/|\*\*|\*|\?|\{[^}]*\}|[.+^$()|[\]\\]/g, (part) => {
    if (part === '**/') return '(?:.*/)?';
    if (part === '**') return '.*';
    if (part === '*') return '[^/]*';
    if (part === '?') return '[^/]';
    if (part.startsWith('{')) return `(?:${part.slice(1, -1).split(',').map(literal).join('|')})`;
    return `\\${part}`;
  });
  return new RegExp(`^${source}$`);
}

// The module files under a directory, node_modules left out, with `/`
// separators.
function moduleFilesUnder(dir, found = []) {
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') moduleFilesUnder(file, found);
    } else if (APP_MODULE.test(entry.name)) {
      found.push(file.split(sep).join('/'));
    }
  }
  return found;
}

// The files that the patterns of an `import.meta.glob()` call in `from` name
// (a pattern that starts with `/` is from the root of the app, one that
// starts with `!` takes files away).
function globbedFiles(root, from, patterns) {
  const absolute = (pattern) =>
    (pattern.startsWith('/') ? join(root, pattern) : resolve(dirname(from), pattern))
      .split(sep)
      .join('/');
  const negative = patterns
    .filter((pattern) => pattern.startsWith('!'))
    .map((pattern) => globPattern(absolute(pattern.slice(1))));
  const files = new Set();
  for (const pattern of patterns.filter((pattern) => !pattern.startsWith('!'))) {
    const path = absolute(pattern);
    // The directory that the pattern names before its first wildcard.
    const wildcard = path.search(/[*?{]/);
    const base = (wildcard < 0 ? path : path.slice(0, wildcard)).replace(/[^/]*$/, '');
    const matches = globPattern(path);
    for (const file of moduleFilesUnder(base)) {
      if (matches.test(file) && !negative.some((taken) => taken.test(file))) files.add(file);
    }
  }
  return [...files];
}

// The specifiers by which the modules of the app in `root` import a module
// of a package: those of the modules that its pages (index.html, and
// tests/index.html) load, at any depth. A module is followed through a
// relative import, an import of the app by its own name, the patterns of
// `import.meta.glob()` and the module map.
function importsOfApp(root, app) {
  const found = new Set();
  const seen = new Set();
  const queue = [];
  const visit = (file) => {
    if (file === null || seen.has(file)) return;
    seen.add(file);
    queue.push(file);
  };
  const read = (code, from) => {
    const source = code.replace(TYPE_ONLY_IMPORT, '');
    for (const [, specifier] of source.matchAll(IMPORT)) {
      if (specifier === COMPAT_MODULES) {
        for (const file of globbedFiles(root, from, COMPAT_MODULE_GLOBS)) visit(file);
        continue;
      }
      const own = selfImport(app, specifier, true);
      const path =
        own ??
        (specifier.startsWith('.')
          ? resolve(dirname(from), specifier)
          : specifier.startsWith('/')
            ? join(root, specifier)
            : null);
      if (path !== null) visit(appModuleFile(path));
      else if (BARE_SPECIFIER.test(specifier) && isModuleSpecifier(specifier)) found.add(specifier);
    }
    for (const [, list] of source.matchAll(GLOB_CALL)) {
      const patterns = [...list.matchAll(/['"]([^'"]+)['"]/g)].map(([, pattern]) => pattern);
      for (const file of globbedFiles(root, from, patterns)) visit(file);
    }
  };
  for (const page of [join(root, 'index.html'), join(root, 'tests', 'index.html')]) {
    if (!existsSync(page)) continue;
    for (const [, attributes, body] of readFileSync(page, 'utf8').matchAll(SCRIPT_TAG)) {
      const src = SCRIPT_SRC.exec(attributes);
      if (src === null) {
        read(body, page);
        continue;
      }
      const url = src[1] ?? src[2] ?? src[3];
      if (/^(?:[a-z][\w+.-]*:)?\/\//i.test(url)) continue;
      visit(appModuleFile(url.startsWith('/') ? join(root, url) : resolve(dirname(page), url)));
    }
  }
  while (queue.length > 0) {
    const file = queue.pop();
    if (
      APP_MODULE.test(file) &&
      !/[\\/]node_modules[\\/]/.test(file) &&
      // Not a link that leads nowhere, nor a directory with such a name.
      statSync(file, { throwIfNoEntry: false })?.isFile()
    ) {
      read(readFileSync(file, 'utf8'), file);
    }
  }
  return found;
}

// `optimizeDeps.include` entries for the packages that the modules of the
// app import: each specifier of importsOfApp that names a module of an
// installed package which the dev server pre-bundles, and the two runtimes
// that compiled files import. Not among them: a v2 addon and what the
// preset resolves itself, which are served as they are; a v1 addon, whose
// import fails the build; what the app's config keeps out of the
// pre-bundling (`excluded`); a package without a module for the specifier
// (one that holds types only).
function appDependencies(root, app, excluded) {
  const include = new Set();
  const add = (specifier) => {
    const name = packageOf(specifier);
    if (
      name === '@glimmer/component' ||
      isGxtSpecifier(specifier) ||
      PUBLISHED_SPECIFIERS.has(specifier) ||
      PUBLISHED_EMBER_PACKAGES.has(name) ||
      HBS_MODULES.has(specifier) ||
      excluded.some((entry) => specifier === entry || specifier.startsWith(`${entry}/`))
    ) {
      return;
    }
    const pkg = installedPackage(app.dir, name);
    if (pkg === null || pkg.manifest.name === PKG.name) return;
    if (pkg.manifest['ember-addon']?.version === 2 || isV1Addon(app.dir, name)) return;
    if (packageModule({ name, ...pkg }, specifier) !== null) include.add(specifier);
  };
  let macros = false;
  for (const specifier of importsOfApp(root, app)) {
    // An import of the macros goes when Babel has replaced their calls.
    if (packageOf(specifier) === '@embroider/macros') macros = true;
    else add(specifier);
  }
  add(DECORATORS_RUNTIME);
  if (macros) add(MACROS_RUNTIME);
  return [...include].sort();
}

// The dev server gives a module of a dependency it does not pre-bundle a
// version query (`…/dist/index.js?v=1a2b3c4d`). The gxt compiler picks the
// files it compiles by their extension, so it gets the id without that query.
const DEP_VERSION_QUERY = /\?v=[\w.-]+$/;

// The comment at the end of a module of a package that names the module's
// own source map. The dev server takes it off; a build hands the module to
// the gxt compiler with it, and the compiler's Babel follows it: the
// mappings of the map the compiler returns then point into the several
// sources of that map, while its `sources` lists the module alone. Rolldown
// fails the build on such a map ("Reference to non-existing source").
// Without the comment, the compiler's map is from the module to its output,
// as its `sources` says.
const SOURCE_MAP_COMMENT = /\n\/\/# sourceMappingURL=[^\n]*\s*$/;

// The `build.target` values that name no syntax to lower a bundle of this
// package to: ES2022, which is what the modules of the package and of
// @lifeart/gxt are written in (class fields, private names, static blocks),
// or a later edition.
const KEEPS_SYNTAX = /^es(?:next|20(?:2[2-9]|[3-9]\d))$/i;
const keepsSyntax = (target) =>
  target === undefined ||
  target === false ||
  [target].flat().every((name) => KEEPS_SYNTAX.test(name));

// The files of an ember-cli app's config/ directory that its HTML pages and
// its module map are made from (environmentConfig, emberEnv). No module of
// the app imports them.
const CONFIG_FILES = ['config/environment.js', 'config/optional-features.json'];

/**
 * @param {{ mode?: 'development' | 'production' }} [options]
 * @returns {import('vite').Plugin[]}
 */
export function emberGxtNative(options = {}) {
  let distMode = null;
  let published = null;
  let compiler = null;
  let serving = false;
  // The `build.target` of the app's config or of the command line.
  let target;
  // The app: the directory Vite builds, its package, its v2 addons and the
  // files of those that it serves.
  let root = null;
  let app = null;
  let addons = [];
  let publicAssets = new Map();
  // What the loose-mode templates of the addons may look up by name, and
  // what those of the app's own files may (the names the module map was last
  // made with).
  let looseNames = null;
  let appNames = null;
  // With the test page (a development build, the dev server), the templates
  // of the app's tests count.
  const namesOfApp = () => namesInAppTemplates(root, distMode === 'dev');
  const v1Addons = new Map();

  return [
    {
      name: 'ember-gxt-native:resolve',
      enforce: 'pre',
      config(userConfig, env) {
        const development =
          options.mode !== undefined
            ? options.mode === 'development'
            : env.mode === 'development' || (env.command === 'serve' && env.mode !== 'production');
        distMode = development ? 'dev' : 'prod';
        // A build or a server with Ember's development dist runs with
        // NODE_ENV=development. Vite builds with NODE_ENV=production
        // whatever the mode is (`vite build --mode development`), and the
        // macros of @embroider/macros go by NODE_ENV: `isDevelopingApp()`
        // would answer false next to Ember's development code, and
        // @ember/test-waiters would have no waiters for a test page.
        // Vite reads the variable after this hook, for what it derives from
        // it (`import.meta.env.DEV`, the `process.env.NODE_ENV` of
        // dependencies).
        if (development) process.env.NODE_ENV = 'development';
        published = publishedMap(distMode);
        verifyGxt();
        root = resolve(userConfig.root ?? process.cwd());
        app = appPackage(root, 'The preset');
        addons = addonPackages(root, 'The preset');
        publicAssets = addonPublicAssets(addons);
        target = userConfig.build?.target;
        // A development build has the test page as a second page, as
        // @embroider/vite builds it: the `test` script of an app made by
        // Ember's app blueprint runs the tests on that build.
        const testPage = join(root, 'tests', 'index.html');
        const pages =
          env.command === 'build' &&
          development &&
          !env.isSsrBuild &&
          userConfig.build?.rollupOptions?.input === undefined &&
          userConfig.build?.rolldownOptions?.input === undefined &&
          existsSync(join(root, 'index.html')) &&
          existsSync(testPage)
            ? { main: join(root, 'index.html'), tests: testPage }
            : null;

        const gxtMode = development ? 'development' : 'production';
        compiler = gxtCompiler(gxtMode, {
          // The modules a template that uses `{{mount}}`, or one that calls
          // `mut`, `readonly` or `unbound`, imports the keyword
          // from: an entry of the dist, resolved below like any other.
          ...CONTRACT.compilerOptions,
          flags: { ...CONTRACT.nativeFlags },
          // The compiler can end a development compile of a `.gjs` / `.gts`
          // file with code that accepts the file's hot updates: for a file
          // that exports a class with a template, that code hands the old
          // and the new class to `window.hotReload`. The gxt runtime defines
          // that function in its own development build only, not in the
          // library this package runs on, and it swaps components that gxt
          // itself created, not the ones Ember's component managers create.
          // With that code in, an edit of such a file would throw in the page
          // and leave the page as it was. Without it no module accepts a hot
          // update, and the dev server reloads the page.
          disableHMR: true,
        });
        // The gxt plugin merges its flags (and returns the `define` the gxt
        // runtime needs) in this hook; check every native flag made it.
        const gxtConfig = compiler.config(userConfig, { ...env, mode: gxtMode }) ?? {};
        const define = gxtConfig.define ?? {};
        const drift = Object.entries(CONTRACT.nativeFlags).filter(([k, v]) => define[k] !== v);
        if (drift.length > 0) {
          fail(
            `the gxt compiler did not take the native flags: ${drift.map(([k]) => k).join(', ')}`
          );
        }
        // `define` is the gxt compiler's own flags object: the flag of Ember
        // goes into a copy.
        const classicFeatures = appSetsClassicFeaturesFlag(userConfig, root, env.mode)
          ? {}
          : { [CLASSIC_FEATURES_FLAG]: 'false' };
        // Babel compiles the app's .js / .ts files, and lowers their
        // decorators as decorator-transforms does. Vite's own transform of
        // TypeScript runs before Babel and lowers decorators its own way
        // (with Oxc, a `@tracked` field of a .ts file is a plain field), so
        // it is off, unless the app's config has options for it.
        const transformOff = !userConfig[OWN_TRANSFORM];
        // Vite 7 minifies with esbuild, and not at all while esbuild is off:
        // terser minifies there, unless the app's config names a minifier.
        // (Vite 8 minifies with Oxc, whatever transforms.)
        const minify = userConfig.build?.minify;
        const terser = !ROLLDOWN && transformOff && (minify === undefined || minify === true);
        const bundlerOptions = {
          ...(pages === null ? {} : { input: pages }),
          // Rolldown compiles a module by the extension of its file: a .ts
          // file as TypeScript, by the app's tsconfig.json, also after Babel
          // has compiled it (a class field becomes an assignment in the
          // constructor when the tsconfig asks for that; the dev server
          // serves the field). What Babel made of a .ts file is JavaScript.
          ...(ROLLDOWN && transformOff ? { moduleTypes: { '.ts': 'js' } } : {}),
        };
        return {
          define: { ...define, ...classicFeatures },
          resolve: { extensions: gxtConfig.resolve?.extensions },
          ...(transformOff ? { [OWN_TRANSFORM]: false } : {}),
          build: {
            ...(terser ? { minify: 'terser' } : {}),
            [BUNDLER_OPTIONS]: bundlerOptions,
          },
          optimizeDeps: {
            // Served as shipped: the dev pre-bundler must not copy Ember's
            // modules or gxt into an optimized chunk (a pre-bundled dependency
            // keeps these imports external instead), so every importer gets
            // the same file — as in the production build.
            exclude: [
              '@lifeart/gxt',
              '@glimmer/component',
              ...[...published.keys()].filter((key) => !key.endsWith('.js')),
              // The pre-bundler runs none of the build's plugins: a v2 addon
              // in an optimized chunk would keep its template strings and
              // its macro calls. Served as shipped, each of its modules goes
              // through the plugins, as in a production build.
              ...addons.map(({ name }) => name),
              // Imported for the `hbs` template tag only, by files in which
              // the preset replaces the tag and removes the import: the
              // dependency scan, which reads the files as they are written,
              // leaves these packages alone (ember-cli-htmlbars is a v1
              // addon whose main file is code of an ember-cli build).
              ...HBS_MODULES.keys(),
            ],
            include: [
              ...commonJsDependencies(addons),
              // A dev server only: a build and `vite preview` pre-bundle
              // nothing.
              ...(env.command === 'serve' && !env.isPreview
                ? appDependencies(root, app, userConfig.optimizeDeps?.exclude ?? [])
                : []),
            ],
          },
        };
      },
      configResolved(config) {
        serving = config.command === 'serve';
        // Vite 7 skips minification without a word when the minifier is
        // esbuild and esbuild is off.
        if (
          !ROLLDOWN &&
          !serving &&
          distMode === 'prod' &&
          config.esbuild === false &&
          config.build.minify === 'esbuild'
        ) {
          fail(
            "`build.minify` is 'esbuild', and esbuild is off (Babel compiles the app's files), so this production build would not be minified. Remove the option (terser then minifies; install `terser`), or set it to false to build without minification."
          );
        }
        // Vite 7 lowers a bundle to `build.target` with esbuild too, and
        // leaves it as it is while esbuild is off: a build for ES2020 would
        // hold the ES2022 syntax of its modules. (Vite 8 lowers the bundle
        // with Rolldown, whatever transforms.)
        if (!ROLLDOWN && !serving && config.esbuild === false && !keepsSyntax(target)) {
          fail(
            '`build.target` is ' +
              JSON.stringify(target) +
              ", and on Vite 7 nothing lowers the bundle to it: esbuild, which would, is off (Babel compiles the app's files). The bundle keeps the syntax of this package and of @lifeart/gxt, which is ES2022 (class fields, private names, static blocks). Set `build.target` to 'es2022' or a later edition, or to 'esnext', or build with Vite 8, which lowers the bundle to the target."
          );
        }
        for (const plugin of config.plugins) {
          const owner = CONFLICTING_PLUGINS.get(plugin.name);
          if (owner) {
            fail(
              `${owner} is in this build. ${PKG.name} compiles templates with the gxt compiler and resolves Ember itself; remove @embroider/vite's ember() / templateTag() / hbs() / resolver().`
            );
          }
        }
      },
      async resolveId(source, importer, resolveOptions) {
        // The macros of @embroider/macros are calls that its Babel plugins
        // replace at build time, and those plugins remove the import. An
        // import that is still there means they did not run over the
        // importer, whose macro calls would throw in the browser. (The dev
        // server's dependency scan reads source files before any plugin has
        // transformed them.)
        if (source === '@embroider/macros' && importer && !resolveOptions?.scan) {
          fail(
            '`@embroider/macros` is imported by ' +
              importer.split('?')[0] +
              ', a module that the Babel plugins of `buildMacros()` did not compile: its macro calls would throw in the browser. Compile that module with a Babel block that runs those plugins: in the vite.config.mjs of the starter app, the first block compiles the files of the app, and the second the v2 addons that `emberAddons()` names.'
          );
        }
        // An import of the `hbs` template tag that is still there: the
        // importer is a file the plugin below does not compile.
        if (HBS_MODULES.has(source) && importer && !resolveOptions?.scan) {
          fail(
            '`' +
              source +
              '` is imported by ' +
              importer.split('?')[0] +
              ', where the preset does not compile a template tagged with `hbs`: it compiles one in a .js or .ts file of the app. A .gjs / .gts file has its templates in `<template>` tags.'
          );
        }
        if (isGxtSpecifier(source)) {
          // Resolved as THIS package imports it (whoever the importer is —
          // compiled app templates too): one gxt copy under any package
          // manager layout, with vite's own handling of gxt's `sideEffects`
          // and the dev server's version query.
          const resolved = await this.resolve(source, PKG_IMPORTER, { skipSelf: true });
          const file = resolved && realpathSync(resolved.id.split('?')[0]);
          if (file !== gxtFile(source)) {
            fail(
              `\`${source}\` resolves to ${file}, not to this package's @lifeart/gxt (${gxtFile(source)})`
            );
          }
          return resolved;
        }
        if (TEST_HELPERS_MODULES.has(source) && isTestHelpersModule(importer)) {
          return TEST_HELPERS_ID + source;
        }
        if (INSPECTOR_MODULES.has(source) && isInspectorSupportModule(importer)) {
          return INSPECTOR_ID + source;
        }
        if (source === COMPAT_MODULES) return COMPAT_MODULES_ID;
        const own = selfImport(app, source);
        if (own !== null) {
          const resolved = await this.resolve(own, importer, { ...resolveOptions, skipSelf: true });
          if (resolved === null) {
            fail(
              `\`${source}\` is an import of the app by its own name, and there is no module at ${own} (imported by ${importer?.split('?')[0]}).`
            );
          }
          return resolved;
        }
        if (source === '@glimmer/wire-format' && isGlimmerSyntaxModule(importer)) return null;
        const file =
          source === '@glimmer/component'
            ? glimmerComponentFile(distMode)
            : (published.get(source) ?? null);
        if (file === null) {
          const why = refusal(source);
          if (why) fail(why);
          // An import of a package from one of the app's own files (a module
          // of a dependency resolves its own dependencies).
          if (
            importer &&
            !resolveOptions?.scan &&
            !importer.includes('/node_modules/') &&
            BARE_SPECIFIER.test(source)
          ) {
            const name = packageOf(source);
            if (!v1Addons.has(name)) v1Addons.set(name, isV1Addon(app.dir, name));
            if (v1Addons.get(name)) {
              fail(
                '`' +
                  name +
                  '` is a v1 addon (its package.json does not say `"ember-addon": { "version": 2 }`), which only ember-cli can build, and ' +
                  importer.split('?')[0] +
                  ' imports `' +
                  source +
                  '`. Use a release of the addon that is a v2 addon, or do without it.'
              );
            }
          }
          return null;
        }
        if (!serving) return file;
        // Dev server: the file's RELATIVE importers (the dist's own chunks) get
        // vite's `?v=` dependency-version query; resolve through vite so a bare
        // import of the same file gets the same id — otherwise the browser
        // instantiates the module twice (two Router classes, …).
        return (await this.resolve(file, importer, { skipSelf: true })) ?? file;
      },
      load(id) {
        if (id === COMPAT_MODULES_ID) {
          // The names of the map start with the `modulePrefix` of the app's
          // configuration, which is what `ember-resolver` looks names up by.
          const prefix =
            environmentConfig(root, distMode === 'prod' ? 'production' : 'development')
              ?.modulePrefix ?? app.manifest.name;
          looseNames ??= namesInLooseTemplates(addons);
          appNames = namesOfApp();
          return compatModulesSource(prefix, addons, root, new Set([...looseNames, ...appNames]));
        }
        if (id.startsWith(INSPECTOR_ID))
          return INSPECTOR_MODULES.get(id.slice(INSPECTOR_ID.length));
        if (!id.startsWith(TEST_HELPERS_ID)) return null;
        return TEST_HELPERS_MODULES.get(id.slice(TEST_HELPERS_ID.length));
      },
    },
    {
      // A rendering test written for ember-cli renders a loose-mode template
      // with the test as `this`: render(hbs`{{this.value}}`). The tag becomes
      // a `precompileTemplate()` call here, before the gxt compiler (the
      // next plugin) compiles such calls.
      name: 'ember-gxt-native:hbs',
      enforce: 'pre',
      transform(code, id) {
        const file = id.split('?')[0];
        if (!HBS_FILE.test(file) || file.includes('/node_modules/')) return null;
        if (![...HBS_MODULES.keys()].some((module) => code.includes(module))) return null;
        const result = gxtBabel().transformSync(code, {
          filename: file,
          configFile: false,
          babelrc: false,
          browserslistConfigFile: false,
          parserOpts: {
            plugins: ['decorators-legacy', ...(file.endsWith('.ts') ? ['typescript'] : [])],
          },
          plugins: [hbsToPrecompileTemplate],
          sourceMaps: true,
        });
        // The module is named in the file and not imported by it.
        if (result.metadata.hbs !== true) return null;
        return { code: result.code, map: result.map };
      },
    },
    {
      // A loose-mode template finds `<Input>`, `<Textarea>` and `<LinkTo>`
      // without importing them. The package registers none by name: a
      // `precompileTemplate()` call whose template has one of the tags (one
      // the plugin above made of an `hbs` tag, one a file of the app or of
      // an addon wrote) gets the component in its scope, and its module the
      // import, before the gxt compiler (the next plugin) compiles the call.
      // A loose-mode template that invokes a curly form (`{{input …}}`,
      // `{{textarea …}}`) fails the build.
      name: 'ember-gxt-native:loose-built-ins',
      enforce: 'pre',
      transform(code, id) {
        if (isTestHelpersModule(id)) return null;
        const file = id.replace(DEP_VERSION_QUERY, '').split('?')[0];
        if (!LOOSE_TEMPLATE_FILE.test(file) || !mayNameBuiltIns(code)) return null;
        return transformLooseBuiltIns(gxtBabel(), code, file, gxtSyntax);
      },
    },
    {
      name: 'ember-gxt-native:compile',
      enforce: 'pre',
      transform(code, id) {
        // A module of @ember/test-helpers keeps its template strings: it
        // gets the `precompileTemplate` above, which compiles them in the
        // browser.
        const file = isTestHelpersModule(id) ? id : id.replace(DEP_VERSION_QUERY, '');
        return compiler.transform.call(this, code.replace(SOURCE_MAP_COMMENT, '\n'), file);
      },
    },
    {
      name: 'ember-gxt-native:app',
      buildStart() {
        // A template in a `.hbs` file is one the app would render nothing
        // for: neither the gxt compiler nor any module reads the file.
        const appDir = join(root, 'app');
        const templates = existsSync(appDir) ? hbsFiles(appDir, root) : [];
        if (templates.length > 0) {
          fail(
            'the app has ' +
              templates.length +
              ' `.hbs` template file(s), which this package does not build: ' +
              templates.slice(0, 5).join(', ') +
              (templates.length > 5 ? ', …' : '') +
              '. Move each template into a `.gjs` / `.gts` file: a route template is the default export of app/templates/<route>.gjs, and the template of a component goes into the file of the component.'
          );
        }
      },
      transformIndexHtml: {
        order: 'pre',
        handler(html, { filename }) {
          return embroiderHtml(html, root, filename, distMode === 'prod');
        },
      },
      // The dev server does nothing for a changed file that is no module of
      // the page. The pages and the module map hold what the config/ files
      // said when they were made: the map is made again, and the page reloads.
      // The map also holds what the templates of the app's .js / .ts files
      // name: it is made again when such a file names something else (the
      // page reloads for the file itself).
      hotUpdate({ file }) {
        if (this.environment.name !== 'client') return;
        const path = relative(root, file).split(sep).join('/');
        const map = this.environment.moduleGraph.getModuleById(COMPAT_MODULES_ID);
        if (CONFIG_FILES.includes(path)) {
          if (map) this.environment.moduleGraph.invalidateModule(map);
          this.environment.hot.send({ type: 'full-reload' });
          return [];
        }
        if (map && appNames !== null && /^(app|tests)\//.test(path) && HBS_FILE.test(path)) {
          const names = namesOfApp();
          if (names.size !== appNames.size || [...names].some((name) => !appNames.has(name))) {
            this.environment.moduleGraph.invalidateModule(map);
          }
        }
      },
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const file = publicAssets.get(new URL(request.url, 'http://localhost').pathname);
          if (file === undefined) return next();
          response.setHeader(
            'Content-Type',
            CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream'
          );
          createReadStream(file).on('error', next).pipe(response);
        });
      },
      generateBundle() {
        if ((this.environment?.name ?? 'client') !== 'client') return;
        for (const [url, file] of publicAssets) {
          this.emitFile({ type: 'asset', fileName: url.slice(1), source: readFileSync(file) });
        }
      },
    },
  ];
}

export default emberGxtNative;
