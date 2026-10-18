#!/usr/bin/env node
// scripts/bundle-modern-app.mjs — modern-app bundle-size harness + per-source
// byte inventory.
//
// Builds smoke-tests/modern-app (a strict-mode `.gjs` Ember app: @glimmer/component
// class + template-only components, @tracked, trackedArray, a plain-function helper,
// {{on}} + a setModifierManager modifier, each/if/let, a service, router with 2 routes
// + LinkTo + {{outlet}}) three ways through the repo-root vite pipeline:
//
//   classic     classic Glimmer VM (templateTag + wire-format precompile)
//   gxt         GXT compat      (GXT_MODE=true EMBER_RENDER_BACKEND=gxt)
//   gxt-native  gxt NATIVE layer (EMBER_RENDER_BACKEND=gxt-native: classic source
//                                with __GXT_MODE__=false + the GXT_NATIVE_ALIASES
//                                boundary → gxt-backend/native/*; no compat bridge)
//
// and reports the shipped BOOT JS (entry chunk + transitive static imports, i.e.
// everything the page loads before first render; dynamic-import chunks are listed
// separately) as raw / gzip / brotli (Node zlib defaults, same as
// scripts/bundle-size-check.mjs). Every number includes @lifeart/gxt's own runtime
// (resolved from node_modules) and the app's code.
//
// Byte inventory: each boot file's (hidden) sourcemap attributes every MINIFIED
// output byte to its original source file; sources are grouped (gxt runtime chunk,
// @glimmer/<pkg>, gxt-backend file, metal area, runloop, routing, classic object
// model, @ember/component classic, …) and classified MODERN-NEEDED / LEGACY /
// VM-TO-REPLACE. Group brotli = brotli of the concatenation of that group's
// minified bytes (not additive across groups).
//
// Usage (repo root):
//   node scripts/bundle-modern-app.mjs                       # build + measure all 3
//   node scripts/bundle-modern-app.mjs --variants gxt-native  # subset
//   node scripts/bundle-modern-app.mjs --no-build             # measure existing dists
//   node scripts/bundle-modern-app.mjs --boot                 # + boot-check each variant
//   node scripts/bundle-modern-app.mjs --json out.json --inventory
//   node scripts/bundle-modern-app.mjs --variants gxt-native --assert-native
//                                     # fail if the native closure ships
//                                     # any Glimmer-VM / compat-bridge / runtime-
//                                     # template-compiler module (see FORBIDDEN_NATIVE)
//   node scripts/bundle-modern-app.mjs --variants gxt --assert-no-runtime-compiler
//                                     # fail if the precompiled compat app ships a
//                                     # template compiler module (gxt's compiler,
//                                     # @glimmer/syntax, @handlebars/parser,
//                                     # simple-html-tokenizer; see
//                                     # RUNTIME_COMPILER_MODULES)
//
// FROM-DIST variants (`--from-dist`): the same app built against a ROLLUP dist
// snapshot of ember-source — how apps consume ember — through
// smoke-tests/modern-app/vite.dist.config.mjs:
//
//   classic-dist     classic `npx rollup --config` dist; templates via content-tag
//                    + babel-plugin-ember-template-compilation (the dist's
//                    ember-template-compiler entry), i.e. wire format
//   gxt-native-dist  `EMBER_RENDER_BACKEND=gxt-native npx rollup --config` dist;
//                    templates via the gxt vite plugin under NATIVE_FLAGS;
//                    @lifeart/gxt from node_modules
//
//   node scripts/bundle-modern-app.mjs --from-dist --build-dists --boot [--flavor loose]
//     --build-dists: rm -rf dist + rollup per flavor (gxt-native first, classic
//       LAST so dist/ is left holding the classic build), each snapshotted to
//       smoke-tests/modern-app/dist/ember-dist/<flavor>/ (+ the @glimmer/component
//       package dist); package.json is restored if rollup's packageMeta rewrote it.
//     --assert-native on gxt-native-dist: scripts/assert-native-dist.mjs on the
//       snapshot, plus "every dist chunk the app's bundle pulled is inside the
//       asserted app closure", plus "the shipped code reads no build flag"
//       (NATIVE_BUILD_FLAGS).
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import {
  GXT_NATIVE_FORBIDDEN,
  NATIVE_BY_NAME_MODULE,
  NATIVE_DEBUGGER_MODULE,
  NATIVE_EACH_IN_MODULE,
  NATIVE_FLAGS,
  NATIVE_RENDER_TREE_MODULE,
  NATIVE_SIDE_EFFECT_MODULES,
} from './gxt-alias-map.mjs';

const EMBER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP_DIR = join(EMBER_ROOT, 'smoke-tests/modern-app');
const DIST_ROOT = join(APP_DIR, 'dist');
const VITE_BIN = join(EMBER_ROOT, 'node_modules/.bin/vite');

const SNAPSHOT_ROOT = join(DIST_ROOT, 'ember-dist');
const ROLLUP_BIN = join(EMBER_ROOT, 'node_modules/.bin/rollup');
const VARIANTS = {
  classic: { GXT_MODE: undefined, EMBER_RENDER_BACKEND: undefined },
  gxt: { GXT_MODE: 'true', EMBER_RENDER_BACKEND: 'gxt' },
  'gxt-native': { GXT_MODE: undefined, EMBER_RENDER_BACKEND: 'gxt-native' },
  'classic-dist': {
    GXT_MODE: undefined,
    EMBER_RENDER_BACKEND: undefined,
    MODERN_APP_DIST_FLAVOR: 'classic',
    MODERN_APP_EMBER_DIST: join(SNAPSHOT_ROOT, 'classic'),
  },
  'gxt-native-dist': {
    GXT_MODE: undefined,
    EMBER_RENDER_BACKEND: undefined,
    MODERN_APP_DIST_FLAVOR: 'gxt-native',
    MODERN_APP_EMBER_DIST: join(SNAPSHOT_ROOT, 'gxt-native'),
  },
};
const isDistVariant = (variant) => variant.endsWith('-dist');
// rollup env per dist flavor (EMBER_RENDER_BACKEND; unset = classic)
const ROLLUP_FLAVORS = { classic: undefined, 'gxt-native': 'gxt-native' };

// ---------------------------------------------------------------- CLI
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, dflt) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : dflt;
};
const fromDist = flag('--from-dist');
const variants = opt(
  '--variants',
  fromDist ? 'classic-dist,gxt-native-dist' : 'classic,gxt,gxt-native'
).split(',');
for (const v of variants) {
  if (!VARIANTS[v]) {
    console.error(`unknown variant ${v}; expected one of ${Object.keys(VARIANTS).join(', ')}`);
    process.exit(2);
  }
}
const doBuild = !flag('--no-build');
const doBuildDists = flag('--build-dists');
const doBoot = flag('--boot');
const showInventory = flag('--inventory');
const assertNativeFlag = flag('--assert-native');
// A precompiled app compiles no template at runtime, so its closure must not
// carry the gxt template compiler (compat: only the entries an app compiles
// through at runtime load it).
const assertNoRuntimeCompilerFlag = flag('--assert-no-runtime-compiler');
const jsonOut = opt('--json', null);
const buildTimeoutMs = Number(opt('--build-timeout', '900')) * 1000;
// What only the class of gxt's SVG and MathML dom api has: the name it gives
// for the MathML namespace.
const FOREIGN_DOM_API_TEXT = 'mathml:dom-api';
const FOREIGN_DOM_API_RE = /(?<![\w-])mathml:dom-api/;
// strict (default): app/ — <template> .gjs, build-time compiled on every variant.
// loose: it also has an `<svg>` in a template and renders into an SVG element
// of the page, the one app with SVG or MathML elements.
// loose: app-loose/ — same app with resolver-mode precompileTemplate() templates
// (wire-format at build time on classic, RUNTIME-compiled on gxt).
// lists: app-lists/ — a small app with a list keyed by position and an
// each-in, the two list shapes that need gxt's item reference runtime
// (`@lifeart/gxt/item-references`); the strict and loose apps have neither.
// mount: app-mount/ — a small app that mounts a routeless engine with
// `{{mount}}`, the one template shape whose compiled module imports the
// keyword's module of the gxt-native dist; no other app has it.
const flavor = opt('--flavor', 'strict');
if (flavor !== 'strict' && flavor !== 'loose' && flavor !== 'lists' && flavor !== 'mount') {
  console.error(`unknown --flavor ${flavor}; expected strict | loose | lists | mount`);
  process.exit(2);
}
const tagOf = (variant) => (flavor === 'strict' ? variant : `${variant}-${flavor}`);

const log = (msg) => process.stdout.write(`[bundle-modern-app] ${msg}\n`);

// ---------------------------------------------------------------- build
function buildVariant(variant) {
  const env = { ...process.env, EMBER_ENV: 'production', MODERN_APP_FLAVOR: flavor };
  for (const [k, v] of Object.entries(VARIANTS[variant])) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  mkdirSync(DIST_ROOT, { recursive: true });
  const logFile = join(DIST_ROOT, `${tagOf(variant)}-build.log`);
  log(
    `building ${tagOf(variant)} (timeout ${buildTimeoutMs / 1000}s, log ${relative(EMBER_ROOT, logFile)})`
  );
  const t0 = Date.now();
  const config = isDistVariant(variant) ? 'vite.dist.config.mjs' : 'vite.config.mjs';
  const r = spawnSync(
    VITE_BIN,
    ['build', '--config', join(APP_DIR, config), '--mode', 'production'],
    {
      cwd: EMBER_ROOT,
      env,
      encoding: 'utf8',
      timeout: buildTimeoutMs,
      maxBuffer: 256 << 20,
    }
  );
  writeFileSync(logFile, `${r.stdout ?? ''}\n${r.stderr ?? ''}`);
  if (r.error || r.status !== 0) {
    throw new Error(
      `${variant} build failed (status ${r.status}, ${r.error?.code ?? r.signal ?? ''}); see ${logFile}`
    );
  }
  log(`built ${variant} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

// Recursive directory copy (fs.cpSync is experimental before Node 22.3).
function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else copyFileSync(src, dst);
  }
}

// A snapshot is shaped like a published package's dist (`<mode>/packages/…`,
// `glimmer-component/`). Its package.json carries ember-source's own
// `sideEffects` (the repo package.json's, `./dist/<mode>/…` → `./<mode>/…`), so
// the app bundle tree-shakes the snapshot the way an app tree-shakes the
// installed package. Without it the repo package.json is the nearest one, its
// `./dist/…` patterns match nothing here, and every module (ext/rsvp's RSVP
// run-loop wiring included) would read as side-effect free. @glimmer/component
// declares no `sideEffects`, so all of its modules count.
function snapshotPackageJson(rootPackageJson) {
  const { sideEffects } = JSON.parse(rootPackageJson.toString('utf8'));
  const own = Array.isArray(sideEffects)
    ? sideEffects.map((p) => p.replace(/^\.\/dist\//, './'))
    : sideEffects === false
      ? []
      : null;
  const pkg = {
    name: 'ember-dist-snapshot',
    private: true,
    type: 'module',
    // As the gxt-native package lists them: the entries of that dist that a
    // compiled template imports for their side effect only.
    sideEffects:
      own === null
        ? true
        : [
            ...own,
            './glimmer-component/**',
            ...NATIVE_SIDE_EFFECT_MODULES.map((module) => `./*/packages/${module}.js`),
          ],
  };
  return JSON.stringify(pkg, null, 2) + '\n';
}

// rm -rf dist + `npx rollup --config` per flavor, snapshotted for the from-dist
// variants. gxt-native first, classic LAST (dist/ is left holding the classic
// build). Rollup's packageMeta rewrites package.json `renamed-modules` for
// non-classic entry maps: restore the original bytes afterwards.
function buildDists(requested) {
  const order = [...requested.filter((f) => f !== 'classic'), 'classic'];
  const pkgPath = join(EMBER_ROOT, 'package.json');
  const pkgBefore = readFileSync(pkgPath);
  try {
    for (const flavor of order) {
      const env = { ...process.env };
      delete env.GXT_MODE;
      if (ROLLUP_FLAVORS[flavor]) env.EMBER_RENDER_BACKEND = ROLLUP_FLAVORS[flavor];
      else delete env.EMBER_RENDER_BACKEND;
      rmSync(join(EMBER_ROOT, 'dist'), { recursive: true, force: true });
      mkdirSync(DIST_ROOT, { recursive: true });
      const logFile = join(DIST_ROOT, `rollup-${flavor}.log`);
      log(`rollup ${flavor} dist (log ${relative(EMBER_ROOT, logFile)})`);
      const t0 = Date.now();
      const r = spawnSync(ROLLUP_BIN, ['--config'], {
        cwd: EMBER_ROOT,
        env,
        encoding: 'utf8',
        timeout: buildTimeoutMs,
        maxBuffer: 256 << 20,
      });
      writeFileSync(logFile, `${r.stdout ?? ''}\n${r.stderr ?? ''}`);
      if (r.error || r.status !== 0) {
        throw new Error(`rollup ${flavor} failed (status ${r.status}); see ${logFile}`);
      }
      const snapshot = join(SNAPSHOT_ROOT, flavor);
      rmSync(snapshot, { recursive: true, force: true });
      copyDir(join(EMBER_ROOT, 'dist'), snapshot);
      copyDir(
        join(EMBER_ROOT, 'packages/@glimmer/component/dist'),
        join(snapshot, 'glimmer-component')
      );
      writeFileSync(join(snapshot, 'package.json'), snapshotPackageJson(pkgBefore));
      log(
        `built ${flavor} dist in ${((Date.now() - t0) / 1000).toFixed(1)}s → ${relative(EMBER_ROOT, snapshot)}`
      );
    }
  } finally {
    if (!readFileSync(pkgPath).equals(pkgBefore)) {
      writeFileSync(pkgPath, pkgBefore);
      log('restored package.json (rollup packageMeta rewrote renamed-modules)');
    }
  }
}

function bootCheck(variant) {
  const out = join(DIST_ROOT, `${tagOf(variant)}-boot.json`);
  const r = spawnSync(
    process.execPath,
    [
      join(APP_DIR, 'boot-check.mjs'),
      join(DIST_ROOT, tagOf(variant)),
      '--flavor',
      flavor,
      // The compat backend: see boot-check.mjs.
      ...(variant === 'gxt' ? ['--compat'] : []),
      '--json',
      out,
    ],
    { cwd: EMBER_ROOT, encoding: 'utf8', timeout: 180_000 }
  );
  if (r.error) throw new Error(`${variant} boot-check did not run: ${r.error.message}`);
  const summary = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null;
  return {
    ok: r.status === 0,
    browser: summary?.browser ?? null,
    passed: summary?.passed ?? 0,
    total: summary?.total ?? 0,
    firstFailure: summary?.checks.find((c) => !c.ok) ?? null,
    firstPageError: summary?.pageErrors[0]?.split('\n')[0] ?? null,
  };
}

// ---------------------------------------------------------------- boot set
function bootFiles(variant) {
  const dir = join(DIST_ROOT, tagOf(variant));
  const stats = JSON.parse(
    readFileSync(join(DIST_ROOT, `${tagOf(variant)}-stats`, 'bundle-stats.json'), 'utf8')
  );
  const byName = new Map(stats.chunks.map((c) => [c.fileName, c]));
  const htmlFile = readdirSync(dir).find((f) => f.endsWith('.html'));
  const html = readFileSync(join(dir, htmlFile), 'utf8');
  const roots = [...html.matchAll(/<script[^>]*type="module"[^>]*src="\.?\/?([^"]+)"/g)].map(
    (m) => m[1]
  );
  const boot = new Set();
  const visit = (name) => {
    if (boot.has(name)) return;
    boot.add(name);
    for (const dep of byName.get(name)?.imports ?? []) visit(dep);
  };
  roots.forEach(visit);
  const lazy = stats.chunks.map((c) => c.fileName).filter((f) => !boot.has(f));
  return { dir, boot: [...boot], lazy, roots };
}

const sizes = (buf) => ({
  raw: buf.byteLength,
  gz: gzipSync(buf).byteLength,
  br: brotliCompressSync(buf).byteLength,
});

// ---------------------------------------------------------------- sourcemaps
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64MAP = new Int8Array(128).fill(-1);
for (let i = 0; i < B64.length; i++) B64MAP[B64.charCodeAt(i)] = i;

// Returns per generated line an array of [genCol, srcIdx] (srcIdx -1 = unmapped).
function decodeMappings(mappings) {
  const lines = [];
  let line = [];
  let srcIdx = 0;
  let i = 0;
  const n = mappings.length;
  let genCol = 0;
  const field = () => {
    let value = 0;
    let shift = 0;
    for (;;) {
      const d = B64MAP[mappings.charCodeAt(i++)];
      if (d < 0) throw new Error(`bad base64 VLQ at ${i - 1}`);
      value += (d & 31) << shift;
      if (!(d & 32)) break;
      shift += 5;
    }
    return value & 1 ? -(value >>> 1) : value >>> 1;
  };
  while (i < n) {
    const c = mappings.charCodeAt(i);
    if (c === 59 /* ; */) {
      lines.push(line);
      line = [];
      genCol = 0;
      i++;
      continue;
    }
    if (c === 44 /* , */) {
      i++;
      continue;
    }
    genCol += field();
    let fields = 1;
    let seg = [genCol, -1];
    while (i < n && mappings.charCodeAt(i) !== 44 && mappings.charCodeAt(i) !== 59) {
      const v = field();
      fields++;
      if (fields === 2) {
        srcIdx += v;
        seg[1] = srcIdx;
      }
      // fields 3/4 (src line/col) and 5 (name) are cumulative but unused here
      // except that they must be consumed; their running values are irrelevant.
    }
    line.push(seg);
  }
  lines.push(line);
  return lines;
}

// Attribute every byte of `code` to a source path (or '(unmapped)').
function attribute(code, map, mapDir) {
  const lines = decodeMappings(map.mappings);
  const sources = map.sources.map((s) => resolve(mapDir, map.sourceRoot || '', s));
  const parts = new Map(); // source -> array of minified substrings
  const push = (src, s) => {
    if (!s) return;
    let arr = parts.get(src);
    if (!arr) parts.set(src, (arr = []));
    arr.push(s);
  };
  const codeLines = code.split('\n');
  for (let ln = 0; ln < codeLines.length; ln++) {
    const text = codeLines[ln];
    const segs = lines[ln] ?? [];
    let cursor = 0;
    if (segs.length === 0 || segs[0][0] > 0) {
      push('(unmapped)', text.slice(0, segs.length ? segs[0][0] : text.length));
    }
    for (let k = 0; k < segs.length; k++) {
      const start = segs[k][0];
      const end = k + 1 < segs.length ? segs[k + 1][0] : text.length;
      push(segs[k][1] >= 0 ? sources[segs[k][1]] : '(unmapped)', text.slice(start, end));
      cursor = end;
    }
    if (ln < codeLines.length - 1) push('(unmapped)', '\n');
    void cursor;
  }
  return parts;
}

// ---------------------------------------------------------------- classification
const GXT_REPO_HINT = /(^|\/)glimmer-next\/|\/@lifeart\/gxt\//;
function normalize(abs) {
  if (abs === '(unmapped)') return abs;
  // from-dist variants: the shipped bytes map to the ember DIST files
  let d = abs.match(/\/ember-dist\/[^/]+\/(?:prod|dev)\/(.*)$/);
  if (d) return `ember-dist:${d[1]}`;
  d = abs.match(/\/ember-dist\/[^/]+\/glimmer-component\/(.*)$/);
  if (d) return `ember-dist:@glimmer/component/${d[1]}`;
  let m = abs.match(/(?:glimmer-next|@lifeart\/gxt)\/(dist\/.*)$/);
  if (m && GXT_REPO_HINT.test(abs)) return `gxt:${m[1]}`;
  m = abs.match(/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)\/(.*)$/);
  if (m && !abs.startsWith(EMBER_ROOT + sep + 'packages')) return `npm:${m[1]}/${m[2]}`;
  return relative(EMBER_ROOT, abs);
}

const M = 'MODERN-NEEDED';
const L = 'LEGACY';
const V = 'VM-TO-REPLACE';
// Ordered rules: first match wins. [regex over normalized path, group, class, note]
const RULES = [
  [/^\(unmapped\)$/, 'unmapped (bundle glue / newlines)', M],
  // from-dist variants: dist-chunk granularity (the dist ships no sourcemaps)
  [/^ember-dist:packages\/shared-chunks\//, 'ember dist: shared chunks', M],
  [/^ember-dist:@glimmer\/component\//, 'ember dist: @glimmer/component package', M],
  [/^ember-dist:packages\/((?:@[^/]+\/)?[^/]+)/, (m) => `ember dist: ${m[1]}`, M],
  [/^smoke-tests\/modern-app\//, 'app code', M],
  // ---- @lifeart/gxt runtime (dist chunks; gxt ships no sourcemaps -> chunk granularity)
  [/^gxt:dist\/dom-/, 'gxt: dom chunk (render core, $_tag/$_c/$_if/$_each, list)', M],
  [/^gxt:dist\/vm-/, 'gxt: vm chunk (cells/formulas/opcodes reactivity)', M],
  [
    // The compiler chunk shared by gxt.compiler / gxt.runtime-compiler is named
    // after its first module: `compile-*` up to gxt 0.0.81, `flags-*`
    // (plugins/flags.ts) since 0.0.82.
    /^gxt:dist\/(compile-|flags-|gxt\.runtime-compiler)/,
    'gxt: RUNTIME template compiler (compile chunk + runtime-compiler entry)',
    L,
  ],
  [
    /^gxt:dist\/gxt\.glimmer-compat/,
    'gxt: glimmer-compat kit (validator/reference/destroyable primitives)',
    V,
  ],
  [/^gxt:dist\/rehydration-/, 'gxt: rehydration (SSR)', L],
  [/^gxt:dist\//, 'gxt: other (index, symbols, unique-id, capture-render-tree, suspense-utils)', M],
  // ---- npm deps
  [
    /^npm:@glimmer\/syntax\/|^packages\/@glimmer\/syntax\//,
    'template compiler: @glimmer/syntax',
    L,
  ],
  [
    /^npm:@handlebars\/parser|^packages\/@handlebars\/parser\/|^npm:simple-html-tokenizer/,
    'template compiler: @handlebars/parser + simple-html-tokenizer',
    L,
  ],
  [
    /^npm:backburner\.js|^packages\/@ember\/runloop\//,
    'runloop (@ember/runloop + backburner.js)',
    M,
  ],
  [/^npm:rsvp\/|^packages\/rsvp\//, 'rsvp', M],
  [
    /^npm:(route-recognizer|dag-map)\/|^packages\/router_js\//,
    'routing deps (router_js, route-recognizer, dag-map)',
    M,
  ],
  [/^npm:decorator-transforms\//, 'decorator-transforms runtime', M],
  [/^npm:ember-strict-application-resolver\//, 'app code', M],
  // ---- ember gxt-backend
  [/gxt-backend\/native\//, 'gxt-backend/native: native layer', M],
  [
    /gxt-backend\/compile\.ts$/,
    'gxt-backend: compile.ts (runtime render layer + runtime compile)',
    V,
  ],
  [
    /gxt-backend\/manager\.ts$/,
    'gxt-backend: manager.ts (manager protocol + classic emulation)',
    V,
  ],
  [
    /gxt-backend\/(validator|reference|destroyable)[^/]*\.ts$/,
    'gxt-backend: validator/reference/destroyable shims',
    V,
  ],
  [
    /gxt-backend\/ember-gxt-wrappers\.ts$/,
    'gxt-backend: ember-gxt-wrappers ($_tag/$_c/$_maybeHelper bridge)',
    V,
  ],
  [/gxt-backend\/gxt-bridge\.ts$/, 'gxt-backend: gxt-bridge registry', V],
  [
    /gxt-backend\/(ast-transforms|template-syntax|ember-template-compiler|glimmer-syntax)\.ts$/,
    'gxt-backend: runtime-compile support',
    L,
  ],
  [/gxt-backend\//, 'gxt-backend: other (helper-manager, stubs, outlet .gts, utils)', V],
  // ---- @glimmer/* (in-repo vendored VM)
  [
    /^packages\/@glimmer\/(component|tracking|owner|env)\//,
    '@glimmer/component|tracking|owner|env (public API)',
    M,
  ],
  [
    /^packages\/@glimmer\/validator\/lib\/collections\//,
    'tracked collections (@glimmer/validator/lib/collections, VM-free)',
    M,
  ],
  [/^packages\/@glimmer\/([^/]+)\//, (m) => `@glimmer/${m[1]}`, V],
  // ---- metal
  [
    /^packages\/@ember\/-internals\/metal\/lib\/(tracked|tags|cache|cached|chain-tags|computed_cache)\.ts$/,
    'metal: tracked/tags/cache (VM tag protocol)',
    V,
  ],
  [
    /^packages\/@ember\/-internals\/metal\/lib\/(computed|alias|observer|mixin|events|each_proxy_events|array_events|array|libraries|namespace_search|decorator|expand_properties|dependent_keys)\.ts$/,
    'metal: computed/alias/observers/mixins/events/array (legacy reactivity)',
    L,
  ],
  [/^packages\/@ember\/-internals\/metal\//, 'metal: get/set/property infra + injection', M],
  // ---- classic object model
  [
    /^packages\/@ember\/object\/(core|index)\.ts$/,
    'classic object model: CoreObject/EmberObject (framework base classes)',
    M,
  ],
  [
    /^packages\/@ember\/object\/|^packages\/@ember\/-internals\/runtime\/|^packages\/@ember\/(array|enumerable)\//,
    'classic object model: mixins/Observable/Evented/proxies/EmberArray',
    L,
  ],
  // ---- classic component + views
  [
    /^packages\/@ember\/component\/index\.ts$|^packages\/@ember\/-internals\/views\/|^packages\/@ember\/-internals\/glimmer\/lib\/(component\.ts|component-managers\/curly\.ts|views\/)/,
    '@ember/component classic + views (Component/CoreView/EventDispatcher/curly manager)',
    L,
  ],
  [
    /^packages\/@ember\/-internals\/glimmer\/lib\/(components\/(input|textarea|abstract-input)|templates\/(input|textarea))\.ts$/,
    '@ember/-internals/glimmer: Input/Textarea built-ins',
    M,
  ],
  [
    /^packages\/@ember\/-internals\/glimmer\/lib\/(components\/(link-to|internal)|templates\/link-to)\.ts$/,
    '@ember/-internals/glimmer: LinkTo built-in (+ internal component base)',
    M,
  ],
  [
    /^packages\/@ember\/-internals\/glimmer\/lib\/(helpers|modifiers)\//,
    '@ember/-internals/glimmer: helpers/modifiers',
    M,
  ],
  [
    /^packages\/@ember\/-internals\/glimmer\//,
    '@ember/-internals/glimmer: renderer/resolver/managers/outlet+root templates/syntax/utils',
    V,
  ],
  // ---- routing / app infra
  [/^packages\/@ember\/(routing|-internals\/routing)\//, 'routing (@ember/routing)', M],
  [
    /^packages\/@ember\/(reactive|destroyable|helper|modifier|template|template-factory|template-compilation)\//,
    'modern public API modules (@ember/reactive|destroyable|helper|modifier|template*)',
    M,
  ],
  [
    /^packages\/@ember\/(application|engine|-internals\/container|owner|-internals\/owner|service|controller)\//,
    'app infra: application/engine/container/owner/service/controller',
    M,
  ],
  [
    /^packages\/@ember\/(debug|instrumentation|-internals\/(environment|browser-environment|error-handling|deprecations))\//,
    'debug/instrumentation/environment',
    M,
  ],
  [/^packages\/@ember\/(utils|-internals\/(utils|meta|string))\//, 'utils/meta', M],
  [/^packages\//, 'other ember packages', M],
];
function classify(path) {
  for (const [re, group, cls] of RULES) {
    const m = path.match(re);
    if (m) return { group: typeof group === 'function' ? group(m) : group, cls };
  }
  return { group: 'other', cls: M };
}

function inventory(variant, files) {
  const groups = new Map(); // group -> {cls, parts[], raw}
  const perSource = new Map(); // path -> raw
  const shippedAbs = new Map(); // absolute source path -> minified bytes
  for (const file of files) {
    const code = readFileSync(file, 'utf8');
    const mapFile = `${file}.map`;
    if (!existsSync(mapFile)) throw new Error(`missing sourcemap ${mapFile}`);
    const parts = attribute(code, JSON.parse(readFileSync(mapFile, 'utf8')), dirname(mapFile));
    for (const [src, arr] of parts) {
      const path = normalize(src);
      const { group, cls } = classify(path);
      const text = arr.join('');
      const raw = Buffer.byteLength(text);
      perSource.set(path, (perSource.get(path) ?? 0) + raw);
      shippedAbs.set(src, (shippedAbs.get(src) ?? 0) + raw);
      let g = groups.get(group);
      if (!g) groups.set(group, (g = { group, cls, parts: [], raw: 0 }));
      g.parts.push(text);
      g.raw += raw;
    }
  }
  const rows = [...groups.values()]
    .map((g) => ({
      group: g.group,
      cls: g.cls,
      raw: g.raw,
      br: brotliCompressSync(Buffer.from(g.parts.join(''))).byteLength,
    }))
    .sort((a, b) => b.raw - a.raw);
  const byClass = {};
  for (const r of rows) {
    const c = (byClass[r.cls] ??= { raw: 0, brSum: 0 });
    c.raw += r.raw;
    c.brSum += r.br;
  }
  const topSources = [...perSource.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);
  return { variant, rows, byClass, topSources, shippedAbs };
}

// ---------------------------------------------------------------- --assert-native
// The native app closure must not contain the Glimmer VM, the compat bridge, the classic VM
// renderer, or the runtime template compiler. Patterns (shared with the rollup
// dist assertion, scripts/assert-native-dist.mjs) match absolute module ids
// (rollup) and absolute sourcemap sources.
const FORBIDDEN_NATIVE = GXT_NATIVE_FORBIDDEN;

// Build flags that the build of a native app replaces with their values: the
// flags of gxt's compiler and runtime (the native ones and the ones the gxt
// plugin defaults), the constants Ember's own dist build inlines, and Ember's
// classic-features flag, which the package's Vite preset defines as false for
// an app that does not set it. The name of one in the shipped code is a read
// that nothing folded, with every branch behind it still in the bundle.
const NATIVE_BUILD_FLAGS = [
  ...Object.keys(NATIVE_FLAGS),
  'IS_DEV_MODE',
  'IS_GLIMMER_COMPAT_MODE',
  'RUN_EVENT_DESTRUCTORS_FOR_SCOPED_NODES',
  'SUPPORT_SHADOW_DOM',
  'REACTIVE_MODIFIERS',
  'WITH_CONTEXT_API',
  'WITH_TYPE_CHECKER_HINTS',
  '__GXT_MODE__',
  '__GXT_CLASSIC_COMPONENTS__',
  'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES',
];

const shortId = (id) =>
  id
    .replace(/^\0/, '')
    .replace(/^.*?\/(packages|smoke-tests|glimmer-next|node_modules)\//, '$1/')
    .replace(/node_modules\/\.pnpm\/[^/]+\/node_modules\//, 'nm/');

// Shortest importer chain from an app entry down to `id` (full importer graph
// from bundle-stats.json, incl. modules tree-shaken to nothing).
function importerChain(graph, id) {
  const isEntry = (x) => /modern-app\/(index\.html|loose\.html|app(-loose)?\/main\.js)/.test(x);
  const prev = new Map([[id, null]]);
  const queue = [id];
  let found = null;
  while (queue.length) {
    const x = queue.shift();
    if (isEntry(x)) {
      found = x;
      break;
    }
    for (const imp of graph[x] ?? []) {
      if (!prev.has(imp)) {
        prev.set(imp, x);
        queue.push(imp);
      }
    }
  }
  if (!found) return '(no path to the app entry in the importer graph)';
  const path = [];
  for (let x = found; x; x = prev.get(x)) path.push(shortId(x));
  return path.join(' > ');
}

function assertNative(result) {
  const stats = JSON.parse(
    readFileSync(join(DIST_ROOT, `${result.variant}-stats`, 'bundle-stats.json'), 'utf8')
  );
  const rendered = new Map(); // module id -> pre-minify rendered length
  for (const chunk of stats.chunks) {
    for (const [id, m] of Object.entries(chunk.modules)) rendered.set(id, m.len);
  }
  // from-dist: ember DIST files are checked against the dist manifest below
  // (a re-pointed entry like `packages/@glimmer/destroyable/index.js` IS the
  // native module, so source-path patterns must not judge dist file names).
  const distPrefix = result.variant.startsWith('gxt-native-dist')
    ? join(SNAPSHOT_ROOT, 'gxt-native') + sep
    : null;
  const why = (id) =>
    distPrefix && id.startsWith(distPrefix)
      ? undefined
      : FORBIDDEN_NATIVE.find(([re]) => re.test(id))?.[1];
  const violations = []; // shipped (minified) bytes > 0
  const preTerserOnly = []; // rollup kept it, terser dropped every byte
  const graphOnly = []; // in the import graph, rendered to 0 bytes by rollup
  const seen = new Set();
  for (const [src, bytes] of result.inventory.shippedAbs) {
    const reason = why(src);
    if (!reason || bytes === 0) continue;
    seen.add(src);
    violations.push({ id: src, reason, shipped: bytes, rendered: rendered.get(src) ?? 0 });
  }
  for (const id of Object.keys(stats.graph)) {
    const reason = why(id);
    if (!reason || seen.has(id)) continue;
    const len = rendered.get(id) ?? 0;
    (len > 0 ? preTerserOnly : graphOnly).push({ id, reason, shipped: 0, rendered: len });
  }
  // The item reference runtime (`@lifeart/gxt/item-references`) ships only
  // with a template that keys a list by position or renders `{{#each-in}}`,
  // installed by that template: the `lists` flavor has both, the strict and
  // loose apps neither. Checked both ways.
  const itemRefsChunks = Object.keys(stats.graph).filter(
    (id) =>
      /@lifeart\/gxt\/dist\/gxt\.item-references\.es\.js$/.test(id) && (rendered.get(id) ?? 0) > 0
  );
  if (result.flavor === 'lists' && itemRefsChunks.length === 0) {
    violations.push({
      id: '@lifeart/gxt/item-references',
      reason:
        'the lists flavor keys a list by position and renders {{#each-in}}, but the item reference runtime is not in its closure',
      shipped: 0,
      rendered: 0,
    });
  }
  if (result.flavor !== 'lists') {
    for (const id of itemRefsChunks) {
      violations.push({
        id,
        reason:
          'the item reference runtime ships although no template keys a list by position or renders {{#each-in}}',
        shipped: 0,
        rendered: rendered.get(id) ?? 0,
      });
    }
  }
  console.log(
    `[assert-native] ${result.variant}: item reference runtime in the closure: ${itemRefsChunks.length ? 'yes' : 'no'} (flavor ${result.flavor}: ${result.flavor === 'lists' ? 'required' : 'forbidden'})`
  );
  // gxt's SVG and MathML dom api ships only with a template that has an SVG
  // or MathML element: the module of such a template imports the entry that
  // registers it for an element outside a template
  // (`@lifeart/gxt/foreign-dom`), and an `<svg>` of a template creates it.
  // The `loose` flavor has an `<svg>` and renders a `<rect>` into an SVG
  // element of the page, no other app has such an element. Checked both ways,
  // by the entry and by the text only that api's class has.
  const foreignDomChunks = Object.keys(stats.graph).filter(
    (id) => /@lifeart\/gxt\/dist\/gxt\.foreign-dom\.es\.js$/.test(id) && (rendered.get(id) ?? 0) > 0
  );
  const foreignDomFiles = result.files.filter((file) =>
    FOREIGN_DOM_API_RE.test(readFileSync(join(DIST_ROOT, result.variant, file), 'utf8'))
  );
  if (result.flavor === 'loose') {
    if (foreignDomChunks.length === 0) {
      violations.push({
        id: '@lifeart/gxt/foreign-dom',
        reason:
          'the loose flavor has SVG elements in a template, but the entry that registers the SVG and MathML dom api is not in its closure',
        shipped: 0,
        rendered: 0,
      });
    }
    if (foreignDomFiles.length === 0) {
      violations.push({
        id: FOREIGN_DOM_API_TEXT,
        reason:
          'the loose flavor has SVG elements in a template, but the SVG and MathML dom api is not in its shipped code',
        shipped: 0,
        rendered: 0,
      });
    }
  } else {
    for (const id of foreignDomChunks) {
      violations.push({
        id,
        reason:
          'the entry that registers the SVG and MathML dom api ships although no template has an SVG or MathML element',
        shipped: 0,
        rendered: rendered.get(id) ?? 0,
      });
    }
    for (const file of foreignDomFiles) {
      violations.push({
        id: `${file}: ${FOREIGN_DOM_API_TEXT}`,
        reason:
          'the SVG and MathML dom api ships although no template has an SVG or MathML element',
        shipped: 0,
        rendered: 0,
      });
    }
  }
  console.log(
    `[assert-native] ${result.variant}: SVG and MathML dom api in the closure: entry ${foreignDomChunks.length ? 'yes' : 'no'}, class ${foreignDomFiles.length ? 'yes' : 'no'} (flavor ${result.flavor}: ${result.flavor === 'loose' ? 'required' : 'forbidden'})`
  );
  // The `{{mount}}` keyword's module (the dist entry a compiled template
  // imports `$_mount` from) ships only with a template that uses the keyword:
  // the `mount` flavor has one, no other app does. Checked both ways.
  const mountModules = Object.keys(stats.graph).filter(
    (id) =>
      /@ember\/-internals\/gxt-backend\/native\/mount\.js$/.test(id) && (rendered.get(id) ?? 0) > 0
  );
  if (result.flavor === 'mount' && mountModules.length === 0) {
    violations.push({
      id: '@ember/-internals/gxt-backend/native/mount',
      reason: 'the mount flavor uses {{mount}}, but the keyword module is not in its closure',
      shipped: 0,
      rendered: 0,
    });
  }
  if (result.flavor !== 'mount') {
    for (const id of mountModules) {
      violations.push({
        id,
        reason: 'the {{mount}} keyword module ships although no template uses the keyword',
        shipped: 0,
        rendered: rendered.get(id) ?? 0,
      });
    }
  }
  const mountBytes = mountModules.map(
    (id) =>
      `${fmt(result.inventory.shippedAbs.get(id) ?? 0)} B (min), ${fmt(rendered.get(id) ?? 0)} B (pre-minify)`
  );
  console.log(
    `[assert-native] ${result.variant}: {{mount}} keyword module in the closure: ${mountModules.length ? `yes, ${mountBytes.join('; ')}` : 'no'} (flavor ${result.flavor}: ${result.flavor === 'mount' ? 'required' : 'forbidden'})`
  );
  // The module of the keywords `mut`, `readonly` and `unbound` (the dist
  // entry a compiled template that calls one imports the helper from) ships
  // only with a template that calls one, and no template of these apps does.
  // Neither does the trace of an argument's getter that `mut` sets a path
  // with (native/settable-arguments.ts), which only that module and
  // `<Input>` / `<Textarea>` import.
  const keywordModules = Object.keys(stats.graph).filter(
    (id) =>
      /@ember\/-internals\/gxt-backend\/native\/keywords\.js$/.test(id) &&
      (rendered.get(id) ?? 0) > 0
  );
  for (const id of keywordModules) {
    violations.push({
      id,
      reason:
        'the module of the keywords `mut`, `readonly` and `unbound` ships although no template calls one',
      shipped: 0,
      rendered: rendered.get(id) ?? 0,
    });
  }
  if (distPrefix) {
    const prodDir = join(distPrefix, 'prod');
    const { chunks } = JSON.parse(readFileSync(join(prodDir, 'gxt-native-manifest.json'), 'utf8'));
    const traceChunks = Object.entries(chunks)
      .filter(([, chunk]) =>
        Object.keys(chunk.modules).some((id) =>
          /gxt-backend\/native\/(keywords|settable-arguments)\.ts$/.test(id)
        )
      )
      .map(([file]) => join(prodDir, file));
    if (traceChunks.length === 0) {
      violations.push({
        id: '@ember/-internals/gxt-backend/native/keywords',
        reason: 'no chunk of the dist holds the keywords `mut`, `readonly` and `unbound`',
        shipped: 0,
        rendered: 0,
      });
    }
    for (const id of traceChunks.filter((chunk) => (rendered.get(chunk) ?? 0) > 0)) {
      violations.push({
        id,
        reason:
          'the keywords `mut`, `readonly` and `unbound`, or the trace `mut` sets a path with, ship although no template calls one',
        shipped: 0,
        rendered: rendered.get(id) ?? 0,
      });
    }
    console.log(
      `[assert-native] ${result.variant}: keywords \`mut\` / \`readonly\` / \`unbound\` in the closure: ${keywordModules.length ? 'yes' : 'no'} (forbidden: no template of the app calls one; the dist holds them and the trace in ${traceChunks.map((id) => relative(prodDir, id)).join(', ') || 'no chunk'})`
    );
  }
  // No build flag is read in the shipped code of an app built from a dist
  // (the from-source variants read Ember's classic-features flag from the
  // environment, as the repo's test pages do).
  if (distPrefix) {
    const unfolded = [];
    for (const file of result.files) {
      const code = readFileSync(join(DIST_ROOT, result.variant, file), 'utf8');
      for (const flag of NATIVE_BUILD_FLAGS) {
        const reads = code.match(new RegExp(`(?<![\\w$])${flag}(?![\\w$])`, 'g'));
        if (reads !== null) unfolded.push({ file, flag, reads: reads.length });
      }
    }
    for (const { file, flag, reads } of unfolded) {
      violations.push({
        id: `${file}: ${flag}`,
        reason: `the build flag is read ${reads} time(s) in the shipped code: the build did not replace it with its value`,
        shipped: 0,
        rendered: 0,
      });
    }
    console.log(
      `[assert-native] ${result.variant}: build flags read in the shipped code: ${unfolded.length ? unfolded.map(({ flag, reads }) => `${flag} (${reads})`).join(', ') : 'none'} (forbidden: ${NATIVE_BUILD_FLAGS.length} flag names checked)`
    );
  }
  // `<Input>` and `<Textarea>` (the classic classes and their native
  // templates) ship only with an app that imports them, and none of these
  // apps does. From a dist they are the chunks that hold the classes, which
  // the dist manifest names.
  if (distPrefix) {
    const prodDir = join(distPrefix, 'prod');
    const { chunks } = JSON.parse(readFileSync(join(prodDir, 'gxt-native-manifest.json'), 'utf8'));
    const builtInChunks = Object.entries(chunks)
      .filter(([, chunk]) =>
        Object.keys(chunk.modules).some((id) =>
          /glimmer\/lib\/components\/(abstract-input|input|textarea)\.ts$/.test(id)
        )
      )
      .map(([file]) => join(prodDir, file));
    if (builtInChunks.length === 0) {
      violations.push({
        id: '@ember/-internals/glimmer/lib/components/input',
        reason: 'no chunk of the dist holds the `<Input>` / `<Textarea>` classes',
        shipped: 0,
        rendered: 0,
      });
    }
    // Each of the two classes is in a file of its own: an app that imports
    // one does not ship the other.
    const holders = (name) =>
      Object.entries(chunks)
        .filter(([, chunk]) =>
          Object.keys(chunk.modules).some((id) => id.endsWith(`/glimmer/lib/components/${name}.ts`))
        )
        .map(([file]) => file);
    const shared = holders('input').filter((file) => holders('textarea').includes(file));
    for (const file of shared) {
      violations.push({
        id: file,
        reason:
          'one file of the dist holds both `<Input>` and `<Textarea>`: an app that imports one would ship the other',
        shipped: 0,
        rendered: 0,
      });
    }
    const pulled = builtInChunks.filter((id) => (rendered.get(id) ?? 0) > 0);
    for (const id of pulled) {
      violations.push({
        id,
        reason: '`<Input>` / `<Textarea>` ship although no file of the app imports them',
        shipped: 0,
        rendered: rendered.get(id) ?? 0,
      });
    }
    console.log(
      `[assert-native] ${result.variant}: \`<Input>\` / \`<Textarea>\` in the closure: ${pulled.length ? 'yes' : 'no'} (forbidden: no file of the app imports them; the dist holds them in ${builtInChunks.map((id) => relative(prodDir, id)).join(', ') || 'no chunk'})`
    );
  }
  // `<LinkTo>` (the class, with the base of Ember's internal components, and
  // its template) ships only with an app that has a link: the strict app
  // imports it from `@ember/routing`, and the templates of the loose app
  // write the tag, which the build gives them (loose-built-ins.mjs). The
  // mount and lists apps have no link. Nothing registers the component by
  // name. Checked both ways.
  if (distPrefix) {
    const prodDir = join(distPrefix, 'prod');
    const { chunks } = JSON.parse(readFileSync(join(prodDir, 'gxt-native-manifest.json'), 'utf8'));
    const linkToChunks = Object.entries(chunks)
      .filter(([, chunk]) =>
        Object.keys(chunk.modules).some((id) => /glimmer\/lib\/components\/link-to\.ts$/.test(id))
      )
      .map(([file]) => join(prodDir, file));
    if (linkToChunks.length === 0) {
      violations.push({
        id: '@ember/-internals/glimmer/lib/components/link-to',
        reason: 'no chunk of the dist holds the `<LinkTo>` class',
        shipped: 0,
        rendered: 0,
      });
    }
    const hasLinks = result.flavor === 'strict' || result.flavor === 'loose';
    const pulled = linkToChunks.filter((id) => (rendered.get(id) ?? 0) > 0);
    if (hasLinks && pulled.length === 0) {
      violations.push({
        id: '@ember/-internals/glimmer/lib/components/link-to',
        reason: `the ${result.flavor} flavor renders \`<LinkTo>\`, but the component is not in its closure`,
        shipped: 0,
        rendered: 0,
      });
    }
    if (!hasLinks) {
      for (const id of pulled) {
        violations.push({
          id,
          reason: '`<LinkTo>` ships although no template of the app has a link',
          shipped: 0,
          rendered: rendered.get(id) ?? 0,
        });
      }
    }
    console.log(
      `[assert-native] ${result.variant}: \`<LinkTo>\` in the closure: ${pulled.length ? 'yes' : 'no'} (flavor ${result.flavor}: ${hasLinks ? 'required' : 'forbidden'}; the dist holds it in ${linkToChunks.map((id) => relative(prodDir, id)).join(', ') || 'no chunk'})`
    );
  }
  // The modules of three host features, each of which a compiled template
  // imports only when it uses the feature: resolution by name (a loose-mode
  // template: the loose app), the entries of an `{{#each-in}}` source (the
  // lists app) and the `{{debugger}}` statement (no app). Checked both ways.
  for (const [module, feature, flavors] of [
    [NATIVE_BY_NAME_MODULE, 'resolution by name', ['loose']],
    [NATIVE_EACH_IN_MODULE, 'the entries of `{{#each-in}}`', ['lists']],
    [NATIVE_DEBUGGER_MODULE, 'the `{{debugger}}` statement', []],
  ]) {
    const source = `${module.slice(module.lastIndexOf('/') + 1)}.ts`;
    const shipped = Object.keys(stats.graph).filter(
      (id) =>
        (id.endsWith(`/${module}.js`) || id.endsWith(`/gxt-backend/native/${source}`)) &&
        (rendered.get(id) ?? 0) > 0
    );
    const required = flavors.includes(result.flavor);
    if (required && shipped.length === 0) {
      violations.push({
        id: module,
        reason: `the ${result.flavor} flavor uses ${feature}, but the module of the feature is not in its closure`,
        shipped: 0,
        rendered: 0,
      });
    }
    if (!required) {
      for (const id of shipped) {
        violations.push({
          id,
          reason: `the module of ${feature} ships although no template of the app uses it`,
          shipped: 0,
          rendered: rendered.get(id) ?? 0,
        });
      }
    }
    console.log(
      `[assert-native] ${result.variant}: the module of ${feature} in the closure: ${shipped.length ? 'yes' : 'no'} (flavor ${result.flavor}: ${required ? 'required' : 'forbidden'})`
    );
  }
  // What captures the debug render tree (the dist entry of the native layer
  // and gxt's own capture, which only that entry imports) ships with what
  // loads Ember for Ember Inspector, and none of these apps has that.
  const renderTreeModules = Object.keys(stats.graph).filter(
    (id) =>
      (id.endsWith(`/${NATIVE_RENDER_TREE_MODULE}.js`) ||
        /gxt-backend\/native\/render-tree\.ts$/.test(id) ||
        /@lifeart\/gxt\/dist\/capture-render-tree-[^/]+\.js$/.test(id) ||
        /(glimmer-next|@lifeart\/gxt)\/src\/core\/inspector\/capture-render-tree\.ts$/.test(id)) &&
      (rendered.get(id) ?? 0) > 0
  );
  for (const id of renderTreeModules) {
    violations.push({
      id,
      reason:
        'the capture of the debug render tree ships although nothing in the app loads Ember for Ember Inspector',
      shipped: 0,
      rendered: rendered.get(id) ?? 0,
    });
  }
  console.log(
    `[assert-native] ${result.variant}: the capture of the debug render tree in the closure: ${renderTreeModules.length ? 'yes' : 'no'} (forbidden: nothing in the app loads Ember for Ember Inspector)`
  );
  // The `element` and `unique-id` helpers of `@ember/helper` register their
  // managers when they load. The dist holds each in a file of its own, so
  // they ship only with an app that imports `element` or `uniqueId`, and none
  // of these apps does (the mount app imports `hash` from the same entry).
  if (distPrefix) {
    const prodDir = join(distPrefix, 'prod');
    const { chunks } = JSON.parse(readFileSync(join(prodDir, 'gxt-native-manifest.json'), 'utf8'));
    const ownHelper = /glimmer\/lib\/helpers\/(element|unique-id)\.ts$/;
    const helperFiles = Object.entries(chunks).filter(([, chunk]) =>
      Object.keys(chunk.modules).some((id) => ownHelper.test(id))
    );
    for (const helper of ['element', 'unique-id']) {
      const holders = helperFiles.filter(([, chunk]) =>
        Object.keys(chunk.modules).some((id) => id.endsWith(`/helpers/${helper}.ts`))
      );
      if (holders.length !== 1) {
        violations.push({
          id: `@ember/-internals/glimmer/lib/helpers/${helper}`,
          reason: `${holders.length} files of the dist hold the \`${helper}\` helper, expected one`,
          shipped: 0,
          rendered: 0,
        });
      }
    }
    for (const [file, chunk] of helperFiles) {
      const others = Object.entries(chunk.modules)
        .filter(([id, length]) => length > 0 && !/glimmer\/lib\/helpers\/[^/]+\.ts$/.test(id))
        .map(([id]) => id);
      if (others.length > 0) {
        violations.push({
          id: file,
          reason: `the file of a helper that registers a manager when it loads also holds ${others.join(', ')}: an app that imports those would ship the helper`,
          shipped: 0,
          rendered: 0,
        });
      }
    }
    const pulled = helperFiles
      .map(([file]) => join(prodDir, file))
      .filter((id) => (rendered.get(id) ?? 0) > 0);
    for (const id of pulled) {
      violations.push({
        id,
        reason:
          'the `element` / `unique-id` helper ships although no file of the app imports `element` or `uniqueId`',
        shipped: 0,
        rendered: rendered.get(id) ?? 0,
      });
    }
    console.log(
      `[assert-native] ${result.variant}: the \`element\` / \`unique-id\` helpers in the closure: ${pulled.length ? 'yes' : 'no'} (forbidden: no file of the app imports them; the dist holds them in ${helperFiles.map(([file]) => file).join(', ') || 'no file'})`
    );
  }
  const print = (title, list, withChain) => {
    console.log(`\n${title}: ${list.length}`);
    for (const v of list) {
      console.log(
        `  - ${shortId(v.id)} [${v.reason}] shipped ${fmt(v.shipped)} B (min), rendered ${fmt(v.rendered)} B (pre-minify)`
      );
      if (withChain) console.log(`      via: ${importerChain(stats.graph, v.id)}`);
    }
  };
  console.log(`\n### --assert-native: ${result.variant}`);
  print('FORBIDDEN modules shipped (violations)', violations, true);
  print(
    'forbidden modules kept by rollup but fully dropped by terser (0 shipped bytes)',
    preTerserOnly,
    true
  );
  print('forbidden modules in the import graph only (rendered to 0 bytes)', graphOnly, false);
  if (distPrefix) {
    // The dist-level assertion on the snapshot this app consumed …
    const out = join(DIST_ROOT, `${result.variant}-assert-dist.json`);
    const r = spawnSync(
      process.execPath,
      [
        join(EMBER_ROOT, 'scripts/assert-native-dist.mjs'),
        '--dist',
        join(SNAPSHOT_ROOT, 'gxt-native'),
        '--modes',
        'prod',
        '--json',
        out,
      ],
      { cwd: EMBER_ROOT, encoding: 'utf8', timeout: 300_000 }
    );
    process.stdout.write(r.stdout ?? '');
    const dist = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8'))[0] : null;
    if (r.status !== 0 || !dist?.app?.fileList) {
      violations.push({
        id: 'scripts/assert-native-dist.mjs',
        reason: `dist assertion failed (status ${r.status})`,
        shipped: 0,
        rendered: 0,
      });
    } else {
      // … and every dist chunk this app's bundle actually pulled is inside the
      // closure that assertion proved VM-free.
      const prodDir = join(distPrefix, 'prod') + sep;
      const closure = new Set(dist.app.fileList);
      const pulled = Object.keys(stats.graph)
        .filter((id) => id.startsWith(prodDir))
        .map((id) => id.slice(prodDir.length).split(sep).join('/'));
      const outside = pulled.filter((f) => !closure.has(f));
      console.log(
        `\n[assert-native] ${result.variant}: the app bundle pulled ${pulled.length} dist chunk(s); outside the asserted dist app closure: ${outside.length}`
      );
      for (const f of outside) {
        violations.push({
          id: f,
          reason: 'dist chunk outside the asserted closure',
          shipped: 0,
          rendered: 0,
        });
      }
    }
  }
  console.log(
    violations.length
      ? `[assert-native] FAIL: ${violations.length} forbidden module(s) ship in ${result.variant}`
      : `[assert-native] OK: no forbidden module ships in ${result.variant}`
  );
  return { violations, preTerserOnly, graphOnly };
}

// ---------------------------------------------------------------- main
const fmt = (n) => n.toLocaleString('en-US');
const results = [];
if (doBuildDists) {
  const flavors = variants.filter(isDistVariant).map((v) => VARIANTS[v].MODERN_APP_DIST_FLAVOR);
  if (flavors.length === 0) {
    console.error('[bundle-modern-app] --build-dists needs a *-dist variant (use --from-dist)');
    process.exit(2);
  }
  buildDists(flavors);
}
for (const variant of variants) {
  if (doBuild) buildVariant(variant);
  const { dir, boot, lazy } = bootFiles(variant);
  const files = boot.map((f) => join(dir, f));
  const total = { raw: 0, gz: 0, br: 0 };
  for (const f of files) {
    const s = sizes(readFileSync(f));
    total.raw += s.raw;
    total.gz += s.gz;
    total.br += s.br;
  }
  const inv = inventory(variant, files);
  const gxtRows = inv.rows.filter((r) => r.group.startsWith('gxt:'));
  const gxtRaw = gxtRows.reduce((a, r) => a + r.raw, 0);
  // gxt runtime brotli measured on the concatenation of all gxt-runtime bytes.
  const gxtBr = gxtRaw
    ? (() => {
        const all = [];
        for (const file of files) {
          const parts = attribute(
            readFileSync(file, 'utf8'),
            JSON.parse(readFileSync(`${file}.map`, 'utf8')),
            dirname(file)
          );
          for (const [src, arr] of parts)
            if (normalize(src).startsWith('gxt:')) all.push(arr.join(''));
        }
        return brotliCompressSync(Buffer.from(all.join(''))).byteLength;
      })()
    : 0;
  const boot_ = doBoot ? bootCheck(variant) : null;
  results.push({
    variant: tagOf(variant),
    flavor,
    files: boot,
    lazy,
    total,
    gxt: { raw: gxtRaw, br: gxtBr },
    inventory: inv,
    boot: boot_,
  });
}

console.log(
  '\n| variant | files | raw | gzip | brotli | gxt runtime raw (share) | gxt runtime br | boots |'
);
console.log('|---|---|---|---|---|---|---|---|');
for (const r of results) {
  const share = r.total.raw ? ((r.gxt.raw / r.total.raw) * 100).toFixed(1) : '0';
  const boots = r.boot ? `${r.boot.ok ? 'YES' : 'NO'} (${r.boot.passed}/${r.boot.total})` : 'n/a';
  console.log(
    `| ${r.variant} | ${r.files.length}${r.lazy.length ? ` (+${r.lazy.length} lazy)` : ''} | ${fmt(r.total.raw)} | ${fmt(r.total.gz)} | ${fmt(r.total.br)} | ${fmt(r.gxt.raw)} (${share}%) | ${fmt(r.gxt.br)} | ${boots} |`
  );
}
for (const r of results) {
  if (r.boot && !r.boot.ok) {
    console.log(
      `  ${r.variant} boot: first failure = ${JSON.stringify(r.boot.firstFailure)}; first page error = ${r.boot.firstPageError}`
    );
  }
}

if (showInventory) {
  for (const r of results) {
    const inv = r.inventory;
    console.log(
      `\n### inventory: ${r.variant} (minified bytes attributed via sourcemap; br = brotli of the group's concatenated bytes)`
    );
    console.log('| group | class | raw | % raw | br |');
    console.log('|---|---|---|---|---|');
    for (const row of inv.rows) {
      console.log(
        `| ${row.group} | ${row.cls} | ${fmt(row.raw)} | ${((row.raw / r.total.raw) * 100).toFixed(1)}% | ${fmt(row.br)} |`
      );
    }
    console.log(
      `\nclass totals (${r.variant}): ` +
        Object.entries(inv.byClass)
          .map(([c, v]) => `${c} raw ${fmt(v.raw)} (Σgroup-br ${fmt(v.brSum)})`)
          .join(' · ')
    );
  }
}

if (assertNativeFlag) {
  const native = results.filter((r) => r.variant.startsWith('gxt-native'));
  if (native.length === 0) {
    console.error('[assert-native] no gxt-native variant in this run (use --variants gxt-native)');
    process.exitCode = 2;
  }
  for (const r of native) {
    r.assertNative = assertNative(r);
    if (r.assertNative.violations.length) process.exitCode = 1;
  }
}

// --assert-no-runtime-compiler: a precompiled app's closure carries no template
// compiler: no module of gxt's compiler (`plugins/compiler/*`, which the gxt
// dist ships in its compiler chunk, `flags-*`, shared by the runtime-compiler
// and the build-time compiler entries), no `@glimmer/syntax`,
// `@handlebars/parser` or `simple-html-tokenizer` module, not the compat
// module that installs the runtime compiler, and none of what only a compile
// runs and that module installs with it: the Ember dialect transforms and the
// syntax checks of a template. Judged on the shipped (minified) bytes,
// attributed to their source modules by the bundle's sourcemap.
const RUNTIME_COMPILER_MODULES = [
  [/^gxt:dist\/(compile-|flags-|gxt\.runtime-compiler\.|gxt\.compiler\.)/, 'gxt template compiler'],
  [/(^|\/)plugins\/compiler\//, 'gxt template compiler'],
  [/^npm:@glimmer\/syntax\/|^packages\/@glimmer\/syntax\//, '@glimmer/syntax'],
  [/^npm:@handlebars\/parser\/|^packages\/@handlebars\/parser\//, '@handlebars/parser'],
  [/^npm:simple-html-tokenizer\//, 'simple-html-tokenizer'],
  [/gxt-backend\/runtime-compiler-install\.ts$/, 'installs the gxt runtime compiler'],
  [/gxt-backend\/ast-transforms\.ts$/, 'Ember dialect transforms of the runtime compile'],
  [/gxt-backend\/template-syntax\.ts$/, 'syntax checks of the runtime compile'],
];
if (assertNoRuntimeCompilerFlag) {
  for (const r of results) {
    const violations = [];
    for (const [src, bytes] of r.inventory.shippedAbs) {
      if (bytes === 0) continue;
      const path = normalize(src);
      const reason = RUNTIME_COMPILER_MODULES.find(([re]) => re.test(path))?.[1];
      if (reason !== undefined) violations.push({ id: path, reason, shipped: bytes });
    }
    r.assertNoRuntimeCompiler = { violations };
    console.log(
      violations.length
        ? `[assert-no-runtime-compiler] FAIL: ${r.variant} ships a template compiler:\n${violations
            .map((v) => `  - ${shortId(v.id)} [${v.reason}] ${fmt(v.shipped)} B (min)`)
            .join('\n')}`
        : `[assert-no-runtime-compiler] OK: no template compiler module in ${r.variant} (${r.inventory.shippedAbs.size} source modules checked)`
    );
    if (violations.length) process.exitCode = 1;
  }
}

if (jsonOut) {
  for (const r of results) r.inventory.shippedAbs = Object.fromEntries(r.inventory.shippedAbs);
  writeFileSync(jsonOut, JSON.stringify(results, null, 1));
  log(`wrote ${jsonOut}`);
}
