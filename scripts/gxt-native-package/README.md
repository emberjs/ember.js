# {{name}}

Ember `{{version}}` built to run on [`@lifeart/gxt`](https://github.com/lifeart/glimmer-next)
instead of the Glimmer VM: the `gxt-native` build of `ember-source`
(`EMBER_RENDER_BACKEND=gxt-native`). Templates compile to gxt's reactive DOM
code and `@tracked` / tags are gxt cells, so there is one reactive system and
no VM in the app bundle.

It is for modern apps built with Vite 8 or Vite 7: Glimmer and template-only
components in `.gjs` / `.gts` files, the router, services, helpers, modifiers
and tracked state. ember-cli and `@embroider/vite` builds are not supported;
an app made for `@embroider/vite` moves to this package with a new build
([section 3](#3-move-an-existing-vite-app)).

**Preview.** Not covered by Ember's SemVer guarantees.

This guide is checked on CI. `smoke-tests/gxt-native-package/guide-check.mjs`
in the ember.js repository runs the commands below as they are written and
compares the file listings with the starter app.

## 1. Get the package

The package is not on npm. Its dependencies are: `@lifeart/gxt`
`{{gxtVersion}}`, and the packages its type declarations import (see
[Type checking](#type-checking)).

### Build it

You need a checkout of ember.js that has
`scripts/build-gxt-native-package.mjs`, a Node version that the repository's
`package.json` allows (`engines`), and pnpm 10 (the
`packageManager` field of the repository's `package.json` names the exact
version). In the checkout:

<!-- guide:run package cwd=. -->

```sh
pnpm install
pnpm build:types
node scripts/build-gxt-native-package.mjs --pack ../gxt-native
```

The last command writes `../gxt-native/{{name}}-{{version}}.tgz` (about
1 MB). On CI, `pnpm build:types` and the build take about 15 seconds each.

### Or download it

The `GXT native` workflow of the repository uploads the tarball of every run
as the artifact `ember-source-gxt-native`:

<!-- guide:example needs a finished workflow run -->

```sh
gh run download <run id> --repo emberjs/ember.js --name ember-source-gxt-native --dir gxt-native
```

## 2. Start a new app

The tarball holds a starter app in `starter/` (in the repository:
`smoke-tests/gxt-native-package/starter/`). In the directory that holds the
tarball (`../gxt-native` after the build above):

<!-- guide:run new-app cwd=../gxt-native -->

```sh
mkdir my-app
tar -xzf ember-source-gxt-native-*.tgz -C my-app --strip-components=2 package/starter
cp ember-source-gxt-native-*.tgz my-app/ember-source-gxt-native.tgz
```

The app installs the package from that copy of the tarball, and Vite 8 (for
Vite 7, see [Vite 7](#vite-7) first). In `my-app`:

<!-- guide:run install-build cwd=../gxt-native/my-app -->

```sh
npm install
npm run build
```

`npm run build` writes the production build to `dist/`. Serve it:

<!-- guide:serve preview cwd=../gxt-native/my-app -->

```sh
npm run preview
```

Or start the dev server:

<!-- guide:serve dev cwd=../gxt-native/my-app -->

```sh
npm run dev
```

Both print the URL they serve. The page shows a greeting, a counter and a link
to a second route.

pnpm works as well. The same app with pnpm, again from the directory that
holds the tarball:

<!-- guide:run pnpm cwd=../gxt-native -->

```sh
mkdir my-pnpm-app
tar -xzf ember-source-gxt-native-*.tgz -C my-pnpm-app --strip-components=2 package/starter
cp ember-source-gxt-native-*.tgz my-pnpm-app/ember-source-gxt-native.tgz
cd my-pnpm-app
pnpm install
pnpm build
pnpm exec playwright install chromium
pnpm test
```

(`pnpm test` runs the app's tests on the dev server; see [Tests](#tests).)

### Yarn

Yarn works with a `node_modules` directory: Yarn 4 with `nodeLinker:
node-modules`, and Yarn 1. The same app with Yarn 4, again from the directory
that holds the tarball:

<!-- guide:run yarn cwd=../gxt-native -->

```sh
corepack enable yarn
mkdir my-yarn-app
tar -xzf ember-source-gxt-native-*.tgz -C my-yarn-app --strip-components=2 package/starter
cp ember-source-gxt-native-*.tgz my-yarn-app/ember-source-gxt-native.tgz
cd my-yarn-app
npm pkg set packageManager=yarn@4.19.0
yarn config set nodeLinker node-modules
yarn config set npmPreapprovedPackages --json '["@lifeart/gxt"]'
yarn install
yarn build
yarn playwright install chromium
yarn test
```

`corepack enable yarn` makes `yarn` the version that the `packageManager`
field of `package.json` names. `yarn preview` and `yarn dev` serve the app, as
`npm run preview` and `npm run dev` do. The two `yarn config set` commands
write `.yarnrc.yml`:

- `nodeLinker: node-modules`. Without it Yarn 4 installs with Plug'n'Play,
  which has no `node_modules` directory. The preset finds the app's addons in
  that directory, and fails a build without one (see
  [Not supported](#not-supported)).
- `npmPreapprovedPackages`. Yarn 4.19 does not install a version of a package
  in its first day on npm (`npmMinimalAgeGate`), and this package depends on
  one exact version of `@lifeart/gxt`. On that day `yarn install` stops with
  `YN0016: @lifeart/gxt@npm:{{gxtVersion}}: All versions satisfying
"{{gxtVersion}}" are quarantined`; the entry lets the package through.

Yarn does not read the `overrides` of `package.json`, which are for npm, and
needs no entry of its own (`resolutions`) for a peer range that does not hold
a prerelease version of this package: it reports peer ranges as warnings
(`YN0002`, `YN0086`) and installs. For the type check and the addons with
Yarn, see [Type checking](#type-checking) and [Addons](#addons).

Yarn 1 takes neither setting:

<!-- guide:run yarn-1 cwd=../gxt-native -->

```sh
mkdir my-yarn-1-app
tar -xzf ember-source-gxt-native-*.tgz -C my-yarn-1-app --strip-components=2 package/starter
cp ember-source-gxt-native-*.tgz my-yarn-1-app/ember-source-gxt-native.tgz
cd my-yarn-1-app
npm pkg set packageManager=yarn@1.22.22
yarn install
yarn build
yarn playwright install chromium
yarn test
```

The package checks run these blocks, on Node 24. With Yarn 4 they also drive
the app in a browser, from `yarn preview` and from `yarn dev`, run the type
check and the addons block of the sections named above, and build and drive
the app with the files of [Addons](#addons). With Yarn 1 they drive the app
from `yarn preview` and from `yarn dev`. Not exercised with Yarn: the second
set of addons, [Engines](#engines), the tests of [Tests](#tests) beyond the
starter's two, the apps of [section 3](#3-move-an-existing-vite-app); Yarn 2
and Yarn 3.

### The files of the app

`package.json`:

<!-- guide:file starter/package.json -->

```json
{
  "name": "my-app",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "node tests/run.mjs",
    "typecheck": "ember-tsc --noEmit"
  },
  "dependencies": {
    "decorator-transforms": "^2.3.2",
    "ember-source": "file:./ember-source-gxt-native.tgz",
    "ember-strict-application-resolver": "^0.2.0"
  },
  "devDependencies": {
    "@babel/core": "^7.24.4",
    "@babel/plugin-transform-typescript": "^7.26.8",
    "@ember/app-tsconfig": "^2.1.0",
    "@ember/test-helpers": "^5.8.1",
    "@embroider/macros": "^1.20.2",
    "@rollup/plugin-babel": "^6.0.4",
    "ember-qunit": "^9.3.0",
    "playwright": "^1.59.1",
    "qunit": "^2.19.4",
    "vite": "^8.4.1"
  },
  "overrides": {
    "@glint/ember-tsc": {
      "ember-source": "$ember-source"
    }
  }
}
```

- `ember-source` is this package. It replaces the classic `ember-source` and
  is installed under that name, so it is the `ember-source` that addons
  peer-depend on. npm does not accept a prerelease version of it (such as
  `7.7.0-alpha.1`) for a peer range such as `>= 4.0.0`; see `overrides` below.
- `@lifeart/gxt` is not listed. The package depends on the exact version it
  was built with, and the preset resolves every `@lifeart/gxt` import to that
  copy.
- `@glimmer/component` is not listed. The package ships its own copy, and the
  preset resolves every `@glimmer/component` import to it, also the imports of
  addons that depend on another version.
- `decorator-transforms` is listed because compiled `.gjs` / `.gts` modules
  import `decorator-transforms/runtime`, and the babel block below uses its
  plugin.
- `vite`: the starter is on Vite 8. The package also runs on Vite 7, with the
  same `vite.config.mjs` (its peer range is `^7.0.0 || ^8.0.0`); see
  [Vite 7](#vite-7).
- `@ember/test-helpers`, `ember-qunit`, `qunit` and `playwright` are used by
  the tests only. `@embroider/macros` is used by the build: its Babel plugins
  evaluate the macros that addons call (the first two among them, see
  [Tests](#tests)) and the ones the app's own files call.
- `@ember/app-tsconfig` is the base of `tsconfig.json`. It is listed although
  the `typecheck` script needs two more packages, which are not (see
  [Type checking](#type-checking)): Vite reads `tsconfig.json` too, and warns
  when it does not find its base.
- `overrides` is for npm, and for type checking. `@glint/ember-tsc` has an
  optional peer dependency on `ember-source` `>= 3.28.0`. The version of this
  package, when it is a prerelease, is in no such range, and npm then fails
  the install of `@glint/ember-tsc` with `ERESOLVE`. The entry tells npm to
  take the app's `ember-source` for that peer. pnpm installs
  `@glint/ember-tsc` without it.

`vite.config.mjs`:

<!-- guide:file starter/vite.config.mjs -->

```js
// @ts-check
import { defineConfig } from 'vite';
import { babel } from '@rollup/plugin-babel';
import { buildMacros } from '@embroider/macros/babel';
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
  plugins: [appEmberSatisfiesMacro, ...(macros ??= buildMacros().babelMacros)],
});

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
  ],
});
```

`emberGxtNative()`:

- resolves Ember's modules (`@ember/*`, `@glimmer/tracking`, …) into the
  package: `dist/dev` for the dev server and `vite build --mode development`,
  `dist/prod` otherwise. With `dist/dev` it sets `NODE_ENV=development`,
  which Vite does not do for a build;
- resolves `@glimmer/component` and `@lifeart/gxt` to the copies of the
  package, so the bundle holds one of each;
- compiles `.gjs` / `.gts` files and build-time `precompileTemplate()` calls
  with the gxt compiler, under the flags the package was built with
  (`dist/gxt-native-contract.json`). It lowers the decorators of `.gjs` /
  `.gts` files itself;
- turns off Vite's own transform of TypeScript (Oxc; esbuild on Vite 7), unless
  the config has options for it (`oxc`; `esbuild` on Vite 7). That transform
  runs before the babel blocks and lowers decorators its own way: with Oxc, a
  `@tracked` field of a `.ts` file does not update the page;
- keeps the app's v2 addons out of the dev server's dependency pre-bundling,
  names their CommonJS dependencies for it, and serves their public assets
  (see [Addons](#addons));
- names the packages that the app's own files import for that pre-bundling
  (`optimizeDeps.include`), so that the dev server has them before it serves
  the first page. Vite looks for them itself, and does not read `.gjs` /
  `.gts` files, nor see the imports that compiled files get
  (`decorator-transforms/runtime`); a package it meets while a page loads, it
  pre-bundles then, and loads the page again;
- compiles without the gxt compiler's hot-reload code, so that the dev server
  reloads the page when a module changes (see
  [Editing while the dev server runs](#editing-while-the-dev-server-runs));
- provides what the files of an app made for `@embroider/vite` name (see
  [section 3](#3-move-an-existing-vite-app)); the starter has none of that.

It takes one option: `mode: 'development' | 'production'` picks the dist and
the compile mode instead of Vite's mode.

The first babel block compiles the app's own files, the second the app's
addons, the ones the tests use among them (see [Tests](#tests) and
[Addons](#addons)). Both evaluate the build-time macros of
`@embroider/macros`, with the plugins of `macroPlugins`. Those are a Babel
preset, so that Babel asks for them when it compiles the first file and not
when Vite reads the config: `buildMacros()` goes by `NODE_ENV`, and Vite
builds with `NODE_ENV=production` whatever the mode is. The preset sets
`NODE_ENV=development` for a development build (`vite build --mode
development`), after Vite has read the config. In such a build and on the dev
server, `isDevelopingApp()` answers true and `isTesting()` is a call that a
test page can answer; a production build answers both with false.

`app/app.js`:

<!-- guide:file starter/app/app.js -->

```js
import Application from 'ember-strict-application-resolver';

export default class App extends Application {
  // Everything the app looks up by name (`service:clicks`, `route:about`,
  // `template:index`, …). Components, helpers and modifiers are imported where
  // they are used.
  modules = {
    ...import.meta.glob('./router.ts', { eager: true }),
    ...import.meta.glob('./routes/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./services/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
  };
}
```

The rest: `index.html` loads `app/main.js`, which creates the application with
`app/config/environment.js` (a plain module). `app/router.ts` maps the `about`
route. `app/templates/*.gjs` and `app/templates/about.gts` are the route
templates, `app/routes/about.ts` a route with a model, `app/services/clicks.ts`
a service with a `@tracked` field, `app/components/counter.gjs` a Glimmer
component with `@tracked` state and `{{on}}` that also shows that field,
`app/components/greeting.gts` a typed one. `tsconfig.json` is described in
[Type checking](#type-checking), `tests/` in [Tests](#tests).

### Editing while the dev server runs

While `npm run dev` runs, the page follows the files of the app:

- A module reloads the page: a `.gjs` / `.gts` component (its template or its
  class), a route template, a `.js` / `.ts` file (a service, a route,
  `app/router.ts`), a file of an engine, a new file that a glob of
  `app/app.js` finds. The page comes back on the same URL with the new code,
  and what it held in memory starts again: the `@tracked` fields of components
  and services, the text in a form field.
- A style sheet is replaced in the page, which keeps its state: a `.css` file
  that a module imports, or one that `index.html` links.
- A file that does not compile (a syntax error in a template, for one) shows
  Vite's error overlay, with the message and the place of the error, over an
  empty page. The app is back when the file compiles.
- The test page (`/tests/index.html`) reloads in the same way and runs the
  tests again.

No component is replaced in a running page. The gxt compiler has hot-reload
code for `.gjs` / `.gts` files, and the preset compiles without it: that code
calls `window.hotReload`, a function that only gxt's own development build
defines, and it replaces components that gxt created itself, not those of
Ember's component managers. With that code, the page keeps showing an edited
component as it was.

The package checks make these edits on the dev server, on Vite 8 and on
Vite 7: the template and the class of `counter.gjs`, `greeting.gts`, two
route templates (one of the route the page is on), `services/clicks.ts`,
`app/router.ts`, a new route with a new template file, a style sheet that
`app/main.js` imports, a syntax error in a template and its fix, the template
of the engine of [Engines](#engines) and a route template that is a component
class, and `counter.gjs` with the test page open. After each one the page
must show the edit, by a reload or in place as the list above says, hold one
copy of the app, and have logged no error. A style sheet that `index.html`
links is edited in the app of [section 3](#3-move-an-existing-vite-app), on
Vite 8. They also start the dev server without the dependencies an earlier
one pre-bundled (`node_modules/.vite`), on Vite 8 and on Vite 7, for the page
of the app and for the test page, in the starter app and in the app with the
second set of [Addons](#addons): the server pre-bundles nothing after it has
started, the page is loaded once, and no request is answered with 504. Not
exercised: an edit of `index.html` or of `vite.config.mjs` (Vite reloads the
page for the first and restarts the server for the second), and an edit of a
file in `node_modules`, which Vite does not watch.

### Vite 7

The starter is on Vite 8. For Vite 7, change two entries of its `package.json`
before `npm install`. In `my-app`:

<!-- guide:run vite-7 cwd=../gxt-native/my-app -->

```sh
npm pkg set devDependencies.vite=^7.0.0 devDependencies.terser=^5.42.0
```

`vite.config.mjs` stays as it is. Vite 7 minifies with esbuild, which is off
with Vite's own transform, so there the preset names `terser` as the minifier
(unless the config sets `build.minify`), and the app installs it. Vite 8
minifies with Oxc and needs no package.

The package checks run this on Vite 7: the app with npm (production build,
dev server, tests), [Engines](#engines), [Addons](#addons) with npm, and what
[Not supported](#not-supported) says the preset refuses. Type checking, pnpm,
Yarn and the apps of [section 3](#3-move-an-existing-vite-app) are checked on
Vite 8 only.

### Node, Vite and browsers

Node: 20.19 or newer of Node 20, 22.13 or newer of Node 22, or Node 24 or
newer. That is the `engines` field of the package, which is ember-source's;
Vite 7 and Vite 8 ask for 20.19 or 22.12. The package
checks run all of this guide on Node 20, and the starter app on Node 24: with
npm (install, production build, dev server, tests), and with Yarn. What the
checks run on Node 20 passes on Node 22 and on Node 24 too, and the Yarn
blocks pass on Node 20; that is not part of the checks.

Vite: every release of Vite 7 and of Vite 8, which is the peer range of the
package. The package checks run the starter app (production build, dev
server, tests) on the oldest release of each, Vite 7.0.0 and Vite 8.0.0, and
everything else on the newest one that npm installs for `^7.0.0` and for
`^8.4.1`. The starter app works on the first and on the last release of every
minor version in between as well (7.0 to 7.3, 8.0 to 8.4); those are not part
of the checks.

Browsers: the bundle of a production build is ES2022 (class fields, private
names, static blocks). The modules of this package and of `@lifeart/gxt` are
written in it, and Babel leaves the syntax of the app's files as it is.

- Vite 8 lowers the bundle to `build.target`. Its default target (Chrome 111,
  Edge 111, Firefox 114, Safari 16.4) has all of ES2022, so nothing is
  lowered. For older browsers, set `build.target`: the package checks build
  the starter app for `es2020`, require that the bundle parses as ES2020, and
  drive its page. A build for `es2015` to `es2021`, or for a list of browsers
  (`['chrome87', 'firefox78', 'safari14', 'edge88']`), is lowered and works in
  the same way; those are not part of the checks.
- Vite 7 lowers a bundle with esbuild, which is off (see `emberGxtNative()`
  above), so the bundle stays ES2022 whatever `build.target` says. Its default
  target names Safari 16, which has static blocks from 16.4 on. The preset
  fails a build whose `build.target` is an edition before ES2022, or a list
  of browsers; `es2022`, a later edition and `esnext` build.
- The dev server serves the modules as they are, on both.

The package checks drive their pages in the three browsers that Playwright
bundles, headless, on Linux: its Chromium, its Firefox (a patched build of
Firefox) and its WebKit (the engine of Safari, built for Linux: it is not
Safari). Each is at the version of the Playwright release that the repository
installs, a current one.

| What is checked                                                                                    | Chromium           | Firefox            | WebKit             |
| -------------------------------------------------------------------------------------------------- | ------------------ | ------------------ | ------------------ |
| Ember's own test suite on this build                                                               | every pull request | nightly            | nightly            |
| The repository's reference apps, built against the dist of this package: render, update, navigate  | every pull request | every pull request | every pull request |
| The starter app with npm: production build, dev server, edits while it runs, tests                 | every pull request | every pull request | every pull request |
| The rest of this guide: pnpm, engines, addons, the tests of [Tests](#tests), apps of the blueprint | every pull request | nightly            | nightly            |
| Ember Inspector                                                                                    | every pull request | no                 | no                 |

Every test and every check passes in all three: none is skipped or expected
to fail for one browser. Four things run in Chromium only. Ember Inspector is
an extension of Chromium. The Yarn commands run the tests of the starter app
in Chromium. The runs on Vite 7 and on Node 24 are in Chromium: Firefox and
WebKit get this guide on Vite 8 and Node 20. And the `test` script of an app
of the app blueprint is run by testem, in the Chrome of the CI machine; the
same tests also run on the test page of the dev server, in each of the three
browsers.

Not checked: Safari itself, on macOS or on iOS; Firefox, Chrome and Edge as
people install them, in any release channel; a browser on a phone or a
tablet; and a version of an engine older than the one Playwright bundles, so
no browser near the targets above (Firefox 114, Safari 16.4), and none that
needs a lowered bundle.

## 3. Move an existing Vite app

This is for an app made by Ember's app blueprint (`@ember/app-blueprint`): Vite
with `@embroider/vite`, templates in `.gjs` / `.gts` files. Its build is
replaced. Its own files stay as they are: everything under `app/` and
`tests/`, `index.html`, and `config/`. Before you start: an app that needs a
v1 addon (one that ember-cli builds), `.hbs` files or classic components
cannot move as it is; see [Not supported](#not-supported).

The steps were checked on the app that version 7.5.1 of the blueprint
generates for TypeScript, with its defaults (the welcome page, WarpDrive):

<!-- guide:run migrate-new cwd=../gxt-native -->

```sh
npx --yes ember-cli@7.5.0 new test-app --blueprint @ember/app-blueprint@7.5.1 --typescript --skip-git --skip-npm
```

**1. Dependencies.** In the app (`test-app`, next to the tarball):

<!-- guide:run migrate cwd=../gxt-native/test-app -->

```sh
cp ../ember-source-gxt-native-*.tgz ember-source-gxt-native.tgz
npm pkg delete devDependencies.@embroider/vite devDependencies.@embroider/compat devDependencies.@embroider/core devDependencies.ember-cli devDependencies.ember-cli-babel devDependencies.babel-plugin-ember-template-compilation devDependencies.@babel/plugin-transform-runtime devDependencies.@babel/runtime devDependencies.@ember/optional-features
npm pkg set devDependencies.ember-source=file:./ember-source-gxt-native.tgz
npm pkg set 'overrides.ember-load-initializers.ember-source=$ember-source' 'overrides.@glint/ember-tsc.ember-source=$ember-source'
rm ember-cli-build.mjs
```

What goes: `@embroider/vite` and what it builds with, ember-cli with its Babel
setup, and the classic `ember-source`, whose name this package takes. Vite
stays at the version the blueprint wrote (8). The two `overrides` entries are
for npm and a prerelease version of this package; see
[Troubleshooting](#troubleshooting).

**2. `vite.config.mjs`.** The starter's, with the build configuration of
WarpDrive in it, which `ember-cli-build.mjs` had (an app without WarpDrive
takes the starter's file as it is):

<!-- guide:file migrate/vite.config.mjs -->

```js
// @ts-check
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
  ],
});
```

**3. `babel.config.mjs`.** The build of step 2 does not read it. ESLint does,
for the app's `.js` files, and the packages it imported are gone:

<!-- guide:file migrate/babel.config.mjs -->

```js
// ESLint parses the app's .js files with Babel (@babel/eslint-parser) and
// takes Babel's options from this file. The build does not read it: its
// Babel options are in vite.config.mjs.
export default {
  plugins: [
    ['module:decorator-transforms', { runtime: { import: 'decorator-transforms/runtime' } }],
  ],
};
```

**4. `tsconfig.json`.** In `types`, `ember-source/vite/virtual` takes the place
of `@embroider/core/virtual`: it declares `@embroider/virtual/compat-modules`,
which `app/app.ts` imports.

<!-- guide:file migrate/tsconfig.json -->

```json
{
  "extends": "@ember/app-tsconfig",
  "include": ["app", "tests", "types"],
  "compilerOptions": {
    "allowJs": true,
    "paths": {
      "test-app/tests/*": ["./tests/*"],
      "test-app/*": ["./app/*"],
      "*": ["./types/*"]
    },
    "types": [
      "ember-source/types",
      "ember-source/vite/virtual",
      "vite/client",
      "@glint/ember-tsc/types"
    ]
  }
}
```

**5. Install and build.**

<!-- guide:run migrate-install cwd=../gxt-native/test-app -->

```sh
npm install
npm run build
```

Serve the production build:

<!-- guide:serve migrate-preview cwd=../gxt-native/test-app -->

```sh
npx vite preview
```

Or start the dev server, which is the app's `start` script:

<!-- guide:serve migrate-dev cwd=../gxt-native/test-app -->

```sh
npm start
```

The `test` script is the one the blueprint wrote: it builds the app and its
test page for development (`vite build --mode development`) and runs the
tests in Chrome with testem. While the dev server runs, the test page is also
at `/tests/index.html`.

<!-- guide:run migrate-test cwd=../gxt-native/test-app -->

```sh
npm test
```

The build of the `test` script runs with `NODE_ENV=development`: the preset
sets it for a development build, and the blueprint's `.env.development` says
the same. The macros of `@embroider/macros` go by that: with it,
`@ember/test-waiters` has its waiters in that build.

A suite that comes from ember-cli has rendering tests with templates tagged
with `hbs` (see [Tests written for ember-cli](#tests-written-for-ember-cli)).
Such a template names a component of the app without importing it, and the
module map holds none of the app's own components, helpers and modifiers
(those of an addon that such a template names, it does hold).
`tests/test-helper.ts` can register them for all tests. The blueprint's file,
with the two parts for that:

<!-- guide:file migrate-suite/tests/test-helper.ts -->

```ts
import '@warp-drive/ember/install';
import Application from 'test-app/app';
import config from 'test-app/config/environment';
import * as QUnit from 'qunit';
import { setApplication } from '@ember/test-helpers';
import { setup } from 'qunit-dom';
import { start as qunitStart, setupEmberOnerrorValidation } from 'ember-qunit';

// The components, helpers and modifiers of the app. A template tagged with
// `hbs` names one without importing it.
const invokables = import.meta.glob<{ default?: object }>(
  ['../app/{components,helpers,modifiers}/**/*.{js,ts,gjs,gts}', '!../app/**/*.d.ts'],
  { eager: true }
);

export function start() {
  const application = Application.create(config.APP);
  // `../app/components/user/card.gts` is `component:user/card`, which is
  // what `<User::Card />` looks up.
  for (const [file, { default: invokable }] of Object.entries(invokables)) {
    const [, type, name] = /^\.\.\/app\/(component|helper|modifier)s\/(.+)\.\w+$/.exec(file) ?? [];
    if (type && name && invokable) application.register(`${type}:${name}`, invokable);
  }
  setApplication(application);

  setup(QUnit.assert);
  setupEmberOnerrorValidation();

  qunitStart();
}
```

The files of steps 2 and 3 and that `tests/test-helper.ts` are formatted as
this guide formats code. The app's `format` script formats them as the app's
Prettier does, and then the app's `lint` script passes: the type check
(`ember-tsc`), ESLint, the template and style linters, and Prettier.

<!-- guide:run migrate-lint cwd=../gxt-native/test-app -->

```sh
npm run format
npm run lint
```

### An app in JavaScript, with pnpm

The same steps move the app that the blueprint generates without
`--typescript`, for pnpm. Next to the tarball:

<!-- guide:run migrate-js-new cwd=../gxt-native -->

```sh
mkdir js
cp ember-source-gxt-native-*.tgz js/
cd js
npx --yes ember-cli@7.5.0 new test-app --blueprint @ember/app-blueprint@7.5.1 --pnpm --skip-git --skip-npm
```

In `js/test-app`: the commands of step 1 as they are (the two `overrides`
entries are for npm), and the files of steps 2 and 3. There is no
`tsconfig.json` for step 4. The Vite config of step 2 names
`@babel/plugin-transform-typescript`, which a JavaScript app does not list:
the build finds the copy that is installed for `@lifeart/gxt`.

<!-- guide:run migrate-js cwd=../gxt-native/js/test-app -->

```sh
pnpm install
pnpm build
pnpm test
```

Then the app's linters pass. ESLint reads the `babel.config.mjs` of step 3
for every `.js` file of such an app:

<!-- guide:run migrate-js-lint cwd=../gxt-native/js/test-app -->

```sh
pnpm format
pnpm lint
```

### What the preset does for such an app

The app's files name things that `@embroider/vite` provides. The preset
provides them too:

- `@embroider/virtual/compat-modules`, the module map that `app/app.ts`
  passes to `ember-resolver` and `ember-load-initializers`: every module under
  `app/` by its name (`test-app/routes/fancy`, `test-app/initializers/…`),
  except `app/app.*`, type declarations, `app/assets/`, and the components,
  helpers and modifiers, which a strict-mode template imports
  (`@embroider/vite` leaves those out as well). The map also holds what the
  app's v2 addons put into the app (their `app-js` modules, such as the
  service of `ember-page-title`), so the app does not list them. Of the
  components, helpers and modifiers among those, it holds the ones that a
  loose-mode template names without importing them: a template of an addon,
  used or not, and a template tagged with `hbs` in a `.js` / `.ts` file of
  the app (the files under `tests/` count for a development build and on
  the dev server). The preset reads the names off those files, and the
  template finds them through the resolver. The app's own component, helper
  or modifier of such a name takes the place of the addon's. Every module of
  the map is in the build: `app/deprecation-workflow.ts` is in a production
  build too, where `app/app.ts` does not import it.
- An import of the app by its package name (`test-app/config/environment`,
  `test-app/tests/helpers`) resolves through the `exports` of the app's
  `package.json`, as in Node. The blueprint writes `"./tests/*": "./tests/*"`
  and `"./*": "./app/*"` there; an app without `exports` gets these two.
  Vite resolves such an import itself when it names a file. One that names a
  directory with an index file, as `test-app/tests/helpers` does, needs the
  preset.
- In `index.html` and `tests/index.html`, `{{content-for "head"}}` becomes
  the `<meta>` tag with what `config/environment.js` returns for the build
  (`development` or `production`; `test` for the test page), which
  `app/config/environment.ts` reads with `@embroider/config-meta-loader`.
  The other `{{content-for}}` tags are for v1 addons and become nothing.
  `/@embroider/virtual/app.css` is `app/styles/app.css`. The tag of
  `/@embroider/virtual/vendor.js` becomes a script that sets `EmberENV`: the
  `EmberENV` of the configuration, and `_DEFAULT_ASYNC_OBSERVERS` when
  `config/optional-features.json` has `default-async-observers`. The tag of
  `/@embroider/virtual/test-support.js` becomes a script that makes the
  `isTesting()` macro answer true on the test page. The tags of
  `…/vendor.css` and `…/test-support.css` (styles of v1 addons) go.
- A development build has `tests/index.html` as a second page, which is what
  the `test` script builds and testem opens.
- On the dev server, an edit of `config/environment.js` or of
  `config/optional-features.json` reloads the page, which then holds the new
  configuration. No module imports those files, so Vite alone would leave the
  page as it is.
- The public assets of the app's v2 addons (the image of
  `ember-welcome-page`) are served by the dev server and written by a build.

And the starter's `vite.config.mjs` evaluates the macros of
`@embroider/macros` in the app's own files (`macroCondition(isDevelopingApp())`
in `app/app.ts`).

What is not there: `@embroider/router` is the plain Ember router on this
build, since no route is split off into a bundle of its own. The module that
`@embroider/legacy-inspector-support` loads for the Ember Inspector builds,
into a file of its own (see [Ember Inspector](#ember-inspector)). `ember
generate` goes with ember-cli. On the test page of the dev server,
`/testem.js` is not found: testem serves that file, to the page it opens.

### What the checks cover

The package checks run the command above that generates the app, and put the
files into it that the blueprint's own test suite adds to a generated app: a
second route with a template, a link to it, a rule in `app/styles/app.css`, a
component, an initializer and an instance initializer, and five tests
(application, rendering and unit tests, written with `qunit-dom`). They run
the commands of steps 1 and 5, write the three files of steps 2 to 4, and
require that no file under `app/`, `tests/` or `config/` nor `index.html`
changed. Then, from the production build and from the dev server: the
welcome page renders with its style sheet and its image, the title is the one
`ember-page-title` sets, the page has the configuration of its environment
and `EmberENV`, both initializers ran, and a click on the link enters the
second route, which shows its template in the color of `app.css`. `npm test`
passes with the six tests the blueprint's suite expects (the five, and the
`Ember.onerror` validation of `ember-qunit`); the same six pass on the test
page of the dev server. With the dev server running (see
[Editing while the dev server runs](#editing-while-the-dev-server-runs)), an
edit of `app/styles/app.css` changes the color in the page as it is, and an
edit of the template of the second route, a new initializer file and an edit
of `config/environment.js` each reload the page, which then shows the edit.
With that `tests/test-helper.ts` and three more tests, written as a suite of
an ember-cli app writes them (`tests/integration/ember-cli-suite-test.js`: a
template tagged with `hbs` that reads the test as `this` and renders `<Sweet>`
by name, a test waiter, `setupOnerror()`), `npm test` passes with the six
tests and these three.
`npm run format` and `npm run lint` are run on the app as the blueprint
generated it, with that `tests/test-helper.ts`, since the files of the
blueprint's suite are not written to pass a linter.

For WarpDrive, the checks then replace those files with the ones the
blueprint's suite has for it: a route whose model is a store request, and a
template that renders the record with `<Request>` of `@warp-drive/ember`. The
record renders, from the production build and from the dev server, and `npm
test` passes with the two tests that suite expects.

For the JavaScript app with pnpm, the checks run the blocks of
[An app in JavaScript, with pnpm](#an-app-in-javascript-with-pnpm), with the
files that the blueprint's suite has for a JavaScript app, and one more
addon, `ember-headlessui` 0.19, with a rendering test of its `<Switch>`
(`tests/integration/addon-templates-test.gjs`): the templates of that
component write `(component 'switch/button')`, `(element …)` and `(or …)`
and import none of them, and find them through the module map. The app
renders the same from the production build and from the dev server, where
the test page passes; `pnpm test` passes with the six tests and that one,
and `pnpm lint` on the app as the blueprint generated it.

They also move the app that the blueprint generates with `--typescript
--pnpm --no-welcome --no-warp-drive`, by the commands of step 1, the
starter's `vite.config.mjs` as it is and the files of steps 3 and 4. It
installs and builds with pnpm, renders its application template, passes its
one test and `pnpm lint`, the type check included. (This blueprint version
writes `app/services/store.ts` for such an app too, which imports
`@warp-drive/core`, a package the app does not have. The checks remove the
file.) This app and the first then get the addons that apps most often
have; see
[In an app made by the app blueprint](#in-an-app-made-by-the-app-blueprint).

Not exercised: Yarn for such an app; pnpm for the dev server edits above and
for the WarpDrive files of the blueprint's suite; an app with
`podModulePrefix`, with a `rootURL` other than `/`, or with engines; other
blueprint versions; an app that an older blueprint made and
`ember-vite-codemod` moved to Vite; an edit of
`config/optional-features.json` while the dev server runs; the app's own CI
workflow. For the app's addons, see [Addons](#addons).

## TypeScript

Building needs no `typescript` package, and the starter does not install one:

- `.gts` files are compiled by the preset; the Babel TypeScript preset that
  `@lifeart/gxt` depends on removes the types.
- `.ts` files are compiled by the babel block of `vite.config.mjs`
  (`@babel/plugin-transform-typescript`). The preset turns Vite's own
  transform of TypeScript off, as `@embroider/vite` does, and a build takes
  what Babel made of a `.ts` file as JavaScript: `tsconfig.json` does not
  change the code.

### Type checking

The package ships the type declarations of Ember's modules
(`ember-source/types`), of its `@glimmer/component` and of `ember-source/vite`.
The starter checks its `.ts` and `.gts` files against them with `ember-tsc`:
the `tsc` of [Glint](https://github.com/typed-ember/glint), which also checks
the templates of `.gts` files. An app made by Ember's app blueprint type
checks the same way, with one change to its `tsconfig.json` (see
[section 3](#3-move-an-existing-vite-app)). The two packages for that are not in the starter's
`package.json`, so that an app that does not type check does not install them
(with what they depend on, about 40 packages and 50 MB). Add them and run the
check, in `my-app`:

<!-- guide:run typecheck cwd=../gxt-native/my-app -->

```sh
npm install --save-dev typescript@^6.0.3 @glint/ember-tsc@^1.15.0
npm run typecheck
```

With pnpm, in `my-pnpm-app`:

<!-- guide:run pnpm-typecheck cwd=../gxt-native/my-pnpm-app -->

```sh
pnpm add --save-dev typescript@^6.0.3 @glint/ember-tsc@^1.15.0
pnpm typecheck
```

With Yarn, in `my-yarn-app`:

<!-- guide:run yarn-typecheck cwd=../gxt-native/my-yarn-app -->

```sh
yarn add --dev typescript@^6.0.3 @glint/ember-tsc@^1.15.0
yarn typecheck
```

The `typecheck` script runs `ember-tsc --noEmit`. It prints nothing when the
app type checks, and tsc's diagnostics otherwise. It works with TypeScript 5.7
to 6.0: the package checks also run it with TypeScript 5.7.3 and with
TypeScript 5.9.3. With TypeScript 5.6 it reports `TS6046` for
`@ember/app-tsconfig`, whose `target` that version does not know. With
TypeScript 7, `ember-tsc` 1.15 stops with
`Package subpath './lib/tsc' is not defined by "exports"`; the `tsc --noEmit`
of TypeScript 7 checks the `.ts` files and the Vite config, and no `.gts`
file.

`tsconfig.json`:

<!-- guide:file starter/tsconfig.json -->

```json
{
  "extends": "@ember/app-tsconfig",
  "include": ["app", "tests", "vite.config.mjs"],
  "compilerOptions": {
    "allowJs": true,
    "paths": {
      "@glimmer/component": [
        "./node_modules/ember-source/dist/glimmer-component/component/src/index.d.ts"
      ]
    },
    "types": ["ember-source/types", "@glint/ember-tsc/types"]
  }
}
```

- `@ember/app-tsconfig` holds the compiler options of an Ember app (`strict`,
  `moduleResolution: "bundler"`, `experimentalDecorators`, `noEmit`,
  `skipLibCheck`, …).
- `types`: `ember-source/types` declares Ember's modules (`@ember/*`,
  `@glimmer/tracking`, …), and `@glint/ember-tsc/types` what Glint adds to them
  to check templates.
- `paths`: the app has no `@glimmer/component` package, the copy it runs is
  inside this package. The entry gives the compiler the declarations of that
  copy, as the preset gives the build its code. Without it, an import of
  `@glimmer/component` is error `TS2307` (`Cannot find module`).
- `allowJs` lets the `.ts` files import the `.js` files of the app (`router.ts`
  imports `config/environment.js`). `.js` and `.gjs` files are not checked,
  except a file that starts with `// @ts-check`, as `vite.config.mjs` does: it
  is checked against the types of `ember-source/vite`.

What is checked in the starter: `app/router.ts`, `app/routes/about.ts` (a
service injected with `@service declare`), `app/services/clicks.ts`,
`app/components/greeting.gts` (its arguments and its template),
`app/templates/about.gts` (a route template; `@model` has the type the route's
`model()` returns) and `vite.config.mjs`.

The types of some of Ember's modules come from other packages:
`backburner.js` (the timers of `@ember/runloop`), `route-recognizer`,
`@simple-dom/interface`, `simple-html-tokenizer` and `@types/rsvp` (the
promises of the router and of `visit()`). The package depends on them, as the
classic `ember-source` does on the first four, so they are installed with it.
(`@ember/app-tsconfig` sets `skipLibCheck`, with which the compiler does not
report a declaration file that imports a missing module: what comes from that
module is typed `any`.)

The package checks run the three blocks above. They also add a `.ts` file and a
`.gts` file with type errors to the app, and a line with one to
`vite.config.mjs`, and require the `typecheck` script to report each of them
and nothing else: wrong uses of `@ember/routing/route`,
`@ember/routing/router`, `@ember/service`, `@ember/runloop`,
`@ember/application/instance`, `@glimmer/component`, `@glimmer/tracking` and
`ember-source/vite`, and in a template a wrong argument type, a missing
argument, an unknown property, and wrong uses of `{{on}}` with `(fn)`, of
`<LinkTo>` and of `{{yield}}`. And they run `tsc --noEmit --skipLibCheck false`
and require that no declaration file of the package has an error (those of
other packages do: `vite` needs `@types/node`, `ember-qunit` needs
`@types/qunit`, …).

Not exercised: type checking of the starter's tests (`.ts` / `.gts` tests need
`@types/qunit` and the types of `@ember/test-helpers` and `ember-qunit`; an
app of the app blueprint has them, and its tests are checked, see
[Addons](#in-an-app-made-by-the-app-blueprint)), Glint's editor
support (`@glint/tsserver-plugin`), TypeScript 5.8, other versions of Glint
than 1.15, and loose-mode templates (`.hbs`, which this package does
not build either). The declarations are those of the classic
`ember-source` `{{version}}`: they also describe what this build refuses or
does not ship (`@ember/component`'s classic `Component`, the Glimmer VM
packages), so code that uses those type checks and then fails as
[Not supported](#not-supported) says.

## Tests

The starter's tests use `@ember/test-helpers` and `ember-qunit`. A rendering
test, `tests/counter-test.gjs`:

<!-- guide:file starter/tests/counter-test.gjs -->

```gjs
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, render } from '@ember/test-helpers';
import Counter from '../app/components/counter.gjs';

module('Counter', function (hooks) {
  setupRenderingTest(hooks);

  test('a click updates the count and the clicks service', async function (assert) {
    await render(<template><Counter /></template>);
    assert.strictEqual(this.element.querySelector('[data-test-count]').textContent, 'Count: 0');

    await click('[data-test-increment]');

    assert.strictEqual(this.element.querySelector('[data-test-count]').textContent, 'Count: 1');
    assert.strictEqual(this.element.querySelector('[data-test-total]').textContent, 'Total: 1');
    assert.strictEqual(this.owner.lookup('service:clicks').total, 1);
  });
});
```

An application test, `tests/navigation-test.js`:

<!-- guide:file starter/tests/navigation-test.js -->

```js
import { module, test } from 'qunit';
import { setupApplicationTest } from 'ember-qunit';
import { click, currentURL, visit } from '@ember/test-helpers';

module('Navigation', function (hooks) {
  setupApplicationTest(hooks);

  test('the about route shows the clicks counted on the index route', async function (assert) {
    await visit('/');
    assert.strictEqual(currentURL(), '/');

    await click('[data-test-increment]');
    await click('[data-test-link-about]');

    assert.strictEqual(currentURL(), '/about');
    assert.strictEqual(
      this.element.querySelector('[data-test-about]').textContent,
      'Clicks so far: 1'
    );
  });
});
```

`tests/index.js` does what the `tests/test-helper.js` of an Ember app does:

<!-- guide:file starter/tests/index.js -->

```js
import QUnit from 'qunit';
import { setApplication } from '@ember/test-helpers';
import { start } from 'ember-qunit';
import App from '../app/app.js';
import config from '../app/config/environment.js';
import './counter-test.gjs';
import './navigation-test.js';

// What the `test` environment of an Ember app sets: the router keeps the URL
// to itself, and each test starts its own instance of the app in the test
// container of tests/index.html.
config.locationType = 'none';
setApplication(App.create({ ...config.APP, autoboot: false, rootElement: '#ember-testing' }));

// The result `npm test` (tests/run.mjs) waits for and prints.
const tests = [];
QUnit.on('testEnd', (test) => {
  tests.push({
    name: test.fullName.join(' > '),
    status: test.status,
    errors: test.errors.map((error) => error.message),
  });
});
QUnit.on('runEnd', (run) => {
  window.testRun = { status: run.status, counts: run.testCounts, tests };
});

start();
```

`tests/index.html` is the QUnit page, with the `#ember-testing` element the
tests render into. While `npm run dev` runs, the page is served at
`/tests/index.html`. `npm test` runs `tests/run.mjs`, which starts Vite, opens
that page in headless Chromium (Playwright), prints every test and exits 1
when a test fails. In `my-app`:

<!-- guide:run test cwd=../gxt-native/my-app -->

```sh
npx playwright install chromium
npm test
```

`TEST_BROWSER` names another browser of Playwright for the run, once it is
installed: `firefox`, or `webkit` in both commands.

<!-- guide:run test-browser cwd=../gxt-native/my-app -->

```sh
npx playwright install firefox
TEST_BROWSER=firefox npm test
```

These are the builds that Playwright ships, not the browsers people install:
see [Node, Vite and browsers](#node-vite-and-browsers).

What the two addons need from the build, in `vite.config.mjs`:

- They are v2 addons, and their code calls the build-time macros of
  `@embroider/macros`. The second babel block runs that package's Babel
  plugins (`buildMacros()`) over every v2 addon of the app: `emberAddons()`,
  from `ember-source/vite`, names them. The preset keeps the same addons out
  of the dev server's dependency pre-bundling, which would skip that block.
- `appEmberSatisfiesMacro`, from `ember-source/vite`, comes before those
  plugins. `@ember/test-helpers` asks `appEmberSatisfies('>=6.12.1')` to
  choose between `renderComponent` and the `view:-outlet` API of older Ember
  versions. `@embroider/macros` answers from the app's dependency whose own
  name is `ember-source`; this package is installed under that name but is
  named `{{name}}`, so the answer would be no. The plugin answers with the
  Ember version of this package, `{{version}}`.

And what the preset does for them: a module of `@ember/test-helpers` that
imports `@ember/-internals/glimmer` gets a module with the one export it reads
from there, `renderSettled`; one that imports `@ember/template-compilation`
gets a `precompileTemplate` that compiles the template strings of
`@ember/test-helpers`, which reach the browser as strings, with the package's
runtime compiler (`@ember/template-compiler/runtime`). So a test page loads
the runtime compiler; the app's build does not.

The package checks run these two tests, with npm and with pnpm, on
`@ember/test-helpers` 5.8, `ember-qunit` 9.3 and `@embroider/macros` 1.21.

### What a test can use

The package checks put more tests into the starter app, with a route and a
form for them (in the repository: `smoke-tests/gxt-native-package/suite/`),
and run them with `npm test`, with `pnpm test`, on the test page of the dev
server and on the one of a development build (`vite build --mode
development`, served by `vite preview`), on `@ember/test-waiters` 4.1.

Some of the test files import `@ember/test-waiters`. It is installed as a
dependency of `@ember/test-helpers`; an app whose own files import it lists
it. In `my-app`:

<!-- guide:run test-waiters cwd=../gxt-native/my-app -->

```sh
npm install --save-dev @ember/test-waiters@^4.1.2
```

With pnpm, in `my-pnpm-app`:

<!-- guide:run pnpm-test-waiters cwd=../gxt-native/my-pnpm-app -->

```sh
pnpm add --save-dev @ember/test-waiters@^4.1.2
```

What the tests show:

- Application tests (`tests/notes-test.js`). The route is `notes` in
  `app/router.ts`, with `app/routes/notes.js`, `app/services/notes.js`,
  `app/templates/notes.gjs` and `app/components/note-form.gjs`. `visit()`
  waits for a model that is a promise. `currentURL()`, `currentRouteName()`,
  `fillIn()`, and `click()` on a button and on a `<LinkTo>` work. A service
  that the test registers with `this.owner.register()` takes the place of the
  app's. In a unit test (`setupTest()`), `this.owner.lookup()` returns the
  service.
- `<Input>` and `<Textarea>` (`tests/form-test.gjs`). The form of the route,
  `app/components/note-form.gjs`, imports them from `@ember/component`: a
  text field and a text area bound with `@value`, and a checkbox bound with
  `@checked`. `fillIn()` and `click()` set the properties they are bound to,
  the fields follow those properties, and `@enter` is called for the Enter
  key. See [`<Input>` and `<Textarea>`](#input-and-textarea). A button of
  the same test sets a property with `(fn (mut …))`, next to a `readonly`
  and an `unbound` read of it: see
  [`mut`, `readonly` and `unbound`](#mut-readonly-and-unbound).
- `setupOnerror()` and `resetOnerror()` (`tests/errors-test.gjs`). The handler
  gets an error thrown while a component renders, or renders again after a
  click, and an error thrown in the run loop that an event handler starts
  (`run()`, `next()`). Without a handler, such an error fails the test. What
  an `{{on}}` handler throws itself is an uncaught error of the page, as on
  the Glimmer VM, where the listener is a plain DOM listener too: it fails
  the test, and the handler does not get it.
- `settled()` (`tests/settled-test.gjs`), and with it `click()`, `render()`
  and the other helpers that wait for it. It waits for what is scheduled into
  the run loop, for a timer of `later()`, for the render that a change of
  tracked state schedules, and for the waiters of `@ember/test-waiters`
  (`buildWaiter()`, a function wrapped in `waitFor()`, a `fetch()` passed to
  `waitForPromise()`). It does not wait for a `setTimeout()` or for a promise
  without a waiter, as in any Ember app; `waitFor()` and `waitUntil()` of
  `@ember/test-helpers` do.
- `pauseTest()` and `resumeTest()` (`tests/pause-test.gjs`), also as
  `this.pauseTest()` and `this.resumeTest()`.
- The test isolation validation of `ember-qunit`. A test that leaves a timer
  of the run loop or a test waiter behind fails with
  `Test is not isolated (async execution is extending beyond the duration of the test).`,
  and the console of the page names the timer or the waiter. `ember-qunit`
  reads the option when a test module calls `setupTest()`,
  `setupRenderingTest()` or `setupApplicationTest()`. So the option is set
  before the test files are loaded. Set after them, as a `start()` call at
  the end of `tests/index.js` sets it, it fails no test: the end of a test
  then waits for what the test left behind.

`tests/index.js` with that validation:

<!-- guide:file suite/tests/index.js -->

```js
import QUnit from 'qunit';
import { setApplication } from '@ember/test-helpers';
import { start } from 'ember-qunit';
import App from '../app/app.js';
import config from '../app/config/environment.js';

// What the `test` environment of an Ember app sets: the router keeps the URL
// to itself, and each test starts its own instance of the app in the test
// container of tests/index.html.
config.locationType = 'none';
setApplication(App.create({ ...config.APP, autoboot: false, rootElement: '#ember-testing' }));

// The result `npm test` (tests/run.mjs) waits for and prints.
const tests = [];
QUnit.on('testEnd', (test) => {
  tests.push({
    name: test.fullName.join(' > '),
    status: test.status,
    errors: test.errors.map((error) => error.message),
  });
});
QUnit.on('runEnd', (run) => {
  window.testRun = { status: run.status, counts: run.testCounts, tests };
});

// The test isolation validation of ember-qunit: a test that leaves a timer
// of the run loop, a test waiter or a run loop behind fails. A test module
// reads the option when it calls setupTest(), so it is set before the test
// files are loaded, and the tests start once they are.
start({ setupTestIsolationValidation: true, startTests: false });

const files = import.meta.glob(['./*-test.{js,ts,gjs,gts}', '!./failing-test.gjs']);
for (const load of Object.values(files)) await load();
// Each test of tests/failing-test.gjs must fail, for the reason its name
// gives. The page runs them when its URL ends in `?failing`.
if (new URLSearchParams(location.search).has('failing')) await import('./failing-test.gjs');

QUnit.start();
```

Every test of this section passes under the validation.
`tests/failing-test.gjs` holds tests that must fail: an error that no handler
takes, an error that an `{{on}}` handler throws, a timer and a waiter left
behind. The page runs them at `/tests/index.html?failing`, and the package
checks read why each failed.

### Tests written for ember-cli

A rendering test of an ember-cli app renders a template tagged with `hbs`,
with the test as `this`. `tests/context-test.js`:

<!-- guide:file suite/tests/context-test.js -->

```js
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, fillIn, find, findAll, render, settled } from '@ember/test-helpers';
import { precompileTemplate } from '@ember/template-compilation';
import { hbs } from 'ember-cli-htmlbars';
import Counter from '../app/components/counter.gjs';

module('Template context', function (hooks) {
  setupRenderingTest(hooks);

  test('a template tagged with hbs reads the test as `this` and follows this.set()', async function (assert) {
    this.set('name', 'Zoey');

    await render(hbs`<p data-test-name>{{this.name}}</p>`);

    assert.strictEqual(find('[data-test-name]').textContent, 'Zoey');

    this.set('name', 'Tomster');
    await settled();

    assert.strictEqual(find('[data-test-name]').textContent, 'Tomster');
    assert.strictEqual(this.get('name'), 'Tomster');
  });

  test('it reads a plain property of the test and follows this.setProperties()', async function (assert) {
    this.first = 'Zoey';
    this.setProperties({ last: 'Tomster' });

    await render(hbs`<p data-test-name>{{this.first}} {{this.last}}</p>`);

    assert.strictEqual(find('[data-test-name]').textContent, 'Zoey Tomster');

    this.setProperties({ first: 'Tom', last: 'Zoeyster' });
    await settled();

    assert.strictEqual(find('[data-test-name]').textContent, 'Tom Zoeyster');
  });

  test('{{#if}}, {{#each}} and {{on}} follow the test', async function (assert) {
    this.set('items', ['one', 'two']);
    this.set('more', false);
    this.set('add', () => this.set('items', [...this.items, 'three']));

    await render(hbs`
      {{#if this.more}}
        <p data-test-more>More</p>
      {{/if}}
      <ul>
        {{#each this.items as |item|}}
          <li>{{item}}</li>
        {{/each}}
      </ul>
      <button type="button" {{on "click" this.add}}>Add</button>
    `);

    assert.strictEqual(find('[data-test-more]'), null);
    assert.deepEqual(
      findAll('li').map((item) => item.textContent),
      ['one', 'two']
    );

    await click('button');
    this.set('more', true);
    await settled();

    assert.strictEqual(find('[data-test-more]').textContent, 'More');
    assert.deepEqual(
      findAll('li').map((item) => item.textContent),
      ['one', 'two', 'three']
    );
  });

  test('a component the template names is one the test has registered', async function (assert) {
    this.owner.register('component:counter', Counter);
    this.set('shown', true);

    await render(hbs`
      {{#if this.shown}}
        <Counter />
      {{/if}}
    `);
    await click('[data-test-increment]');

    assert.strictEqual(find('[data-test-count]').textContent, 'Count: 1');

    this.set('shown', false);
    await settled();

    assert.strictEqual(find('[data-test-count]'), null);
  });

  test('<Input> and <Textarea> are there without an import, and write to the test', async function (assert) {
    this.setProperties({ name: 'Zoey', about: 'A mascot', active: false });

    await render(hbs`
      <Input @value={{this.name}} data-test-name />
      <Textarea @value={{this.about}} data-test-about />
      <Input @type="checkbox" @checked={{this.active}} data-test-active />
    `);

    assert.strictEqual(find('[data-test-name]').value, 'Zoey');
    assert.strictEqual(find('[data-test-about]').value, 'A mascot');

    await fillIn('[data-test-name]', 'Tomster');
    await fillIn('[data-test-about]', 'A hamster');
    await click('[data-test-active]');

    assert.deepEqual(this.getProperties('name', 'about', 'active'), {
      name: 'Tomster',
      about: 'A hamster',
      active: true,
    });

    this.set('name', 'Yehuda');
    await settled();

    assert.strictEqual(find('[data-test-name]').value, 'Yehuda');
  });

  test('precompileTemplate() does the same, and takes a component from its scope', async function (assert) {
    this.set('label', 'Clicks');

    await render(
      precompileTemplate('<h2 data-test-label>{{this.label}}</h2><Counter />', {
        strictMode: false,
        scope: () => ({ Counter }),
      })
    );
    await click('[data-test-increment]');

    assert.strictEqual(find('[data-test-label]').textContent, 'Clicks');
    assert.strictEqual(find('[data-test-count]').textContent, 'Count: 1');
  });
});
```

- The preset compiles the template at build time. The tag becomes a
  `precompileTemplate()` call of `@ember/template-compilation`, which the gxt
  compiler compiles as it compiles the templates of the app, and the import
  of `hbs` goes. So the package that `hbs` comes from need not be installed,
  and a build does not read it when it is (`ember-cli-htmlbars` is a v1
  addon). `hbs` is the export of that name of `ember-cli-htmlbars`, or the
  default export of `ember-cli-htmlbars-inline-precompile` or of
  `htmlbars-inline-precompile`.
- It is compiled in the `.js` and `.ts` files of the app
  (`tests/context-ts-test.ts` is a `.ts` file), as the tag of a template
  literal without a `${}` placeholder. A `.gjs` / `.gts` file writes
  `<template>`.
- `this` in the template is the test. The template follows `this.set()` and
  `this.setProperties()`, and reads what the test assigned before
  `render()`.
- It is a loose-mode template: `{{#if}}`, `{{#each}}`, `{{on}}` and the other
  keywords need no import, and a component, helper or modifier that it names
  is looked up by name. The `modules` of the app do not hold those, so a test
  registers what its template names, as the fourth test does. An app can
  register them all in one place; see
  [section 3](#3-move-an-existing-vite-app). A `precompileTemplate()` call
  takes them from its `scope`.
- `<Input>` and `<Textarea>` need neither an import nor a registration, as
  the fifth test shows: the preset gives a loose-mode template that writes
  one of the tags the component of `@ember/component`.

Not exercised: tests against a production build (the preset adds the test
page to a development build only, and `@ember/test-waiters` has its waiters
in a development build only); `hbs` called as a function (`hbs('…')`); a
helper or a modifier of the app that a template tagged with `hbs` finds by
name (those of addons are found in the app of
[section 3](#3-move-an-existing-vite-app); see [Addons](#addons)); an
error that a route throws in an application test; the test isolation
validation in the app of [section 3](#3-move-an-existing-vite-app). That app
runs its tests with testem on a development build, with `qunit` 3,
`qunit-dom` and the `Ember.onerror` validation of `ember-qunit`.

## Engines

`{{mount "chat" model=…}}` renders a routeless engine where it is written: the
engine's application template, with the `model` argument as `@model`. The
engine is a class with modules of its own, which the app resolves by name. In
the starter app that is two new files and a change to two others.

The engine, `app/engines/chat/engine.js`:

<!-- guide:file engine/app/engines/chat/engine.js -->

```js
import Engine from '@ember/engine';

export default class ChatEngine extends Engine {
  // Everything the engine looks up by name, as `modules` in app/app.js is for
  // the app. The names are relative to this directory: `{{mount}}` renders the
  // engine's `template:application`, which is ./templates/application.gjs.
  modules = {
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
  };
}
```

Its application template, `app/engines/chat/templates/application.gjs`:

<!-- guide:file engine/app/engines/chat/templates/application.gjs -->

```gjs
<template>
  <p data-test-chat>Chat with {{@model.name}}</p>
</template>
```

`app/app.js` imports the engine and gives it its name, `engine:chat`:

<!-- guide:file engine/app/app.js -->

```js
import Application from 'ember-strict-application-resolver';
import ChatEngine from './engines/chat/engine.js';

export default class App extends Application {
  // Everything the app looks up by name (`service:clicks`, `route:about`,
  // `template:index`, …). Components, helpers and modifiers are imported where
  // they are used.
  modules = {
    ...import.meta.glob('./router.ts', { eager: true }),
    ...import.meta.glob('./routes/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./services/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
    // `engine:chat`: the engine that `{{mount "chat"}}` names.
    './engines/chat.js': ChatEngine,
  };
}
```

A template mounts it. `app/templates/index.gjs`, now a component whose `name`
changes on a click:

<!-- guide:file engine/app/templates/index.gjs -->

```gjs
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { hash } from '@ember/helper';
import { on } from '@ember/modifier';
import Counter from '../components/counter.gjs';
import Greeting from '../components/greeting.gts';

export default class Index extends Component {
  @tracked name = 'Zoey';

  rename = () => {
    this.name = 'Tomster';
  };

  <template>
    <Greeting @name='Ember' />
    <Counter />
    <button type='button' data-test-rename {{on 'click' this.rename}}>Rename</button>
    {{mount 'chat' model=(hash name=this.name)}}
  </template>
}
```

Nothing changes in `vite.config.mjs`. A compiled template that writes
`{{mount}}` imports the keyword from a module of the package, which the preset
resolves like the rest of Ember; an app without the keyword does not load that
module.

The package checks put these four files into the starter app, build it with
`npm run build`, and open the production build and the dev server: the engine
renders `Chat with Zoey`, shows `Chat with Tomster` after the click, is gone
on the other route and renders again on the way back. They also build the
repository's mount app (`smoke-tests/modern-app/app-mount`) through the
package. Not exercised by the package checks, and covered by Ember's own test
suite on this build: what an engine resolves besides its application template
(its `controller:application`, services, components and helpers by name), a
bound engine name, and engines with routes (`this.mount()` in the router
map).

## Addons

v2 addons work as they are published: packages whose `package.json` says
`"ember-addon": { "version": 2 }`. Nothing changes in `vite.config.mjs`:

- The templates of an addon's components are `precompileTemplate()` calls in
  its files. The preset compiles them with the gxt compiler, as it compiles
  the app's, strict or loose-mode as the call says.
- Many addons call the build-time macros of `@embroider/macros`
  (`macroCondition`, `dependencySatisfies`, `appEmberSatisfies`, `importSync`,
  `isTesting`, …). The second babel block evaluates them in every v2 addon
  the app depends on, directly or through another addon: `emberAddons()`,
  from `ember-source/vite`, names those.
- The dev server's dependency pre-bundling runs neither of the two, so the
  preset excludes the same addons from it (`optimizeDeps.exclude`): their
  modules are served one by one, like the app's. A CommonJS package that
  such a module imports does need pre-bundling, and the dev server does not
  look for one in `node_modules`: the preset names each
  (`optimizeDeps.include`). That is a dependency or a peer of the addon
  (`<addon> > <package>`), and a dependency of an ES module package that the
  addon imports, whose modules are served one by one as well
  (`<addon> > <ES module package> > <package>`).
- The public assets of an addon (the `public-assets` of its `package.json`:
  a file, and the URL the app serves it at) are served by the dev server and
  written by a build.
- An addon's imports of Ember (`@ember/*`, `@glimmer/tracking`,
  `@glimmer/component`) resolve into this package, like the app's: the app
  and its addons share one copy of each module.

Install the addons. In `my-app`:

<!-- guide:run addons cwd=../gxt-native/my-app -->

```sh
npm pkg set 'overrides.ember-math-helpers.ember-source=$ember-source'
npm install ember-basic-dropdown@9.1.0 ember-content-editable@5.0.0 ember-content-editable-modifier@4.0.3 ember-math-helpers@5.0.0 ember-modifier@4.3.0 ember-page-title@9.1.0 ember-pikaday@5.1.2 ember-stargate@1.0.2 ember-style-modifier@4.7.0 ember-truth-helpers@5.0.0 moment@2.30.1 tracked-built-ins@4.1.2
```

The first command is for an addon with a peer range for `ember-source`:
`ember-math-helpers` has `>= 4.12.0`. For npm, a prerelease version of this
package is not in that range, and the install fails with `ERESOLVE`; the
`overrides` entry tells npm to take the app's `ember-source` for that peer.
`moment` is not an addon: it is a peer of `ember-pikaday`, which the app
installs. pnpm installs the addons without an `overrides` entry. In
`my-pnpm-app`:

<!-- guide:run pnpm-addons cwd=../gxt-native/my-pnpm-app -->

```sh
pnpm add ember-basic-dropdown@9.1.0 ember-content-editable@5.0.0 ember-content-editable-modifier@4.0.3 ember-math-helpers@5.0.0 ember-modifier@4.3.0 ember-page-title@9.1.0 ember-pikaday@5.1.2 ember-stargate@1.0.2 ember-style-modifier@4.7.0 ember-truth-helpers@5.0.0 moment@2.30.1 tracked-built-ins@4.1.2
```

So does Yarn (see [Yarn](#yarn)). In `my-yarn-app`:

<!-- guide:run yarn-addons cwd=../gxt-native/my-yarn-app -->

```sh
yarn add ember-basic-dropdown@9.1.0 ember-content-editable@5.0.0 ember-content-editable-modifier@4.0.3 ember-math-helpers@5.0.0 ember-modifier@4.3.0 ember-page-title@9.1.0 ember-pikaday@5.1.2 ember-stargate@1.0.2 ember-style-modifier@4.7.0 ember-truth-helpers@5.0.0 moment@2.30.1 tracked-built-ins@4.1.2
```

What an addon looks up by name, it finds in the app's `modules`: a service it
injects, and a component, helper or modifier that a loose-mode template of
the addon writes without importing it. (An app that passes
`@embroider/virtual/compat-modules` to `ember-resolver` has these without
listing them; see [section 3](#3-move-an-existing-vite-app).) `app/app.js`
with the services of `ember-page-title` and `ember-stargate`, the modifier
that the template of `ember-content-editable` names, and the component and
the modifier that the templates of `ember-pikaday` name:

<!-- guide:file addons/app/app.js -->

```js
import Application from 'ember-strict-application-resolver';
import ContentEditableModifier from 'ember-content-editable-modifier/modifiers/content-editable';
import PageTitleService from 'ember-page-title/services/page-title';
import PikadayInput from 'ember-pikaday/components/pikaday-input';
import PikadayModifier from 'ember-pikaday/modifiers/pikaday';
import PortalService from 'ember-stargate/services/-portal';
// Style sheets of addons: the one ember-pikaday has in the `exports` of its
// package.json, and app/styles/app.css, which imports another.
import 'ember-pikaday/pikaday.css';
import './styles/app.css';

export default class App extends Application {
  // Everything the app looks up by name (`service:clicks`, `route:about`,
  // `template:index`, …). Components, helpers and modifiers are imported where
  // they are used.
  modules = {
    ...import.meta.glob('./router.ts', { eager: true }),
    ...import.meta.glob('./routes/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./services/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
    // What the addons look up by name: `service:page-title` (the `pageTitle`
    // helper of ember-page-title), `service:-portal` (the components of
    // ember-stargate), `modifier:content-editable` (the template of
    // ember-content-editable, which writes `{{content-editable}}` and does
    // not import it), and `component:pikaday-input` with `modifier:pikaday`
    // (the templates of ember-pikaday, which write `<PikadayInput>` and
    // `{{pikaday}}`).
    './services/page-title.js': PageTitleService,
    './services/-portal.js': PortalService,
    './modifiers/content-editable.js': ContentEditableModifier,
    './components/pikaday-input.js': PikadayInput,
    './modifiers/pikaday.js': PikadayModifier,
  };
}
```

The file also imports style sheets. An addon's style sheet that no module of
the addon imports is one the app imports: from a module, as
`ember-pikaday/pikaday.css` here (a file that the `exports` of the addon's
`package.json` name), or from a style sheet of the app. `app/styles/app.css`
is one line:
`@import 'ember-basic-dropdown/vendor/ember-basic-dropdown.css';`.

Components, helpers and modifiers are imported where they are used.
`app/components/addons.gjs`:

<!-- guide:file addons/app/components/addons.gjs -->

```gjs
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { isDevelopingApp, macroCondition } from '@embroider/macros';
import BasicDropdown from 'ember-basic-dropdown/components/basic-dropdown';
import ContentEditable from 'ember-content-editable/components/content-editable';
import { add } from 'ember-math-helpers';
import { modifier } from 'ember-modifier';
import PikadayInputless from 'ember-pikaday/components/pikaday-inputless';
import Portal from 'ember-stargate/components/portal';
import style from 'ember-style-modifier';
import { eq } from 'ember-truth-helpers';
import { TrackedArray } from 'tracked-built-ins';

// @embroider/macros in a file of the app: the build keeps one of the two.
const build = macroCondition(isDevelopingApp()) ? 'development' : 'production';

// ember-modifier: the page has the class while the element is in it.
const pageClass = modifier((element, [name]) => {
  document.body.classList.add(name);
  return () => document.body.classList.remove(name);
});

export default class Addons extends Component {
  // tracked-built-ins: the template follows what the array holds.
  items = new TrackedArray(['one']);
  @tracked note = 'A note';
  @tracked day = new Date(2026, 0, 15);

  addItem = () => {
    this.items.push(`item ${this.items.length + 1}`);
  };

  setNote = (note) => {
    this.note = note;
  };

  setDay = (day) => {
    this.day = day;
  };

  get dayOfMonth() {
    return this.day ? this.day.getDate() : 'none';
  }

  <template>
    <section data-test-addons {{pageClass 'has-addons'}}>
      <button type='button' data-test-add-item {{on 'click' this.addItem}}>Add an item</button>
      {{! ember-style-modifier, ember-truth-helpers }}
      <ul data-test-items {{style color=(if (eq this.items.length 1) 'green' 'blue')}}>
        {{#each this.items as |item|}}
          <li>{{item}}</li>
        {{/each}}
      </ul>
      {{! ember-math-helpers }}
      <p data-test-sum>{{add this.items.length 10}}</p>
      <p data-test-build>{{build}}</p>
      {{! ember-basic-dropdown: the content renders into <BasicDropdownWormhole /> }}
      <BasicDropdown as |dropdown|>
        <dropdown.Trigger data-test-trigger>Menu</dropdown.Trigger>
        <dropdown.Content data-test-content>{{this.items.length}} in the menu</dropdown.Content>
      </BasicDropdown>
      {{! ember-content-editable: its template finds its modifier by name }}
      <ContentEditable @value={{this.note}} @onChange={{this.setNote}} data-test-note />
      <p data-test-note-length>{{this.note.length}}</p>
      {{! ember-pikaday: its templates find a component and a modifier by name;
          the calendar formats the date with moment, its peer }}
      <PikadayInputless
        @value={{this.day}}
        @format='YYYY-MM-DD'
        @onSelection={{this.setDay}}
        data-test-calendar
      />
      <p data-test-day>{{this.dayOfMonth}}</p>
      {{! ember-stargate: the block renders into <PortalTarget @name="footer" /> }}
      <Portal @target='footer'>
        <p data-test-portal>{{this.items.length}} in the footer</p>
      </Portal>
    </section>
  </template>
}
```

The component also calls a macro itself: the first babel block evaluates the
macros in the app's own files, `.gjs` and `.gts` files included.

`app/templates/index.gjs` renders `<Addons />` and has
`{{pageTitle 'Home'}}`; `app/templates/application.gjs` has
`{{pageTitle 'my-app'}}`, the `<PortalTarget @name='footer' />` of
`ember-stargate` and the `<BasicDropdownWormhole />` of
`ember-basic-dropdown`. `tests/addons-test.gjs` is a rendering test of the
component. `tests/index.js` imports it, and calls `setTesting(true)` of
`@embroider/macros/src/addon/runtime` before the tests start: that is what
the `isTesting()` macro answers in an addon on the dev server, and
`ember-basic-dropdown` leaves its animations out of a test.

The package checks install these addons with the commands above, put the
seven files into the starter app, build it and open the production build (npm
and pnpm) and the dev server (npm): the page shows what each addon does, with
the rules of the two style sheets, updates on a click and on typing, loses it
on the other route and shows it again on the way back. It shows `production`
or `development` for the macro of the component, as the build is.
On the dev server no module of an addon comes from a pre-bundled chunk, no
module is served under two URLs, and the rendering test passes. The
production bundle holds Ember from `dist/prod` only and one
`@glimmer/component`, the one of this package, although npm installed another
for the addons that have it as a peer. On Vite 8, the `typecheck` script
reports wrong uses of `ember-modifier`, `ember-page-title` and
`tracked-built-ins` in a `.gts` file, by the type declarations of those
addons. What the addons cover:

| Addon                                         | What it ships                                                                                            |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `ember-basic-dropdown` 9.1                    | components with strict templates, a class-based modifier, the `isTesting()` macro                        |
| `ember-stargate` 1.0                          | components with loose-mode templates, a service                                                          |
| `ember-content-editable` 5.0                  | a component whose loose-mode template finds a modifier by name; a style sheet                            |
| `ember-content-editable-modifier` 4.0         | that modifier, class-based; a style sheet                                                                |
| `ember-pikaday` 5.1                           | templates that find a component and a modifier by name; a peer, `moment`                                 |
| `ember-page-title` 9.1                        | a class-based helper, a service that uses the router                                                     |
| `ember-modifier` 4.3                          | function and class-based modifiers (a modifier manager)                                                  |
| `ember-style-modifier` 4.7                    | a class-based modifier                                                                                   |
| `ember-truth-helpers` 5.0                     | plain functions and class-based helpers                                                                  |
| `ember-math-helpers` 5.0                      | `helper()` functions; a peer range for `ember-source`                                                    |
| `tracked-built-ins` 4.1                       | tracked collections; `appEmberSatisfies`, `dependencySatisfies`, `importSync`                            |
| `ember-element-helper` 1.1                    | through `ember-basic-dropdown`: `appEmberSatisfies`, `importSync`                                        |
| `ember-resources` 7.1                         | through `ember-stargate`: a helper manager, `appEmberSatisfies`, `importSync`                            |
| `ember-concurrency` 5.3                       | its Babel plugin for `task(async () => …)`, the `perform` helper, task state in a template               |
| `ember-power-select` 9.0                      | components with strict templates on `ember-basic-dropdown`; `selectChoose` in a test                     |
| `ember-intl` 9.4                              | a service, class-based helpers, translations that `@ember-intl/vite` 2.3 loads, `setupIntl`              |
| `ember-simple-auth` 8.5                       | a session service on `EmberObject` classes, a store, an authenticator, test helpers; `ember-cookies` 1.5 |
| `@ember/render-modifiers` 4.0                 | `didInsert`, `didUpdate` and `willDestroy` (a modifier manager)                                          |
| `@ember/string` 4.0                           | a plain package: its functions as helpers of a template                                                  |
| `ember-async-data` 2.0                        | `TrackedAsyncData`, the `load` function as a helper                                                      |
| `tracked-toolbox` 3.0                         | the decorators `@localCopy` and `@trackedReset`                                                          |
| `ember-cli-flash` 7.0                         | a service, a component that asks `has-block`; the `isTesting()` macro                                    |
| `ember-keyboard` 10.0                         | a service, a class-based helper and modifier that inject it; `keyDown` in a test                         |
| `ember-focus-trap` 2.0                        | a modifier manager of its own; `focus-trap`, an ES module dependency                                     |
| `ember-primitives` 0.71                       | `<Accordion>`, `<Switch>`: curried components in a yielded hash, a `cell` in a template                  |
| `ember-can` 8.0                               | a service, class-based helpers, an ability of the app by name; three peers                               |
| `reactiveweb` 1.9                             | `trackedFunction` and `debounce` (resources)                                                             |
| `ember-resources` 7.1                         | used by the app: `resource`, `cell` and `@use`, a resource written in a template                         |
| `ember-modify-based-class-resource` 1.1       | a `Resource` class (a helper manager)                                                                    |
| `ember-changeset` 5.0                         | a `Proxy` over tracked state; `dependencySatisfies`, `importSync`                                        |
| `ember-sortable` 5.5                          | class-based modifiers and a service; an item moved with the keyboard                                     |
| `ember-lifeline` 7.1                          | `runTask`: a timer of the run loop that ends with its component                                          |
| `ember-click-outside` 6.1                     | a class-based modifier                                                                                   |
| `ember-inflector` 7.0                         | a function as a helper (`pluralize`), plain functions                                                    |
| `ember-set-helper` 4.0                        | a function as a helper                                                                                   |
| `@nullvoxpopuli/ember-composable-helpers` 5.3 | `helper()` functions (`sortBy`, `chunk`), imported from its index                                        |

The addons from `ember-concurrency` on are a second set: the ones that apps
most often have. They are checked in the starter app with npm, and in apps
made by the app blueprint with npm and with pnpm (see
[In an app made by the app blueprint](#in-an-app-made-by-the-app-blueprint)).
In `my-app`:

<!-- guide:run more-addons cwd=../gxt-native/my-app -->

```sh
npm pkg set 'overrides.ember-source=$ember-source'
npm install @ember-intl/vite@2.3.2 @ember/render-modifiers@4.0.0 @ember/string@4.0.1 @nullvoxpopuli/ember-composable-helpers@5.3.2 ember-async-data@2.0.1 ember-can@8.0.0 ember-changeset@5.0.1 ember-cli-flash@7.0.0 ember-click-outside@6.1.1 ember-concurrency@5.3.1 ember-focus-trap@2.0.0 ember-inflector@7.0.3 ember-intl@9.4.3 ember-keyboard@10.0.0 ember-lifeline@7.1.0 ember-modify-based-class-resource@1.1.2 ember-power-select@9.0.7 ember-primitives@0.71.0 ember-resources@7.1.0 ember-set-helper@4.0.0 ember-simple-auth@8.5.0 ember-sortable@5.5.2 reactiveweb@1.9.4 tracked-toolbox@3.0.0
```

This `overrides` entry is the one above for every package at once:
`ember-can`, `ember-changeset` and `ember-simple-auth` have a peer range for
`ember-source` as well. `@ember-intl/vite` is the Vite plugin of
`ember-intl`. (Those two and `ember-focus-trap` ask for Node 22, and
`ember-cli-flash` for Node 24: npm warns on Node 20, where the checks run
them.)

What an addon needs that its README does not say, or says for another kind
of app:

- `ember-concurrency`: its Babel plugin is the first of the `plugins` of the
  first Babel block of `vite.config.mjs`, the block that compiles the app's
  files: `'ember-concurrency/async-arrow-task-transform'`. Without it,
  `task(async () => …)` makes no task: a development build fails an
  assertion of the addon when the component is created, and a production
  build throws where the task is first used.
- `ember-intl`: `loadTranslations()` of `@ember-intl/vite` is one more entry
  of the `plugins` of `vite.config.mjs`, as its docs say for a Vite app. The
  application route adds what it imports from
  `virtual:ember-intl/translations/<locale>`.
- `ember-simple-auth`: its README has the session store and the
  authenticators looked up by name, by an initializer of the addon. The
  starter app runs no initializer, so its session service names them itself:
  `createConfiguration()` with `useResolver: false`, `createSessionStore()`
  and `createAuthenticators()`, as the addon's guide for its next major
  version has it.
- `ember-can`: `plurals = { ability: 'abilities' }` on the app class takes
  the place of `extendResolver()`, and `./abilities/*.js` is in `modules`.
- `ember-power-select`: `app/app.js` imports `ember-basic-dropdown/styles`
  and `ember-power-select/styles`, and the application template has
  `<BasicDropdownWormhole />`.
- The services that these addons inject by name are in `modules`, as above:
  `abilities`, `ember-sortable-internal-state`, `flash-messages`, `intl` and
  `keyboard`.

The package checks install these with the command above and put the files of
`smoke-tests/gxt-native-package/more-addons/` into the starter app: a route
for each addon, with one use of it as its docs show it. On Vite 8 and on
Vite 7, from the production build and from the dev server, they do in a
browser what the row of the addon says and read the result off the page: a
task runs, drops a second run and ends with its component; the select
opens, filters, and takes an option by the Enter key and by a click; the
page turns German; a route that needs a session sends the visitor to the
login route, the session outlives a reload and ends; an item of a list moves
with the arrow keys; and so on. `tests/more-addons-test.gjs` has rendering
tests of `ember-concurrency`, `ember-intl`, `ember-cli-flash`,
`ember-keyboard` and `ember-primitives` and an application test of
`ember-simple-auth`, and `tests/power-select-test.gjs` a rendering test that
picks an option of the select, with the test helpers of those addons: they
pass in `npm test` and on the test page of the dev server.

### In an app made by the app blueprint

An app of [section 3](#3-move-an-existing-vite-app) uses these addons as
their READMEs say for an app with `ember-resolver`. Its `app/app.ts` lists
none of their modules: the module map holds what an addon puts into the app,
so the resolver finds a service that is injected by name and an initializer
of an addon, and it finds what an addon looks up in the app's own
directories (`app/abilities/`, `app/authenticators/`, `app/session-stores/`).

Install the second set. The blueprint lists `@ember/string`,
`ember-modifier` and `ember-page-title` for every app;
`ember-basic-dropdown` is a peer of `ember-power-select` whose modules the
app imports itself, and `ember-truth-helpers` is of the first set. In
`test-app`:

<!-- guide:run migrate-addons cwd=../gxt-native/test-app -->

```sh
npm pkg set 'overrides.ember-source=$ember-source'
npm install --save-dev @ember-intl/vite@2.3.2 @ember/render-modifiers@4.0.0 @nullvoxpopuli/ember-composable-helpers@5.3.2 ember-async-data@2.0.1 ember-basic-dropdown@9.1.0 ember-can@8.0.0 ember-changeset@5.0.1 ember-cli-flash@7.0.0 ember-click-outside@6.1.1 ember-concurrency@5.3.1 ember-focus-trap@2.0.0 ember-inflector@7.0.3 ember-intl@9.4.3 ember-keyboard@10.0.0 ember-lifeline@7.1.0 ember-modify-based-class-resource@1.1.2 ember-power-select@9.0.7 ember-primitives@0.71.0 ember-resources@7.1.0 ember-set-helper@4.0.0 ember-simple-auth@8.5.0 ember-sortable@5.5.2 ember-truth-helpers@5.0.0 reactiveweb@1.9.4 tracked-toolbox@3.0.0
```

With pnpm, which needs no `overrides` entry, in an app that was generated
for pnpm:

<!-- guide:run migrate-addons-pnpm cwd=../gxt-native/js/test-app -->

```sh
pnpm add --save-dev @ember-intl/vite@2.3.2 @ember/render-modifiers@4.0.0 @nullvoxpopuli/ember-composable-helpers@5.3.2 ember-async-data@2.0.1 ember-basic-dropdown@9.1.0 ember-can@8.0.0 ember-changeset@5.0.1 ember-cli-flash@7.0.0 ember-click-outside@6.1.1 ember-concurrency@5.3.1 ember-focus-trap@2.0.0 ember-inflector@7.0.3 ember-intl@9.4.3 ember-keyboard@10.0.0 ember-lifeline@7.1.0 ember-modify-based-class-resource@1.1.2 ember-power-select@9.0.7 ember-primitives@0.71.0 ember-resources@7.1.0 ember-set-helper@4.0.0 ember-simple-auth@8.5.0 ember-sortable@5.5.2 ember-truth-helpers@5.0.0 reactiveweb@1.9.4 tracked-toolbox@3.0.0
```

`app/app.ts` changes for `ember-can`, whose README wraps the resolver, and
for the two style sheets:

<!-- guide:file migrate-addons/app/app.ts -->

```ts
import '@warp-drive/ember/install';
import Application from '@ember/application';
import compatModules from '@embroider/virtual/compat-modules';
import Resolver from 'ember-resolver';
import loadInitializers from 'ember-load-initializers';
import config from 'test-app/config/environment';
import { importSync, isDevelopingApp, macroCondition } from '@embroider/macros';
import setupInspector from '@embroider/legacy-inspector-support/ember-source-4.12';
import { extendResolver } from 'ember-can';
// The style sheets of ember-power-select and of the dropdown it opens.
import 'ember-basic-dropdown/styles';
import 'ember-power-select/styles';

if (macroCondition(isDevelopingApp())) {
  importSync('./deprecation-workflow');
}

export default class App extends Application {
  modulePrefix = config.modulePrefix;
  podModulePrefix = config.podModulePrefix;
  // ember-can: with its resolver, `ability:post` is app/abilities/post.ts.
  Resolver = extendResolver(Resolver.withModules(compatModules));
  inspector = setupInspector(this);
}

loadInitializers(App, config.modulePrefix, compatModules);
```

The rest:

- `vite.config.mjs` gets the two additions of the list above: the Babel
  plugin of `ember-concurrency` (here, and not in `babel.config.mjs`, which
  the build does not read) and `loadTranslations()` of `@ember-intl/vite`.
  `tsconfig.json` gets `@ember-intl/vite/virtual` in its `types`, as the
  README of that package says.
- `ember-simple-auth` is set up as its README has it.
  `app/services/session.ts` extends the service of the addon,
  `app/session-stores/application.ts` its `AdaptiveStore` and
  `app/authenticators/token.ts` its base authenticator, and
  `config/environment.js` has
  `'ember-simple-auth': { routeAfterAuthentication: 'account' }`. The
  initializer of the addon registers the session, which looks up
  `session-store:application`, `authenticator:token` and
  `config:environment` by name. Version 8.5 logs a deprecation for these
  lookups (`ember-simple-auth.session-main`,
  `ember-simple-auth.configuration-resolver`).
- `ember-can`: `app/abilities/post.ts` is `ability:post`.
- `ember-intl`: the application route adds the translations, as above.
  `ember-power-select`: the application template has
  `<BasicDropdownWormhole />`.

A template tagged with `hbs` finds a helper, a component or a modifier of an
addon by name (`{{t "greeting"}}`, `<PowerSelect>`, `{{on-key}}`,
`{{sortable-item}}`): the preset reads the names off the `.js` / `.ts` files
of the app that have such a template (those under `tests/` for a development
build and for the dev server), and the module map holds the module that the
addon puts into the app under such a name.

The `lint:types` script of the app (`ember-tsc --noEmit`) checks the `.ts`
and `.gts` files that use the addons against the type declarations of the
addons. One of them ships none, `tracked-toolbox`: a `.ts` / `.gts` file
that imports it is error `TS7016`, and a `.gjs` file is not checked.

The package checks install the addons with these commands into two apps of
the app blueprint that they moved to this package: with npm into the app of
section 3, and with pnpm into the app without the welcome page and without
WarpDrive. They put the files of
`smoke-tests/gxt-native-package/migrate-addons/` into each: `app/app.ts`
above (without its first line in the app without WarpDrive), a route for
each addon whose template is a `.gts` file, the files of `ember-simple-auth`
and of `ember-can` named above, and tests. The route of `tracked-toolbox`
and the translations are the ones of `more-addons/`. From the production
build and from the dev server, with npm and with pnpm, they do in a browser
what the checks above do for each addon, and for `ember-page-title`,
`ember-modifier` and `ember-truth-helpers`. The `lint:types` script passes.
It reports each of a set of deliberate type errors in a `.gts` file that
uses `ember-intl`, `ember-cli-flash`, `ember-simple-auth`,
`ember-concurrency`, `ember-can`, `ember-power-select`, `ember-focus-trap`
and `ember-sortable`, and the import of `tracked-toolbox` in that file. The
`test` script of the app (testem, on a development build) and the test page
of the dev server pass with twelve tests: an application test with the test
helpers of `ember-simple-auth`, rendering tests with those of `ember-intl`,
`ember-keyboard` and `ember-power-select`, and rendering tests whose
templates, tagged with `hbs`, name helpers, components and modifiers of ten
addons. A test that is written while the dev server runs, and names a
helper that no template named before, passes as well.

What does not work:

- An addon module with macros that no Babel block compiled fails the build;
  see [Troubleshooting](#troubleshooting).
- An addon that uses classic components or the curly forms `{{input}}` and
  `{{textarea}}`, imports a Glimmer VM package, or is a v1 addon: see
  [Not supported](#not-supported).
- A `precompileTemplate()` call whose template or options are not written out
  in the call cannot be compiled at build time, and the component throws
  when it renders; see [Troubleshooting](#troubleshooting).
- A name that a loose-mode template of an addon writes and the app's `modules`
  does not have throws when the template renders; see
  [Troubleshooting](#troubleshooting).
- `ember-animated` 2.3: its components are classic components
  (`Component.extend(…)`), which throw when they render; see
  [Not supported](#not-supported).
- `ember-provide-consume-context` 0.10: it changes opcodes of the Glimmer VM
  (`@glimmer/runtime`), which this package does not run.
- Addons whose latest release is a v1 addon, among them
  `ember-composable-helpers` (the fork above is a v2 addon),
  `ember-test-selectors`, `ember-svg-jar`, `ember-in-viewport`,
  `ember-wormhole`, `ember-cli-mirage`, `ember-bootstrap`,
  `ember-modal-dialog` and `ember-table`.

The macros that read a configuration answer with the options of
`buildMacros()` in `vite.config.mjs`: `setOwnConfig` for the app, and
`setConfig: { 'ember-qunit': { disableContainerStyles: true } }` for a
package. `getOwnConfig()` reads the app's in a file of the app and the
package's in a file of the package (`ember-qunit` reads its own this way);
`getConfig('ember-qunit')` reads the package's in a file of the app.
`dependencySatisfies('ember-source', …)` answers for the version of this
package, `{{version}}`, with prereleases as `@embroider/macros` counts them
(for `7.7.0-alpha.1`, `>= 7.0.0-alpha.1` holds and `>= 7.7.0` does not): in
a file of the app, and in an addon that lists `ember-source` among its
`peerDependencies` or `dependencies`. An addon that does not list it gets
false, as in any Ember build (`tracked-built-ins` and `@ember/test-helpers`
ask that way).

The package checks set such a configuration and install an addon of their
own from its tarball, with npm and with pnpm (in the repository:
`smoke-tests/gxt-native-package/fixture-addon/`). It has `ember-source` as a
peer and asks for eleven ranges: the page must show for each what `semver`
answers for `{{version}}`. It imports `fast-deep-equal`, a CommonJS package
and its peer, which the app installs and no file of the app imports. Its own
`node_modules` holds a second addon, which the app cannot resolve by name
and which imports `p-retry`, an ES module package whose dependency `retry`
is CommonJS. Both load, from the production build and from the dev server.
That second addon does not list `ember-source`, and gets false.

The app of [section 3](#3-move-an-existing-vite-app) adds to these, with
npm: `ember-welcome-page` 8.0 (a public asset), `@warp-drive/core`,
`@warp-drive/ember` and `@warp-drive/json-api` 5.8 (a CommonJS dependency,
`json-to-ast`; macros that read a global configuration, which
`vite.config.mjs` sets), `@embroider/router` 3.0, `ember-resolver` 13 and
`ember-load-initializers` 3 (plain packages), `ember-cli-deprecation-workflow`
4.0 and `qunit-dom` 3.6. Its JavaScript variant has the same with pnpm, and
`ember-headlessui` 0.19: loose-mode templates that find components and
helpers of three addons by name, through the module map.

Not exercised: the second set of addons with pnpm in the starter app; the
first set in an app of the app blueprint, but for `ember-basic-dropdown`,
`ember-modifier`, `ember-page-title` and `ember-truth-helpers`; a session
store of `ember-simple-auth` that keeps the session in a cookie
(`ember-cookies`);
`ember-power-calendar`, which needs a package for a date library; the
`pipe-action` and `toggle-action` helpers of
`@nullvoxpopuli/ember-composable-helpers`, which import the `ember` package;
the type declarations of the first set, but for `ember-modifier`,
`ember-page-title` and `tracked-built-ins`, and loose-mode templates checked
against the template registries of the addons; the second set of addons with
Yarn; a
name that a loose-mode addon template takes from a value
(`{{component this.name}}`), which the preset cannot read off the template;
a helper that a loose-mode addon template finds in the `modules` of
`app/app.js` (the starter app's way; a component and a modifier are found
there); an addon's Sass or Less files.

## Ember Inspector

[Ember Inspector](https://github.com/emberjs/ember-inspector) works with an
app on this package, from the dev server and from a production build. What
follows was checked with Ember Inspector 4.17.0, the extension as it is
published, and compared with the same app on Ember 7.6 with the Glimmer VM.

The Inspector finds an app that Vite builds through
`@embroider/legacy-inspector-support`, whatever Ember renders with. An app
made by the app blueprint sets it up in its `app/app.ts`. The starter app
does not: in `my-app`, install the package

<!-- guide:run inspector cwd=../gxt-native/my-app -->

```sh
npm install --save-dev @embroider/legacy-inspector-support@0.1.3
```

and set it up in `app/app.js`:

<!-- guide:file inspector/app/app.js -->

```js
import Application from 'ember-strict-application-resolver';
import setupInspector from '@embroider/legacy-inspector-support/ember-source-4.12';

export default class App extends Application {
  // Everything the app looks up by name (`service:clicks`, `route:about`,
  // `template:index`, …). Components, helpers and modifiers are imported where
  // they are used.
  modules = {
    ...import.meta.glob('./router.ts', { eager: true }),
    ...import.meta.glob('./routes/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./services/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
  };
  // Ember Inspector finds the app, and Ember's modules, through this.
  inspector = setupInspector(this);
}
```

The production build then has about a fifth more JavaScript: a second file,
which only the Inspector loads, and a first file that keeps every module of
Ember that the second one names.

The code that captures the render tree for the Components pane is in that
second file: a production build of an app without the support has none of it.
The tree itself exists in a production build only when Ember Inspector has
set `EmberENV._DEBUG_RENDER_TREE` before the page's scripts, as it does;
without it `captureRenderTree()` of `@ember/debug` throws.

What works, as on the Glimmer VM:

- The extension detects the app: its icon names Ember and its version, and
  the Ember panel of DevTools shows the app.
- **Components.** The tree lists the route templates, the components, the
  `{{#in-element}}` blocks, the elements that have a modifier and the
  modifiers, each with its arguments, and follows the page. A row highlights
  the elements of its component in the page and opens the component in the
  object inspector; its button shows the component's element in the Elements
  panel. With "select a component" on, the component under the pointer is
  highlighted, and a click selects it; so does "Inspect Ember Component" of
  the page's context menu. An element that `{{#in-element}}` renders
  elsewhere is found as well: the row of the block lists what the block
  renders, and highlights it where it is.
- **The object inspector**, for a component, a service, a controller, the
  router and any object that an argument holds: the object's own properties
  and those of its class, a `@tracked` property and a getter with their
  values, a service marked as one. A value that is edited there is set on
  the object, and the page follows; a change in the page changes the value
  that is shown.
- **Container**: the types and their instances, which open in the object
  inspector.
- **Deprecations**: the deprecations of a development build.
- **Render Performance** and **Promises**: the routes that a transition
  renders, and its promises.
- **Info**: the libraries and their versions.

What differs from an app on the Glimmer VM:

- A route template is listed by the name of its route (`Index`); a
  template-only component lists every argument it is given, also one its
  template does not read; the Container pane has no `service:-dom-builder`.
- When the Inspector starts, the page's console has
  `failed to setup in element support` once: the Inspector reaches for the
  element builder of the Glimmer VM, which this build does not have. The
  `{{#in-element}}` blocks are listed all the same.
- In a production build, a component that is a class has the name that the
  minifier gave the class, and a template-only component that a module
  declares (`const Row = <template>…</template>`) has no name left and is not
  listed: what it renders is listed under the component around it. A
  component's own properties also list `template`, the function it renders
  with, and the elements with a modifier come before the component's other
  children.

A production build that keeps the names of classes and functions lists the
components by the names the app's files give them. On Vite 8, with a second
config file next to the app's, `vite.inspect.config.mjs`:

<!-- guide:file inspector/vite.inspect.config.mjs -->

```js
// @ts-check
import { mergeConfig } from 'vite';
import config from './vite.config.mjs';

// The app's build, with the names of its classes and functions kept in the
// minified code: Ember Inspector then names the components of a production
// build as the app's files name them.
const keepNames = { function: true, class: true };

export default mergeConfig(config, {
  build: {
    rolldownOptions: {
      output: { minify: { mangle: { keepNames }, compress: { keepNames } } },
    },
  },
});
```

Build with it:

<!-- guide:run inspector-names cwd=../gxt-native/my-app -->

```sh
npx vite build --config vite.inspect.config.mjs
```

`npm run preview` serves that build, which has about an eighth more
JavaScript than the build of `npm run build`. On Vite 7, where terser
minifies, the options are `keep_classnames` and `keep_fnames` of
`build.terserOptions`; the package checks do not build with them.

What does not work, with this release of the Inspector and this version of
Ember, on the Glimmer VM as well: the **Routes** pane lists no route and
says `Routes could not be loaded. Cannot read properties of undefined
(reading 'replace')`. The router of this Ember version hands the Inspector
the route's manager where it expects the route. The route the app is on is
still followed.

Not checked: the **Data** pane. The starter app has no data library, and
the pane says so. WarpDrive registers its data adapter in the container,
which does not depend on what Ember renders with.

The package checks load the extension into the Chromium of Playwright and
use the Inspector's own panel on the starter app with the files above, from
`npm run preview` and from `npm run dev`: they read the tree, select and
pick components, edit values in the object inspector, follow a transition,
and open the other panes. The cases of the second list that the starter app
does not have (`{{#in-element}}`, a template-only component of a module)
were seen with the same extension on an app that has them, not by these
checks; so was a component with an `{{#each}}` and an `{{#if}}` in its
block, whose rows and branch are listed inside it.

## Supported

Strict-mode apps (`.gjs` / `.gts`; `ember-strict-application-resolver`, or
`ember-resolver` with the module map of an app made for `@embroider/vite`),
`@glimmer/component`, template-only components, helpers / modifiers
(including custom managers), `@tracked` / `@cached` / tracked collections,
services, routing / `LinkTo` / `{{outlet}}`, `<Input>` / `<Textarea>` (see
[`<Input>` and `<Textarea>`](#input-and-textarea)), the keywords `mut`,
`readonly` and `unbound` (see
[`mut`, `readonly` and `unbound`](#mut-readonly-and-unbound)), engines (see
[Engines](#engines)), v2 addons (see [Addons](#addons)), `renderComponent`,
loose-mode templates through `precompileTemplate()` and, in tests, through
the `hbs` tag (see [Tests](#tests)), runtime compilation through
`@ember/template-compiler`.

The package checks exercise, on Vite 8, the starter app (npm, pnpm and Yarn) and
apps made by Ember's app blueprint and moved to this package (npm and pnpm;
see [section 3](#3-move-an-existing-vite-app)). On Vite 7 they exercise the
starter app with npm (see [Vite 7](#vite-7)), and the repository's modern
reference app (`smoke-tests/modern-app/app`) and mount app
(`smoke-tests/modern-app/app-mount`), both with npm, through this package. The
loose-mode reference app is built against the same dist with the same compiler
flags, not through this package.

### `<Input>` and `<Textarea>`

Ember's built-in form components, with Ember's own classes:

```gjs
import { Input, Textarea } from '@ember/component';

<template>
  <Input @value={{this.name}} placeholder='Name' />
  <Input @type='checkbox' @checked={{this.subscribed}} />
  <Textarea @value={{this.about}} rows='3' />
</template>
```

- `@value` (and `@checked` of a checkbox) is bound both ways. The field
  shows the value, and what the user types is written to the property the
  argument reads, when the argument is a path: `this.name`,
  `this.person.name`, `@person.name`, `row.text` in an `{{#each}}`, and
  through a component that hands its own argument on (`@value={{@value}}`),
  the property that component's caller reads. `(get object key)` writes the
  key of the object. A path through an object that is missing writes
  nothing.
- Anything else is read and not written, as in Ember: a literal, the result
  of a helper (also one that returns its argument), `if` / `unless` / `or` /
  `and`, `concat`, a quoted attribute with a `{{…}}` in it. The field then
  keeps what the user types until the argument changes.
- `@type` sets the type of an `<Input>` (`text` when the browser does not
  know it); `@enter`, `@insert-newline` and `@escape-press` are called with
  the value and the event when the Enter or the Escape key goes up.
- HTML attributes and modifiers of the invocation are on the element. It has
  a generated `id`, which an `id` attribute replaces, and Ember's classes
  (`ember-text-field`, `ember-checkbox` or `ember-text-area`, and
  `ember-view`), to which a `class` attribute adds.
- The components are in the build of an app that imports them, and in no
  other. Nothing registers them by name. A loose-mode template that writes
  `<Input>` or `<Textarea>` still needs no import: the preset gives a
  `precompileTemplate()` call (and a template tagged with `hbs`) whose
  template has the tag the component in its `scope`, and the runtime
  compiler does the same. `{{component "input"}}` looks the component up by
  name and finds none, unless the app registers one as `component:input`.

What differs from Ember on the Glimmer VM:

- A path that starts at a JavaScript variable of the template's scope
  (`@value={{settings.name}}`, with `settings` imported or declared in the
  module) is read and not written: the field follows the property and keeps
  what the user types to itself. Paths that start at `this`, at an argument
  or at a block parameter are written, and so is
  `@value={{mut settings.name}}`.
- `@value={{this.args.value}}` is read and not written, without the
  assertion that Ember has in a development build for a write to a
  component's arguments.
- The Ember Inspector names the component of a loose-mode template `Input`
  (or `Textarea`), as it names one that a strict-mode template imports, not
  `input`.

The package checks render the form of the guide's test suite from a
production build and from the dev server, type into its fields and save the
note, and require that the build of the starter app, which has no such
field, holds none of the components.

### `<LinkTo>`

`<LinkTo>` follows the same rule as `<Input>` and `<Textarea>`: it is in the
build of an app that uses it, and in no other, and nothing registers it by
name. A strict-mode template imports it:

```gjs
import { LinkTo } from '@ember/routing';

<template>
  <LinkTo @route='about'>About</LinkTo>
</template>
```

A loose-mode template that writes `<LinkTo>` needs no import: the preset
gives a `precompileTemplate()` call (and a template tagged with `hbs`) whose
template has the tag the component in its `scope`, and the runtime compiler
does the same.

What differs from Ember on the Glimmer VM: an app has no `component:link-to`.
`{{component "link-to"}}` and `owner.factoryFor('component:link-to')` find
none, unless the app registers one under that name
(`import { LinkTo } from '@ember/routing'`), and neither does the curly form
`{{#link-to route="about"}}…{{/link-to}}`, which the preset refuses in a
template it compiles (see [Not supported](#not-supported)).

### `mut`, `readonly` and `unbound`

A template has the three keywords without an import, as in Ember:

```gjs
import { on } from '@ember/modifier';

<template>
  <button type='button' {{on 'click' (fn (mut this.isOpen) true)}}>Open</button>
  <Field @onChange={{fn (mut this.value)}} />
  <input {{on 'input' (pick 'target.value' (fn (mut this.name)))}} />
</template>
```

- `(fn (mut path) value)` is a function that sets the path to `value`, and
  `(fn (mut path))` one that sets it to what it is called with. `fn` is the
  keyword or the `fn` of `@ember/helper`, imported under that name. The path
  is `this.isOpen`, `this.person.address.city`, a path of a block parameter
  (`todo.done`, also in a row that reads its index), of an argument
  (`@person.name`) or of a variable of the JavaScript scope
  (`settings.theme`), or `(get object key)`. The property is set as `set` of
  `@ember/object` sets it: a tracked property and a setter get the value,
  and what read a plain property renders again. The function is the same
  for as long as the template is rendered, so `{{on}}` adds its listener
  once.
- Anywhere else `(mut path)` is the value of the path, as in Ember. A
  component that is given `@value={{mut this.name}}` reads the name in
  `{{@value}}` and in `this.args.value`, and sets it with
  `(fn (mut @value) …)`; `<Input @value={{mut this.name}} />` writes what the
  user types, as it does without `mut`.
- `(mut @value)` in a component sets the property that the argument is a
  path of where the component is invoked, also through a component that
  hands its own argument on, and whether or not `mut` is written there, as
  in Ember.
- What is not a path is refused when the template renders in a development
  build, with Ember's assertion (`You can only pass a path to mut`): a
  literal, the result of a helper, `if`, `concat`, a block parameter itself,
  an argument that was given one of these or `(readonly …)`. A production
  build sets nothing for it. A path through an object that is missing sets
  nothing.
- `(readonly value)` is the value. `<Input @value={{readonly this.name}} />`
  shows the name and does not write it.
- `(unbound value)` is the value as it is when the template, or the block
  it is in, is rendered: it does not follow the property afterwards. The
  members of `(unbound (hash …))` are read then as well. It takes one
  argument.
- The keywords are in the build of an app whose templates call them, and in
  no other. Nothing registers them by name: a compiled template that calls
  one imports it, and the runtime compiler binds them for a template that
  calls one.

What differs from Ember on the Glimmer VM:

- In Ember `(mut path)` is one value, which `fn` can call wherever the value
  comes from. Here `fn` gets the function where `(mut path)` is written as
  its first argument. A component that is given `@update={{mut this.name}}`
  writes `(fn (mut @update) value)`: for `(fn @update value)` the argument
  is the name and no function, and the call fails.
- A block that is yielded `(mut item.name)` gets the name. To let the block
  set it, yield the function: `{{yield item.name (fn (mut item.name))}}`.
  `(fn (mut name) value)` in the block sets the path only when no other
  parameter of the `{{yield}}` reads a property or calls a helper; next to
  such a parameter it is refused as no path.
- `fn` is taken by its name: the keyword, or a value of the template's scope
  that is called `fn`. With `import { fn as curry } from '@ember/helper'`,
  `(curry (mut this.name) value)` gets the name and no function.
- What a template reads from an unbound object afterwards
  (`{{#let (unbound this.person) as |person|}}{{person.name}}{{/let}}`)
  follows the property. In Ember that read is taken once as well.

## Not supported

Refused loudly:

- Classic `@ember/component` `Component`: throws on use (use
  `@glimmer/component`).
- ember-cli / `@embroider/compat` builds: this package's addon main throws.
- v1 addons, which need such a build: the preset fails the build when a file
  of the app imports one.
- `.hbs` template files: the preset fails the build of an app that has one
  under `app/`.
- `@embroider/vite`'s plugins in the same Vite config: the preset fails the
  build.
- A template tagged with `hbs` in a `.gjs` / `.gts` file, or with a `${}`
  placeholder: the preset fails the build.
- The curly forms `{{input …}}`, `{{textarea …}}` and `{{link-to …}}` (also
  as a block, `{{#link-to …}}`) in a loose-mode template that the preset
  compiles (a `precompileTemplate()` call, a template tagged with `hbs`): the
  preset fails the build. Write `<Input>`, `<Textarea>` and `<LinkTo>`.
- Glimmer VM packages (`@glimmer/opcode-compiler`, `@glimmer/vm`,
  `@glimmer/node`, …) and the wire-format template compiler
  (`ember-template-compiler`): not shipped; the preset refuses the import and
  says why.
- A `@lifeart/gxt` without the exports this dist imports: the preset refuses
  to build.
- On Vite 7, a production build whose `build.minify` is `'esbuild'`: esbuild
  is off, and the preset fails the build instead of letting Vite write an
  unminified bundle.
- On Vite 7, a `build.target` that is an edition before ES2022 or a list of
  browsers: nothing would lower the bundle, and the preset fails the build
  (see [Node, Vite and browsers](#node-vite-and-browsers)).
- Yarn's Plug'n'Play: the preset fails the build of an app that is installed
  without `node_modules` directories (see [Yarn](#yarn)).

No native implementation: FastBoot / SSR; the forms of `mut` that
[`mut`, `readonly` and `unbound`](#mut-readonly-and-unbound) lists as
different from Ember; the curly forms `{{input …}}` and `{{textarea …}}`
where the preset does not refuse them, in a `<template>` tag and in a
template compiled at runtime, which render an element and not the component;
the curly form `{{link-to …}}` in a template compiled at runtime, which
throws, because no component is registered as `link-to`.

A known gap, which is a defect of this build:

- An app in which no template has an SVG or MathML element (an `<svg>`, a
  `<math>`, or an element only they have, such as `<circle>` or `<mrow>`)
  does not ship the code that creates such elements. What it renders into an
  SVG or MathML element (`renderComponent` into an `<svg>`, an
  `{{#in-element}}` whose destination is one) is created as HTML elements: an
  `<a>` rendered into an `<svg>` of the page is not an SVG link. An app that
  needs it imports the code itself, `import '@lifeart/gxt/foreign-dom';`. In
  an app with such an element in any template, a template's top-level
  elements take the namespace of the element they render into, as in Ember.

Not exercised by the package checks: engines with routes (`this.mount()` in
the router map; Ember's own test suite covers them on this build); v2 addons
other than the ones [Addons](#addons) lists; a browser other than the three
that Playwright bundles (Safari, a release of Firefox or of Chrome, a mobile
browser). For package managers, for browsers and for the versions of Node,
Vite and TypeScript, see [Yarn](#yarn),
[Node, Vite and browsers](#node-vite-and-browsers) and
[Type checking](#type-checking).

## Troubleshooting

The messages below start with `[{{name}}@{{version}}]` when the preset throws
them. `…` stands for a part that varies.

> … is in this build. … compiles templates with the gxt compiler and resolves Ember itself; remove @embroider/vite's ember() / templateTag() / hbs() / resolver().

The Vite config still has a plugin of `@embroider/vite`. Use the starter's
`vite.config.mjs`.

> the app has … `.hbs` template file(s), which this package does not build: …

The app has a template in a `.hbs` file under `app/`. Move it into a `.gjs` /
`.gts` file: a route template is the default export of
`app/templates/<route>.gjs` and receives `@model` and `@controller`; the
template of a component goes into the file of the component.

> … is imported by …, where the preset does not compile a template tagged with `hbs`: it compiles one in a .js or .ts file of the app. A .gjs / .gts file has its templates in `<template>` tags.

A `.gjs` / `.gts` file, or a file of a package, imports `hbs` (from
`ember-cli-htmlbars`, `ember-cli-htmlbars-inline-precompile` or
`htmlbars-inline-precompile`). In a `.gjs` / `.gts` file, write the template
in a `<template>` tag; see [Tests written for ember-cli](#tests-written-for-ember-cli).

> … a template tagged with `hbs` is compiled at build time, so it cannot hold a `${}` placeholder (nor an escape sequence that a string cannot hold).

The template has a `${}` placeholder. Pass the value through the test:
`this.set('name', name)` and `{{this.name}}`.

> … the template writes `{{…}}`, the curly form of `<…>`, which the gxt-native build does not have. …

A loose-mode template (a `precompileTemplate()` call, or a template tagged
with `hbs`) writes `{{input …}}`, `{{textarea …}}` or `{{link-to …}}`. Write
the component: `<Input @value={{this.text}} />` for
`{{input value=this.text}}`, with HTML attributes as attributes
(`<Input @value={{this.text}} placeholder="Name" />`), and
`<LinkTo @route="about">About</LinkTo>` for
`{{#link-to route="about"}}About{{/link-to}}`.

> … is a v1 addon (its package.json does not say `"ember-addon": { "version": 2 }`), which only ember-cli can build, and … imports …

A file of the app imports a module of a v1 addon. Use a release of the addon
that is a v2 addon, or do without the addon.

> … is an import of the app by its own name, and the `exports` of its package.json have no entry for …

A file imports the app by its package name (`my-app/…`), and the `exports` of
the app's `package.json` do not map that path. Ember's app blueprint writes
`"./tests/*": "./tests/*"` and `"./*": "./app/*"` there.

> … loads `/@embroider/virtual/…`, a file that @embroider/vite makes up and this package does not. Remove the tag.

An HTML page of the app has a `<script>` or `<link>` tag for a file of
`@embroider/vite` other than the five of the app blueprint (`vendor.js`,
`vendor.css`, `app.css`, `test-support.js`, `test-support.css`).

> … runs Ember on @lifeart/gxt (no Glimmer VM) and is consumed through Vite

ember-cli or `@embroider/compat` loaded the package as an addon. Build with
Vite and the preset.

> … is a Glimmer VM package; … runs Ember on @lifeart/gxt and ships no Glimmer VM.

The app or an addon imports a Glimmer VM package (`@glimmer/vm`,
`@glimmer/opcode-compiler`, …). There is no replacement.

> … is not shipped: …

The import is one of the entries the package leaves out
(`ember-template-compiler`, `@ember/template-compiler/lib/…`,
`@ember/-internals/glimmer`); the message gives the reason and, where there is
one, the module to use instead. Only `@ember/test-helpers` gets a module for
`@ember/-internals/glimmer` (see [Tests](#tests)).

> … publishes (its dist has no such entry).

The import names an `@ember/…` module that this build of Ember does not have.
Check the specifier.

> the installed @lifeart/gxt does not provide … export(s) this dist imports: …

Another version of `@lifeart/gxt` is installed in place of the one the package
depends on, for example through an `overrides` or `resolutions` entry. Remove
it and install again.

> … resolves to …, not to this package's @lifeart/gxt (…)

An alias or another plugin redirects `@lifeart/gxt`. Remove it.

> `build.minify` is 'esbuild', and esbuild is off (Babel compiles the app's files), so this production build would not be minified. Remove the option (terser then minifies; install `terser`), or set it to false to build without minification.

On Vite 7 only. The Vite config, or the `--minify` option of `vite build`,
names esbuild as the minifier, and the preset has turned esbuild off.

> `build.target` is …, and on Vite 7 nothing lowers the bundle to it: esbuild, which would, is off (Babel compiles the app's files). …

On Vite 7 only. The Vite config, or the `--target` option of `vite build`,
names an edition before ES2022 or a list of browsers. Remove the option, or
build with Vite 8; see [Node, Vite and browsers](#node-vite-and-browsers).

> … finds the v2 addons of the app in node_modules directories, and Yarn's Plug'n'Play installs none: …

Yarn 4 installed the app with Plug'n'Play. Set `nodeLinker: node-modules` in
`.yarnrc.yml` and run `yarn install`; see [Yarn](#yarn).

> `@embroider/macros` is imported by …, a module that the Babel plugins of `buildMacros()` did not compile: its macro calls would throw in the browser. …

The build reached a module that still imports `@embroider/macros`. The macros
are calls that the Babel plugins of `buildMacros()` replace, and the module
named in the message did not go through them. For a file of the app, use the
first babel block of the starter's `vite.config.mjs` (its `extensions`, its
`include` and its `presets`). For a module of an addon, use the second block,
whose `include` is every v2 addon of the app (`emberAddons()`); for an addon
that `emberAddons()` does not name (one that only a package that is not an
addon depends on), add its name to that `include`.

> precompileTemplate: a template string reached runtime (…). The gxt-native build has no runtime template compiler: …

Thrown in the browser when a component renders. Its template is a
`precompileTemplate()` call that the gxt compiler did not compile at build
time: the template or the options of the call are not written out in the
call, or the module was pre-bundled by the dev server (an addon that
`emberAddons()` does not name: add it to `optimizeDeps.exclude`).

> Attempted to resolve …, which was expected to be a …, but nothing was found.

Thrown in the browser when a loose-mode template renders; in a production
build the message is `unresolved modifier …` (or `component`, `helper`). The
template names a component, helper or modifier that it does not import and
that the app's `modules` does not have. For a template of an addon, list the
addon's module under that name, as `app/app.js` does in [Addons](#addons).
For `input` or `textarea`, the template looks the built-in component up by
name (`{{component "input"}}`), and the package registers none: write
`<Input>`, or register the `Input` of `@ember/component` as
`component:input`.

> The private OutletView API has been removed. Use `renderComponent` from `@ember/renderer` instead.

Thrown in the browser when a rendering test starts. `@ember/test-helpers` was
compiled without `appEmberSatisfiesMacro`, or with it after the plugins of
`buildMacros()`, and renders as it does on Ember versions before 6.12. Use
the second babel block of the starter's `vite.config.mjs`.

> … is not supported by the gxt-native build (documented legacy drop). …

Thrown in the browser when a classic component is used. The message names
the replacement.

`npm error ERESOLVE could not resolve`, with
`peer ember-source@"…" from …` (or `peerOptional`)

npm compares the peer range an addon has for `ember-source` with the version
of this package, and a prerelease version (such as `7.7.0-alpha.1`) is in no
range that does not name a prerelease. Add an `overrides` entry for the addon,
as the starter's `package.json` has one for `@glint/ember-tsc`.

`YN0016: @lifeart/gxt@npm:…: All versions satisfying "…" are quarantined`

Yarn 4 does not install a version of a package in its first day on npm, and
the version of `@lifeart/gxt` that this package depends on is that new. Name
the package in `npmPreapprovedPackages`; see [Yarn](#yarn).
