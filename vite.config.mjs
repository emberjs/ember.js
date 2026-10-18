import { defineConfig } from 'vite';
import { babel } from '@rollup/plugin-babel';
import { resolve, dirname, relative } from 'node:path';
import { realpathSync, statSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { globSync } from 'glob';
import { createRequire } from 'node:module';
import { compiler, mayCallPrecompileTemplate } from '@lifeart/gxt/compiler';

import {
  version,
  resolvePackages,
  exposedDependencies,
  hiddenDependencies,
  gxtBuildFlags,
  gxtCollectionsOnCompatTags,
} from './rollup.config.mjs';
import {
  GXT_SHIM_DIR,
  GXT_SHIM_ALIASES,
  GXT_SUBPATH_REDIRECTS,
  GXT_NATIVE_ALIASES,
  GXT_NATIVE_DIR,
  NATIVE_COMPILER_OPTIONS,
  NATIVE_DEBUG_FLAGS,
  COMPAT_TEMPLATE_FLAGS,
  COMPAT_DEBUG_TEMPLATE_FLAGS,
  COMPAT_APP_FLAGS,
  COMPAT_APP_DEBUG_FLAGS,
  COMPAT_TEMPLATE_WRAPPERS,
  isGxtCompatOwnTemplateModule,
  gxtNativeAliasMatcher,
  gxtNativeSpecifierForPath,
  gxtSubpathRegExp,
  gxtExactRegExp,
  isGxtEnabled,
  isGxtNative,
  matchGxtNativeAlias,
} from './scripts/gxt-alias-map.mjs';
import { templateTag } from '@embroider/vite';
import { replaceBuildConstant } from './scripts/replace-build-constant.mjs';
import {
  mayNameBuiltIns,
  transformLooseBuiltIns,
} from './scripts/gxt-native-package/loose-built-ins.mjs';
import { buildTimeTemplateTools, checkBuildTimeTemplates } from './scripts/gxt-template-checks.mjs';

const localRequire = createRequire(import.meta.url);
const projectRoot = dirname(fileURLToPath(import.meta.url));
const { packageName: getPackageName, PackageCache } = localRequire('@embroider/shared-internals');
// Helper to resolve symlinks for GXT dist files so aliases match the dedup plugin's output
function resolveGxtPath(relativePath) {
  const symlinkPath = fileURLToPath(new URL(relativePath, import.meta.url));
  try {
    return realpathSync(symlinkPath);
  } catch {
    return symlinkPath;
  }
}
const owerrideRoot = import.meta.url;
// `@glimmer/component` is published as its own v2 addon and is only built
// (into `dist/`) by `rollup.config.mjs`. Tests run straight off source, so
// point the bare specifier at the TypeScript entrypoint instead.
const GLIMMER_COMPONENT_SOURCE_ALIAS = {
  find: /^@glimmer\/component$/,
  replacement: resolve(projectRoot, 'packages/@glimmer/component/src/index.ts'),
};
export default defineConfig(({ mode }) => {
  process.env.EMBER_ENV = mode;

  // Use GXT_MODE=true to enable glimmer-next integration. `isGxtEnabled` also
  // honors EMBER_RENDER_BACKEND=gxt (additive — the vite harness only ever sets
  // GXT_MODE in CI, but the benchmark vite configs set both, and this keeps a
  // bare `EMBER_RENDER_BACKEND=gxt npx vite` working). See scripts/gxt-alias-map.mjs
  // for why rollup's USE_GXT_BACKEND must NOT symmetrically honor GXT_MODE.
  //
  // EMBER_RENDER_BACKEND=gxt-native selects the gxt NATIVE layer instead:
  // classic Ember source with `__GXT_MODE__ = false`, the GXT_NATIVE_ALIASES boundary swapping
  // only the VM-touching modules for gxt-backend/native/*, the gxt compiler with
  // NATIVE_FLAGS, NO gxtEmberWrapperRedirect, and a separate prebundle cacheDir.
  // It wins over GXT_MODE. Classic and compat configs are untouched by it.
  const useNative = isGxtNative();
  if (useNative) return nativeConfig(mode);
  const useGxt = isGxtEnabled();

  // GXT builds: single-chunk output. preserveModules' ~1000 module files blew
  // past testem's 120s `browser_start_timeout` on the GXT Basic Test job
  // (fetch+parse before testem.js could connect), so the GXT pipeline bundles.
  //
  // Classic builds: keep upstream's `preserveModules: true` (one emitted file
  // per source module). This is correctness-relevant, not just layout: the
  // suite contains direct-eval implicit-scope tests (RFC931 `template(...,
  // { eval() { return eval(arguments[0]); } })` and the jit keyword suites)
  // whose `eval('helper')`/`eval('element')` must throw ReferenceError so the
  // compiler falls back to the keyword/builtin. A merged chunk hoists every
  // module's top-level bindings into ONE shared scope, so the eval resolves
  // arbitrary same-named internals (e.g. -in-element-null-check's `let
  // helper`) and the keyword path silently breaks — dist-only, invisible on
  // the dev server. Upstream CI runs testem against the preserveModules
  // output, which bounds the module-count load time for the classic set.
  const build = useGxt
    ? {
        minify: mode === 'production',
      }
    : {
        rollupOptions: {
          preserveEntrySignatures: 'strict',
          input: ['index.html'],
          output: {
            preserveModules: true,
          },
          treeshake: false,
        },
        minify: mode === 'production',
      };

  return {
    plugins: [
      // Replace the bare `__GXT_MODE__` identifier with the boolean literal at
      // transform time. Vite's `define` option does NOT cover source code here
      // because this config sets `esbuild: false` — `define` would normally
      // run via esbuild's source transformer. (The `define` block elsewhere in
      // this config still works for node_modules dep prebundling because
      // optimizeDeps uses esbuild independently of the source-transform
      // pipeline.) The rollup build uses the same plugin, so source files using
      // the bare identifier work in both bundlers. See types/gxt-ambient.d.ts
      // for the TS declaration.
      replaceBuildConstant('__GXT_MODE__', () => useGxt, 'pre'),
      // compile.ts imports the compat compile flags from
      // scripts/gxt-alias-map.mjs: the page gets them as constants.
      ...(useGxt ? [{ ...gxtBuildFlags(), enforce: 'pre' }] : []),
      // `@glimmer/validator`'s tracked collections run on the compat tags.
      ...(useGxt ? [{ ...gxtCollectionsOnCompatTags(), enforce: 'pre' }] : []),
      // Inline the build-time `__GXT_CLASSIC_COMPONENTS__` flag (default true),
      // as the rollup build does, so the test harness keeps full
      // classic-component support unless a run sets GXT_NATIVE=1 /
      // EMBER_GXT_CLASSIC=0. See types/gxt-ambient.d.ts.
      replaceBuildConstant('__GXT_CLASSIC_COMPONENTS__', () => GXT_CLASSIC_COMPONENTS, 'pre'),
      // `virtual:gxt-test-setup` / `virtual:gxt-tests` (imported by
      // index.html): GXT-only test-page modules, empty in classic builds.
      gxtTestSetup(useGxt),
      // Deduplicate GXT internal modules so they share one reactive core.
      // Vite's dev server already follows symlinks for /@fs/ serving, but
      // this plugin ensures consistency in environments where that doesn't work.
      ...(useGxt ? [gxtModuleDedup()] : []),
      // Use gxt compiler for glimmer-next or templateTag for standard Ember.
      // Under WITH_EMBER_INTEGRATION the decorators it lowers import
      // decorator-transforms' runtime, as the babel pass makes plain modules do
      // (no `dt7948` global). The test suites' `.gjs` / `.gts` compile with the
      // compat app flags (scripts/gxt-alias-map.mjs COMPAT_APP_FLAGS).
      ...(useGxt ? isolateTestCompileErrors(gxtCompatCompiler(mode)) : [templateTag()]),
      // Give GXT-compiled templates the Ember wrappers
      // (COMPAT_TEMPLATE_WRAPPERS): imported straight from GXT they would
      // bypass Ember's container-based helper/component resolution.
      ...(useGxt ? [gxtEmberWrapperRedirect()] : []),
      ...(process.env.VITE_STABLE_DECORATORS === 'typescript' ? [typescriptEmit()] : []),
      ...(useGxt
        ? isolateTestCompileErrors(
            babel({
              babelHelpers: 'bundled',
              extensions: ['.js', '.ts', '.gjs', '.gts'],
              configFile: resolve(
                dirname(fileURLToPath(import.meta.url)),
                './babel.test.config.mjs'
              ),
            })
          )
        : [
            babel({
              babelHelpers: 'bundled',
              extensions: ['.js', '.ts', '.gjs', '.gts'],
              configFile: resolve(
                dirname(fileURLToPath(import.meta.url)),
                './babel.test.config.mjs'
              ),
            }),
          ]),
      resolvePackages(
        {
          ...exposedDependencies(),
          ...hiddenDependencies(),
          // @glimmer/component is published separately and gets its own rollup
          // build, so it's not part of ember-source's build graph. Point the
          // test suite at its source, so tests exercise what's in git instead
          // of whatever happens to be sitting in its dist/ directory.
          '@glimmer/component': resolve(projectRoot, 'packages/@glimmer/component/src/index.ts'),
          // GXT subpath exports need explicit entries for resolvePackages
          '@lifeart/gxt/glimmer-compatibility': '@lifeart/gxt',
          '@lifeart/gxt/runtime-compiler': '@lifeart/gxt',
          '@lifeart/gxt/runtime-scope': '@lifeart/gxt',
          // `decorator-transforms` (bare and /runtime) resolves to real file
          // paths via hiddenDependencies: a bare-string mapping here makes vite
          // 404 on /@id/decorator-transforms.
          // GXT compile chunk externals — only used at build time by the compiler plugin
          '@babel/core': '@lifeart/gxt',
          typescript: '@lifeart/gxt',
          'content-tag': '@lifeart/gxt',
        },
        { enableLocalDebug: true, viteDevFallthrough: true }
      ),
      viteResolverBug(),
      version(),
    ],
    optimizeDeps: {
      noDiscovery: true,
      include: ['expect-type', 'qunit'],
      // Exclude GXT entrypoints from dep pre-bundling so their imports of
      // shared dom/vm chunks resolve to the SAME module instances as the
      // aliased `@lifeart/gxt` import. Without this, Vite pre-bundles
      // `@lifeart/gxt/runtime-compiler` and produces a SECOND copy of the
      // dom chunk with its own `xt`/`Symbol()` state — causing
      // `GxtRehydrationDelegate.renderServerSide` to render into a root
      // created via a `createRoot` from one module while `$_tag` reads from
      // another, producing "Cannot read properties of null (reading 'element')".
      exclude: [
        '@lifeart/gxt',
        '@lifeart/gxt/runtime-compiler',
        '@lifeart/gxt/runtime-scope',
        '@lifeart/gxt/glimmer-compatibility',
        '@lifeart/gxt/item-references',
      ],
    },
    publicDir: 'tests/public',
    server: {
      hmr: {
        overlay: false,
      },
    },
    // In classic mode the gxt compiler plugin doesn't run, but glimmer-next
    // runtime code is still bundled (statically imported by
    // @ember/-internals/glimmer). That code references build-time constants
    // (WITH_CONTEXT_API, IS_DEV_MODE, etc.) which would otherwise survive as
    // free identifiers and crash at runtime. Define them here so the bundled
    // gxt code behaves correctly. In GXT mode the compiler plugin inlines
    // these itself, so `define:` is omitted to avoid double-replacement.
    //
    // NOTE on `__GXT_MODE__`: it is NOT in this `define:` block because the
    // identifier appears in this repo's TypeScript source, not in prebuilt
    // node_modules dist chunks. Vite's `define:` runs through esbuild on
    // source code, but this config sets `esbuild: false` (see below), so
    // `define:` only covers what Vite's dep prebundler (optimizeDeps) walks
    // — i.e. node_modules. Source-level replacement of `__GXT_MODE__` is
    // performed by the `replaceBuildConstant` plugin above.
    ...(useGxt
      ? {}
      : {
          define: {
            IS_GLIMMER_COMPAT_MODE: 'true',
            WITH_EMBER_INTEGRATION: 'true',
            WITH_HELPER_MANAGER: 'true',
            WITH_MODIFIER_MANAGER: 'true',
            WITH_CONTEXT_API: 'true',
            TRY_CATCH_ERROR_HANDLING: 'false',
            IS_DEV_MODE: mode === 'development' ? 'true' : 'false',
            // The remaining gxt compiler-plugin flags (defaults the GXT-mode
            // pipeline inlines). Any flag left out survives as a bare
            // identifier in the bundled gxt dist chunks and throws
            // ReferenceError when its code path runs — e.g. the Firefox CI
            // classic build crashed on SUPPORT_SHADOW_DOM in the
            // ember-outlet custom element path.
            SUPPORT_SHADOW_DOM: 'true',
            REACTIVE_MODIFIERS: 'true',
            RUN_EVENT_DESTRUCTORS_FOR_SCOPED_NODES: 'false',
            ASYNC_COMPILE_TRANSFORMS: 'true',
            WITH_DYNAMIC_EVAL: 'false',
            WITH_TYPE_CHECKER_HINTS: 'false',
            // Native-layer flags (gxt-native only). EMBER_NATIVE is also a gxt
            // RUNTIME build constant (the host helper manager, curried values
            // and Ember keyword-helper branches in the gxt dom / helpers / list
            // chunks): `false` folds them away here, like the WITH_* flags
            // above.
            EMBER_NATIVE: 'false',
            EMBER_OUTLET: 'false',
            EMBER_PROPERTY_TAGS: 'false',
            EMBER_SELF: 'false',
            EMBER_LOOSE_COMPONENTS: 'false',
            EMBER_WHITESPACE: 'false',
            EMBER_ARG_LABELS: 'false',
            EMBER_TEMPLATE_ORDER: 'false',
            EMBER_EACH_IN: 'false',
            EMBER_TEMPLATE_BRAND: 'false',
            EMBER_KEYWORDS: 'false',
          },
        }),
    build,
    esbuild: false,
    envPrefix: ['VM_', 'VITE_', 'EMBER_', 'UNSTABLE_EMBER_'],
    resolve: useGxt
      ? {
          // Force all importers to resolve to the same @lifeart/gxt module instance.
          // Prevents split-instance bugs (distinct cellsMap/currentTracker) that
          // arise when any importer sneaks in a direct dist-path import.
          dedupe: [
            '@lifeart/gxt',
            '@lifeart/gxt/glimmer-compatibility',
            '@lifeart/gxt/runtime-compiler',
            '@lifeart/gxt/item-references',
            '@lifeart/gxt/runtime-scope',
          ],
          alias: [
            GLIMMER_COMPONENT_SOURCE_ALIAS,
            // The `@glimmer/* | @ember/* | ember-template-compiler` → shim
            // redirects are derived from the SAME table the rollup build uses
            // (scripts/gxt-alias-map.mjs), so the two pipelines cannot drift.
            // `subpathTolerant` entries become anchored regexes so deep-path
            // imports introduced by upstream's vendored @glimmer/* migration
            // (e.g. `@glimmer/manager/lib/public/template`,
            // `@glimmer/validator/lib/tracking`, `@glimmer/reference/lib/iterable`)
            // collapse onto the single shim file. A bare string `find` would
            // prefix-rewrite the subpath onto a nonexistent shim PATH; the shims
            // are complete package replacements that re-export the full surface.
            // Deep-path redirects (the test-only `…/lib/{collections,iterable}`
            // subtrees → the `-vm-compat` module) MUST precede the package
            // aliases below so the more-specific subtree wins (Vite alias array
            // is first-match-wins). These mirror rollup's GXT_SUBPATH_REDIRECTS.
            ...GXT_SUBPATH_REDIRECTS.map(({ find, shim }) => ({
              find: gxtSubpathRegExp(find),
              replacement: fileURLToPath(new URL(`./${GXT_SHIM_DIR}/${shim}`, owerrideRoot)),
            })),
            ...GXT_SHIM_ALIASES.map(({ find, shim, entryShim, subpathTolerant, exact }) => ({
              // `exact`: the bare specifier only; its `lib/*` deep paths stay real.
              find: subpathTolerant ? gxtSubpathRegExp(find) : exact ? gxtExactRegExp(find) : find,
              // The vite test tree resolves the FULL classic surface: a split
              // package (`entryShim` set) aliases to its full-surface entry
              // facade (runtime shim + `-vm-compat`); others to the single shim.
              replacement: fileURLToPath(
                new URL(`./${GXT_SHIM_DIR}/${entryShim ?? shim}`, owerrideRoot)
              ),
            })),
            // Alias internal-test-helpers compile to use gxt compilation
            // (vite test harness only — not part of the shared shim table).
            {
              find: /^internal-test-helpers\/lib\/compile$/,
              replacement: fileURLToPath(
                new URL(`./packages/@ember/-internals/gxt-backend/test-compile`, owerrideRoot)
              ),
            },
            {
              find: '@lifeart/gxt/runtime-scope',
              replacement: resolveGxtPath(
                `./node_modules/@lifeart/gxt/dist/gxt.runtime-scope.es.js`
              ),
            },
            {
              find: '@lifeart/gxt/runtime-compiler',
              replacement: resolveGxtPath(
                `./node_modules/@lifeart/gxt/dist/gxt.runtime-compiler.es.js`
              ),
            },
            {
              find: 'decorator-transforms/runtime',
              replacement: fileURLToPath(
                new URL(`./node_modules/decorator-transforms/dist/runtime.js`, owerrideRoot)
              ),
            },
            {
              find: '@lifeart/gxt/glimmer-compatibility',
              replacement: resolveGxtPath(
                `./node_modules/@lifeart/gxt/dist/gxt.glimmer-compat.es.js`
              ),
            },
            // The item reference runtime, which a compiled template that keys a
            // list by position or renders `{{#each-in}}` imports. Before the
            // bare `@lifeart/gxt` alias: a string alias also matches `find/…`,
            // which would resolve this entry inside the main one.
            {
              find: '@lifeart/gxt/item-references',
              replacement: resolveGxtPath(
                `./node_modules/@lifeart/gxt/dist/gxt.item-references.es.js`
              ),
            },
            {
              find: '@lifeart/gxt',
              replacement: resolveGxtPath(`./node_modules/@lifeart/gxt/dist/gxt.index.es.js`),
            },
          ],
        }
      : {
          alias: [GLIMMER_COMPONENT_SOURCE_ALIAS],
        },
  };
});

// Compiles our sources with TypeScript's own emit (with standard decorators)
// before babel sees them, so we can test Ember against TypeScript's decorator
// implementation rather than babel's.
function typescriptEmit() {
  const ts = localRequire('typescript');
  return {
    name: 'typescript-emit',
    // TypeScript's emit only provides decorator metadata if `Symbol.metadata`
    // exists, which it doesn't in browsers yet. Ember relies on that metadata,
    // so apps using TypeScript's emit must polyfill it, as we do here.
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          children: `Symbol.metadata ??= Symbol('Symbol.metadata');`,
          injectTo: 'head-prepend',
        },
      ];
    },
    transform(code, id) {
      let [file] = id.split('?');
      if (file.includes('/node_modules/') || !/\.(js|ts|gjs|gts)$/.test(file)) {
        return;
      }
      let { outputText, sourceMapText } = ts.transpileModule(code, {
        // TypeScript doesn't know about .gjs/.gts, which templateTag() has
        // already turned into plain JS/TS by now.
        fileName: file.replace(/\.gjs$/, '.js').replace(/\.gts$/, '.ts'),
        compilerOptions: {
          // ES2022 rather than ESNext, since for ESNext TypeScript leaves
          // decorators as-is instead of compiling them.
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          experimentalDecorators: false,
          allowJs: true,
          sourceMap: true,
        },
      });
      return {
        code: outputText.replace(/^\/\/# sourceMappingURL=.*$/m, ''),
        map: sourceMapText,
      };
    },
  };
}

/**
 * GXT test pages load every test module eagerly (index.html's
 * `import.meta.glob(..., { eager: true })`), so a single test module that the
 * gxt compiler cannot compile would fail the whole page. This wraps the
 * transform of the gxt compiler and babel plugins: a TEST module whose
 * transform throws is replaced by a module that registers one failing test
 * naming the file and the error. Non-test modules still fail the build.
 */
function isolateTestCompileErrors(plugins) {
  return [plugins].flat().map((plugin) => {
    if (!plugin || !plugin.transform) return plugin;
    const hook = plugin.transform;
    const handler = typeof hook === 'function' ? hook : hook.handler;
    async function transform(code, id, options) {
      try {
        return await handler.call(this, code, id, options);
      } catch (error) {
        if (!isTestModuleId(id)) throw error;
        return { code: compileErrorTestModule(id, error), map: null };
      }
    }
    return {
      ...plugin,
      transform: typeof hook === 'function' ? transform : { ...hook, handler: transform },
    };
  });
}

/**
 * The gxt compiler of the compat build. An app's and the test suites'
 * `.gjs` / `.gts` compile with the app flags (COMPAT_APP_FLAGS). Ember's own
 * templates (isGxtCompatOwnTemplateModule: the `precompileTemplate(…)` call
 * sites of its modules, gxt-backend's `templates.gts`) compile with the flags
 * of the compat runtime compile (COMPAT_TEMPLATE_FLAGS): a call site's template
 * string becomes a template maker that compile.ts's `precompileTemplate` takes,
 * so a compat app compiles none of Ember's templates at runtime. One plugin:
 * the app compiler's `config` hook (its `define` of the gxt runtime build
 * constants) and a `transform` that hands each module to its compiler, after
 * the checks of its templates' syntax that the runtime compile makes and the
 * gxt compiler does not (`checkBuildTimeTemplates`).
 */
function gxtCompatCompiler(mode) {
  const debug = mode === 'development';
  const appFlags = debug ? COMPAT_APP_DEBUG_FLAGS : COMPAT_APP_FLAGS;
  const ownFlags = debug ? COMPAT_DEBUG_TEMPLATE_FLAGS : COMPAT_TEMPLATE_FLAGS;
  const app = compiler(mode, { flags: { ...appFlags } });
  const own = compiler(mode, {
    flags: { ...ownFlags },
    precompileTemplate: true,
    disableHMR: true,
  });
  // The plugin merges its flags in its `config` hook (and returns their
  // `define` map); vite runs the hook of `app` only.
  for (const [plugin, flags, name] of [
    [app, appFlags, 'COMPAT_APP_FLAGS'],
    [own, ownFlags, 'COMPAT_TEMPLATE_FLAGS'],
  ]) {
    const define = plugin.config({}, { mode, command: 'build' })?.define ?? {};
    const drift = Object.entries(flags).filter(([flag, value]) => define[flag] !== value);
    if (drift.length > 0) {
      throw new Error(
        `[gxt] the gxt compiler plugin did not take ${name} (${drift.map(([flag]) => flag).join(', ')})`
      );
    }
  }
  const packagesDir = resolve(projectRoot, 'packages') + '/';
  const tools = buildTimeTemplateTools();
  return {
    ...app,
    async transform(code, id, options) {
      const ownTemplates =
        isGxtCompatOwnTemplateModule(id, packagesDir) &&
        (/\.g[jt]s$/.test(id.split('?')[0]) || mayCallPrecompileTemplate(code));
      // The syntax errors of the templates this compiles, which the runtime
      // compile would give them (scripts/gxt-template-checks.mjs).
      await checkBuildTimeTemplates(code, id, tools, { precompileTemplate: ownTemplates });
      return (ownTemplates ? own : app).transform.call(this, code, id, options);
    },
  };
}

function isTestModuleId(id) {
  const file = id.split('?')[0];
  return (
    file.includes('/packages/') &&
    /\/(tests?|__tests__)\//.test(file) &&
    /\.(js|ts|gjs|gts)$/.test(file)
  );
}

function compileErrorTestModule(id, error) {
  const file = relative(projectRoot, id.split('?')[0]);
  const reason = String((error && error.message) || error).split('\n')[0];
  const message = `GXT could not compile ${file}: ${reason}`;
  return `QUnit.module(${JSON.stringify(`[gxt] compile error: ${file}`)}, function () {
  QUnit.test('the test module compiles', function (assert) {
    assert.ok(false, ${JSON.stringify(message)});
  });
});
`;
}

/**
 * The compat test page's (index.html) two GXT-only modules:
 * - `virtual:gxt-test-setup`, the first import of the setup script: the gxt
 *   runtime template compiler, which must register before any template module
 *   loads;
 * - `virtual:gxt-tests`, imported by the test script: the QUnit tests of
 *   gxt-backend and @glimmer/component-gxt (`__tests__/*-test.ts`).
 * In classic builds both are empty modules, so the classic test page loads no
 * gxt-backend code.
 *
 * In GXT builds, the test files GXT skips whole (GXT_SKIPPED_TEST_FILES: a
 * file, or every file under a path that ends with `/`) are empty modules; they
 * stay as main has them, and classic builds run them.
 * GXT runs every other test file classic runs, including the copies main
 * keeps of its classic-API tests (`packages/ember/tests/
 * without-EMBER_DROP_CLASSIC_FEATURES/`) and of its loose-mode tests
 * (`packages/ember/tests/non-strict-mode-templates/`): main moves tests into
 * them and removes the originals. It skips a copy of a test file this series
 * adapts for GXT (GXT_SKIPPED_COPIES), which has the same tests as the
 * original: GXT runs the original, with the adaptations. If main deletes the
 * original, the copy's tests run nowhere, so the config fails until the
 * adaptations move into the copy and the entry goes.
 */
const ENGINE_RENDERING =
  'rendering an engine loops synchronously in GXT mode and freezes the suite';
const HOT_RELOAD = 'template hot reloading depends on Glimmer VM internals';
const GLIMMER_COMPILER =
  "tests Glimmer's template compiler through the `ember-template-compiler` specifier, which GXT builds resolve to the gxt compiler (the originals import it by relative path and run)";
const CLASSIC_APPEND =
  "appending a classic component loops synchronously in backburner's run loop when GXT fires its lifecycle hooks";
const GXT_SKIPPED_TEST_FILES = {
  'packages/@ember/-internals/glimmer/tests/integration/mount-test.js': ENGINE_RENDERING,
  'packages/@ember/-internals/glimmer/tests/integration/mount-strict-resolver-test.gjs':
    ENGINE_RENDERING,
  'packages/ember/tests/without-EMBER_DROP_CLASSIC_FEATURES/@ember/-internals/glimmer/integration/mount-test.js':
    ENGINE_RENDERING,
  'packages/ember/tests/without-EMBER_DROP_CLASSIC_FEATURES/@ember/-internals/glimmer/integration/mount-strict-resolver-test.gjs':
    ENGINE_RENDERING,
  'packages/ember/tests/non-strict-mode-templates/@ember/-internals/glimmer/integration/mount-test.js':
    ENGINE_RENDERING,
  'packages/@ember/-internals/glimmer/tests/integration/application/hot-reload-test.js': HOT_RELOAD,
  'packages/ember/tests/without-EMBER_DROP_CLASSIC_FEATURES/@ember/-internals/glimmer/integration/application/hot-reload-test.js':
    HOT_RELOAD,
  'packages/ember/tests/without-EMBER_DROP_CLASSIC_FEATURES/@ember/-internals/glimmer/integration/components/classic/append-test.js':
    CLASSIC_APPEND,
  'packages/ember/tests/non-strict-mode-templates/ember-template-compiler/': GLIMMER_COMPILER,
};

const GXT_SKIPPED_COPIES = {
  'packages/ember/tests/without-EMBER_DROP_CLASSIC_FEATURES/@ember/-internals/glimmer/integration/application/debug-render-tree-test.ts':
    'packages/@ember/-internals/glimmer/tests/integration/application/debug-render-tree-test.ts',
  'packages/ember/tests/without-EMBER_DROP_CLASSIC_FEATURES/@ember/-internals/glimmer/unit/runtime-resolver-cache-test.js':
    'packages/@ember/-internals/glimmer/tests/unit/runtime-resolver-cache-test.js',
  'packages/ember/tests/non-strict-mode-templates/@ember/-internals/glimmer/unit/runtime-resolver-cache-test.js':
    'packages/@ember/-internals/glimmer/tests/unit/runtime-resolver-cache-test.js',
  'packages/ember/tests/without-EMBER_DROP_CLASSIC_FEATURES/@ember/application/visit_test.js':
    'packages/@ember/application/tests/visit_test.js',
};

function gxtTestSetup(useGxt) {
  const skipped = Object.keys(GXT_SKIPPED_TEST_FILES).map((entry) =>
    entry.endsWith('/') ? resolve(projectRoot, entry) + '/' : resolve(projectRoot, entry)
  );
  // An entry whose file main renamed or deleted would skip nothing.
  for (const entry of skipped) {
    if (!existsSync(entry)) {
      throw new Error(`GXT_SKIPPED_TEST_FILES names a path that does not exist: ${entry}`);
    }
  }
  for (const [copy, original] of Object.entries(GXT_SKIPPED_COPIES)) {
    if (!existsSync(resolve(projectRoot, copy))) {
      throw new Error(`GXT_SKIPPED_COPIES names a copy that does not exist: ${copy}`);
    }
    if (!existsSync(resolve(projectRoot, original))) {
      throw new Error(
        `${original} is gone: move this series' GXT adaptations into its copy ${copy} and drop the GXT_SKIPPED_COPIES entry`
      );
    }
    skipped.push(resolve(projectRoot, copy));
  }
  const isSkipped = (file) =>
    skipped.some((entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));
  const compiler = resolve(
    projectRoot,
    'packages/@ember/-internals/gxt-backend/ember-template-compiler.ts'
  );
  const modules = {
    'virtual:gxt-test-setup': `import ${JSON.stringify(compiler)};\n`,
    'virtual:gxt-tests':
      'import.meta.glob([' +
      "'/packages/@ember/-internals/gxt-backend/__tests__/*-test.ts', " +
      "'/packages/@glimmer/component-gxt/__tests__/*-test.ts'" +
      '], { eager: true });\n',
  };
  return {
    name: 'gxt-test-setup',
    // Before resolvePackages, which rejects every specifier it does not know.
    enforce: 'pre',
    resolveId(source) {
      return Object.hasOwn(modules, source) ? '\0' + source : null;
    },
    load(id) {
      const file = id.split('?')[0];
      if (useGxt && isSkipped(file)) return 'export {};\n';
      if (!id.startsWith('\0virtual:gxt-test')) return null;
      const name = id.slice(1);
      if (!Object.hasOwn(modules, name)) return null;
      return useGxt ? modules[name] : 'export {};\n';
    },
  };
}

/**
 * Vite plugin that redirects the COMPAT_TEMPLATE_WRAPPERS imports from
 * @lifeart/gxt to the Ember wrapper module. Without this, GXT-compiled
 * templates call the native GXT primitives directly, bypassing what the
 * wrappers add (e.g., helpers registered via owner.register('helper:foo', ...)
 * are invisible to the native primitives).
 */
function gxtEmberWrapperRedirect() {
  const FACADE = '\0gxt-ember-runtime';
  const isGxtEntry = (source) =>
    source === '@lifeart/gxt' || /\/gxt\.index\.es\.js$/.test(source.split('?')[0]);
  return {
    name: 'gxt-ember-wrapper-redirect',
    enforce: 'pre',
    // `@lifeart/gxt` imported by a compiled template, or by any other module
    // outside gxt-backend's own sources, resolves to a facade that re-exports
    // the runtime with the Ember wrappers in place of gxt's (an explicit
    // export shadows `export *`).
    // gxt-backend's .ts modules (ember-gxt-wrappers wraps the originals) and
    // the facade itself get the real runtime.
    resolveId(source, importer) {
      if (!importer || !isGxtEntry(source)) return null;
      const file = importer.split('?')[0];
      if (file === FACADE || file.includes('/node_modules/')) return null;
      if (file.includes('/gxt-backend/') && !/\.(gts|gjs|hbs)$/.test(file)) return null;
      return FACADE;
    },
    load(id) {
      if (id !== FACADE) return null;
      return (
        "export * from '@lifeart/gxt';\n" +
        `export { ${COMPAT_TEMPLATE_WRAPPERS.join(', ')} } from '@ember/-internals/gxt-backend/ember-gxt-wrappers';\n`
      );
    },
  };
}

/**
 * Vite config for `EMBER_RENDER_BACKEND=gxt-native` (the gxt NATIVE layer).
 * Kept as a separate function so the classic / compat configs above stay
 * byte-for-byte what they were. Shares the gxt-alias-map table with rollup
 * and the native runtime compiler.
 */
function nativeConfig(mode) {
  return {
    plugins: [
      // `__GXT_MODE__` is false for Ember source, but TRUE for the test harness
      // in packages/internal-test-helpers: there it only selects the gxt
      // rendering-artifact normalization (gxt anchor comments are markers;
      // equalTokens / equalInnerHTML strip them), which applies to the native
      // renderer exactly as to the compat one. Its other two `__GXT_MODE__`
      // branches (lib/compile.ts, lib/test-cases/rendering.ts) are replaced
      // wholesale by native aliases (runtime-compile, test-support).
      // TRUE for the Glimmer integration harness as well
      // (packages/@glimmer-workspace/integration-tests), for the same marker
      // normalization and for its list of the tests that check Glimmer VM
      // internals (lib/test-helpers/gxt-unsupported.ts); its modules that
      // render through the VM have native twins (gxtNativeIntegrationHarness).
      replaceBuildConstant(
        '__GXT_MODE__',
        (id) =>
          id.includes('/packages/internal-test-helpers/') ||
          id.includes('/packages/@glimmer-workspace/integration-tests/'),
        'pre'
      ),
      // Irrelevant in native (only the compat manager.ts reads it, and that file
      // is never loaded) — kept so a stray reference still const-folds.
      replaceBuildConstant('__GXT_CLASSIC_COMPONENTS__', () => GXT_CLASSIC_COMPONENTS, 'pre'),
      gxtModuleDedup(),
      gxtNativeRelativeRedirect(),
      gxtNativeTestModules(),
      gxtNativeIntegrationHarness(),
      gxtNativeTestHelpersTemplates(),
      gxtNativeLooseBuiltIns(),
      // The test harness compiles with the DEBUG flags (argument labels), as
      // the runtime compile of a DEBUG build does.
      ...isolateTestCompileErrors(
        compiler(mode, { ...NATIVE_COMPILER_OPTIONS, flags: { ...NATIVE_DEBUG_FLAGS } })
      ),
      // NO gxtEmberWrapperRedirect: AOT templates import the gxt runtime directly.
      ...isolateTestCompileErrors(
        babel({
          babelHelpers: 'bundled',
          extensions: ['.js', '.ts', '.gjs', '.gts'],
          configFile: resolve(dirname(fileURLToPath(import.meta.url)), './babel.test.config.mjs'),
        })
      ),
      resolvePackages(
        {
          ...exposedDependencies(),
          ...hiddenDependencies(),
          '@glimmer/component': resolve(projectRoot, 'packages/@glimmer/component/src/index.ts'),
          '@lifeart/gxt/glimmer-compatibility': '@lifeart/gxt',
          '@lifeart/gxt/runtime-compiler': '@lifeart/gxt',
          '@lifeart/gxt/runtime-scope': '@lifeart/gxt',
          '@babel/core': '@lifeart/gxt',
          typescript: '@lifeart/gxt',
          'content-tag': '@lifeart/gxt',
        },
        { enableLocalDebug: true, viteDevFallthrough: true }
      ),
      viteResolverBug(),
      version(),
    ],
    // Separate prebundle cache so compat (.vite) and native prebundles can never
    // cross-contaminate.
    cacheDir: 'node_modules/.vite-native',
    optimizeDeps: {
      noDiscovery: true,
      include: ['expect-type', 'qunit'],
      exclude: [
        '@lifeart/gxt',
        '@lifeart/gxt/runtime-compiler',
        '@lifeart/gxt/runtime-scope',
        '@lifeart/gxt/glimmer-compatibility',
        '@lifeart/gxt/item-references',
        '@lifeart/gxt/foreign-dom',
      ],
    },
    publicDir: 'tests/public',
    server: { hmr: { overlay: false } },
    // The gxt compiler plugin inlines NATIVE_DEBUG_FLAGS (+ IS_DEV_MODE) via its own
    // `define`, so no classic `define:` block here.
    build: { minify: mode === 'production' },
    esbuild: false,
    envPrefix: ['VM_', 'VITE_', 'EMBER_', 'UNSTABLE_EMBER_'],
    resolve: {
      dedupe: [
        '@lifeart/gxt',
        '@lifeart/gxt/glimmer-compatibility',
        '@lifeart/gxt/runtime-compiler',
        '@lifeart/gxt/item-references',
        '@lifeart/gxt/foreign-dom',
        '@lifeart/gxt/runtime-scope',
      ],
      alias: [
        GLIMMER_COMPONENT_SOURCE_ALIAS,
        // The native boundary (scripts/gxt-alias-map.mjs), deep paths first.
        ...GXT_NATIVE_ALIASES.map((entry) => ({
          find: gxtNativeAliasMatcher(entry),
          replacement: fileURLToPath(new URL(`./${entry.target}`, owerrideRoot)),
        })),
        {
          find: '@lifeart/gxt/runtime-scope',
          replacement: resolveGxtPath(`./node_modules/@lifeart/gxt/dist/gxt.runtime-scope.es.js`),
        },
        {
          find: '@lifeart/gxt/runtime-compiler',
          replacement: resolveGxtPath(
            `./node_modules/@lifeart/gxt/dist/gxt.runtime-compiler.es.js`
          ),
        },
        {
          find: 'decorator-transforms/runtime',
          replacement: fileURLToPath(
            new URL(`./node_modules/decorator-transforms/dist/runtime.js`, owerrideRoot)
          ),
        },
        {
          find: '@lifeart/gxt/glimmer-compatibility',
          replacement: resolveGxtPath(`./node_modules/@lifeart/gxt/dist/gxt.glimmer-compat.es.js`),
        },
        // Before the bare `@lifeart/gxt` alias, which would also match it (see
        // the compat config above).
        {
          find: '@lifeart/gxt/item-references',
          replacement: resolveGxtPath(`./node_modules/@lifeart/gxt/dist/gxt.item-references.es.js`),
        },
        // The module a compiled template with an SVG or MathML element imports
        // for its side effect.
        {
          find: '@lifeart/gxt/foreign-dom',
          replacement: resolveGxtPath(`./node_modules/@lifeart/gxt/dist/gxt.foreign-dom.es.js`),
        },
        {
          find: '@lifeart/gxt',
          replacement: resolveGxtPath(`./node_modules/@lifeart/gxt/dist/gxt.index.es.js`),
        },
      ],
    },
  };
}

/**
 * Native-build resolved-path guard. Vite aliases only see the import
 * SPECIFIER, so a RELATIVE edge inside `packages/` (the vendored collections'
 * `../tracking`, LinkTo's `../templates/link-to`, …) would bypass the native
 * boundary and pull the real VM module back in. This maps such an edge back to
 * its package specifier and applies the SAME GXT_NATIVE_ALIASES table.
 */
function gxtNativeRelativeRedirect() {
  const packagesDir = resolve(projectRoot, 'packages') + '/';
  const EXTENSIONS = ['.ts', '.gts', '.js', '.gjs', '/index.ts', '/index.js'];
  return {
    name: 'gxt-native-relative-redirect',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !source.startsWith('.')) return null;
      const importerPath = importer.split('?')[0].split('#')[0];
      if (!importerPath.startsWith(packagesDir)) return null;
      // Shared with the native rollup dist (rollup.config.mjs gxtNativeResolve):
      // null outside packages/ and inside a package's own test tree.
      const specifier = gxtNativeSpecifierForPath(
        resolve(dirname(importerPath), source),
        packagesDir
      );
      if (!specifier) return null;
      const hit = matchGxtNativeAlias(specifier);
      if (!hit || hit.entry.match === 'prefix') return null;
      const base = resolve(projectRoot, hit.target);
      for (const ext of EXTENSIONS) {
        if (existsSync(base + ext)) return base + ext;
      }
      throw new Error(
        `[gxt-native] ${source} (from ${importerPath}) maps to ${hit.target}, which does not exist`
      );
    },
  };
}

/**
 * Native test pages: `@ember/test-helpers` (a node_modules dist the gxt compiler
 * does not process) gets `@ember/template-compilation` from
 * native/test-support/test-helpers-template-compilation.ts, which compiles its
 * module-level template strings with the native runtime compiler. So do the
 * regression tests under gxt-backend/__tests__/: they were written for the
 * compat page, whose `precompileTemplate` compiles a string it is given at
 * run time, and several pass it a template they build in a helper method.
 */
function gxtNativeTestHelpersTemplates() {
  const nativeEntry = fileURLToPath(
    new URL(`./${GXT_NATIVE_DIR}/template-compilation`, owerrideRoot)
  );
  const target = fileURLToPath(
    new URL(`./${GXT_NATIVE_DIR}/test-support/test-helpers-template-compilation.ts`, owerrideRoot)
  );
  return {
    name: 'gxt-native-test-helpers-templates',
    enforce: 'pre',
    resolveId(source, importer) {
      const from = importer?.split('?')[0];
      if (!from?.includes('/@ember/test-helpers/') && !from?.includes('/gxt-backend/__tests__/')) {
        return null;
      }
      if (source === '@ember/template-compilation' || source === nativeEntry) return target;
      return null;
    },
  };
}

/**
 * Native test pages: the Glimmer integration harness
 * (packages/@glimmer-workspace/integration-tests). Its modules that render
 * through the Glimmer VM resolve to their twins under lib/modes/native/: the
 * render delegate and the template compile of the suites, and stand-ins for
 * the server and rehydration delegates, whose suites then register no tests.
 * A test file of the harness that imports `@glimmer/runtime` gets
 * lib/modes/native/glimmer-runtime.ts (the build's entry and
 * `normalizeProperty`). Nothing else reaches these files: they are in no dist.
 */
function gxtNativeIntegrationHarness() {
  const harness = resolve(projectRoot, 'packages/@glimmer-workspace/integration-tests');
  const twin = (file) => resolve(harness, 'lib/modes/native', file);
  const twins = new Map(
    Object.entries({
      'lib/compile': 'compile.ts',
      'lib/modes/jit/delegate': 'delegate.ts',
      'lib/modes/node/env': 'unavailable.ts',
      'lib/modes/rehydration/delegate': 'unavailable.ts',
      'lib/modes/rehydration/partial-rehydration-delegate': 'unavailable.ts',
      'lib/modes/rehydration/gxt-delegate': 'unavailable.ts',
      'lib/suites/custom-dom-helper': 'unavailable.ts',
    }).map(([module, file]) => [resolve(harness, module), twin(file)])
  );
  for (const [module, file] of twins) {
    if (!existsSync(module + '.ts') || !existsSync(file)) {
      throw new Error(`[gxt-native] the integration harness has no ${module}.ts or no ${file}`);
    }
  }
  const runtimeEntry = fileURLToPath(new URL(`./${GXT_NATIVE_DIR}/runtime-helpers`, owerrideRoot));
  const runtimeTwin = twin('glimmer-runtime.ts');
  return {
    name: 'gxt-native-integration-harness',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer) return null;
      const from = importer.split('?')[0];
      if (source.startsWith('.')) {
        const target = resolve(dirname(from), source).replace(/\.ts$/, '');
        return twins.get(target) ?? null;
      }
      if (
        (source === '@glimmer/runtime' || source === runtimeEntry) &&
        from !== runtimeTwin &&
        from.includes('/@glimmer-workspace/integration-tests/')
      ) {
        return runtimeTwin;
      }
      return null;
    },
  };
}

/**
 * Native test pages: a loose-mode `precompileTemplate()` call of a test file
 * whose template names `<Input>` or `<Textarea>` gets the component from
 * `@ember/component` in its scope before the gxt compiler compiles the call,
 * as the Vite preset of the gxt-native package gives it to a template of an
 * app (scripts/gxt-native-package/loose-built-ins.mjs). A call whose template
 * invokes a curly form (`{{input …}}`, `{{textarea …}}`) fails the build.
 */
function gxtNativeLooseBuiltIns() {
  const babelCore = localRequire('@babel/core');
  // @glimmer/syntax as the gxt compiler loads it (a dependency of @lifeart/gxt).
  let syntax = null;
  const gxtSyntax = () =>
    (syntax ??= createRequire(
      resolveGxtPath('./node_modules/@lifeart/gxt/dist/gxt.compiler.es.js')
    )('@glimmer/syntax'));
  return {
    name: 'gxt-native-loose-built-ins',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      if (!/\.(js|ts)$/.test(file) || file.includes('/node_modules/')) return null;
      if (!mayNameBuiltIns(code)) return null;
      return transformLooseBuiltIns(babelCore, code, file, gxtSyntax);
    },
  };
}

/**
 * Native test page support (`native.html`). Serves
 * `virtual:gxt-native-tests`: the test-module loaders selected by the allow-list
 * `scripts/gxt-test-runner/native-modules.json` (root-relative globs, expanded
 * by vite's own `import.meta.glob`) and the skip map `native-skip.json`
 * ("module :: test" → reason). Both JSON files are the single source of truth;
 * they are re-read on every load so an edit + reload is enough. An allow-list
 * entry that matches no file (main moved or deleted the test file) fails the
 * load, as a native-skip.json key that skips no test fails the run
 * (native.html). So does a file the allow-list records as excluded (`excluded`:
 * file → reason) that does not exist or that the list loads.
 */
function gxtNativeTestModules() {
  const ID = 'virtual:gxt-native-tests';
  const RESOLVED = '\0' + ID;
  const listPath = resolve(projectRoot, 'scripts/gxt-test-runner/native-modules.json');
  const skipPath = resolve(projectRoot, 'scripts/gxt-test-runner/native-skip.json');
  return {
    name: 'gxt-native-test-modules',
    // Before resolvePackages, which rejects every specifier it does not know.
    enforce: 'pre',
    resolveId(source) {
      return source === ID ? RESOLVED : null;
    },
    load(id) {
      if (id !== RESOLVED) return null;
      this.addWatchFile(listPath);
      this.addWatchFile(skipPath);
      const {
        modules: entries,
        excluded = {},
        excludedGroups = {},
      } = JSON.parse(readFileSync(listPath, 'utf8'));
      const files = entries.map((entry) => globSync(entry, { cwd: projectRoot }));
      const dead = entries.filter((_, i) => files[i].length === 0);
      if (dead.length > 0) {
        throw new Error(`native-modules.json entries that match no file: ${dead.join(', ')}`);
      }
      // An excluded file that main moved or deleted, or that the list loads
      // after all, has a reason that says nothing.
      const listed = new Set(files.flat());
      const stale = Object.keys(excluded).filter(
        (file) => listed.has(file) || !existsSync(resolve(projectRoot, file))
      );
      if (stale.length > 0) {
        throw new Error(
          `native-modules.json excludes files that do not exist or that it lists: ${stale.join(', ')}`
        );
      }
      const gone = Object.keys(excludedGroups).filter(
        (directory) => !directory.endsWith('/') || !existsSync(resolve(projectRoot, directory))
      );
      if (gone.length > 0) {
        throw new Error(
          `native-modules.json excludes groups that are not directories: ${gone.join(', ')}`
        );
      }
      const globs = entries.map((g) => '/' + g);
      const skips = JSON.parse(readFileSync(skipPath, 'utf8')).skips;
      return (
        `export const modules = import.meta.glob(${JSON.stringify(globs)});\n` +
        `export const skips = ${JSON.stringify(skips)};\n`
      );
    },
  };
}

// `__GXT_CLASSIC_COMPONENTS__` (see rollup.config.mjs): true unless a run sets
// GXT_NATIVE=1 / EMBER_GXT_CLASSIC=0 to exercise the compat build with the
// classic-component emulation DCE'd. Unrelated to
// `EMBER_RENDER_BACKEND=gxt-native` (see nativeConfig(), where only the
// never-loaded manager.ts would read this flag).
const GXT_CLASSIC_COMPONENTS = !(
  process.env.GXT_NATIVE === '1' || process.env.EMBER_GXT_CLASSIC === '0'
);

function gxtModuleDedup() {
  // Ensure all GXT internal module imports resolve to the same real filesystem
  // path. Vite's dev server already follows symlinks for /@fs/ serving, so in
  // most cases this is a no-op. It provides a safety net for environments where
  // symlink resolution doesn't happen automatically.
  const gxtDistDir = resolve(projectRoot, 'node_modules/@lifeart/gxt/dist');
  let gxtRealDistDir;
  try {
    gxtRealDistDir = realpathSync(gxtDistDir);
  } catch {
    gxtRealDistDir = gxtDistDir;
  }
  // If dist dir and real dir are the same, no symlinks to resolve
  const isSymlinked = gxtDistDir !== gxtRealDistDir;
  return {
    name: 'gxt-module-dedup',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!isSymlinked) return; // No-op when not symlinked
      if (!importer || (!source.startsWith('./') && !source.startsWith('../'))) return;
      if (importer.startsWith('\0')) return;
      const importerPath = importer.split('?')[0].split('#')[0];
      let importerReal;
      try {
        importerReal = realpathSync(importerPath);
      } catch {
        importerReal = importerPath;
      }
      const resolvedPath = resolve(dirname(importerReal), source);
      let resolvedReal;
      try {
        resolvedReal = realpathSync(resolvedPath);
      } catch {
        resolvedReal = resolvedPath;
      }
      if (!resolvedReal.startsWith(gxtRealDistDir)) return;
      try {
        statSync(resolvedReal);
      } catch {
        return;
      }
      return resolvedReal;
    },
  };
}

function viteResolverBug() {
  const packageCache = new PackageCache(projectRoot);
  // https://github.com/vitejs/vite/issues/9731
  return {
    name: 'vite-resolver-bug',
    resolveId(imported, importer) {
      let packageName = getPackageName(imported);
      if (packageName && importer) {
        let owner = packageCache.ownerOfFile(importer);
        if (owner?.name === packageName) {
          // The workaround for a vite bug also hits an actual node bug:
          // passing `paths` to require.resolve to do the self-reference
          // resolution does not work.
          // https://github.com/nodejs/node/issues/47681
          //
          // So instead, a minimalist and incomplete implementation that's just
          // good enough for the features used here.
          let hit = owner.packageJSON.exports?.['.' + imported.slice(packageName.length)];
          if (hit) {
            return {
              id: resolve(owner.root, hit),
            };
          }
        }
      }
    },
  };
}
