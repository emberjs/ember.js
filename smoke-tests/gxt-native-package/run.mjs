#!/usr/bin/env node
// Acceptance check of the PACKED gxt-native Ember package from a fresh consumer
// app OUTSIDE the ember repo (so nothing can resolve through the repo's
// node_modules): install the tarball, build in production, compare the bundle
// byte for byte with the one the from-dist harness measured, boot it, prove
// one @glimmer/component copy, build and boot the mount app (a template that
// writes `{{mount}}`) the same way, and (with --dev) boot both apps on the
// vite dev server.
// (The app a user starts from, and the guide's own commands, are checked by
// guide-check.mjs in this directory.)
//
//   node scripts/build-gxt-native-package.mjs --pack <tarballs>
//   node smoke-tests/gxt-native-package/run.mjs --app <dir outside the repo> \
//     --package <tarballs>/ember-source-gxt-native-<v>.tgz \
//     [--gxt <tarballs>/lifeart-gxt-<v>.tgz] [--dev] [--no-install]
//     [--no-typescript]
//     [--compare-bundle smoke-tests/modern-app/dist/gxt-native-dist]
//
// --gxt: the package was built against a @lifeart/gxt that is not the npm
// release of its version (a local gxt build, `npm pack`ed): the app lists that
// tarball and an `overrides` entry pins every @lifeart/gxt to it. Without it
// the app does not list gxt at all: npm installs the exact version the package
// depends on.
//
// --no-typescript: the consumer does not list `typescript` (the gxt compiler
// declares it as an optional peer and loads it lazily); the install checks
// then also require that no typescript was installed.
//
// The app is the modern reference app (smoke-tests/modern-app/app, strict
// .gjs) with this directory's consumer/ files (vite.config.mjs = the package's
// preset + the user's babel), and next to it the mount app
// (smoke-tests/modern-app/app-mount, entry mount.html): one route whose
// template mounts a routeless engine. `ember-source` is installed from the
// package tarball under the `ember-source` name (as an `npm:` alias would).
// The toolchain versions are the ember repo's own, so the bundle bytes compare.
// Exit 0 = every check passed.
import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const EMBER_ROOT = resolve(HERE, '../..');
const MODERN_APP = join(EMBER_ROOT, 'smoke-tests/modern-app');

const argv = process.argv.slice(2);
const opt = (name, dflt = null) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : dflt;
};
const flag = (name) => argv.includes(name);
const APP = opt('--app') && resolve(opt('--app'));
const PACKAGE_TGZ = opt('--package') && resolve(opt('--package'));
const GXT_TGZ = opt('--gxt') && resolve(opt('--gxt'));
const COMPARE = resolve(
  EMBER_ROOT,
  opt('--compare-bundle', 'smoke-tests/modern-app/dist/gxt-native-dist')
);
const INSTALL = !flag('--no-install');
const WITH_TYPESCRIPT = !flag('--no-typescript');

const log = (msg) => process.stdout.write(`[gxt-native-consumer] ${msg}\n`);
const checks = [];
const timings = {};
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  return ok;
}
// Run boot-check.mjs and read the result it writes to `out`. A result left by
// an earlier run in a reused app directory is removed first, and a run that
// crashes, times out or exits non-zero gives no result.
function bootCheck(args, out) {
  rmSync(out, { force: true });
  const r = spawnSync(process.execPath, [join(MODERN_APP, 'boot-check.mjs'), ...args, '--json', out], {
    stdio: 'inherit',
    timeout: 180_000,
  });
  if (r.error || r.status !== 0 || !existsSync(out)) {
    return { result: null, failure: r.error ? String(r.error) : `boot-check exited ${r.status ?? r.signal}` };
  }
  return { result: JSON.parse(readFileSync(out, 'utf8')), failure: null };
}

function die(msg) {
  process.stderr.write(`[gxt-native-consumer] ERROR: ${msg}\n`);
  process.exit(2);
}

function run(cmd, args, { cwd = APP, env = {}, timeoutSec = 600, logName }) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: timeoutSec * 1000,
    maxBuffer: 256 << 20,
  });
  const logFile = join(APP, `${logName}.log`);
  writeFileSync(logFile, `$ ${cmd} ${args.join(' ')}\n${r.stdout ?? ''}\n${r.stderr ?? ''}`);
  timings[logName] = Number(((Date.now() - t0) / 1000).toFixed(1));
  log(`${logName}: exit ${r.status ?? r.signal} in ${timings[logName]}s (log ${logFile})`);
  if (r.error || r.status !== 0) die(`${cmd} ${args.join(' ')} failed; see ${logFile}`);
  return r.stdout;
}

// The version of `name` installed for `fromDir` (relative to the ember repo).
function repoVersion(name, fromDir = '.') {
  let dir = realpathSync(join(EMBER_ROOT, fromDir));
  for (;;) {
    const candidate = join(dir, 'node_modules', name, 'package.json');
    if (existsSync(candidate)) return JSON.parse(readFileSync(candidate, 'utf8')).version;
    if (dir === dirname(dir)) die(`cannot find ${name} from ${fromDir}`);
    dir = dirname(dir);
  }
}

function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else copyFileSync(src, dst);
  }
}

// ---------------------------------------------------------------- materialize
if (!APP) die('--app <dir> is required');
mkdirSync(APP, { recursive: true });
{
  // The app directory is cleared and installed into below: never the repo
  // itself or a directory inside it.
  const app = realpathSync(APP);
  const root = realpathSync(EMBER_ROOT);
  if (app === root || app.startsWith(root + '/')) {
    die(`--app must be OUTSIDE the ember repo (${EMBER_ROOT})`);
  }
}
for (const entry of ['app', 'app-mount', 'dist', 'dist-addon-check', 'dist-mount', 'vendor']) {
  rmSync(join(APP, entry), { recursive: true, force: true });
}
copyDir(join(MODERN_APP, 'app'), join(APP, 'app'));
copyFileSync(join(MODERN_APP, 'index.html'), join(APP, 'index.html'));
copyDir(join(MODERN_APP, 'app-mount'), join(APP, 'app-mount'));
copyFileSync(join(MODERN_APP, 'mount.html'), join(APP, 'mount.html'));
for (const f of readdirSync(join(HERE, 'consumer'))) {
  copyFileSync(join(HERE, 'consumer', f), join(APP, f));
}

if (INSTALL) {
  if (!PACKAGE_TGZ) die('--package <tgz> is required to install');
  mkdirSync(join(APP, 'vendor'), { recursive: true });
  copyFileSync(PACKAGE_TGZ, join(APP, 'vendor', basename(PACKAGE_TGZ)));
  if (GXT_TGZ) copyFileSync(GXT_TGZ, join(APP, 'vendor', basename(GXT_TGZ)));
  const addonOut = run('npm', ['pack', '--json', '--pack-destination', join(APP, 'vendor')], {
    cwd: join(HERE, 'local-glimmer-addon'),
    logName: 'pack-local-addon',
    timeoutSec: 60,
  });
  const [addon] = JSON.parse(addonOut);
  // Toolchain versions = the ones the ember repo's from-dist harness builds
  // with, so the bundle bytes compare (a newer rollup alone moves the bundle:
  // 4.64.5 vs 4.61.0 = +143 B raw / -10 B brotli through different constant
  // folding of one gxt flag).
  const pkg = {
    name: 'gxt-native-consumer',
    private: true,
    type: 'module',
    scripts: { build: 'vite build', dev: 'vite' },
    dependencies: {
      'ember-source': `file:vendor/${basename(PACKAGE_TGZ)}`,
      ...(GXT_TGZ ? { '@lifeart/gxt': `file:vendor/${basename(GXT_TGZ)}` } : {}),
      'decorator-transforms': repoVersion('decorator-transforms'),
      'ember-strict-application-resolver': repoVersion(
        'ember-strict-application-resolver',
        'smoke-tests/v2-app-gxt-template'
      ),
      'local-glimmer-addon': `file:vendor/${addon.filename}`,
    },
    devDependencies: {
      '@babel/core': repoVersion('@babel/core'),
      '@babel/preset-env': repoVersion('@babel/preset-env'),
      // types only: the preset resolves @glimmer/component to the package's copy
      '@glimmer/component': '2.1.1',
      '@rollup/plugin-babel': repoVersion('@rollup/plugin-babel'),
      terser: repoVersion('terser'),
      // Not needed to build: --no-typescript leaves it out.
      ...(WITH_TYPESCRIPT ? { typescript: repoVersion('typescript') } : {}),
      vite: repoVersion('vite'),
    },
    overrides: {
      // --gxt: every @lifeart/gxt in the tree comes from the gxt tarball.
      ...(GXT_TGZ ? { '@lifeart/gxt': '$@lifeart/gxt' } : {}),
      rollup: repoVersion('rollup', 'node_modules/vite'),
    },
  };
  writeFileSync(join(APP, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
  rmSync(join(APP, 'node_modules'), { recursive: true, force: true });
  rmSync(join(APP, 'package-lock.json'), { force: true });
  run('npm', ['install', '--no-audit', '--no-fund'], { logName: 'npm-install', timeoutSec: 900 });
}

// ---------------------------------------------------------------- install checks
const nm = join(APP, 'node_modules');
const installed = JSON.parse(readFileSync(join(nm, 'ember-source', 'package.json'), 'utf8'));
check(
  'install: the package is installed as `ember-source`',
  installed.name === 'ember-source-gxt-native',
  `${installed.name}@${installed.version} (gxt pin ${installed.dependencies['@lifeart/gxt']})`
);
const gxtCopies = findPackages(nm, '@lifeart/gxt');
const gxtVersions = gxtCopies.map(
  (d) => JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).version
);
check(
  `install: one @lifeart/gxt in node_modules, the version the package pins (${GXT_TGZ ? 'from the --gxt tarball' : 'from npm, not listed by the app'})`,
  gxtCopies.length === 1 &&
    gxtVersions[0] === installed.dependencies['@lifeart/gxt'] &&
    existsSync(join(gxtCopies[0], 'dist', 'gxt.index.es.js')),
  gxtCopies.map((d, i) => `${relative(APP, d)}@${gxtVersions[i]}`).join(', ')
);
const glimmerComponentCopies = findPackages(nm, '@glimmer/component').map((d) => {
  const { version } = JSON.parse(readFileSync(join(d, 'package.json'), 'utf8'));
  return `${relative(APP, d)}@${version}`;
});
log(
  `installed @glimmer/component copies (none may reach the bundle): ${glimmerComponentCopies.join(', ')}`
);

// Every package in node_modules (nested copies included), and its size on disk.
const installedPackages = listPackages(nm);
writeFileSync(
  join(APP, 'installed-packages.txt'),
  installedPackages.map((p) => `${p.name}@${p.version}  ${relative(APP, p.dir)}`).join('\n') + '\n'
);
const du = spawnSync('du', ['-sk', nm], { encoding: 'utf8' });
const nodeModulesKB = du.status === 0 ? Number(du.stdout.split(/\s/)[0]) : null;
log(
  `node_modules: ${installedPackages.length} packages, ${nodeModulesKB === null ? '? (du failed)' : `${(nodeModulesKB / 1024).toFixed(1)} MB`}` +
    `${timings['npm-install'] === undefined ? '' : `, npm install ${timings['npm-install']}s`} (list ${join(APP, 'installed-packages.txt')})`
);
// gxt's renderer demos (three / jspdf / yoga-layout) are not reachable from any
// published gxt entry: a consumer must not install them.
const HEAVY = ['three', '@types/three', 'jspdf', 'yoga-layout'];
const heavy = installedPackages.filter((p) => HEAVY.includes(p.name));
check(
  `install: no ${HEAVY.join(' / ')} (unused by every published gxt entry)`,
  heavy.length === 0,
  heavy.map((p) => `${p.name}@${p.version}`).join(', ') || 'none installed'
);
if (!WITH_TYPESCRIPT) {
  const typescript = installedPackages.filter((p) => p.name === 'typescript');
  check(
    'install: no typescript anywhere in node_modules (--no-typescript)',
    typescript.length === 0,
    typescript.map((p) => `${relative(APP, p.dir)}@${p.version}`).join(', ') || 'none installed'
  );
}

function listPackages(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const pkgDirs = entry.name.startsWith('@')
      ? readdirSync(join(dir, entry.name), { withFileTypes: true })
          .filter((e) => e.isDirectory())
          .map((e) => join(dir, entry.name, e.name))
      : [join(dir, entry.name)];
    for (const pkgDir of pkgDirs) {
      const manifest = join(pkgDir, 'package.json');
      if (existsSync(manifest)) {
        const { name, version } = JSON.parse(readFileSync(manifest, 'utf8'));
        acc.push({ name, version, dir: pkgDir });
      }
      listPackages(join(pkgDir, 'node_modules'), acc);
    }
  }
  return acc;
}

function findPackages(dir, name, acc = []) {
  if (!existsSync(dir)) return acc;
  const direct = join(dir, name);
  if (existsSync(join(direct, 'package.json'))) acc.push(direct);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === '.bin' || entry.name === '.vite') continue;
    const scopes = entry.name.startsWith('@')
      ? readdirSync(join(dir, entry.name)).map((n) => join(dir, entry.name, n))
      : [join(dir, entry.name)];
    for (const pkgDir of scopes) findPackages(join(pkgDir, 'node_modules'), name, acc);
  }
  return acc;
}

// ---------------------------------------------------------------- production build
const VITE = join(nm, '.bin', 'vite');
run(VITE, ['build'], { logName: 'vite-build-prod' });

function bootSet(outDir, htmlKey) {
  const manifest = JSON.parse(readFileSync(join(outDir, '.vite', 'manifest.json'), 'utf8'));
  const files = new Set();
  const visit = (key) => {
    const chunk = manifest[key];
    if (!chunk || files.has(chunk.file)) return;
    files.add(chunk.file);
    for (const dep of chunk.imports ?? []) visit(dep);
  };
  visit(htmlKey);
  return [...files];
}
function sourcesOf(outDir, files) {
  const sources = [];
  for (const f of files) {
    const map = JSON.parse(readFileSync(join(outDir, `${f}.map`), 'utf8'));
    for (const s of map.sources) sources.push(resolve(dirname(join(outDir, f)), s));
  }
  return sources;
}

// The sources as files on disk (a package's files by their real path).
function realSourcesOf(outDir, files) {
  return sourcesOf(outDir, files).map((s) => {
    try {
      return realpathSync(s);
    } catch (error) {
      if (error.code === 'ENOENT') return s; // virtual / helper modules
      throw error;
    }
  });
}
function sizesOf(outDir, files) {
  const sizes = { raw: 0, gz: 0, br: 0 };
  for (const f of files) {
    const buf = readFileSync(join(outDir, f));
    sizes.raw += buf.byteLength;
    sizes.gz += gzipSync(buf).byteLength;
    sizes.br += brotliCompressSync(buf).byteLength;
  }
  return sizes;
}
// The boot JS of a build of this app against the bundle the from-dist harness
// measured for the same app (`harnessDir`, when that measurement exists).
function compareWithHarness(name, harnessDir, outDir, files, sizes) {
  if (!existsSync(harnessDir)) return;
  const theirs = readdirSync(join(harnessDir, 'assets')).filter((f) => f.endsWith('.js'));
  const mine = files.map((f) => basename(f));
  const identical =
    theirs.length === mine.length &&
    mine.every((f) => {
      const other = join(harnessDir, 'assets', f);
      return (
        existsSync(other) && readFileSync(other).equals(readFileSync(join(outDir, 'assets', f)))
      );
    });
  const theirBr = theirs.reduce(
    (sum, f) => sum + brotliCompressSync(readFileSync(join(harnessDir, 'assets', f))).byteLength,
    0
  );
  log(
    `from-dist harness bundle (${relative(EMBER_ROOT, harnessDir)}): ${theirs.join(', ')} brotli ${theirBr}; consumer ${sizes.br} (${sizes.br - theirBr >= 0 ? '+' : ''}${sizes.br - theirBr}); byte-identical: ${identical}`
  );
  check(name, identical, `${mine.join(', ')} vs ${theirs.join(', ')}`);
}

const distDir = join(APP, 'dist');
const boot = bootSet(distDir, 'index.html');
const total = sizesOf(distDir, boot);
log(`boot JS (${boot.join(', ')}): raw ${total.raw} / gzip ${total.gz} / brotli ${total.br}`);

const pkgDir = realpathSync(join(nm, 'ember-source'));
const sources = realSourcesOf(distDir, boot);
const inPkg = (sub) => sources.filter((s) => s.startsWith(join(pkgDir, sub) + '/'));
const emberProd = inPkg('dist/prod');
const emberDev = inPkg('dist/dev');
const glimmerComponent = sources.filter((s) => /glimmer-component|@glimmer\/component/.test(s));
const gxtSources = sources.filter((s) => s.includes('/@lifeart/gxt/'));
const outside = sources.filter(
  (s) =>
    !s.startsWith(pkgDir + '/') &&
    !s.includes('/@lifeart/gxt/') &&
    !s.startsWith(join(APP, 'app') + '/') &&
    !s.includes('/node_modules/decorator-transforms/') &&
    !s.includes('/node_modules/ember-strict-application-resolver/')
);
check(
  'prod bundle: Ember comes from the package dist/prod only',
  emberProd.length > 0 && emberDev.length === 0,
  `${emberProd.length} dist/prod files, ${emberDev.length} dist/dev`
);
check(
  'prod bundle: exactly one @glimmer/component (the package copy)',
  glimmerComponent.length === 1 &&
    glimmerComponent[0].startsWith(join(pkgDir, 'dist/glimmer-component')),
  glimmerComponent.map((s) => relative(APP, s)).join(', ')
);
check(
  'prod bundle: gxt from the one installed copy',
  gxtSources.length > 0 && gxtSources.every((s) => s.startsWith(gxtCopies[0] + '/')),
  `${gxtSources.length} gxt modules`
);
check('prod bundle: nothing else bundled', outside.length === 0, outside.slice(0, 5).join(', '));

compareWithHarness(
  'prod bundle: byte-identical to the from-dist measurement',
  COMPARE,
  distDir,
  boot,
  total
);

const { result: prodBoot, failure: prodFailure } = bootCheck([distDir], join(APP, 'boot-prod.json'));
check(
  'prod boot-check',
  prodBoot !== null && prodBoot.total > 0 && prodBoot.passed === prodBoot.total,
  prodBoot ? `${prodBoot.passed}/${prodBoot.total}` : prodFailure
);

// ---------------------------------------------------------------- addon @glimmer/component identity
run(VITE, ['build'], {
  logName: 'vite-build-addon-check',
  env: { CONSUMER_INPUT: 'addon-check.html', CONSUMER_OUT_DIR: 'dist-addon-check' },
});
const addonDist = join(APP, 'dist-addon-check');
const addonSources = sourcesOf(addonDist, bootSet(addonDist, 'addon-check.html'));
const addonGc = addonSources.filter((s) => /glimmer-component|@glimmer\/component/.test(s));
check(
  'addon build: app + an addon depending on @glimmer/component 2.0.0 share one copy',
  addonGc.length === 1 && addonSources.some((s) => s.includes('local-glimmer-addon')),
  addonGc.map((s) => relative(APP, s)).join(', ')
);

// ---------------------------------------------------------------- {{mount}}
// The mount app: its route template writes `{{mount "chat" model=…}}`. The
// compiled template imports the keyword from the module the package's
// contract names, which the preset resolves into the package like any other
// module of Ember; the strict app above has no such import.
const MOUNT_MODULE = JSON.parse(
  readFileSync(join(pkgDir, 'dist', 'gxt-native-contract.json'), 'utf8')
).compilerOptions.mountRuntime.import;
check(
  'prod bundle: no `{{mount}}` keyword module (no template writes the keyword)',
  !sources.includes(join(pkgDir, 'dist/prod/packages', `${MOUNT_MODULE}.js`)),
  MOUNT_MODULE
);
run(VITE, ['build'], {
  logName: 'vite-build-mount',
  env: { CONSUMER_INPUT: 'mount.html', CONSUMER_OUT_DIR: 'dist-mount' },
});
const mountDist = join(APP, 'dist-mount');
const mountBoot = bootSet(mountDist, 'mount.html');
const mountTotal = sizesOf(mountDist, mountBoot);
log(
  `mount app boot JS (${mountBoot.join(', ')}): raw ${mountTotal.raw} / gzip ${mountTotal.gz} / brotli ${mountTotal.br}`
);
const mountSources = realSourcesOf(mountDist, mountBoot);
check(
  'mount build: the `{{mount}}` keyword module comes from the package dist/prod',
  mountSources.includes(join(pkgDir, 'dist/prod/packages', `${MOUNT_MODULE}.js`)) &&
    !mountSources.some((s) => s.startsWith(join(pkgDir, 'dist/dev') + '/')),
  `${MOUNT_MODULE}; ${mountSources.filter((s) => s.startsWith(pkgDir + '/')).length} package files`
);
compareWithHarness(
  'mount build: byte-identical to the from-dist measurement',
  `${COMPARE}-mount`,
  mountDist,
  mountBoot,
  mountTotal
);
const { result: mountProdBoot, failure: mountProdFailure } = bootCheck(
  [mountDist, '--flavor', 'mount'],
  join(APP, 'boot-prod-mount.json')
);
check(
  'mount build boot-check: the engine renders with its model and follows it',
  mountProdBoot !== null && mountProdBoot.total > 0 && mountProdBoot.passed === mountProdBoot.total,
  mountProdBoot ? `${mountProdBoot.passed}/${mountProdBoot.total}` : mountProdFailure
);

// ---------------------------------------------------------------- dev server
if (flag('--dev')) {
  const port = await new Promise((done) => {
    const srv = createServer().listen(0, '127.0.0.1', () => {
      const { port: p } = srv.address();
      srv.close(() => done(p));
    });
  });
  const devLog = join(APP, 'vite-dev.log');
  const server = spawn(VITE, ['--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: APP,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', (d) => (output += d));
  server.stderr.on('data', (d) => (output += d));
  const killTimer = setTimeout(() => server.kill('SIGKILL'), 240_000);
  try {
    const url = `http://127.0.0.1:${port}/`;
    const deadline = Date.now() + 60_000;
    let up = false;
    while (!up && Date.now() < deadline) {
      try {
        up = (await fetch(url)).ok;
      } catch (error) {
        if (error.cause?.code !== 'ECONNREFUSED') throw error;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    if (!up) die(`vite dev server did not come up on ${url}; see ${devLog}`);
    const { result: devBoot, failure: devFailure } = bootCheck(
      ['--url', url],
      join(APP, 'boot-dev.json')
    );
    check(
      'dev server boot-check',
      devBoot !== null && devBoot.total > 0 && devBoot.passed === devBoot.total,
      devBoot ? `${devBoot.passed}/${devBoot.total}` : devFailure
    );
    const scripts = devBoot?.scripts ?? [];
    const urlsByPath = new Map();
    for (const u of scripts) {
      const path = new URL(u).pathname;
      urlsByPath.set(path, new Set([...(urlsByPath.get(path) ?? []), u]));
    }
    const twice = [...urlsByPath].filter(([, urls]) => urls.size > 1).map(([path]) => path);
    check(
      'dev server: no module instantiated twice (one URL per file)',
      scripts.length > 0 && twice.length === 0,
      `${urlsByPath.size} modules${twice.length ? `; twice: ${twice.slice(0, 3).join(', ')}` : ''}`
    );
    const devEmber = scripts.filter((u) => u.includes('/ember-source/dist/dev/'));
    const prodEmber = scripts.filter((u) => u.includes('/ember-source/dist/prod/'));
    check(
      'dev server: Ember served from the package dist/dev (development condition)',
      devEmber.length > 0 && prodEmber.length === 0,
      `${devEmber.length} dist/dev modules, ${prodEmber.length} dist/prod`
    );
    const metaFile = join(nm, '.vite', 'deps', '_metadata.json');
    const optimized = existsSync(metaFile)
      ? Object.keys(JSON.parse(readFileSync(metaFile, 'utf8')).optimized ?? {})
      : [];
    check(
      'dev server: Ember / gxt / @glimmer/component not pre-bundled (one copy of each)',
      !optimized.some((d) => /^(@ember\/|@glimmer\/|@lifeart\/gxt|ember-source)/.test(d)),
      `pre-bundled: ${optimized.join(', ') || '(none)'}`
    );
    // The mount app on the same server.
    const { result: mountDevBoot, failure: mountDevFailure } = bootCheck(
      ['--url', `${url}mount.html`, '--flavor', 'mount'],
      join(APP, 'boot-dev-mount.json')
    );
    check(
      'dev server, mount app boot-check: the engine renders with its model and follows it',
      mountDevBoot !== null && mountDevBoot.total > 0 && mountDevBoot.passed === mountDevBoot.total,
      mountDevBoot ? `${mountDevBoot.passed}/${mountDevBoot.total}` : mountDevFailure
    );
    // Every script the mount app loaded, by file: one URL each, among them
    // the keyword's module.
    const mountUrlsByPath = new Map();
    for (const u of mountDevBoot?.scripts ?? []) {
      const path = new URL(u).pathname;
      mountUrlsByPath.set(path, new Set([...(mountUrlsByPath.get(path) ?? []), u]));
    }
    const keywordModule = `/ember-source/dist/dev/packages/${MOUNT_MODULE}.js`;
    const keywordPaths = [...mountUrlsByPath.keys()].filter((path) => path.endsWith(keywordModule));
    const mountTwice = [...mountUrlsByPath].filter(([, urls]) => urls.size > 1).map(([path]) => path);
    check(
      'dev server, mount app: the `{{mount}}` keyword module is served from the package dist/dev, and no module is instantiated twice',
      keywordPaths.length === 1 && mountTwice.length === 0,
      `${keywordPaths.join(', ') || 'keyword module not served'}; ${mountUrlsByPath.size} modules${mountTwice.length ? `; twice: ${mountTwice.slice(0, 3).join(', ')}` : ''}`
    );
    check(
      'dev server: the strict app does not load the `{{mount}}` keyword module',
      !scripts.some((u) => new URL(u).pathname.endsWith(keywordModule)),
      keywordModule
    );
  } finally {
    clearTimeout(killTimer);
    server.kill('SIGTERM');
    await new Promise((r) => {
      if (server.exitCode !== null) r();
      else server.once('exit', r);
    });
    writeFileSync(devLog, output);
  }
}

const failed = checks.filter((c) => !c.ok);
writeFileSync(
  join(APP, 'acceptance.json'),
  JSON.stringify(
    {
      package: installed.name,
      version: installed.version,
      install: {
        withTypescript: WITH_TYPESCRIPT,
        packages: installedPackages.length,
        nodeModulesKB,
        npmInstallSec: timings['npm-install'] ?? null,
      },
      total,
      boot,
      checks,
    },
    null,
    2
  )
);
log(`${checks.length - failed.length}/${checks.length} acceptance checks passed`);
process.exit(failed.length ? 1 : 0);
