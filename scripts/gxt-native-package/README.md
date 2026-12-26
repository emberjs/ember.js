# {{name}}

Ember `{{version}}` built to run on [`@lifeart/gxt`](https://github.com/lifeart/glimmer-next)
instead of the Glimmer VM: the `gxt-native` build of `ember-source`
(`EMBER_RENDER_BACKEND=gxt-native`). Templates compile to gxt's reactive DOM
code and `@tracked` / tags are gxt cells, so there is one reactive system and
no VM in the app bundle.

It is for modern apps built with Vite: Glimmer and template-only components in
`.gjs` / `.gts` files, the router, services, helpers, modifiers and tracked
state. ember-cli and `@embroider/vite` builds are not supported.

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
`scripts/build-gxt-native-package.mjs`, Node 20.19 or newer, and pnpm 10 (the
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

The app installs the package from that copy of the tarball. In `my-app`:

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
Yarn is not exercised.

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
    "terser": "^5.42.0",
    "vite": "^7.0.0"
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
- `vite` `^7.0.0` is the peer range of the package. npm refuses to install
  the package next to Vite 8.
- `terser` minifies the production build (see `vite.config.mjs`).
- `@ember/test-helpers`, `ember-qunit`, `qunit` and `playwright` are used by
  the tests only, and `@embroider/macros` by the build of the first two (see
  [Tests](#tests)).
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
// Their code may call the build-time macros of @embroider/macros, which the
// second babel block below evaluates.
const ADDONS = emberAddons();

export default defineConfig({
  // Babel (below) compiles the app's .js and .ts files, as in an Embroider
  // app: Vite's own esbuild transform would lower decorators its own way.
  esbuild: false,
  // esbuild is also Vite's default minifier: without it, name another one.
  build: { minify: 'terser' },
  plugins: [
    // Resolves Ember into the package and compiles .gjs / .gts files.
    emberGxtNative(),
    // TypeScript syntax and decorators (`@tracked`, `@service`) in .js / .ts.
    babel({
      babelHelpers: 'bundled',
      extensions: ['.js', '.ts'],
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
    }),
    // The macros in the addons, and in the runtime of @embroider/macros.
    babel({
      babelHelpers: 'bundled',
      include: [...ADDONS, '@embroider/macros'].map((name) => new RegExp(`/node_modules/${name}/`)),
      configFile: false,
      babelrc: false,
      // `appEmberSatisfiesMacro` first: it answers the macro that asks for the
      // app's Ember version, which @embroider/macros cannot read from a
      // package that is not named `ember-source`.
      plugins: [appEmberSatisfiesMacro, ...buildMacros().babelMacros],
    }),
  ],
});
```

`emberGxtNative()`:

- resolves Ember's modules (`@ember/*`, `@glimmer/tracking`, …) into the
  package: `dist/dev` for the dev server and `vite build --mode development`,
  `dist/prod` otherwise;
- resolves `@glimmer/component` and `@lifeart/gxt` to the copies of the
  package, so the bundle holds one of each;
- compiles `.gjs` / `.gts` files and build-time `precompileTemplate()` calls
  with the gxt compiler, under the flags the package was built with
  (`dist/gxt-native-contract.json`). It lowers the decorators of `.gjs` /
  `.gts` files itself;
- keeps the app's v2 addons out of the dev server's dependency pre-bundling
  (see [Addons](#addons)).

It takes two options. `mode: 'development' | 'production'` picks the dist and
the compile mode instead of Vite's mode. `disableHMR: true` leaves gxt's
hot-reload code out of a development compile; hot reload is not exercised by
the package checks.

The second babel block and `appEmberSatisfiesMacro` are there for the app's
addons, the ones the tests use among them; see [Tests](#tests) and
[Addons](#addons).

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
a service, `app/components/counter.gjs` a Glimmer component with `@tracked`
state and `{{on}}`, `app/components/greeting.gts` a typed one. `tsconfig.json`
is described in [Type checking](#type-checking), `tests/` in [Tests](#tests).

## 3. Move an existing Vite app

This is for an app built with `@embroider/vite`. The build is replaced, not
extended. Before you start: an app that needs a v1 addon (one that ember-cli
builds), `.hbs` files or classic components cannot move as it is; see
[Not supported](#not-supported).

1. `package.json`: remove the classic `ember-source`, `@embroider/vite`,
   `@embroider/compat`, `@embroider/core`, `ember-cli` and the `ember-cli-*`
   addons, `babel-plugin-ember-template-compilation`, `ember-resolver` and
   `@embroider/config-meta-loader`. Add the dependencies of the starter's
   `package.json` and put the tarball where its `ember-source` entry points.
2. `vite.config.mjs`: use the starter's. The preset fails the build when it
   finds the plugins of `@embroider/vite` (`ember()`, `classicEmberSupport()`,
   `templateTag()`, `hbs()`, `resolver()`). Delete `babel.config.cjs`: the
   starter's config does not read it, and its
   `babel-plugin-ember-template-compilation` compiles templates for the Glimmer
   VM, which this package does not have. `ember-cli-build.js` and `config/` are
   not read.
3. `index.html`: load the app with
   `<script type="module" src="/app/main.js"></script>` (the starter's
   `app/main.js`) and remove the `{{content-for}}` placeholders and the
   `/@embroider/virtual/…` tags; nothing fills them.
4. `app/app.js`: extend `ember-strict-application-resolver` and list the
   modules with `import.meta.glob`, as the starter does.
   `@embroider/virtual/compat-modules` is a module of `@embroider/vite`'s
   resolver and does not exist here.
5. `app/config/environment.js`: a plain module, as the starter's.
6. Templates: move every `.hbs` file into a `.gjs` / `.gts` file. A route
   template is the default export of `app/templates/<route>.gjs` and receives
   `@model` and `@controller`.
7. Replace classic components (`@ember/component`), `<Input>` and `<Textarea>`
   with Glimmer components and plain elements; they throw when used.

Of these steps, CI exercises the result (the starter app) and the refusals of
step 2. The migration of a real Embroider app is not exercised. Neither are
imports of the app by its package name (the starter imports by relative path),
initializers and `ember-resolver`. For the app's addons, see
[Addons](#addons).

## TypeScript

Building needs no `typescript` package, and the starter does not install one:

- `.gts` files are compiled by the preset; the Babel TypeScript preset that
  `@lifeart/gxt` depends on removes the types.
- `.ts` files are compiled by the babel block of `vite.config.mjs`
  (`@babel/plugin-transform-typescript`). Keep `esbuild: false`, as an
  Embroider app has it, and `build.minify: 'terser'` with it: Vite's default
  minifier is esbuild, and the preset fails a production build that would not
  be minified.

### Type checking

The package ships the type declarations of Ember's modules
(`ember-source/types`), of its `@glimmer/component` and of `ember-source/vite`.
The starter checks its `.ts` and `.gts` files against them with `ember-tsc`:
the `tsc` of [Glint](https://github.com/typed-ember/glint), which also checks
the templates of `.gts` files. An app made by Ember's app blueprint type
checks the same way. The two packages for that are not in the starter's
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

The `typecheck` script runs `ember-tsc --noEmit`. It prints nothing when the
app type checks, and tsc's diagnostics otherwise. TypeScript 6 is the newest
version `ember-tsc` 1.15 runs on: with TypeScript 7 it stops with
`Package subpath './lib/tsc' is not defined by "exports"`.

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

The package checks run both blocks above. They also add a `.ts` file and a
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

Not exercised: type checking of tests (`.ts` / `.gts` tests need `@types/qunit`
and the types of `@ember/test-helpers` and `ember-qunit`), Glint's editor
support (`@glint/tsserver-plugin`), other versions of TypeScript and Glint
than the ones above, and loose-mode templates (`.hbs`, which this package does
not build either). The declarations are those of the classic
`ember-source` `{{version}}`: they also describe what this build refuses or
does not ship (`@ember/component`'s classic `Component`, `<Input>`,
`<Textarea>`, the Glimmer VM packages), so code that uses those type checks
and then fails as [Not supported](#not-supported) says.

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
Not exercised: `render()` of a `precompileTemplate()` / `hbs` template with
the test as `this`, `pauseTest`, `setupOnerror`, test waiters, `ember-qunit`'s
test isolation validation, other test addons (`qunit-dom`, …), and tests
against a production build.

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
  modules are served one by one, like the app's.
- An addon's imports of Ember (`@ember/*`, `@glimmer/tracking`,
  `@glimmer/component`) resolve into this package, like the app's: the app
  and its addons share one copy of each module.

Install the addons. In `my-app`:

<!-- guide:run addons cwd=../gxt-native/my-app -->

```sh
npm pkg set 'overrides.ember-math-helpers.ember-source=$ember-source'
npm install ember-basic-dropdown@9.1.0 ember-content-editable@5.0.0 ember-content-editable-modifier@4.0.3 ember-math-helpers@5.0.0 ember-modifier@4.3.0 ember-page-title@9.1.0 ember-stargate@1.0.2 ember-style-modifier@4.7.0 ember-truth-helpers@5.0.0 tracked-built-ins@4.1.2
```

The first command is for an addon with a peer range for `ember-source`:
`ember-math-helpers` has `>= 4.12.0`. For npm, a prerelease version of this
package is not in that range, and the install fails with `ERESOLVE`; the
`overrides` entry tells npm to take the app's `ember-source` for that peer.
pnpm installs the addon without one. In `my-pnpm-app`:

<!-- guide:run pnpm-addons cwd=../gxt-native/my-pnpm-app -->

```sh
pnpm add ember-basic-dropdown@9.1.0 ember-content-editable@5.0.0 ember-content-editable-modifier@4.0.3 ember-math-helpers@5.0.0 ember-modifier@4.3.0 ember-page-title@9.1.0 ember-stargate@1.0.2 ember-style-modifier@4.7.0 ember-truth-helpers@5.0.0 tracked-built-ins@4.1.2
```

What an addon looks up by name, it finds in the app's `modules`: a service it
injects, and a component, helper or modifier that a loose-mode template of
the addon writes without importing it. `app/app.js` with the services of
`ember-page-title` and `ember-stargate`, and the modifier that the template
of `ember-content-editable` names:

<!-- guide:file addons/app/app.js -->

```js
import Application from 'ember-strict-application-resolver';
import ContentEditableModifier from 'ember-content-editable-modifier/modifiers/content-editable';
import PageTitleService from 'ember-page-title/services/page-title';
import PortalService from 'ember-stargate/services/-portal';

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
    // ember-stargate) and `modifier:content-editable` (the template of
    // ember-content-editable, which writes `{{content-editable}}` and does
    // not import it).
    './services/page-title.js': PageTitleService,
    './services/-portal.js': PortalService,
    './modifiers/content-editable.js': ContentEditableModifier,
  };
}
```

Components, helpers and modifiers are imported where they are used.
`app/components/addons.gjs`:

<!-- guide:file addons/app/components/addons.gjs -->

```gjs
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import BasicDropdown from 'ember-basic-dropdown/components/basic-dropdown';
import ContentEditable from 'ember-content-editable/components/content-editable';
import { add } from 'ember-math-helpers';
import { modifier } from 'ember-modifier';
import Portal from 'ember-stargate/components/portal';
import style from 'ember-style-modifier';
import { eq } from 'ember-truth-helpers';
import { TrackedArray } from 'tracked-built-ins';

// ember-modifier: the page has the class while the element is in it.
const pageClass = modifier((element, [name]) => {
  document.body.classList.add(name);
  return () => document.body.classList.remove(name);
});

export default class Addons extends Component {
  // tracked-built-ins: the template follows what the array holds.
  items = new TrackedArray(['one']);
  @tracked note = 'A note';

  addItem = () => {
    this.items.push(`item ${this.items.length + 1}`);
  };

  setNote = (note) => {
    this.note = note;
  };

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
      {{! ember-basic-dropdown: the content renders into <BasicDropdownWormhole /> }}
      <BasicDropdown as |dropdown|>
        <dropdown.Trigger data-test-trigger>Menu</dropdown.Trigger>
        <dropdown.Content data-test-content>{{this.items.length}} in the menu</dropdown.Content>
      </BasicDropdown>
      {{! ember-content-editable: its template finds its modifier by name }}
      <ContentEditable @value={{this.note}} @onChange={{this.setNote}} data-test-note />
      <p data-test-note-length>{{this.note.length}}</p>
      {{! ember-stargate: the block renders into <PortalTarget @name="footer" /> }}
      <Portal @target='footer'>
        <p data-test-portal>{{this.items.length}} in the footer</p>
      </Portal>
    </section>
  </template>
}
```

`app/templates/index.gjs` renders `<Addons />` and has
`{{pageTitle 'Home'}}`; `app/templates/application.gjs` has
`{{pageTitle 'my-app'}}`, the `<PortalTarget @name='footer' />` of
`ember-stargate` and the `<BasicDropdownWormhole />` of
`ember-basic-dropdown`. `tests/addons-test.gjs` is a rendering test of the
component. `tests/index.js` imports it, and calls `setTesting(true)` of
`@embroider/macros/src/addon/runtime` before the tests start: that is what
the `isTesting()` macro answers in an addon on the dev server, and
`ember-basic-dropdown` leaves its animations out of a test.

The package checks install these addons with the commands above, put the six
files into the starter app, build it and open the production build (npm and
pnpm) and the dev server (npm): the page shows what each addon does, updates
on a click and on typing, loses it on the other route and shows it again on
the way back.
On the dev server no module of an addon comes from a pre-bundled chunk, no
module is served under two URLs, and the rendering test passes. The
production bundle holds Ember from `dist/prod` only and one
`@glimmer/component`, the one of this package, although npm installed another
for the addons that have it as a peer. What they cover:

| Addon                                 | What it ships                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| `ember-basic-dropdown` 9.1            | components with strict templates, a class-based modifier, the `isTesting()` macro |
| `ember-stargate` 1.0                  | components with loose-mode templates, a service                                   |
| `ember-content-editable` 5.0          | a component whose loose-mode template finds a modifier by name; a style sheet     |
| `ember-content-editable-modifier` 4.0 | that modifier, class-based; a style sheet                                         |
| `ember-page-title` 9.1                | a class-based helper, a service that uses the router                              |
| `ember-modifier` 4.3                  | function and class-based modifiers (a modifier manager)                           |
| `ember-style-modifier` 4.7            | a class-based modifier                                                            |
| `ember-truth-helpers` 5.0             | plain functions and class-based helpers                                           |
| `ember-math-helpers` 5.0              | `helper()` functions; a peer range for `ember-source`                             |
| `tracked-built-ins` 4.1               | tracked collections; `appEmberSatisfies`, `dependencySatisfies`, `importSync`     |
| `ember-element-helper` 1.1            | through `ember-basic-dropdown`: `appEmberSatisfies`, `importSync`                 |
| `ember-resources` 7.1                 | through `ember-stargate`: a helper manager, `appEmberSatisfies`, `importSync`     |

What does not work:

- An addon module with macros that no Babel block compiled fails the build;
  see [Troubleshooting](#troubleshooting).
- An addon that uses classic components, `<Input>` or `<Textarea>`, imports a
  Glimmer VM package, or is a v1 addon: see [Not supported](#not-supported).
- A `precompileTemplate()` call whose template or options are not written out
  in the call cannot be compiled at build time, and the component throws
  when it renders; see [Troubleshooting](#troubleshooting).
- A name that a loose-mode template of an addon writes and the app's `modules`
  does not have throws when the template renders; see
  [Troubleshooting](#troubleshooting).

Not exercised: a loose-mode addon template that finds a component or a helper
by name, an addon with a CommonJS dependency (the dev server needs it in
`optimizeDeps.include`, as `'<addon> > <dependency>'`), addon styles other
than a `.css` file that a module of the addon imports, the type declarations
of addons, addons on Yarn, `dependencySatisfies('ember-source', …)` in an
addon that has `ember-source` as a peer, the macros that read a configuration
(`getOwnConfig`, `getConfig`), and macros in the app's own files (the first
babel block does not have the plugins that evaluate them).

## Supported

Strict-mode apps (`.gjs` / `.gts`, `ember-strict-application-resolver`),
`@glimmer/component`, template-only components, helpers / modifiers
(including custom managers), `@tracked` / `@cached` / tracked collections,
services, routing / `LinkTo` / `{{outlet}}`, engines (see
[Engines](#engines)), v2 addons (see [Addons](#addons)), `renderComponent`,
loose-mode templates through `precompileTemplate()`, runtime compilation
through `@ember/template-compiler`.

The package checks exercise the starter app (npm and pnpm), and the
repository's modern reference app (`smoke-tests/modern-app/app`) and mount app
(`smoke-tests/modern-app/app-mount`), both with npm, through this package, with
Vite 7. The loose-mode reference app is built against the same dist with the
same compiler flags, not through this package.

## Not supported

Refused loudly:

- Classic `@ember/component` `Component`, `<Input>`, `<Textarea>`: throw on use
  (use `@glimmer/component` / plain `<input>`).
- ember-cli / `@embroider/compat` builds: this package's addon main throws. A
  v1 addon needs such a build.
- `@embroider/vite`'s plugins in the same Vite config: the preset fails the
  build.
- Glimmer VM packages (`@glimmer/opcode-compiler`, `@glimmer/vm`,
  `@glimmer/node`, …) and the wire-format template compiler
  (`ember-template-compiler`): not shipped; the preset refuses the import and
  says why.
- A `@lifeart/gxt` without the exports this dist imports: the preset refuses
  to build.
- A production build with `esbuild: false` and no other minifier: the preset
  fails it instead of letting Vite write an unminified bundle.

No native implementation: FastBoot / SSR, `.hbs` template files.

Not exercised by the package checks: engines with routes (`this.mount()` in
the router map; Ember's own test suite covers them on this build); v2 addons
other than the ones [Addons](#addons) lists; Vite 8 (outside the package's
peer range); Yarn.

## Troubleshooting

The messages below start with `[{{name}}@{{version}}]` when the preset throws
them. `…` stands for a part that varies.

> … is in this build. … compiles templates with the gxt compiler and resolves Ember itself; remove @embroider/vite's ember() / templateTag() / hbs() / resolver().

The Vite config still has a plugin of `@embroider/vite`. Use the starter's
`vite.config.mjs`.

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

> `esbuild: false` turns off Vite's default minifier, so this production build would not be minified. Set `build.minify` to 'terser' (and install `terser`), or to false to build without minification.

The Vite config has `esbuild: false` and leaves `build.minify` at its default.
Add `build: { minify: 'terser' }`, as in the starter's `vite.config.mjs`.

> `@embroider/macros` is imported by …, a module that the Babel plugins of `buildMacros()` did not compile: its macro calls would throw in the browser. …

The build reached a module that still imports `@embroider/macros`. The macros
are calls that the Babel plugins of `buildMacros()` replace, and the module
named in the message did not go through them. For a module of an addon, use
the second babel block of the starter's `vite.config.mjs`, whose `include`
is every v2 addon of the app (`emberAddons()`); for an addon that
`emberAddons()` does not name (one that only a package that is not an addon
depends on), add its name to that `include`.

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

> The private OutletView API has been removed. Use `renderComponent` from `@ember/renderer` instead.

Thrown in the browser when a rendering test starts. `@ember/test-helpers` was
compiled without `appEmberSatisfiesMacro`, or with it after the plugins of
`buildMacros()`, and renders as it does on Ember versions before 6.12. Use
the second babel block of the starter's `vite.config.mjs`.

> … is not supported by the gxt-native build (documented legacy drop). …

Thrown in the browser when a classic component, `<Input>` or `<Textarea>` is
used. The message names the replacement.

`npm error ERESOLVE could not resolve`, with
`peer ember-source@"…" from …` (or `peerOptional`)

npm compares the peer range an addon has for `ember-source` with the version
of this package, and a prerelease version (such as `7.7.0-alpha.1`) is in no
range that does not name a prerelease. Add an `overrides` entry for the addon,
as the starter's `package.json` has one for `@glint/ember-tsc`.
