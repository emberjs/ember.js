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
//      development build / the dev server and `dist/prod` otherwise;
//      `@glimmer/component` always resolves to the copy shipped with the
//      package, and `@lifeart/gxt*` to the gxt this package depends on, so the
//      bundle holds ONE copy of each whatever node_modules contains;
//   2. compiles `.gjs` / `.gts` and build-time `precompileTemplate(…)` with the
//      gxt compiler under the NATIVE_FLAGS the dist was built with (read from
//      the package's `dist/gxt-native-contract.json` — app and dist cannot
//      drift); under those flags the decorators it lowers import
//      decorator-transforms' runtime, as an Embroider app's babel config makes
//      them, so the app needs no `dt7948` global;
//   3. fails loudly instead of building something subtly wrong: a gxt that
//      lacks an export the dist imports (e.g. the published 0.0.81, which
//      predates the native hooks), a second gxt copy, @embroider/vite's
//      template / resolver plugins in the same build, an import of a Glimmer VM
//      package or of a module this package does not ship, a production build
//      that Vite would leave unminified because esbuild is turned off;
//   4. gives `@ember/test-helpers` the two modules it needs in another form
//      (TEST_HELPERS_MODULES below), and exports `appEmberSatisfiesMacro`, the
//      Babel plugin an app lists before the plugins of @embroider/macros;
//   5. keeps the app's v2 addons (`emberAddons()`, also exported) out of the
//      dev server's dependency pre-bundling, which runs no plugin: their
//      modules are served one by one, so the gxt compiler compiles their
//      `precompileTemplate(…)` calls and the app's Babel block evaluates
//      their macros, as in a production build. An import of
//      `@embroider/macros` that is left in a module fails the build.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'vite';
import { compiler as gxtCompiler } from '@lifeart/gxt/compiler';

const PKG_ROOT = fileURLToPath(new URL('..', import.meta.url));
const PKG = JSON.parse(readFileSync(join(PKG_ROOT, 'package.json'), 'utf8'));
const CONTRACT = JSON.parse(
  readFileSync(join(PKG_ROOT, 'dist', 'gxt-native-contract.json'), 'utf8')
);
const LABEL = `${PKG.name}@${PKG.version}`;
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

// @lifeart/gxt's runtime compiler parses templates with the npm package
// `@glimmer/syntax`, which reads an opcode table from its own dependency
// `@glimmer/wire-format`: for that importer the specifier resolves as
// installed, not as the Glimmer VM package the preset refuses.
const isGlimmerSyntaxModule = (id) =>
  typeof id === 'string' && id.split('?')[0].includes('/node_modules/@glimmer/syntax/');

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
  const names = new Set();
  const visited = new Set();
  const visit = (dir, manifest, sections) => {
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
        names.add(name);
        visit(found.dir, found.manifest, ['dependencies', 'peerDependencies']);
      }
    }
  };
  // The app's package: the nearest `package.json` at or above `root`.
  let app = realpathSync(resolve(root));
  while (!existsSync(join(app, 'package.json'))) {
    if (app === dirname(app)) {
      fail(`emberAddons() found no package.json at or above ${resolve(root)}`);
    }
    app = dirname(app);
  }
  visit(app, JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')), [
    'dependencies',
    'devDependencies',
  ]);
  return [...names].sort();
}

// The dev server gives a module of a dependency it does not pre-bundle a
// version query (`…/dist/index.js?v=1a2b3c4d`). The gxt compiler picks the
// files it compiles by their extension, so it gets the id without that query.
const DEP_VERSION_QUERY = /\?v=[\w.-]+$/;

/**
 * @param {{ mode?: 'development' | 'production', disableHMR?: boolean }} [options]
 * @returns {import('vite').Plugin[]}
 */
export function emberGxtNative(options = {}) {
  let distMode = null;
  let published = null;
  let compiler = null;
  let serving = false;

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
        published = publishedMap(distMode);
        verifyGxt();

        const gxtMode = development ? 'development' : 'production';
        compiler = gxtCompiler(gxtMode, {
          // The module a template that uses `{{mount}}` imports the keyword
          // from: an entry of the dist, resolved below like any other.
          ...CONTRACT.compilerOptions,
          flags: { ...CONTRACT.nativeFlags },
          disableHMR: options.disableHMR ?? !development,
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
        return {
          define,
          resolve: { extensions: gxtConfig.resolve?.extensions },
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
              ...emberAddons(userConfig.root),
            ],
          },
        };
      },
      configResolved(config) {
        serving = config.command === 'serve';
        // An app whose .ts files go through babel sets `esbuild: false`, as an
        // Embroider app does. esbuild is also Vite's default minifier, and
        // Vite then skips minification without a word.
        if (
          !serving &&
          distMode === 'prod' &&
          config.esbuild === false &&
          config.build.minify === 'esbuild'
        ) {
          fail(
            "`esbuild: false` turns off Vite's default minifier, so this production build would not be minified. Set `build.minify` to 'terser' (and install `terser`), or to false to build without minification."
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
              ', a module that the Babel plugins of `buildMacros()` did not compile: its macro calls would throw in the browser. Add the package of that module to the `include` of the Babel block that runs those plugins (in the vite.config.mjs of the starter app, that is every v2 addon `emberAddons()` names).'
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
        if (source === '@glimmer/wire-format' && isGlimmerSyntaxModule(importer)) return null;
        const file =
          source === '@glimmer/component'
            ? glimmerComponentFile(distMode)
            : (published.get(source) ?? null);
        if (file === null) {
          const why = refusal(source);
          if (why) fail(why);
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
        if (!id.startsWith(TEST_HELPERS_ID)) return null;
        return TEST_HELPERS_MODULES.get(id.slice(TEST_HELPERS_ID.length));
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
        return compiler.transform.call(this, code, file);
      },
    },
  ];
}

export default emberGxtNative;
