#!/usr/bin/env node
// Follows the guide of the gxt-native Ember package
// (scripts/gxt-native-package/README.md, shipped in the tarball) literally, from
// the checkout it runs in, so the guide cannot drift from what works:
//
//   1. every code block of the guide is accounted for: a `guide:file` block is
//      byte-identical to the file it shows (a file of the starter app, or of
//      what the guide adds to it: engine/ and addons/ in this directory), a
//      `guide:run` block is run by this script exactly as written (bash, in
//      the directory the guide names), a `guide:serve` block is started
//      exactly as written and the app it serves is checked in a headless
//      browser of Playwright (Chromium, or the one `--browser` names), a
//      `guide:example` block is listed as not run; an `sh` block without a
//      marker fails the check;
//   2. the tarball the guide's build command packs holds that same guide and
//      that same starter app (starter/ in this directory);
//   3. the starter app, created, installed, built, served and tested by the
//      guide's commands outside the checkout, renders its route, updates
//      tracked state on a click and navigates to its second route — from the
//      production build and from the dev server, with npm; with pnpm, the
//      guide's commands create, install, build and test it, and its
//      production build passes the same browser check. Its tests are written
//      with @ember/test-helpers and ember-qunit: a rendering test and an
//      application test, both of which must have run and passed;
//   4. with the files of the guide's Engines section added to it, that app
//      builds, and `{{mount}}` renders the engine with its model, follows the
//      model and renders the engine again when its route is entered again —
//      from the production build and from the dev server, where the keyword's
//      module is served from the package (and is not served to the app
//      without those files);
//   5. the guide's commands add the type-check packages to that app (npm and
//      pnpm) and its `typecheck` script passes: the app's .ts and .gts files
//      and its Vite config, against the type declarations of the tarball.
//      The same script reports each of a set of deliberate type errors, in a
//      .ts file, in the template of a .gts file and in the Vite config, at its
//      line; without Glint, `tsc` reports those outside the .gts file. With
//      the check of declaration files on, those of the package have no error;
//   6. what the guide says is refused is refused, with the quoted message;
//   7. with the addons of the guide's Addons section installed by the guide's
//      commands (npm and pnpm) and the files of that section added, the app
//      builds and shows what each addon does: a component with a strict
//      template and one with a loose-mode template (`precompileTemplate()`
//      calls in node_modules), one whose loose-mode template finds a modifier
//      by name, a class-based and a function modifier, plain and class-based
//      helpers, a service the addon looks up by name, a tracked collection,
//      a style sheet, and the macros of @embroider/macros those addons call. It updates on a click and is torn down with its route, from the
//      production build and, with npm, from the dev server, where every
//      module of an addon is served through the build's plugins, under one
//      URL; a rendering test of the addon components passes. `emberAddons()`
//      of the preset names every v2 addon that was installed. What the guide
//      says about npm and the addon's `ember-source` peer range holds, and a
//      build that leaves an addon's macros in fails with the quoted message.
//      One of the addons has a loose-mode template that finds another of its
//      components by name, a peer that the app installs and a style sheet
//      that the app imports by a name of the addon's `exports`; the app's
//      own style sheet imports the style sheet of another addon. The type check
//      reports wrong uses of three of the addons. Then, not the guide: a
//      v2 addon of this directory (fixture-addon/) is packed and installed,
//      and the Vite config gets a configuration for the macros. The app
//      shows what `getOwnConfig()`, `getConfig()` and
//      `dependencySatisfies('ember-source', …)` answer in a file of the app
//      and in the addon, which has `ember-source` as a peer, what the
//      addon's CommonJS peer answers, and the result of a call that an addon
//      inside that addon makes through an ES module package with a CommonJS
//      dependency, from the production build and from the dev server, with
//      npm and with pnpm;
//   8. the commands and the file of the guide's section 3 move an app made
//      by Ember's app blueprint to the package: the guide's command generates
//      the app (the blueprint version it names, TypeScript, the welcome page,
//      WarpDrive), and this check adds what the blueprint's own test suite
//      adds to a generated app (a route with a template and a style, a
//      component, an initializer and an instance initializer, and their
//      tests). The guide's commands change its dependencies and remove its
//      Babel and ember-cli build files, its Vite config becomes the one the
//      guide shows, and no file under app/, tests/ or config/ nor an HTML
//      page changes. The app then installs with npm, builds, and from the
//      production build and from the dev server shows the welcome page with
//      its image and style, the page title, the configuration of its
//      environment and what the initializers set, and follows a link to the
//      second route. The app's own `test` script (a development build, run
//      by testem in Chrome) passes with the tests the blueprint's suite
//      expects, and the same tests pass on the test page of the dev server.
//      On the app as the blueprint generated it, the guide's commands format
//      the files of the guide and the app's `lint` script passes (type
//      check, ESLint, template and style linters, Prettier). With the files
//      of the blueprint's WarpDrive suite, the app renders the record a
//      store request returns, and its tests pass. The same commands and
//      files then move the app that the blueprint generates in JavaScript
//      for pnpm (the blocks of the guide for it), with the blueprint's suite
//      for a JavaScript app and a test of an addon whose loose-mode
//      templates find components and helpers by name (migrate-js/ in this
//      directory); and the app that it generates without the welcome page
//      and without WarpDrive, whose Vite config is the starter's;
//   9. the starter app is on Vite 8, and so is all of the above. With
//      `--vite 7`, the command of the guide's Vite 7 section moves the new
//      app to Vite 7 before it is installed, and 3, 4, 6 and 7 (with npm) are
//      checked on it. On either version the decorators of the app's .ts
//      files are the ones Babel compiled (a `@tracked` field of a service
//      updates the page), the production build is minified, and a class
//      field of a .ts file is a field in a build whatever tsconfig.json says;
//  10. the page follows an edit of a file while the dev server runs, as the
//      guide says: an edit of a module reloads the page (the template and
//      the class of a .gjs component, a .gts component, route templates, a
//      .ts service, app/router.ts, the files of a mounted engine, a
//      component under test on the test page, which runs the tests again),
//      with the state of the page gone, on the same URL, with one copy of
//      everything and no error; an edit of a style sheet updates the page in
//      place, with its state; a syntax error in a template shows the dev
//      server's error overlay, and its fix the app. In the app of the app
//      blueprint, the style sheet that index.html links is updated in place,
//      and an edit of config/environment.js reloads the page;
//  11. the tests of an Ember app work as the guide's Tests section says. With
//      the files of suite/ in this directory in the starter app (the tests
//      that section describes, and what of the app they test), the app's
//      `test` script passes, with npm and with pnpm. The test page of a
//      development build (`vite build --mode development`) passes them too:
//      the preset runs such a build with NODE_ENV=development. On the test
//      page of the dev server, each of the tests that must fail does, with
//      the message it must have. What that section says is refused fails the build with
//      the quoted message. In the app of the app blueprint, with the
//      tests/test-helper.ts of the guide's section 3, the `test` script
//      passes with tests written as a suite of an ember-cli app writes them
//      (migrate-suite/ in this directory). The form of that suite is made of
//      `<Input>` and `<Textarea>`: from a production build and from the dev
//      server, what is typed into its fields is what the component they are
//      bound to has, and a saved note empties them. The components are in
//      that build, and not in the build of the starter app, which has no
//      such field. A build with a loose-mode template that writes the curly
//      form `{{input …}}` or `{{textarea …}}` fails with the quoted message;
//  12. the second install command of the guide's Addons section installs the
//      addons that apps most often have (npm; on Vite 8 and on Vite 7), and
//      with the files of more-addons/ in this directory the starter app has
//      a route for each of them, with one use of the addon. For each addon
//      the page is driven in the headless browser, from the production build
//      and from the dev server, and what it shows is read: a task of
//      ember-concurrency runs, drops and is cancelled; ember-power-select
//      opens, filters and selects; ember-intl translates and formats in two
//      locales, with translations that @ember-intl/vite loads;
//      ember-simple-auth protects a route, authenticates, restores the
//      session after a reload and ends it; and so on (MORE_ADDON_USES). The
//      tests of those files, written with the test helpers of the addons,
//      pass in the app's `test` script and on the test page of the dev
//      server;
//  13. the commands of the guide's Addons section for an app of the app
//      blueprint install those addons into two of the apps that 8 moved to
//      the package: with npm into the app with the welcome page and
//      WarpDrive, with pnpm into the one without. With the files of
//      migrate-addons/ in this directory, each app uses the addons as their
//      READMEs say for an app with ember-resolver and
//      ember-load-initializers. Its app/app.ts lists no module of an addon
//      and wraps the resolver for ember-can; services are injected by name;
//      the session of ember-simple-auth is the one the addon's initializer
//      registers, and it finds the session store, the authenticator and the
//      configuration of the app by name. The route templates are .gts
//      files: the app's type check (`ember-tsc --noEmit`) passes over them
//      and over the tests, and reports each of a set of deliberate type
//      errors against the declarations of eight of the addons. For each
//      addon the page is driven as in 12, from the production build and
//      from the dev server. The app's `test` script (testem) and the test
//      page of the dev server pass with tests that use the test helpers of
//      the addons, and with rendering tests whose templates, tagged with
//      `hbs`, find helpers, components and modifiers of the addons by name,
//      through the module map; so does such a test that is written while
//      the dev server runs;
//  14. a dev server that starts without the dependencies an earlier one
//      pre-bundled serves a page that is final, as the guide says: for the
//      page of the app and for the test page, in the starter app and in the
//      app of 12, the server pre-bundles no dependency after it has started,
//      the page is loaded once, and no request is answered with 504. The
//      preset names the packages that the app's own files import, also the
//      ones Vite does not find: those of .gjs / .gts files, and the runtime
//      that compiled files import;
//  15. what the guide says of the versions of Vite and of `build.target`.
//      The starter app is installed on the oldest release of the Vite major
//      of the run (7.0.0 or 8.0.0, where the peer range of the package
//      starts): it builds, renders from the production build and from the
//      dev server, and passes its tests. On Vite 8 a build for `es2020` is
//      lowered (its bundle parses as ES2020, which the bundle of the default
//      build does not) and its page works; on Vite 7, where nothing lowers a
//      bundle, a build for `es2020` or for a list of browsers fails with the
//      quoted message. A build for `esnext` works on both;
//  16. the type check passes, and reports the deliberate type errors, with
//      the other TypeScript versions the guide names (the oldest, and the
//      newest of TypeScript 5);
//  17. with `--starter`: the Yarn commands of the guide. With Yarn 4 and a
//      node_modules directory the starter app installs, builds, renders from
//      `yarn preview` and from `yarn dev`, passes its tests and its type
//      check, which reports the deliberate type errors, and gets the addons
//      of the first command of the Addons section without a `resolutions`
//      entry: with the files of that section it builds and shows what each
//      addon does. With Plug'n'Play it installs, and the preset fails its
//      build with the quoted message. With Yarn 1 it installs, builds,
//      renders and passes its tests;
//  18. Ember Inspector, as the guide's Ember Inspector section says. The
//      extension is the published one (inspector.mjs names its version and
//      the checksum of its tarball, which is downloaded; the check fails
//      when it cannot be) and runs in the Chromium of Playwright. With the
//      command and the files of that section, which give the starter app
//      @embroider/legacy-inspector-support, the extension finds the app from
//      the production build and from the dev server, and its icon names the
//      Ember version. The Inspector's own panel is then used as a developer
//      uses it: the component tree lists the route templates, components,
//      elements with modifiers and their arguments; a row highlights the
//      component's elements in the page and opens the component in the
//      object inspector; a value edited there changes the page, and a click
//      in the page changes the value shown; an element picked in the page
//      selects its component; the tree follows a transition to another
//      route and back; the Container pane lists the service, which opens
//      and takes an edit; a deprecation is listed (dev server); a transition
//      is listed by the Render Performance and the Promises panes; the Info
//      pane names the libraries. What the guide says is different from an
//      app on the Glimmer VM, or does not work, is checked as well: the
//      names of a production build and the build that keeps them (its
//      second Vite config), the Routes pane, the message of the console;
//  19. with `--browser firefox` or `--browser webkit`: all of the above but
//      17 and 18, with every page driven in that browser of Playwright and
//      not in its Chromium. The block of the guide's Tests section that
//      names a browser runs the tests of the starter app in it (as written
//      for Firefox, and with the other name for WebKit, as the guide says),
//      and from then on the `test` script of every app runs in it as well.
//
//   node smoke-tests/gxt-native-package/guide-check.mjs [--static] [--clean]
//     [--vite 7] [--starter] [--browser firefox|webkit]
//     [--gxt <@lifeart/gxt tarball>] [--json <result file>]
//
//   --static  only the checks that run nothing (1, and the quoted messages)
//   --vite    the Vite major the new app is checked on: 8 (the default, the
//             starter's) or 7. With 7, the type check, the pnpm commands,
//             the app of the app blueprint (which stays on its Vite 8) and
//             Ember Inspector are not run.
//   --starter only the starter app: 1 to 3 and 14 with npm, then 17 (not 18). This is
//             the run on another Node version than the one of the full runs.
//             The Yarn commands are run here only. With `--browser firefox`
//             or `--browser webkit` it is the run of every pull request in
//             that browser, without 17.
//   --browser the browser of Playwright that every page of the run is driven
//             in: chromium (the default), firefox or webkit. With another
//             browser than Chromium, the block of the guide's Tests section
//             that names a browser is run as well, the `test` script of every
//             app then runs in that browser (TEST_BROWSER), and neither the
//             Yarn commands nor Ember Inspector are run. The tests that testem
//             runs (the apps of the app blueprint) stay in Chrome.
//   --clean   remove the directory the guide builds into (../gxt-native) first;
//             without it an existing directory fails the guide's own `mkdir`
//   --gxt     the package was built against a @lifeart/gxt that is not the npm
//             release of its version (a local gxt build): install that tarball
//             for every @lifeart/gxt through an `overrides` entry. This is NOT
//             the guide (which installs gxt from npm) and is reported as such;
//             the pnpm commands are not run.
//
// Exit 0 = every check passed.
import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { browserName, launchBrowser } from '../../scripts/gxt-test-runner/browser.mjs';
import { fetchInspector, inspect, INSPECTOR } from './inspector.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const TEMPLATES = join(ROOT, 'scripts/gxt-native-package');
const GUIDE = join(TEMPLATES, 'README.md');
const STARTER = join(HERE, 'starter');
// The files the guide's Engines section adds to the starter app or replaces
// in it, at their paths in the app.
const ENGINE = join(HERE, 'engine');
// The files the guide's Addons section adds to the starter app or replaces
// in it, at their paths in the app.
const ADDONS = join(HERE, 'addons');
// The files the guide's Ember Inspector section adds to the starter app or
// replaces in it, at their paths in the app.
const INSPECTOR_FILES = join(HERE, 'inspector');
// The package of the command of that section.
const INSPECTOR_SUPPORT = '@embroider/legacy-inspector-support';
// The addons the commands of that section install, and the two v2 addons
// those depend on that the app does not list.
const ADDON_PACKAGES = [
  'ember-basic-dropdown',
  'ember-content-editable',
  'ember-content-editable-modifier',
  'ember-math-helpers',
  'ember-modifier',
  'ember-page-title',
  'ember-pikaday',
  'ember-stargate',
  'ember-style-modifier',
  'ember-truth-helpers',
  'tracked-built-ins',
];
const TRANSITIVE_ADDON_PACKAGES = ['ember-element-helper', 'ember-resources'];
// More addons, with npm: the ones the second install command of the guide's
// Addons section installs (its `more-addons` block), and the files that use
// each of them on a route of its own, at their paths in the starter app
// (they replace its app/app.js, app/router.ts, application template, Vite
// config and tests/index.js, and add the rest).
const MORE_ADDONS = join(HERE, 'more-addons');
// The test files of MORE_ADDONS and their test modules.
const MORE_ADDONS_TEST_FILES = ['tests/more-addons-test.gjs', 'tests/power-select-test.gjs'];
const MORE_ADDONS_TEST_MODULES = [
  'More addons | ember-cli-flash',
  'More addons | ember-concurrency',
  'More addons | ember-intl',
  'More addons | ember-keyboard',
  'More addons | ember-power-select',
  'More addons | ember-primitives',
  'More addons | ember-simple-auth',
];
// The text of every element that matches a selector, as a page reads it.
const textsOf = (selector) =>
  `[...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => e.textContent.replace(/\\s+/g, ' ').trim())`;
// What the check does with each addon, in a browser: the route that uses
// it, what that shows (`what`, for the name of the check) and the steps
// (addonUseSteps). `plain`: not a v2 addon. `transitive`: the v2 addons it
// brings that the app does not list. `storage`: the use keeps something in
// the browser's storage.
//
// Three uses have a step that must happen while the page waits: a second
// click while a task of ember-concurrency runs, a message of ember-cli-flash
// read before its timeout, a component removed before its timer of
// ember-lifeline. The page waits one second in each. Two clicks and a read
// take Playwright about 100 ms in Chromium and in WebKit and up to 250 ms in
// Firefox, on a machine that does nothing else.
const MORE_ADDON_USES = [
  {
    addon: 'ember-concurrency',
    path: '/concurrency',
    what: 'a task made by the Babel plugin runs from the `perform` helper, shows its state, drops a second run, and a task ends with its component',
    steps: [
      ['text', '[data-test-state]', 'idle'],
      ['match', '[data-test-ticks]', '^[1-9]\\d*$'],
      ['click', '[data-test-save]'],
      ['click', '[data-test-save]'],
      ['text', '[data-test-state]', 'saving'],
      ['text', '[data-test-result]', 'saved 2'],
      ['text', '[data-test-state]', 'idle'],
      ['still', '[data-test-result]', 'saved 2', 1300],
      ['click', '[data-test-stop]'],
      ['count', '[data-test-ticker]', 0],
      ['frozen', '[data-test-ticks]', 200],
    ],
  },
  {
    addon: 'ember-power-select',
    path: '/power-select',
    what: 'the select opens, filters its options by what is typed, and takes one with the Enter key and one with the mouse; its block is rendered once for the city it shows',
    steps: [
      ['text', '[data-test-city]', 'Lisbon'],
      ['text', '.ember-power-select-selected-item', 'Lisbon'],
      ['click', '[data-test-count-labels]'],
      ['text', '[data-test-labels]', '1 rendered, 1 on the page (1)'],
      ['click', '.ember-power-select-trigger'],
      ['count', '.ember-power-select-option', 4],
      ['fill', '.ember-power-select-search-input', 'be'],
      ['count', '.ember-power-select-option', 1],
      ['text', '.ember-power-select-option', 'Berlin'],
      ['press', 'Enter'],
      ['text', '[data-test-city]', 'Berlin'],
      ['count', '.ember-power-select-option', 0],
      ['click', '[data-test-count-labels]'],
      ['text', '[data-test-labels]', '1 rendered, 1 on the page (2)'],
      ['click', '.ember-power-select-trigger'],
      ['count', '.ember-power-select-option', 4],
      ['click', '.ember-power-select-option:has-text("Madrid")'],
      ['text', '[data-test-city]', 'Madrid'],
      ['text', '.ember-power-select-selected-item', 'Madrid'],
      ['count', '.ember-power-select-option', 0],
      ['click', '[data-test-count-labels]'],
      ['text', '[data-test-labels]', '1 rendered, 1 on the page (3)'],
    ],
  },
  {
    addon: 'ember-intl',
    path: '/intl',
    what: 'the `t`, `formatNumber` and `formatDate` helpers show the translations that @ember-intl/vite loaded, and follow the locale of the service',
    steps: [
      ['text', '[data-test-greeting]', 'Hello, Zoey!'],
      ['text', '[data-test-items]', '3 items'],
      ['text', '[data-test-price]', '€1,234.50'],
      ['text', '[data-test-day]', 'January 15, 2026'],
      ['text', '[data-test-locale]', 'en-us'],
      ['click', '[data-test-german]'],
      ['text', '[data-test-greeting]', 'Hallo, Zoey!'],
      ['text', '[data-test-items]', '3 Einträge'],
      ['text', '[data-test-price]', '1.234,50 €'],
      ['text', '[data-test-day]', '15. Januar 2026'],
      ['text', '[data-test-locale]', 'de-de'],
      ['eval', 'document.documentElement.lang', 'de-de'],
    ],
  },
  {
    addon: 'ember-simple-auth',
    path: '/account',
    transitive: ['ember-cookies'],
    storage: true,
    what: 'a route that needs a session sends a visitor to the login route, the authenticator of the app rejects and accepts, the session outlives a reload, and ends',
    steps: [
      ['path', '/login'],
      ['fill', '[data-test-name]', 'Zoey'],
      ['fill', '[data-test-password]', 'wrong'],
      ['click', '[data-test-sign-in]'],
      ['text', '[data-test-error]', 'Wrong password'],
      ['path', '/login'],
      ['fill', '[data-test-password]', 'secret'],
      ['click', '[data-test-sign-in]'],
      ['path', '/account'],
      ['text', '[data-test-user]', 'Signed in as Zoey'],
      ['reload'],
      ['path', '/account'],
      ['text', '[data-test-user]', 'Signed in as Zoey'],
      ['click', '[data-test-sign-out]'],
      ['path', '/'],
      ['count', '[data-test-account]', 0],
      ['goto', '/account'],
      ['path', '/login'],
    ],
  },
  {
    addon: '@ember/render-modifiers',
    path: '/render-modifiers',
    what: '`didInsert`, `didUpdate` and `willDestroy` call their functions with the element and the arguments',
    steps: [
      ['text', '[data-test-box]', 'box inserted'],
      ['click', '[data-test-count]'],
      ['text', '[data-test-box]', 'updated to 1'],
      ['click', '[data-test-count]'],
      ['text', '[data-test-box]', 'updated to 2'],
      ['click', '[data-test-hide]'],
      ['count', '[data-test-box]', 0],
      ['text', '[data-test-removed]', 'updated to 2'],
    ],
  },
  {
    addon: '@ember/string',
    plain: true,
    path: '/string',
    what: 'its functions are helpers of a template',
    steps: [
      ['text', '[data-test-dasherized]', 'inner-html'],
      ['text', '[data-test-camelized]', 'myFavoriteItems'],
      ['text', '[data-test-classified]', 'CssClassName'],
      ['text', '[data-test-underscored]', 'action_name'],
    ],
  },
  {
    addon: 'ember-inflector',
    path: '/inflector',
    what: 'the `pluralize` helper and the `singularize` function',
    steps: [
      ['text', '[data-test-one]', '1 person'],
      ['text', '[data-test-many]', '3 people'],
      ['text', '[data-test-word]', 'categories'],
      ['text', '[data-test-single]', 'person'],
    ],
  },
  {
    addon: 'ember-set-helper',
    path: '/set-helper',
    what: 'the `set` helper sets a tracked property on a click',
    steps: [
      ['text', '[data-test-greeting]', 'Hello'],
      ['click', '[data-test-bye]'],
      ['text', '[data-test-greeting]', 'Goodbye'],
    ],
  },
  {
    addon: 'ember-async-data',
    path: '/async-data',
    what: '`TrackedAsyncData` and the `load` helper follow a promise that resolves and one that rejects',
    steps: [
      ['text', '[data-test-report-state]', 'PENDING'],
      ['text', '[data-test-report]', 'no report'],
      ['text', '[data-test-upload-state]', 'PENDING'],
      ['text', '[data-test-upload]', 'no error'],
      ['click', '[data-test-finish]'],
      ['text', '[data-test-report-state]', 'RESOLVED'],
      ['text', '[data-test-report]', '42 rows'],
      ['text', '[data-test-upload-state]', 'PENDING'],
      ['click', '[data-test-fail]'],
      ['text', '[data-test-upload-state]', 'REJECTED'],
      ['text', '[data-test-upload]', 'No connection'],
    ],
  },
  {
    addon: 'tracked-toolbox',
    path: '/tracked-toolbox',
    what: '`@localCopy` and `@trackedReset` follow an argument and keep a local change until it changes',
    steps: [
      ['text', '[data-test-local]', 'Draft'],
      ['text', '[data-test-edits]', '0'],
      ['fill', '[data-test-title]', 'Mine'],
      ['text', '[data-test-local]', 'Mine'],
      ['text', '[data-test-edits]', '1'],
      ['text', '[data-test-source]', 'Draft'],
      ['click', '[data-test-publish]'],
      ['text', '[data-test-source]', 'Published'],
      ['text', '[data-test-local]', 'Published'],
      ['text', '[data-test-edits]', '0'],
      ['eval', "document.querySelector('[data-test-title]').value", 'Published'],
    ],
  },
  {
    addon: 'ember-cli-flash',
    path: '/flash',
    what: 'the service queues messages, `<FlashMessage>` shows them, one goes after its timeout and one on a click',
    steps: [
      ['count', '[data-test-message]', 0],
      ['click', '[data-test-saved]'],
      ['count', '[data-test-message]', 1],
      ['text', '[data-test-message]', 'Saved'],
      [
        'eval',
        "document.querySelector('[data-test-message]').classList.contains('alert-success')",
        true,
      ],
      ['click', '[data-test-warn]'],
      ['count', '[data-test-message]', 2],
      ['count', '[data-test-message]', 1],
      ['text', '[data-test-message]', 'Saved'],
      ['click', '[data-test-message]'],
      ['count', '[data-test-message]', 0],
    ],
  },
  {
    addon: 'ember-keyboard',
    path: '/keyboard',
    what: 'the `onKey` helper answers a shortcut of the page, and the `onKey` modifier a key of a field',
    steps: [
      ['text', '[data-test-saves]', '0'],
      ['press', 'Alt+KeyS'],
      ['text', '[data-test-saves]', '1'],
      ['fill', '[data-test-field]', 'A note'],
      ['press', 'Enter'],
      ['text', '[data-test-submitted]', 'A note'],
      ['text', '[data-test-saves]', '1'],
    ],
  },
  {
    addon: 'ember-focus-trap',
    path: '/focus-trap',
    what: 'the `focusTrap` modifier keeps the Tab key inside its element and gives the focus back',
    steps: [
      ['text', '[data-test-active]', 'free'],
      ['click', '[data-test-activate]'],
      ['text', '[data-test-active]', 'trapped'],
      ['eval', 'document.activeElement.textContent', 'First'],
      ['press', 'Tab'],
      ['eval', 'document.activeElement.textContent', 'Second'],
      ['press', 'Tab'],
      ['eval', 'document.activeElement.textContent', 'Release'],
      ['press', 'Tab'],
      ['eval', 'document.activeElement.textContent', 'First'],
      ['click', '[data-test-release]'],
      ['text', '[data-test-active]', 'free'],
      ['eval', 'document.activeElement.textContent', 'Trap'],
    ],
  },
  {
    addon: 'ember-primitives',
    path: '/primitives',
    what: '`<Accordion>` opens one item at a time, and `<Switch>` is toggled',
    steps: [
      ['eval', "document.querySelector('[data-test-content-shipping]').hidden", true],
      ['click', '[data-test-trigger-shipping]'],
      ['eval', "document.querySelector('[data-test-content-shipping]').hidden", false],
      ['click', '[data-test-trigger-returns]'],
      ['eval', "document.querySelector('[data-test-content-shipping]').hidden", true],
      ['eval', "document.querySelector('[data-test-content-returns]').hidden", false],
      ['text', '[data-test-switch-state]', 'off'],
      ['click', '[data-test-switch]'],
      ['text', '[data-test-switch-state]', 'on'],
    ],
  },
  {
    addon: 'ember-can',
    path: '/can',
    what: 'the `can` and `cannot` helpers ask an ability of the app',
    steps: [
      ['eval', textsOf('[data-test-post]'), ['Mine: editable', 'Theirs: read only']],
      ['text', '[data-test-create]', 'cannot create'],
    ],
  },
  {
    addon: 'reactiveweb',
    path: '/reactiveweb',
    what: '`trackedFunction` runs again when what it read changes, and `debounce` follows after its delay',
    steps: [
      ['text', '[data-test-results]', 'results for ember'],
      ['text', '[data-test-settled]', 'ember'],
      ['fill', '[data-test-query]', 'gxt'],
      ['text', '[data-test-results]', 'results for gxt'],
      ['text', '[data-test-settled]', 'gxt'],
    ],
  },
  {
    addon: 'ember-resources',
    path: '/resources',
    what: 'a resource in a template counts and cleans up when it is removed, and `@use` with `cell` derives a value',
    steps: [
      ['match', '[data-test-elapsed]', '^[1-9]\\d*$'],
      ['text', '[data-test-stopped]', '0'],
      ['text', '[data-test-count]', '1'],
      ['text', '[data-test-doubled]', '2'],
      ['click', '[data-test-increment]'],
      ['text', '[data-test-count]', '2'],
      ['text', '[data-test-doubled]', '4'],
      ['click', '[data-test-stop]'],
      ['count', '[data-test-elapsed]', 0],
      ['text', '[data-test-stopped]', '1'],
    ],
  },
  {
    addon: 'ember-modify-based-class-resource',
    path: '/class-resource',
    what: 'a `Resource` class gets its arguments in `modify()`',
    steps: [
      ['text', '[data-test-doubled]', '4'],
      ['click', '[data-test-increment]'],
      ['text', '[data-test-doubled]', '6'],
    ],
  },
  {
    addon: 'ember-changeset',
    path: '/changeset',
    what: 'a changeset holds an edit, rolls it back, and saves one to its object',
    steps: [
      ['text', '[data-test-draft]', 'Zoey'],
      ['text', '[data-test-saved]', 'Zoey'],
      ['text', '[data-test-dirty]', 'pristine'],
      ['fill', '[data-test-name]', 'Zoe'],
      ['text', '[data-test-draft]', 'Zoe'],
      ['text', '[data-test-saved]', 'Zoey'],
      ['text', '[data-test-dirty]', 'dirty'],
      ['click', '[data-test-discard]'],
      ['text', '[data-test-draft]', 'Zoey'],
      ['text', '[data-test-dirty]', 'pristine'],
      ['eval', "document.querySelector('[data-test-name]').value", 'Zoey'],
      ['fill', '[data-test-name]', 'Tomster'],
      ['click', '[data-test-save]'],
      ['text', '[data-test-saved]', 'Tomster'],
      ['text', '[data-test-dirty]', 'pristine'],
    ],
  },
  {
    addon: 'ember-sortable',
    path: '/sortable',
    what: 'the `sortableGroup` and `sortableItem` modifiers move an item with the keyboard',
    steps: [
      ['text', '[data-test-order]', 'One, Two, Three'],
      ['focus', '[data-test-item] >> nth=0'],
      ['press', 'Enter'],
      ['press', 'ArrowDown'],
      ['press', 'Enter'],
      ['text', '[data-test-order]', 'Two, One, Three'],
      ['eval', textsOf('[data-test-item]'), ['Two', 'One', 'Three']],
    ],
  },
  {
    addon: 'ember-lifeline',
    path: '/lifeline',
    what: '`runTask` runs its function, and not for a component that is gone by then',
    steps: [
      ['text', '[data-test-kept]', 'pending'],
      ['click', '[data-test-start-kept]'],
      ['text', '[data-test-kept]', 'done'],
      ['click', '[data-test-start-removed]'],
      ['click', '[data-test-remove]'],
      ['count', '[data-test-timer]', 1],
      ['still', '[data-test-removed]', 'pending', 1300],
    ],
  },
  {
    addon: 'ember-click-outside',
    path: '/click-outside',
    what: 'the `onClickOutside` modifier counts the clicks outside its element only',
    steps: [
      ['text', '[data-test-outside]', '0'],
      ['click', '[data-test-inside]'],
      ['click', '[data-test-elsewhere]'],
      ['text', '[data-test-outside]', '1'],
      ['click', '[data-test-inside]'],
      ['still', '[data-test-outside]', '1', 300],
    ],
  },
  {
    addon: '@nullvoxpopuli/ember-composable-helpers',
    path: '/composable-helpers',
    what: 'the `sortBy` and `chunk` helpers of its index',
    steps: [
      ['text', '[data-test-sorted]', 'Alex Tomster Zoey'],
      ['text', '[data-test-chunks]', '[2][1]'],
    ],
  },
];
// Not the guide: a v2 addon of this directory, which the checks pack and
// install into the app as a published addon is installed, and the files
// that use it in the app. The addon has `ember-source` as a peer and asks
// the macros of @embroider/macros for its version and for its own
// configuration. It has a second peer, a CommonJS package that the app
// installs with it. Its tarball holds a second addon in its own node_modules
// (a bundled dependency, fixture-addon/inner here), which the app cannot
// resolve by name; that one imports an ES module package (p-retry) whose own
// dependency is a CommonJS package (retry).
const FIXTURE_ADDON = join(HERE, 'fixture-addon');
const FIXTURE_ADDON_NAME = 'gxt-native-fixture-addon';
const FIXTURE_INNER_ADDON_NAME = 'gxt-native-fixture-inner-addon';
const COMMONJS_PEER = { name: 'fast-deep-equal', version: '3.1.3' };
const NESTED_COMMONJS = { via: 'p-retry', name: 'retry' };
const MACROS = join(HERE, 'macros');
// The configuration that the app of that check sets in `buildMacros()`: its
// own, the one of an addon it depends on (ember-qunit reads
// `disableContainerStyles` with `getOwnConfig()`), and the fixture addon's.
const MACROS_CONFIG = {
  setOwnConfig: { greeting: 'set by the app' },
  setConfig: {
    'ember-qunit': { disableContainerStyles: true },
    [FIXTURE_ADDON_NAME]: { color: 'teal' },
  },
};
// The file the guide's section 3 puts into an app made by Ember's app
// blueprint, at its path in the app.
const MIGRATE = join(HERE, 'migrate');
// What that section's command generates: the app, the blueprint and the
// directories of the blueprint's package with the files its own test suite
// adds to a generated TypeScript app (an app named `test-app`).
const BLUEPRINT_APP_DIR = '../gxt-native/test-app';
const BLUEPRINT = '@ember/app-blueprint';
const BLUEPRINT_FIXTURES = 'tests/fixtures/tests-ts-10';
const BLUEPRINT_WARP_DRIVE_FIXTURES = 'tests/fixtures/warpdrive-ts';
// The tests of an app with BLUEPRINT_FIXTURES, as the blueprint's suite names
// them (tests/tests.test.mjs of the blueprint), and of one with
// BLUEPRINT_WARP_DRIVE_FIXTURES (tests/warpdrive.test.mjs).
const BLUEPRINT_TESTS = [
  'Acceptance | app route',
  'Acceptance | index',
  'Acceptance | welcome page',
  'Integration | Component | sweet',
  'Unit | Route | fancy',
  'Ember.onerror',
];
const BLUEPRINT_WARP_DRIVE_TESTS = ['Application | index', 'Ember.onerror'];
// The same app as the blueprint generates it in JavaScript, with pnpm: the
// directory the guide's command makes it in, the files of the blueprint's
// suite for it, and the files this check adds (a rendering test of a
// component of ember-headlessui, an addon whose loose-mode templates find
// components and helpers by name).
const BLUEPRINT_JS_DIR = '../gxt-native/js';
const BLUEPRINT_JS_APP_DIR = '../gxt-native/js/test-app';
const BLUEPRINT_JS_FIXTURES = 'tests/fixtures/tests-js-10';
const MIGRATE_JS = join(HERE, 'migrate-js');
const BY_NAME_ADDON = { name: 'ember-headlessui', version: '0.19.1' };
const MIGRATE_JS_TESTS = [
  'Integration | addon templates: the templates of ember-headlessui find components and helpers by name',
];
// And the app that the blueprint generates without the welcome page and
// without WarpDrive: the options that the check adds to the guide's command
// (pnpm installs it), the directory it runs the command in, and the one test
// of a generated app.
const BLUEPRINT_PLAIN_OPTIONS = '--pnpm --no-welcome --no-warp-drive';
const BLUEPRINT_PLAIN_DIR = '../gxt-native/plain';
const BLUEPRINT_PLAIN_TESTS = ['Ember.onerror'];
// The addons that apps most often have, in the apps of the app blueprint:
// the files that use them, at their paths in the app (they replace its
// app/app.ts, app/router.ts, application template, config/environment.js,
// Vite config and tsconfig.json, and add the rest), and the files of
// MORE_ADDONS that such an app takes as they are: the translations, and the
// route of the one addon that ships no type declarations.
const MIGRATE_ADDONS = join(HERE, 'migrate-addons');
const MIGRATE_ADDONS_SHARED = [
  'app/templates/tracked-toolbox.gjs',
  'translations/de-de.json',
  'translations/en-us.json',
];
// The first line of the app/app.ts of an app with WarpDrive, which the app
// without WarpDrive does not have.
const WARP_DRIVE_INSTALL = "import '@warp-drive/ember/install';\n";
// What the check does with each addon in such an app: the routes of
// MORE_ADDON_USES, and three more addons, two of which the blueprint lists.
// The session of ember-simple-auth is the one its README sets up: the store
// and the authenticator are files of the app that the session finds by name,
// and the store keeps the session under its own key. The select of
// ember-power-select has the rules of the two style sheets that app/app.ts
// imports, and its options are in the element of the application template.
const MIGRATE_ADDON_STEPS = {
  'ember-simple-auth': {
    what: "a route that needs a session sends a visitor to the login route, the authenticator and the session store of the app, which the addon's initializer makes the session find by name, reject, accept and keep the session over a reload, and the session ends",
    before: (step) => step[0] === 'reload',
    steps: [
      [
        'eval',
        "JSON.parse(localStorage.getItem('ember_simple_auth-session') ?? '{}').authenticated?.authenticator ?? null",
        'authenticator:token',
      ],
    ],
  },
  'ember-power-select': {
    what: 'the select opens, with the rules of its style sheet and of the one of ember-basic-dropdown and its options in the wormhole of the application template, filters its options by what is typed, and takes one with the Enter key and one with the mouse',
    before: (step) => step[0] === 'fill',
    steps: [
      [
        'eval',
        "getComputedStyle(document.querySelector('.ember-power-select-trigger')).borderTopStyle",
        'solid',
      ],
      [
        'eval',
        "getComputedStyle(document.querySelector('.ember-basic-dropdown-content')).zIndex",
        '1000',
      ],
      [
        'eval',
        "document.querySelectorAll('#ember-basic-dropdown-wormhole .ember-power-select-option').length",
        4,
      ],
    ],
  },
};
const MIGRATE_ADDON_USES = [
  ...MORE_ADDON_USES.map((use) => {
    const more = MIGRATE_ADDON_STEPS[use.addon];
    if (more === undefined) return use;
    const at = use.steps.findIndex(more.before);
    if (at < 0) throw new Error(`the steps of ${use.addon} have no step to put more steps before`);
    return {
      ...use,
      what: more.what,
      steps: [...use.steps.slice(0, at), ...more.steps, ...use.steps.slice(at)],
    };
  }),
  {
    addon: 'ember-page-title',
    path: '/intl',
    what: 'the `pageTitle` helper of a route template adds to the title of the application template, and the title follows a transition',
    steps: [
      ['eval', 'document.title', 'Intl | TestApp'],
      ['click', '[data-test-link-index]'],
      ['path', '/'],
      ['eval', 'document.title', 'TestApp'],
      ['click', '[data-test-link-intl]'],
      ['eval', 'document.title', 'Intl | TestApp'],
    ],
  },
  {
    addon: 'ember-modifier',
    path: '/modifier',
    what: 'a function modifier runs with its element and its arguments, and cleans up when the element goes',
    steps: [
      ['eval', "document.body.classList.contains('is-marked')", true],
      ['click', '[data-test-hide]'],
      ['count', '[data-test-marked]', 0],
      ['eval', "document.body.classList.contains('is-marked')", false],
    ],
  },
  {
    addon: 'ember-truth-helpers',
    path: '/modifier',
    what: 'the `eq` and `not` helpers follow tracked state',
    steps: [
      ['text', '[data-test-level]', 'first level'],
      ['text', '[data-test-hidden]', 'shown'],
      ['click', '[data-test-raise]'],
      ['text', '[data-test-level]', 'higher'],
      ['click', '[data-test-hide]'],
      ['text', '[data-test-hidden]', 'hidden'],
    ],
  },
];
// The addons of those uses that the blueprint lists for every app it
// generates: the install command of the guide need not name them.
const BLUEPRINT_ADDONS = ['@ember/string', 'ember-modifier', 'ember-page-title'];
// The tests of MIGRATE_ADDONS, as testem and the test page name them: an
// application test of ember-simple-auth, rendering tests whose templates,
// tagged with `hbs`, find helpers, components and modifiers of the addons by
// name, and rendering tests of the route templates' components. They use the
// test helpers of ember-intl, ember-keyboard, ember-power-select and
// ember-simple-auth.
const MIGRATE_ADDONS_TESTS = [
  'Acceptance | session: a route that needs a session is entered once the session is authenticated',
  'Acceptance | session: the login form authenticates with the authenticator of the app',
  'Integration | addons by name: hbs finds the helpers of addons',
  'Integration | addons by name: hbs finds a component, a helper and a modifier of addons',
  'Integration | addons by name: hbs finds the modifiers of ember-sortable and of @ember/render-modifiers',
  'Integration | addons by name: hbs finds the select of ember-power-select, and selectChoose() picks an option',
  'Integration | addons | ember-concurrency: a task shows its state, drops a second run and ends with its component',
  'Integration | addons | ember-intl: setupIntl() sets the locale and the translations of a test',
  'Integration | addons | ember-cli-flash: a message is shown until it is clicked',
  'Integration | addons | ember-keyboard: a shortcut of the page and a key of a field call their handlers',
  'Integration | addons | ember-power-select: selectChoose() picks an option',
  'Integration | addons | ember-primitives: an accordion opens one item at a time, and a switch is toggled',
];
// A test that is written while the dev server runs: its template names a
// helper of an addon that no other template of the app or of an addon names,
// so the module map of the page must be made again for it.
const MIGRATE_ADDONS_NEW_TEST = {
  file: 'tests/integration/new-name-test.js',
  name: 'Integration | a new name: hbs finds a helper that no template named before',
  source: `import { module, test } from 'qunit';
import { render } from '@ember/test-helpers';
import { hbs } from 'ember-cli-htmlbars';
import { setupRenderingTest } from 'test-app/tests/helpers';

module('Integration | a new name', function (hooks) {
  setupRenderingTest(hooks);

  test('hbs finds a helper that no template named before', async function (assert) {
    await render(hbs\`<p data-test-single>{{singularize "people"}}</p>\`);

    assert.dom('[data-test-single]').hasText('person');
  });
});
`,
};
// The addon of the guide's Addons section whose `ember-source` peer range npm
// does not accept without an `overrides` entry.
const PEER_RANGE_ADDON = 'ember-math-helpers';
// Where the guide's commands build the tarball and create the app (the `cwd`
// of its blocks, relative to the checkout).
const TARBALL_DIR = '../gxt-native';
const APP_DIR = '../gxt-native/my-app';
const PNPM_APP_DIR = '../gxt-native/my-pnpm-app';
// Sources of the messages the guide quotes.
const MESSAGE_SOURCES = [
  join(TEMPLATES, 'vite.mjs'),
  join(TEMPLATES, 'loose-built-ins.mjs'),
  join(TEMPLATES, 'addon-main.cjs'),
  join(ROOT, 'scripts/build-gxt-native-package.mjs'),
  join(ROOT, 'packages/@ember/-internals/gxt-backend/native/not-implemented.ts'),
  join(ROOT, 'packages/@ember/-internals/gxt-backend/native/setup-registry.ts'),
  join(ROOT, 'packages/@ember/-internals/gxt-backend/native/template-compilation.ts'),
  join(ROOT, 'packages/@ember/-internals/gxt-backend/native/resolver.ts'),
];
// The modules of the starter's rendering test (tests/counter-test.gjs) and
// application test (tests/navigation-test.js).
const TEST_MODULES = ['Counter', 'Navigation'];
// The module of the rendering test of the Addons section
// (addons/tests/addons-test.gjs).
const ADDONS_TEST_MODULE = 'Addons';
// The files the check of the guide's Tests section adds to the starter app or
// replaces in it, at their paths in the app: the tests that section
// describes, and what of the app they test.
const SUITE = join(HERE, 'suite');
// The modules of those tests. With the starter's, they are the tests of the
// app's `test` script.
const SUITE_MODULES = [
  'Notes',
  'Notes service',
  'Form',
  'Errors',
  'Settled',
  'Pause',
  'Template context',
  'Template context (TypeScript)',
];
// The tests of suite/tests/failing-test.gjs, which the test page runs when
// its URL ends in `?failing`. Each must fail, with this in its messages.
const SUITE_FAILING_MODULE = 'Failing';
const NOT_ISOLATED =
  'Test is not isolated (async execution is extending beyond the duration of the test).';
const SUITE_FAILURES = {
  'an error thrown while a component renders, without a handler':
    'global failure: Error: thrown while rendering',
  'an error thrown in the run loop, without a handler': 'global failure: Error: thrown in next()',
  'an error thrown by an {{on}} handler itself, with a handler':
    'global failure: Error: thrown by the handler',
  'a timer of the run loop left behind': NOT_ISOLATED,
  'a test waiter left behind': NOT_ISOLATED,
};
// What ember-qunit writes to the console of the page for the last two.
const SUITE_FAILURES_CONSOLE = [
  `${SUITE_FAILING_MODULE}: a timer of the run loop left behind`,
  'Scheduled async',
  `${SUITE_FAILING_MODULE}: a test waiter left behind`,
  'Pending test waiters',
  'my-app:left-behind',
];
// The files the check of the guide's section 3 adds to the blueprint app or
// replaces in it, at their paths in the app: tests written as a suite of an
// ember-cli app writes them, and the tests/test-helper.ts that the guide
// shows for them.
const MIGRATE_SUITE = join(HERE, 'migrate-suite');
const MIGRATE_SUITE_TESTS = [
  'Integration | ember-cli suite: hbs reads the test as this and finds Sweet by name',
  'Integration | ember-cli suite: settled waits for a test waiter',
  'Integration | ember-cli suite: setupOnerror gets an error thrown while a template renders',
];
// The packages the guide's type-check commands add to the app.
const TYPECHECK_PACKAGES = ['typescript', '@glint/ember-tsc'];
// The other TypeScript versions the guide says the type check passes with:
// the oldest one, and the newest of TypeScript 5.
const TYPESCRIPT_ALSO = ['5.7.3', '5.9.3'];
// The oldest release of each Vite major, which is where the peer range of
// the package starts: the starter app is also checked on the one of the
// major a run is for.
const VITE_FLOOR = { 7: '7.0.0', 8: '8.0.0' };
// The apps of the guide's Yarn commands.
const YARN_APP_DIR = '../gxt-native/my-yarn-app';
const YARN_1_APP_DIR = '../gxt-native/my-yarn-1-app';
// Files with deliberate type errors, written into an app that type checks (a
// file the app has, the Vite config, gets the lines appended): a line that
// ends in `// error` (`{{! error }}` in a template) must be reported, and no
// other line. Each `const … : <type>` line reads a member
// whose type comes from the named module of the package: it is an error only
// while that module has its types (a module without types is `any`, which is
// assignable to anything). The last three read types the package's
// declarations import from its dependencies: backburner.js (the timer),
// @types/rsvp (the promise), @simple-dom/interface (the element).
const TYPE_ERRORS = {
  'app/type-errors.ts': `import Component from '@glimmer/component';
import ApplicationInstance from '@ember/application/instance';
import Route from '@ember/routing/route';
import EmberRouter from '@ember/routing/router';
import { later } from '@ember/runloop';
import Service, { service } from '@ember/service';
import { cached } from '@glimmer/tracking';
import { emberGxtNative } from 'ember-source/vite';
import type ClicksService from './services/clicks.ts';

class Probe extends Component<{ Args: { name: string } }> {
  @service declare clicks: ClicksService;

  @cached
  get total(): number {
    return this.clicks.total;
  }
}

export const route: number = ({} as Route).routeName; // error
export const router: number = ({} as EmberRouter).rootURL; // error
export const destroyed: number = ({} as Service).isDestroyed; // error
export const arg: number = ({} as Probe).args.name; // error
export const total: string = ({} as Probe).total; // error
export const decorator: number = cached; // error
export const plugins: number = emberGxtNative(); // error
emberGxtNative({ mode: 'test' }); // error
export const timer: boolean = later(() => {}, 10); // error
export const visit: number = ({} as ApplicationInstance).visit('/'); // error
export const root: string = ({} as ApplicationInstance).rootElement; // error
`,
  'app/components/type-errors.gts': `import Component from '@glimmer/component';
import { fn } from '@ember/helper';
import { on } from '@ember/modifier';
import { LinkTo } from '@ember/routing';
import Greeting from './greeting.gts';

interface TypeErrorsSignature {
  Args: { count: number };
  Blocks: { default: [label: string] };
}

export default class TypeErrors extends Component<TypeErrorsSignature> {
  add = (amount: number): number => this.args.count + amount;

  <template>
    <Greeting @name="Ember" />
    <Greeting @name={{@count}} /> {{! error }}
    <Greeting /> {{! error }}
    {{this.missing}} {{! error }}
    {{@count.length}} {{! error }}
    <button type="button" {{on "click" (fn this.add 1)}}>Add</button>
    <button type="button" {{on "click" (fn this.add "one")}}>Add</button> {{! error }}
    <LinkTo @route="about">About</LinkTo>
    <LinkTo @rout="about">About</LinkTo> {{! error }}
    {{yield "label"}}
    {{yield @count}} {{! error }}
    {{outlet}}
  </template>
}
`,
  'vite.config.mjs': `emberGxtNative({ mode: 'test' }); // error
`,
};

// The same for the type declarations of three addons of the Addons section,
// in an app that has them installed: a helper, a function modifier and a
// tracked collection, used rightly and wrongly.
const ADDON_TYPE_ERRORS = {
  'app/components/addon-types.gts': `import { modifier } from 'ember-modifier';
import { pageTitle } from 'ember-page-title';
import { TrackedArray } from 'tracked-built-ins';

const items = new TrackedArray<string>(['one']);
const focus = modifier((element: HTMLInputElement, [select]: [boolean]) => {
  element.focus();
  if (select) element.select();
});

export const count: string = items.length; // error
export const first: number | undefined = items[0]; // error

<template>
  {{pageTitle "Types"}}
  {{pageTitle 1}} {{! error }}
  {{pageTitle "Types" separator=1}} {{! error }}
  <input {{focus true}} />
  <input {{focus "yes"}} /> {{! error }}
  <div {{focus true}}></div> {{! error }}
</template>
`,
};

// The same for the type declarations of eight of the addons of
// MIGRATE_ADDON_USES, in an app of the app blueprint that has them
// installed and the files of MIGRATE_ADDONS: services, a session, a task,
// helpers, modifiers and a component, used rightly and wrongly. And an
// import of the one addon that ships no type declarations.
const MIGRATE_ADDON_TYPE_ERRORS = {
  'app/components/addon-types.gts': `import Component from '@glimmer/component';
import can from 'ember-can/helpers/can';
import type { FlashMessagesService } from 'ember-cli-flash';
import { task } from 'ember-concurrency';
import { focusTrap } from 'ember-focus-trap';
import { t } from 'ember-intl';
import type { IntlService } from 'ember-intl';
import PowerSelect from 'ember-power-select/components/power-select';
import sortableItem from 'ember-sortable/modifiers/sortable-item';
import type SessionService from 'test-app/services/session';
import { localCopy } from 'tracked-toolbox'; // error

export const copy: unknown = localCopy;
export const locales = (intl: IntlService): number => intl.locales; // error
export const queue = (flashMessages: FlashMessagesService): string => flashMessages.queue; // error
export const authenticated = (session: SessionService): number => session.isAuthenticated; // error
export const token = (session: SessionService): number => session.data.authenticated.token; // error

export default class AddonTypes extends Component {
  cities = ['Lisbon'];
  save = task(async (amount: number) => Promise.resolve(amount));
  choose = (city: string | undefined) => city;
  count = (amount: number) => amount;

  running: number = this.save.isRunning; // error

  <template>
    {{t "greeting" name="Zoey"}}
    {{t 1}} {{! error }}
    {{can "edit post"}}
    {{can 1}} {{! error }}
    <PowerSelect @options={{this.cities}} @onChange={{this.choose}} as |city|>{{city}}</PowerSelect>
    <PowerSelect @options={{this.cities}} @onChange={{this.count}} as |city|>{{city}}</PowerSelect> {{! error }}
    <div {{focusTrap isActive=true}}></div>
    <div {{focusTrap isActive="yes"}}></div> {{! error }}
    <li {{sortableItem model="One"}}></li>
    <li {{sortableItem model="One" spacing="wide"}}></li> {{! error }}
  </template>
}
`,
};

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};
const STATIC_ONLY = flag('--static');
// The Vite major the new app is checked on. The starter app is on 8.
const VITE = opt('--vite') ?? '8';
if (VITE !== '7' && VITE !== '8') throw new Error(`--vite takes 7 or 8, not ${VITE}`);
// Only the starter app: what the guide's section 2 does with npm, and then
// its Yarn commands. This is the run on the newest Node.
const STARTER_ONLY = flag('--starter');
if (STARTER_ONLY && VITE !== '8') throw new Error('--starter is for the Vite of the starter app');
// How the dev server names the file of a pre-bundled `<a> > <b>` entry.
const ROLLDOWN_NESTED = VITE === '8';
// The browser of Playwright that the pages of this check are driven in.
const BROWSER = browserName(opt('--browser'));
const GXT_TGZ = opt('--gxt') && resolve(opt('--gxt'));
const JSON_OUT = opt('--json') && resolve(opt('--json'));

const log = (msg) => process.stdout.write(`[guide-check] ${msg}\n`);
// Launches the browser of the run; the first launch reports its version.
let browserReported = false;
async function launch() {
  const browser = await launchBrowser(BROWSER);
  if (!browserReported) {
    browserReported = true;
    log(`the pages are driven in ${BROWSER} ${browser.version()}, the build of Playwright`);
  }
  return browser;
}
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  return ok;
}
function finish() {
  const failed = checks.filter((c) => !c.ok);
  log(`${checks.length - failed.length}/${checks.length} guide checks passed`);
  if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ checks }, null, 2) + '\n');
  process.exit(failed.length ? 1 : 0);
}
// A step the rest depends on did not work: report what was checked and stop.
function abort(msg) {
  check(msg, false);
  finish();
}

// ---------------------------------------------------------------- the guide's blocks
const MARKER = /^<!-- guide:(file|run|serve|example) ([^\n]*?) ?-->$/;

// Every fenced code block of a markdown text, with the `guide:` marker comment
// that precedes it (blank lines between the two allowed), if any.
function blocksOf(markdown, label) {
  const lines = markdown.split('\n');
  const blocks = [];
  let marker = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = MARKER.exec(line);
    if (m) {
      if (marker) throw new Error(`${label}:${i + 1}: marker without a code block before it`);
      marker = { kind: m[1], arg: m[2].trim(), line: i + 1 };
      continue;
    }
    const fence = /^(```+)(\w*)$/.exec(line);
    if (fence) {
      const end = lines.indexOf(fence[1], i + 1);
      if (end < 0) throw new Error(`${label}:${i + 1}: unclosed code block`);
      blocks.push({
        lang: fence[2],
        code: lines.slice(i + 1, end).join('\n') + '\n',
        line: i + 1,
        marker,
      });
      marker = null;
      i = end;
      continue;
    }
    if (marker && line.trim() !== '') {
      throw new Error(`${label}:${marker.line}: marker is not followed by a code block`);
    }
  }
  if (marker) throw new Error(`${label}:${marker.line}: marker is not followed by a code block`);
  return blocks;
}

// `cwd=<dir>` of a run / serve marker → { id, cwd }
function runTarget(block) {
  const m = /^(\S+) cwd=(\S+)$/.exec(block.marker.arg);
  if (!m) throw new Error(`guide:${block.marker.line}: expected \`<id> cwd=<dir>\``);
  return { id: m[1], cwd: m[2] };
}

const guide = readFileSync(GUIDE, 'utf8');
const blocks = blocksOf(guide, 'README.md');
const marked = (kind) => blocks.filter((b) => b.marker?.kind === kind);
const byId = new Map();
for (const block of [...marked('run'), ...marked('serve')]) {
  const { id, cwd } = runTarget(block);
  if (byId.has(id)) throw new Error(`guide: two blocks are named ${id}`);
  byId.set(id, { ...block, id, cwd });
}
function guideBlock(id, kind, cwd) {
  const block = byId.get(id);
  if (!block || block.marker.kind !== kind) {
    throw new Error(`the guide has no \`guide:${kind} ${id}\` block`);
  }
  if (block.cwd !== cwd) {
    throw new Error(`guide block ${id} runs in ${block.cwd}; this check expects ${cwd}`);
  }
  return block;
}

{
  const unmarked = blocks.filter((b) => b.lang === 'sh' && !b.marker);
  check(
    'guide: every `sh` block is run, served or listed as an example',
    unmarked.length === 0,
    unmarked.length
      ? `no marker: line ${unmarked.map((b) => b.line).join(', ')}`
      : `${marked('run').length} run, ${marked('serve').length} served, ${marked('example').length} example`
  );
  for (const block of marked('example')) {
    log(
      `NOT RUN (guide:example, ${block.marker.arg}): ${block.code.trim().split('\n').join(' ; ')}`
    );
  }
  // What scripts/build-gxt-native-package.mjs replaces in the guide it ships:
  // a checked block that held one would differ from the file it shows (a
  // template's own `{{yield}}` or `{{mount}}` is not one).
  const placeholders = blocks.filter(
    (b) => b.marker && /\{\{(name|version|gxtVersion)\}\}/.test(b.code)
  );
  check(
    'guide: no package placeholder inside a checked block',
    placeholders.length === 0,
    placeholders.map((b) => `line ${b.line}`).join(', ')
  );
  const files = marked('file');
  const different = files.filter((b) => {
    const file = join(HERE, b.marker.arg);
    return !existsSync(file) || readFileSync(file, 'utf8') !== b.code;
  });
  check(
    'guide: the file blocks are byte-identical to the files they show',
    files.length > 0 && different.length === 0,
    different.length
      ? `differs: ${different.map((b) => b.marker.arg).join(', ')}`
      : files.map((b) => b.marker.arg).join(', ')
  );
  const engineFiles = filesUnder(ENGINE);
  const shown = files
    .map((b) => b.marker.arg)
    .filter((arg) => arg.startsWith('engine/'))
    .map((arg) => arg.slice('engine/'.length))
    .sort();
  check(
    'guide: its Engines section shows every file the engine check adds to the starter app',
    engineFiles.length > 0 && JSON.stringify(shown) === JSON.stringify(engineFiles),
    `shown: ${shown.join(', ')}; added: ${engineFiles.join(', ')}`
  );
  {
    const added = filesUnder(INSPECTOR_FILES);
    const listed = files
      .map((b) => b.marker.arg)
      .filter((arg) => arg.startsWith('inspector/'))
      .map((arg) => arg.slice('inspector/'.length))
      .sort();
    check(
      'guide: its Ember Inspector section shows every file the Inspector check puts into the starter app',
      added.length > 0 && JSON.stringify(listed) === JSON.stringify(added),
      `shown: ${listed.join(', ')}; put into the app: ${added.join(', ')}`
    );
    const text = guide.split('\n## Ember Inspector\n')[1]?.split(/\n## /)[0] ?? '';
    const command = byId.get('inspector')?.code ?? '';
    check(
      'guide: its Ember Inspector section names the release that this check runs, and its command installs the package that the files import',
      text.includes(`Ember Inspector ${INSPECTOR.version}`) &&
        command.includes(` ${INSPECTOR_SUPPORT}@`) &&
        readFileSync(join(INSPECTOR_FILES, 'app/app.js'), 'utf8').includes(`'${INSPECTOR_SUPPORT}/`),
      `Ember Inspector ${INSPECTOR.version}; ${command.trim()}`
    );
  }
  // The Addons section shows the files a reader has to write for an addon
  // and names the others.
  const section = /\n## Addons\n([\s\S]*?)\n## /.exec(guide)?.[1] ?? '';
  const addonFiles = filesUnder(ADDONS);
  const unnamed = addonFiles.filter(
    (file) =>
      !files.some((b) => b.marker.arg === `addons/${file}`) && !section.includes(`\`${file}\``)
  );
  check(
    'guide: its Addons section shows or names every file the addon check adds to the starter app',
    addonFiles.length > 0 && unnamed.length === 0,
    unnamed.length ? `neither shown nor named: ${unnamed.join(', ')}` : addonFiles.join(', ')
  );
  const migrateFiles = filesUnder(MIGRATE);
  const migrateShown = files
    .map((b) => b.marker.arg)
    .filter((arg) => arg.startsWith('migrate/'))
    .map((arg) => arg.slice('migrate/'.length))
    .sort();
  check(
    'guide: its section 3 shows every file the migration check puts into the blueprint app',
    migrateFiles.length > 0 && JSON.stringify(migrateShown) === JSON.stringify(migrateFiles),
    `shown: ${migrateShown.join(', ')}; put into the app: ${migrateFiles.join(', ')}`
  );
  // The Tests section shows or names the files of the tests it describes,
  // and section 3 those of the tests it adds to the blueprint app.
  for (const [dir, prefix, heading, name] of [
    [SUITE, 'suite', 'Tests', 'its Tests section shows or names every file the test check adds to the starter app'],
    [
      MIGRATE_SUITE,
      'migrate-suite',
      '3. Move an existing Vite app',
      'its section 3 shows or names every file the test check adds to the blueprint app',
    ],
    [
      MIGRATE_JS,
      'migrate-js',
      '3. Move an existing Vite app',
      'its section 3 shows or names every file the check adds to the JavaScript app of the blueprint',
    ],
  ]) {
    const text = guide.split(`\n## ${heading}\n`)[1]?.split(/\n## /)[0] ?? '';
    const added = filesUnder(dir);
    const missing = added.filter(
      (file) =>
        !files.some((b) => b.marker.arg === `${prefix}/${file}`) && !text.includes(`\`${file}\``)
    );
    check(
      `guide: ${name}`,
      added.length > 0 && missing.length === 0,
      missing.length ? `neither shown nor named: ${missing.join(', ')}` : added.join(', ')
    );
  }
  const install = [...byId.values()].filter((b) => /^(pnpm-|yarn-)?addons$/.test(b.id));
  const missing = install.flatMap((b) =>
    ADDON_PACKAGES.filter((name) => !b.code.includes(` ${name}@`)).map((name) => `${b.id}: ${name}`)
  );
  check(
    'guide: its Addons section installs the addons this check expects, with npm, with pnpm and with Yarn',
    install.length === 3 && missing.length === 0,
    missing.join(', ') || ADDON_PACKAGES.join(', ')
  );
  // The second set: the command installs each addon that a route of
  // MORE_ADDONS uses, the table has a row for it at that version, and the
  // section names the directory of the files and their test files.
  const more = byId.get('more-addons');
  const versions = new Map(
    MORE_ADDON_USES.map(({ addon }) => [
      addon,
      new RegExp(` ${addon}@(\\d+\\.\\d+)\\.`).exec(more?.code ?? '')?.[1] ?? null,
    ])
  );
  const unlisted = MORE_ADDON_USES.filter(
    ({ addon }) =>
      versions.get(addon) === null ||
      !section.includes(`\n| \`${addon}\` ${versions.get(addon)} `)
  ).map(({ addon }) => `${addon} ${versions.get(addon) ?? '(not installed)'}`);
  const directory = `\`${relative(ROOT, MORE_ADDONS)}/\``;
  const routes = filesUnder(join(MORE_ADDONS, 'app/templates')).map((file) => `/${file.replace(/\.gjs$/, '')}`);
  const unused = MORE_ADDON_USES.filter(({ path }) => !routes.includes(path)).map(({ path }) => path);
  check(
    'guide: the second command of its Addons section installs every addon that a route of more-addons/ uses, its table has a row for each at that version, and it names the directory and its test files',
    unlisted.length === 0 &&
      unused.length === 0 &&
      section.includes(directory) &&
      MORE_ADDONS_TEST_FILES.every((file) => section.includes(`\`${file}\``)),
    unlisted.length || unused.length
      ? `no row or no install: ${unlisted.join(', ') || 'none'}; no route: ${unused.join(', ') || 'none'}`
      : `${MORE_ADDON_USES.length} addons; ${directory}`
  );
  // The addons in an app of the app blueprint: the two commands install the
  // same packages, at the versions of the commands above (the ones of the
  // table), and among them each addon that a route of MIGRATE_ADDONS uses
  // and the blueprint does not list; the section names the directory of
  // the files.
  const specsOf = (id) =>
    [...(byId.get(id)?.code ?? '').matchAll(/ ((?:@[\w.-]+\/)?[\w.-]+@\d+\.\d+\.\d+)(?= |\n)/g)]
      .map(([, spec]) => spec)
      .sort();
  const inApp = specsOf('migrate-addons');
  const known = [...specsOf('addons'), ...specsOf('more-addons')];
  const otherVersion = inApp.filter((spec) => !known.includes(spec));
  const notInstalled = MIGRATE_ADDON_USES.map(({ addon }) => addon).filter(
    (addon) => !BLUEPRINT_ADDONS.includes(addon) && !inApp.some((spec) => spec.startsWith(`${addon}@`))
  );
  const templates = [
    ...filesUnder(join(MIGRATE_ADDONS, 'app/templates')),
    ...MIGRATE_ADDONS_SHARED.filter((file) => file.startsWith('app/templates/')).map((file) =>
      file.slice('app/templates/'.length)
    ),
  ].map((file) => `/${file.replace(/\.g[jt]s$/, '')}`);
  const noRoute = MIGRATE_ADDON_USES.filter(({ path }) => !templates.includes(path)).map(({ path }) => path);
  const migrateAddonsDirectory = `\`${relative(ROOT, MIGRATE_ADDONS)}/\``;
  check(
    'guide: the two commands of its Addons section for an app of the app blueprint install the same packages, at the versions of its other commands, among them every addon that a route of migrate-addons/ uses and the blueprint does not list, and it names the directory',
    inApp.length > 0 &&
      JSON.stringify(inApp) === JSON.stringify(specsOf('migrate-addons-pnpm')) &&
      otherVersion.length === 0 &&
      notInstalled.length === 0 &&
      noRoute.length === 0 &&
      section.includes(migrateAddonsDirectory),
    otherVersion.length || notInstalled.length || noRoute.length
      ? `another version: ${otherVersion.join(', ') || 'none'}; not installed: ${notInstalled.join(', ') || 'none'}; no route: ${noRoute.join(', ') || 'none'}`
      : `${inApp.length} packages; ${migrateAddonsDirectory}`
  );
}

// The versions that this check installs and no command of the guide names.
{
  const versions = [
    ...Object.values(VITE_FLOOR).map((version) => `Vite ${version}`),
    ...TYPESCRIPT_ALSO.map((version) => `TypeScript ${version}`),
  ];
  const unnamed = versions.filter((version) => !guide.includes(version));
  check(
    'guide: it names the oldest Vite releases and the other TypeScript versions that this check installs',
    unnamed.length === 0,
    unnamed.length ? `not named: ${unnamed.join(', ')}` : versions.join(', ')
  );
}

// The messages the guide quotes (`> …` lines; `…` stands for a part that
// varies) are the ones the code throws: each fixed part is in a source file.
{
  const sources = MESSAGE_SOURCES.map((f) => readFileSync(f, 'utf8')).join('\n');
  const quoted = guide
    .split('\n')
    .filter((l) => l.startsWith('> '))
    .map((l) => l.slice(2));
  const unknown = quoted.filter((message) =>
    message
      .split('…')
      .map((part) => part.trim())
      .some((part) => part !== '' && !sources.includes(part))
  );
  check(
    'guide: every quoted message is one the package throws',
    quoted.length > 0 && unknown.length === 0,
    unknown.length ? `not in the sources: ${unknown.join(' | ')}` : `${quoted.length} messages`
  );
}

if (STATIC_ONLY) finish();

// ---------------------------------------------------------------- running the guide
// `dir`: another directory than the one the guide names for the block, for
// commands that the guide says to run in a second app as they are written.
function runBlock(id, cwd, dir = resolve(ROOT, cwd)) {
  const block = guideBlock(id, 'run', cwd);
  const elsewhere = dir === resolve(ROOT, cwd) ? '' : `, in ${relative(ROOT, dir)}`;
  log(`RUN ${id} (in ${dir}):\n${block.code.trimEnd()}`);
  const t0 = Date.now();
  const r = spawnSync('bash', ['-euo', 'pipefail', '-c', block.code], {
    cwd: dir,
    stdio: 'inherit',
    timeout: 900_000,
  });
  const ok = !r.error && r.status === 0;
  check(
    `guide commands: ${id}${elsewhere}`,
    ok,
    `${r.error ? String(r.error) : `exit ${r.status ?? r.signal}`} in ${((Date.now() - t0) / 1000).toFixed(1)}s`
  );
  return ok;
}

// Runs a `guide:run` block as runBlock does and returns what it printed, or
// null when it failed. `rewrite`: the block is run with a change that the
// guide describes in its text (a function of the block's commands).
function runBlockOutput(id, cwd, rewrite = null) {
  const block = guideBlock(id, 'run', cwd);
  const dir = resolve(ROOT, cwd);
  const code = rewrite ? rewrite(block.code) : block.code;
  log(`RUN ${id}${rewrite ? ', with the change the guide describes' : ''} (in ${dir}):\n${code.trimEnd()}`);
  const t0 = Date.now();
  const r = spawnSync('bash', ['-euo', 'pipefail', '-c', code], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 900_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${r.stdout}${r.stderr}`;
  process.stdout.write(output);
  const ok = !r.error && r.status === 0;
  check(
    `guide commands: ${id}`,
    ok,
    `${r.error ? String(r.error) : `exit ${r.status ?? r.signal}`} in ${((Date.now() - t0) / 1000).toFixed(1)}s`
  );
  // What the block printed, also when it failed.
  runBlockOutput.printed = output;
  return ok ? output : null;
}

const ANSI = /\u001b\[[0-9;]*m/g;
// A diagnostic of a tsc run: `file(line,column): error TS…: message`.
const DIAGNOSTIC = /^(\S.*?)\((\d+),\d+\): error (TS\d+): (.*)$/;

// Start a `guide:serve` block exactly as written and hand the URL Vite prints
// to `use`, with a function that returns what the server has printed so far;
// the server (and everything it started) is stopped afterwards.
function serveBlock(id, cwd, use) {
  const block = guideBlock(id, 'serve', cwd);
  return serve(`guide commands: ${id}`, block.code, resolve(ROOT, cwd), use);
}

async function serve(id, script, dir, use) {
  log(`SERVE ${id} (in ${dir}): ${script.trim()}`);
  const server = spawn('bash', ['-euo', 'pipefail', '-c', script], {
    cwd: dir,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let output = '';
  server.stdout.on('data', (d) => (output += d));
  server.stderr.on('data', (d) => (output += d));
  const exited = new Promise((done) => server.once('exit', done));
  try {
    const deadline = Date.now() + 60_000;
    let url = null;
    while (url === null && Date.now() < deadline && server.exitCode === null) {
      url = /Local:\s+(http:\/\/\S+)/.exec(output.replace(ANSI, ''))?.[1] ?? null;
      if (url === null) await new Promise((r) => setTimeout(r, 200));
    }
    if (url === null) {
      check(`${id} prints the URL it serves`, false, output.slice(-2000));
      return;
    }
    check(`${id} prints the URL it serves`, true, url);
    await use(url, () => output.replace(ANSI, ''));
  } finally {
    if (server.exitCode === null) {
      process.kill(-server.pid, 'SIGTERM');
      await exited;
    }
    log(`${id} output:\n${output.replace(ANSI, '').trimEnd()}`);
  }
}

// The starter app in a browser: its route renders (a .gts component, a .gjs
// component with @tracked state), a click updates tracked state, navigation to
// the second route works and shows what the service (a .ts file) counted.
// `engine`: the app has the files of the guide's Engines section, so its index
// route also mounts an engine. `addons`: the app has the files of the guide's
// Addons section, so its index route also shows what the addons do.
// `scriptsFrom` / `scriptOnce` / `scriptNever` / `addonScripts`: what the
// page's script URLs must (not) hold. `testPage` / `testModules`: the QUnit
// page and the test modules that must pass on it.
async function checkApp(
  label,
  url,
  {
    engine = false,
    addons = false,
    scriptsFrom = null,
    scriptOnce = null,
    scriptNever = null,
    addonScripts = null,
    testPage = null,
    testModules = TEST_MODULES,
  } = {}
) {
  // The checkout's own Playwright (the static checks need none).
  const browser = await launch();
  const errors = [];
  const consoleErrors = [];
  const scripts = [];
  const results = [];
  const record = (name, ok, detail) => results.push({ name, ok, detail });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(String(e.stack || e.message).slice(0, 1500)));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 500));
    });
    page.on('request', (request) => {
      // A new document: the scripts counted below are those of the document
      // the checks ran in.
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) scripts.length = 0;
    });
    page.on('response', (r) => {
      if (r.request().resourceType() === 'script') scripts.push(r.url());
    });
    const text = (sel) =>
      page.evaluate((s) => document.querySelector(s)?.textContent.trim() ?? null, sel);
    const waitText = async (name, sel, expected, timeout = 5000) => {
      let ok = true;
      try {
        await page.waitForFunction(
          ([s, e]) => document.querySelector(s)?.textContent.trim() === e,
          [sel, expected],
          { timeout }
        );
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
        ok = false;
      }
      record(
        name,
        ok,
        ok
          ? `${sel} = "${expected}"`
          : `${sel}: expected "${expected}", got ${JSON.stringify(await text(sel))}`
      );
      return ok;
    };
    // What the files of the guide's Addons section show on the page.
    const addonState = () =>
      page.evaluate(() => {
        const text = (selector) =>
          document.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
        return {
          title: document.title,
          items: text('[data-test-items]'),
          color: document.querySelector('[data-test-items]')?.style.color ?? null,
          sum: text('[data-test-sum]'),
          pageClass: document.body.classList.contains('has-addons'),
          footer: text('[data-test-footer] [data-test-portal]'),
          inPlace: text('[data-test-addons] [data-test-portal]'),
          menu: text('#ember-basic-dropdown-wormhole [data-test-content]'),
          expanded:
            document.querySelector('[data-test-trigger]')?.getAttribute('aria-expanded') ?? null,
          note: text('[data-test-note]'),
          noteLength: text('[data-test-note-length]'),
          noteEditable:
            document.querySelector('[data-test-note]')?.getAttribute('contenteditable') ?? null,
          // A rule of the style sheet that a module of the addon imports.
          noteCursor: document.querySelector('[data-test-note]')
            ? getComputedStyle(document.querySelector('[data-test-note]')).cursor
            : null,
          build: text('[data-test-build]'),
          // ember-pikaday: the day its calendar marks, the value its input
          // holds (moment formats it), what the app shows for the action,
          // and a rule of the style sheet of its package.
          selectedDay: text('[data-test-calendar] td.is-selected .pika-button'),
          dayValue: document.querySelector('[data-test-calendar] input')?.value ?? null,
          day: text('[data-test-day]'),
          calendarLayer: document.querySelector('[data-test-calendar] .pika-single')
            ? getComputedStyle(document.querySelector('[data-test-calendar] .pika-single')).zIndex
            : null,
          // A rule of the style sheet of ember-basic-dropdown, which
          // app/styles/app.css imports.
          menuLayer: document.querySelector('[data-test-content]')
            ? getComputedStyle(document.querySelector('[data-test-content]')).zIndex
            : null,
        };
      });
    // A click of the Addons steps: when the element is not in the page, the
    // step fails and the steps go on.
    const clickAddon = async (selector) => {
      try {
        await page.click(selector, { timeout: 5000 });
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
        record(`a click on ${selector}`, false, 'the element is not in the page');
      }
    };
    const waitAddons = async (name, expected, timeout = 5000) => {
      const deadline = Date.now() + timeout;
      let state = await addonState();
      const matches = () => Object.entries(expected).every(([key, value]) => state[key] === value);
      while (!matches() && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
        state = await addonState();
      }
      record(
        name,
        matches(),
        matches()
          ? JSON.stringify(expected)
          : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(state)}`
      );
    };

    await page.goto(url, { waitUntil: 'load' });
    if (
      await waitText(
        'the index route renders (greeting.gts)',
        '[data-test-greeting]',
        'Hello, EMBER!',
        20000
      )
    ) {
      await waitText(
        'the counter renders (counter.gjs, @tracked)',
        '[data-test-count]',
        'Count: 0'
      );
      if (engine) {
        await waitText(
          "{{mount}} renders the engine's application template with the model",
          '[data-test-chat]',
          'Chat with Zoey'
        );
        await page.click('[data-test-rename]');
        await waitText(
          'the mounted engine follows the model',
          '[data-test-chat]',
          'Chat with Tomster'
        );
      }
      if (addons) {
        await waitAddons(
          'ember-page-title: the title joins the tokens of the two route templates',
          { title: 'Home | my-app' }
        );
        await waitAddons(
          'tracked-built-ins, ember-truth-helpers, ember-style-modifier, ember-math-helpers: the list, its style and the sum',
          { items: 'one', color: 'green', sum: '11' }
        );
        await waitAddons('ember-modifier: the function modifier ran', { pageClass: true });
        // The dev server is the one check that looks at script URLs.
        await waitAddons(
          '@embroider/macros in a .gjs file of the app: `isDevelopingApp()` answers for the build',
          { build: scriptsFrom ? 'development' : 'production' }
        );
        await waitAddons('ember-stargate: the portal renders into its target, not in place', {
          footer: '1 in the footer',
          inPlace: null,
        });
        await waitAddons('ember-basic-dropdown: the trigger renders, the content does not', {
          menu: null,
          expanded: 'false',
        });
        await waitAddons(
          'ember-content-editable: its loose-mode template finds the modifier by name, and the style sheet of the addon applies',
          { note: 'A note', noteLength: '6', noteEditable: 'true', noteCursor: 'text' }
        );
        await clickAddon('[data-test-note]');
        await page.keyboard.press('End');
        await page.keyboard.type('!');
        await waitAddons('ember-content-editable: typing calls the action of the app', {
          note: 'A note!',
          noteLength: '7',
        });
        await waitAddons(
          'ember-pikaday: its templates find `<PikadayInput>` and `{{pikaday}}` by name, moment (a peer that the app installs) formats the date, and the style sheet that the package exports applies',
          { selectedDay: '15', dayValue: '2026-01-15', day: '15', calendarLayer: '9999' }
        );
        await clickAddon('[data-test-calendar] .pika-button[data-pika-day="20"]');
        await waitAddons('ember-pikaday: a click on a day calls the action of the app', {
          selectedDay: '20',
          dayValue: '2026-01-20',
          day: '20',
        });
        await clickAddon('[data-test-add-item]');
        await waitAddons(
          'a push to the tracked array updates the list, its style, the sum and the portal',
          { items: 'one item 2', color: 'blue', sum: '12', footer: '2 in the footer' }
        );
        await clickAddon('[data-test-trigger]');
        await waitAddons(
          'ember-basic-dropdown: a click on the trigger renders the content into the wormhole, with the style sheet of the addon that app/styles/app.css imports',
          { menu: '2 in the menu', expanded: 'true', menuLayer: '1000' }
        );
        await clickAddon('[data-test-trigger]');
        await waitAddons('ember-basic-dropdown: a second click removes the content', {
          menu: null,
          expanded: 'false',
        });
      }
      await page.click('[data-test-increment]');
      await page.click('[data-test-increment]');
      await waitText('a click updates tracked state ({{on}})', '[data-test-count]', 'Count: 2');
      await waitText(
        'the counter follows the `@tracked` field of the clicks service (a .ts file, compiled by Babel)',
        '[data-test-total]',
        'Total: 2'
      );
      await page.click('[data-test-link-about]');
      await waitText(
        'navigation to the second route (its model reads the clicks service, a .ts file)',
        '[data-test-about]',
        'Clicks so far: 2'
      );
      record('the URL follows the route', new URL(page.url()).pathname === '/about', page.url());
      record('the index route is torn down', (await page.$('[data-test-greeting]')) === null, '');
      if (engine) {
        record(
          'the mounted engine is torn down with its route',
          (await page.$('[data-test-chat]')) === null,
          ''
        );
      }
      if (addons) {
        await waitAddons(
          'the addons are torn down with their route: the title token, the modifier, the list, the note, the portal',
          { title: 'my-app', pageClass: false, items: null, note: null, footer: null, day: null }
        );
      }
      await page.click('[data-test-link-index]');
      await waitText('navigation back to the index route', '[data-test-count]', 'Count: 0');
      if (addons) {
        await waitAddons('the addons render again when their route is entered again', {
          title: 'Home | my-app',
          items: 'one',
          sum: '11',
          pageClass: true,
          footer: '1 in the footer',
          selectedDay: '15',
        });
      }
      if (engine) {
        await waitText(
          'the engine is mounted again when its route is entered again',
          '[data-test-chat]',
          'Chat with Zoey'
        );
      }
    }
    record('no uncaught page errors', errors.length === 0, errors[0]?.split('\n')[0] ?? '');
    if (scriptsFrom) {
      const from = scripts.filter((u) => u.includes(scriptsFrom.include));
      const not = scripts.filter((u) => u.includes(scriptsFrom.exclude));
      record(
        scriptsFrom.name,
        from.length > 0 && not.length === 0,
        `${from.length} / ${not.length}`
      );
      // Vite 8 compiles TypeScript with Oxc, whose lowered decorators call a
      // helper module that the dev server serves.
      const helpers = scripts.filter((u) => u.includes('@oxc-project'));
      record(
        "no module is compiled by Vite's own transform (the dev server serves no helper of it)",
        helpers.length === 0,
        helpers.join(', ')
      );
    }
    // A file served under one URL is one module instance.
    const urlsOf = (path) => [...new Set(scripts.filter((u) => new URL(u).pathname.endsWith(path)))];
    if (scriptOnce) {
      const urls = urlsOf(scriptOnce.path);
      record(scriptOnce.name, urls.length === 1, urls.join(', ') || `${scriptOnce.path} not served`);
    }
    if (scriptNever) {
      const urls = urlsOf(scriptNever.path);
      record(scriptNever.name, urls.length === 0, urls.join(', '));
    }
    if (addonScripts) {
      // The dev server serves a pre-bundled dependency from .vite/deps, as
      // `<name with _ for />.js`, and any other module of a package from the
      // package's own directory.
      const paths = scripts.map((u) => new URL(u).pathname);
      const prebundled = [
        ...new Set(
          paths
            .filter((path) => path.includes('/node_modules/.vite/deps/'))
            .map((path) => path.slice(path.lastIndexOf('/') + 1))
        ),
      ];
      const flat = (name) => name.replaceAll('/', '_');
      const notServed = addonScripts.served.filter(
        (name) => !paths.some((path) => path.includes(`/node_modules/${name}/`))
      );
      // (A file for `<addon> > <package>`, a package that the addon loads
      // and the preset names for the pre-bundling, is `<addon>___<package>.js`
      // on Vite 7 and `<addon>_n_<package>.js` on Vite 8.)
      const nested = ROLLDOWN_NESTED ? '_n_' : '___';
      const bundled = addonScripts.addons.filter((name) =>
        prebundled.some(
          (file) =>
            file === `${flat(name)}.js` ||
            (file.startsWith(`${flat(name)}_`) && !file.startsWith(`${flat(name)}${nested}`))
        )
      );
      record(
        'the modules of the addons are served from their packages, none from a pre-bundled chunk',
        notServed.length === 0 && bundled.length === 0,
        `not served: ${notServed.join(', ') || 'none'}; pre-bundled addons: ${bundled.join(', ') || 'none'}; pre-bundled: ${prebundled.join(', ') || 'nothing'}`
      );
      const byPath = new Map();
      for (const u of scripts) {
        const path = new URL(u).pathname;
        byPath.set(path, new Set([...(byPath.get(path) ?? []), u]));
      }
      const twice = [...byPath].filter(([, urls]) => urls.size > 1).map(([path]) => path);
      record(
        'no module is served under two URLs (one instance of each module of Ember and of the addons)',
        twice.length === 0,
        `${byPath.size} modules${twice.length ? `; twice: ${twice.slice(0, 5).join(', ')}` : ''}`
      );
      const otherGlimmerComponent = paths.filter((path) =>
        path.includes('/node_modules/@glimmer/component/')
      );
      record(
        'the addons get the @glimmer/component of the package, not the installed one',
        paths.some((path) => path.includes('/ember-source/dist/glimmer-component/')) &&
          otherGlimmerComponent.length === 0,
        otherGlimmerComponent.join(', ')
      );
    }
    if (testPage) {
      // The QUnit page the guide says the dev server serves; tests/index.js
      // leaves the run's result in `window.testRun`.
      await page.goto(new URL(testPage, url).href, { waitUntil: 'load' });
      let run = null;
      try {
        run = await (
          await page.waitForFunction(() => window.testRun, null, { timeout: 60_000 })
        ).jsonValue();
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
      }
      const passed = (module) =>
        run.tests.some((t) => t.name.startsWith(`${module} > `) && t.status === 'passed');
      record(
        `the tests (${testModules.join(', ')}) pass at /${testPage}`,
        run !== null && run.status === 'passed' && testModules.every(passed) && errors.length === 0,
        run === null ? 'the test run did not end' : JSON.stringify(run)
      );
    }
  } finally {
    await browser.close();
  }
  for (const error of errors) log(`${label}: page error: ${error}`);
  for (const error of consoleErrors) log(`${label}: console error: ${error}`);
  const failed = results.filter((r) => !r.ok);
  for (const r of results)
    log(`  ${r.ok ? 'ok' : 'NOT OK'} ${label}: ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  check(
    `${label}: the starter app renders, updates and navigates${engine ? ', and mounts the engine' : ''}${addons ? ', and so do the addons' : ''}`,
    results.length > 1 && failed.length === 0,
    failed.length
      ? failed.map((r) => `${r.name} (${r.detail})`).join('; ')
      : `${results.length}/${results.length}`
  );
}

// The QUnit page of the app that `url` serves (tests/index.html, with
// `query`): the result that tests/index.js leaves in `window.testRun`, or
// null when the run did not end, and what the page wrote to its console.
async function testPageRun(url, query = '') {
  const browser = await launch();
  const written = [];
  try {
    const page = await browser.newPage();
    page.on('console', (message) => written.push(message.text()));
    await page.goto(new URL(`tests/index.html${query}`, url).href, { waitUntil: 'load' });
    let run = null;
    try {
      run = await (
        await page.waitForFunction(() => window.testRun, null, { timeout: 120_000 })
      ).jsonValue();
    } catch (error) {
      if (error.name !== 'TimeoutError') throw error;
    }
    return { run, written };
  } finally {
    await browser.close();
  }
}
// A dev server that starts cold, without the dependencies an earlier one
// pre-bundled (node_modules/.vite), serves a page that is final: the preset
// names every package that the modules of the app import before the server
// starts. A package that Vite meets later is pre-bundled then: the server
// says so, reloads the page, and answers a request for a pre-bundled file
// that is on its way with 504 (Outdated Optimize Dep). Each of `pages`
// (`[what, path, ready]`; `ready` is true in the page when its modules have
// run) gets a cold server of its own.
const LATE_DEPENDENCY =
  /(?:new dependencies|dependency|dependencies) optimized:|optimized dependencies changed/;
const COLD_PAGES = [
  ['the app', '', "document.querySelector('[data-test-greeting]') !== null"],
  ['the test page', 'tests/index.html', 'window.testRun !== undefined'],
];
async function checkColdStart(label, dir, script, pages = COLD_PAGES) {
  for (const [what, path, ready] of pages) {
    rmSync(join(dir, 'node_modules/.vite'), { recursive: true, force: true });
    await serve(`${label}: a cold dev server, for ${what}`, script, dir, async (url, output) => {
      const browser = await launch();
      try {
        const page = await browser.newPage();
        const outdated = [];
        let documents = 0;
        page.on('response', (response) => {
          if (response.status() === 504) outdated.push(new URL(response.url()).pathname);
        });
        page.on('request', (request) => {
          if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++;
        });
        await page.goto(new URL(path, url).href, { waitUntil: 'load' });
        let loaded = true;
        try {
          await page.waitForFunction(ready, null, { timeout: 60_000 });
        } catch (error) {
          if (error.name !== 'TimeoutError') throw error;
          loaded = false;
        }
        // The server pre-bundles a package a moment after it has met it,
        // and says so then.
        await new Promise((r) => setTimeout(r, 1500));
        const late = output()
          .split('\n')
          .filter((line) => LATE_DEPENDENCY.test(line))
          .map((line) => line.trim());
        check(
          `${label}: a cold dev server serves ${what} once: it pre-bundles no dependency after it has started, does not reload the page and answers no request with 504`,
          loaded && late.length === 0 && documents === 1 && outdated.length === 0,
          `${loaded ? '' : 'the page did not load; '}${documents} document(s); ${late.length ? `the server: ${late.join(' | ')}` : 'no dependency after the start'}${outdated.length ? `; 504: ${outdated.join(', ')}` : ''}; pre-bundled: ${prebundled(dir).join(', ') || 'nothing'}`
        );
      } finally {
        await browser.close();
      }
    });
  }
}
// The `test(…)` calls of a test file.
function testsIn(file) {
  return (readFileSync(file, 'utf8').match(/^\s*test\(/gm) ?? []).length;
}
// What the app's `test` script printed (tests/run.mjs) is a passing run of
// `total` tests, with one of each of `modules` among them.
function testRunOf(output, modules, total) {
  const lines = output.replace(ANSI, '').split('\n');
  const passed = lines.filter((line) => line.startsWith('ok: '));
  const missing = modules.filter((name) => !passed.some((line) => line.startsWith(`ok: ${name} > `)));
  const totals = `${total} passed, 0 failed, ${total} total`;
  const ok = missing.length === 0 && passed.length === total && lines.some((line) => line.endsWith(totals));
  return {
    ok,
    detail: ok
      ? totals
      : `no \`ok\` line for: ${missing.join(', ') || 'none'}; ${passed.length} \`ok\` lines; printed: ${lines.filter((line) => line.startsWith('not ok') || / total$/.test(line)).join(' | ')}`,
  };
}

// ---------------------------------------------------------------- edits on the dev server
// What a developer sees when a file of the app in `dir` is edited while the
// dev server at `url` serves it.
//
// `cases` are `{ name, steps, restore, removed }`. A step is
// `{ before, files, update, shows, click }`: after `before` (a function of the
// page that gives it state, or none) the files are written (`files`: path →
// a function of the file's content as the case found it, null for a file
// there was none of), and the page must follow in the way `update` says and
// then show `shows`:
//   - `reload`: the dev server reloads the document. The state of the page is
//     gone, and the URL stays.
//   - `hot`: the document stays, with its state.
// The two are told apart by a property that is set on `window` before the
// write. `shows` is matched against the state of the page: what `state` (a
// function that runs in the page) returns, `overlay` (the text of the dev
// server's error overlay; a step names a part of it, and no step may show one
// otherwise) and whatever `always` holds. `click` is `[selector, shows]`: what
// the page shows after one click on the element. The files of a step make the
// page follow once: one of them is a file the page loads.
//
// After its steps a case puts the files back, one at a time, last written
// first, and the page must follow each (`restore`: `{ before, update, shows,
// click }`, where `shows` and `click` are for the last one). Then the files
// its steps created are removed, and the page must follow as `removed`
// (`{ update, shows }`) says. Without `removed` they are removed after the
// case, and the page is not looked at: that case is the last one.
//
// A page that keeps the old content, an update of the other kind, a second
// copy of what is on the page and an error in the page each fail the case.
//
// `testPage`: `{ path, file, change }`: the QUnit page (tests/index.js leaves
// the result of a run in `window.testRun`) must reload and pass again when
// `file` is edited and when it is put back. It is checked before the cases.
//
// A file is written again no sooner than WATCHER_INTERVAL ms after it was
// written: the watcher of the dev server (chokidar) drops a change of a file
// that comes within 50 ms of another change of that file, and a page can
// follow a style sheet in less.
const WATCHER_INTERVAL = 200;
async function checkEdits(
  label,
  url,
  dir,
  cases,
  { state, start, always = {}, testPage = null }
) {
  const browser = await launch();
  const errors = [];
  const consoleErrors = [];
  const results = [];
  const record = (name, ok, detail) => results.push({ name, ok, detail });
  // The files as they were before the first write (null: there was none),
  // and when each was last written.
  const originals = new Map();
  const writtenAt = new Map();
  const write = (file, change) => {
    const path = join(dir, file);
    if (!originals.has(file)) {
      originals.set(file, existsSync(path) ? readFileSync(path, 'utf8') : null);
    }
    writtenAt.set(file, Date.now());
    const content = change(originals.get(file));
    if (content === null) {
      rmSync(path, { force: true });
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
  };
  // Only a file that was written and differs is written: the dev server
  // takes every write for an edit.
  const putBack = (files) => {
    for (const file of files) {
      if (!originals.has(file)) continue;
      const path = join(dir, file);
      const original = originals.get(file);
      if (original === null) rmSync(path, { force: true });
      else if (readFileSync(path, 'utf8') !== original) writeFileSync(path, original);
    }
  };
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(String(e.stack || e.message).slice(0, 1500)));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 500));
    });
    // The state of the document the page shows; a read of a document that
    // goes away fails, and is made again on the next one.
    const read = async () => {
      for (;;) {
        try {
          return {
            ...(await page.evaluate(state)),
            ...(await page.evaluate(() => {
              // The message of the overlay and the file it names.
              const parts = document
                .querySelector('vite-error-overlay')
                ?.shadowRoot.querySelectorAll('.message, .file');
              return {
                marked: window.__editCheck === true,
                overlay: parts
                  ? [...parts].map((part) => part.textContent.replace(/\s+/g, ' ').trim()).join(' ')
                  : null,
              };
            })),
          };
        } catch (error) {
          if (!/Execution context was destroyed|navigat/.test(error.message)) throw error;
          await page.waitForLoadState('load');
        }
      }
    };
    const matches = (current, expected) =>
      Object.entries(expected).every(([key, value]) =>
        key === 'overlay' && value !== null
          ? current.overlay?.includes(value) === true
          : current[key] === value
      );
    const shows = async (name, expected, timeout = 20000) => {
      const deadline = Date.now() + timeout;
      let current = await read();
      while (!matches(current, expected) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
        current = await read();
      }
      const ok = matches(current, expected);
      record(
        name,
        ok,
        ok
          ? JSON.stringify(expected)
          : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(current)}`
      );
      return ok;
    };
    // Writes files and waits for the page to follow as `update` says.
    const edit = async (name, files, { update, shows: expected, click = null }) => {
      await page.evaluate(() => {
        window.__editCheck = true;
      });
      const before = errors.length + consoleErrors.length;
      const since = Math.min(
        ...Object.keys(files).map((file) => Date.now() - (writtenAt.get(file) ?? 0))
      );
      if (since < WATCHER_INTERVAL) {
        await new Promise((r) => setTimeout(r, WATCHER_INTERVAL - since));
      }
      for (const [file, change] of Object.entries(files)) write(file, change);
      const ok = await shows(
        `${name}: ${update === 'hot' ? 'the page is updated in place' : 'the page reloads'} and shows the edit`,
        { ...always, overlay: null, ...expected, marked: update === 'hot' }
      );
      if (ok && click) {
        await page.click(click[0], { timeout: 5000 });
        await shows(`${name}: one click on ${click[0]} then`, click[1]);
      }
      // A page whose module does not compile says so in its console.
      if (!expected.overlay) {
        const said = [...errors, ...consoleErrors].length - before;
        record(`${name}: no error in the page`, said === 0, `${said} errors`);
      }
      return ok;
    };
    if (testPage) {
      const passes = async (name) => {
        let run = null;
        try {
          run = await (
            await page.waitForFunction(() => window.__editCheck !== true && window.testRun, null, {
              timeout: 30_000,
            })
          ).jsonValue();
        } catch (error) {
          if (error.name !== 'TimeoutError') throw error;
        }
        record(
          name,
          run !== null && run.status === 'passed',
          run === null
            ? 'the page did not reload, or the run did not end'
            : JSON.stringify(run.counts)
        );
        await page.evaluate(() => {
          window.__editCheck = true;
        });
        return run !== null;
      };
      await page.goto(new URL(testPage.path, url).href, { waitUntil: 'load' });
      try {
        if (await passes(`the tests pass at /${testPage.path}`)) {
          write(testPage.file, testPage.change);
          if (
            await passes(
              `${testPage.file} is edited: the test page reloads and the tests pass again`
            )
          ) {
            putBack([testPage.file]);
            await passes(
              `${testPage.file} is put back: the test page reloads and the tests pass again`
            );
          }
        }
      } finally {
        putBack([testPage.file]);
      }
    }
    for (const { name, steps, restore, removed = null } of cases) {
      await page.goto(url, { waitUntil: 'load' });
      if (!(await shows(`${name}: the app renders`, { ...always, overlay: null, ...start }))) {
        continue;
      }
      const written = new Set();
      try {
        let followed = true;
        for (const [index, step] of steps.entries()) {
          const stepName = steps.length > 1 ? `${name} (${index + 1}/${steps.length})` : name;
          if (step.before) await step.before(page);
          for (const file of Object.keys(step.files)) written.add(file);
          followed = await edit(stepName, step.files, step);
          if (!followed) break;
        }
        // The files as they were: edits like any other.
        const changed = [...written].filter((file) => originals.get(file) !== null).reverse();
        const created = [...written].filter((file) => originals.get(file) === null);
        if (followed && restore?.before) await restore.before(page);
        for (const [index, file] of changed.entries()) {
          if (!followed) break;
          followed = await edit(
            `${name}, ${file} put back`,
            { [file]: (original) => original },
            index === changed.length - 1 ? restore : { update: restore.update, shows: {} }
          );
        }
        if (followed && removed) {
          await edit(
            `${name}, ${created.join(', ')} removed`,
            Object.fromEntries(created.map((file) => [file, () => null])),
            removed
          );
        }
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
        // What a step clicks is not on the page.
        record(
          name,
          false,
          `${error.message.split('\n')[0]}; the page: ${JSON.stringify(await read())}`
        );
      } finally {
        putBack(written);
      }
    }
    record('no uncaught page errors', errors.length === 0, errors[0]?.split('\n')[0] ?? '');
  } finally {
    putBack(originals.keys());
    await browser.close();
  }
  for (const error of errors) log(`${label}: page error: ${error}`);
  for (const error of consoleErrors) log(`${label}: console error: ${error}`);
  const failed = results.filter((r) => !r.ok);
  for (const r of results)
    log(`  ${r.ok ? 'ok' : 'NOT OK'} ${label}: ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  check(
    `${label}: the page follows the edits of the app's files, by a reload or in place as the edit says`,
    results.length > 1 && failed.length === 0,
    failed.length
      ? failed.map((r) => `${r.name} (${r.detail})`).join('; ')
      : `${results.length}/${results.length}: ${cases.map(({ name }) => name).join('; ')}`
  );
}

// `source` with `from` replaced by `to`, for a file of an edit case.
const swap = (from, to) => (source) => {
  if (!source.includes(from)) {
    throw new Error(`an edit case replaces ${JSON.stringify(from)}, which the file does not hold`);
  }
  return source.replace(from, to);
};

// What the starter app shows, for checkEdits. `copies`: how often the page
// holds the most frequent of the elements the app renders once (1, or 0 for a
// page with no app).
const starterState = () => {
  const text = (selector) =>
    document.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
  return {
    path: location.pathname,
    greeting: text('[data-test-greeting]'),
    count: text('[data-test-count]'),
    total: text('[data-test-total]'),
    button: text('[data-test-increment]'),
    about: text('[data-test-about]'),
    aboutLink: document.querySelector('[data-test-link-about]')?.getAttribute('href') ?? null,
    extraLink: document.querySelector('[data-test-link-extra]')?.getAttribute('href') ?? null,
    edited: text('[data-test-edited]'),
    chat: text('[data-test-chat]'),
    // A document that is still loading may have no body yet.
    color: document.body ? getComputedStyle(document.body).color : null,
    copies: Math.max(
      ...[
        'nav',
        '[data-test-greeting]',
        '[data-test-count]',
        '[data-test-increment]',
        '[data-test-about]',
        '[data-test-edited]',
        '[data-test-chat]',
      ].map((selector) => document.querySelectorAll(selector).length)
    ),
  };
};
// State for the page to lose in a reload and to keep in a hot update: two
// clicks on the counter (the component's `@tracked` field and the one of the
// clicks service), and after them the second route, entered by its link.
const INCREMENT = '[data-test-increment]';
const twoClicks = async (page) => {
  await page.click(INCREMENT, { timeout: 5000 });
  await page.click(INCREMENT, { timeout: 5000 });
  await page.waitForFunction(
    () => document.querySelector('[data-test-total]')?.textContent.trim() === 'Total: 2',
    null,
    { timeout: 5000 }
  );
};
const twoClicksThenAbout = async (page) => {
  await twoClicks(page);
  await page.click('[data-test-link-about]', { timeout: 5000 });
  await page.waitForFunction(
    () => document.querySelector('[data-test-about]')?.textContent.trim() === 'Clicks so far: 2',
    null,
    { timeout: 5000 }
  );
};
const STARTER_START = { path: '/', count: 'Count: 0', total: 'Total: 0', button: '+1' };
const STARTER_EDIT_OPTIONS = { state: starterState, start: STARTER_START, always: { copies: 1 } };
const reloaded = { update: 'reload', shows: STARTER_START };
// Edits of the starter app. Every module of the app reloads the page: the
// compiled files hold no code that accepts a hot update. A style sheet is
// replaced in the page. The case that leaves the removal of its file to
// checkEdits is the last one.
const STARTER_EDITS = [
  {
    name: 'the template of a .gjs component',
    steps: [
      {
        before: twoClicks,
        files: { 'app/components/counter.gjs': swap('>+1</button>', '>plus one</button>') },
        update: 'reload',
        shows: { count: 'Count: 0', total: 'Total: 0', button: 'plus one' },
        click: [INCREMENT, { count: 'Count: 1', total: 'Total: 1' }],
      },
    ],
    restore: reloaded,
  },
  {
    name: 'the class of a .gjs component',
    steps: [
      {
        before: twoClicks,
        files: { 'app/components/counter.gjs': swap('this.count++;', 'this.count += 10;') },
        update: 'reload',
        shows: STARTER_START,
        click: [INCREMENT, { count: 'Count: 10', total: 'Total: 1' }],
      },
    ],
    restore: { ...reloaded, click: [INCREMENT, { count: 'Count: 1', total: 'Total: 1' }] },
  },
  {
    name: 'a .gts component',
    steps: [
      {
        before: twoClicks,
        files: { 'app/components/greeting.gts': swap('Hello, ', 'Howdy, ') },
        update: 'reload',
        shows: { ...STARTER_START, greeting: 'Howdy, EMBER!' },
      },
    ],
    restore: { update: 'reload', shows: { ...STARTER_START, greeting: 'Hello, EMBER!' } },
  },
  {
    name: 'a route template',
    steps: [
      {
        before: twoClicks,
        files: {
          'app/templates/index.gjs': swap(
            '<Counter />',
            '<Counter />\n  <p data-test-edited>edited</p>'
          ),
        },
        update: 'reload',
        shows: { ...STARTER_START, edited: 'edited' },
        click: [INCREMENT, { count: 'Count: 1', total: 'Total: 1' }],
      },
    ],
    restore: { update: 'reload', shows: { ...STARTER_START, edited: null } },
  },
  {
    name: 'the template of the route the page is on, which stays the same route',
    steps: [
      {
        before: twoClicksThenAbout,
        files: { 'app/templates/about.gts': swap('Clicks so far', 'Clicks until now') },
        update: 'reload',
        shows: { path: '/about', about: 'Clicks until now: 0' },
      },
    ],
    restore: { update: 'reload', shows: { path: '/about', about: 'Clicks so far: 0' } },
  },
  {
    name: 'a .ts service',
    steps: [
      {
        before: twoClicks,
        files: { 'app/services/clicks.ts': swap('this.total++;', 'this.total += 100;') },
        update: 'reload',
        shows: STARTER_START,
        click: [INCREMENT, { count: 'Count: 1', total: 'Total: 100' }],
      },
    ],
    restore: { ...reloaded, click: [INCREMENT, { count: 'Count: 1', total: 'Total: 1' }] },
  },
  {
    name: 'app/router.ts',
    steps: [
      {
        before: twoClicks,
        files: {
          'app/router.ts': swap("this.route('about');", "this.route('about', { path: '/info' });"),
        },
        update: 'reload',
        shows: { ...STARTER_START, aboutLink: '/info' },
      },
    ],
    restore: { update: 'reload', shows: { ...STARTER_START, aboutLink: '/about' } },
  },
  {
    name: 'a syntax error in a template, and its fix',
    steps: [
      {
        before: twoClicks,
        files: { 'app/components/counter.gjs': swap('{{this.count}}', '{{this.count') },
        update: 'reload',
        // No module of the app runs: the page is empty under the overlay,
        // which names the file.
        shows: { count: null, copies: 0, overlay: 'app/components/counter.gjs' },
      },
    ],
    restore: reloaded,
  },
  {
    name: 'a new route, whose template is a new file that the glob of app/app.js finds',
    steps: [
      {
        files: {
          'app/router.ts': swap("this.route('about');", "this.route('about');\n  this.route('extra');"),
        },
        update: 'reload',
        shows: STARTER_START,
      },
      {
        files: {
          'app/templates/extra.gjs': () => '<template>\n  <p data-test-edited>extra</p>\n</template>\n',
        },
        update: 'reload',
        shows: STARTER_START,
      },
      {
        before: twoClicks,
        files: {
          'app/templates/application.gjs': swap(
            '</nav>',
            '  <LinkTo @route="extra" data-test-link-extra>Extra</LinkTo>\n  </nav>'
          ),
        },
        update: 'reload',
        shows: { ...STARTER_START, extraLink: '/extra' },
        click: ['[data-test-link-extra]', { path: '/extra', edited: 'extra' }],
      },
    ],
    restore: {
      before: async (page) => {
        await page.click('[data-test-link-index]', { timeout: 5000 });
        await page.waitForFunction(() => location.pathname === '/', null, { timeout: 5000 });
      },
      update: 'reload',
      shows: { ...STARTER_START, extraLink: null },
    },
    removed: reloaded,
  },
  {
    name: 'a style sheet that a module imports',
    steps: [
      {
        files: {
          'app/app.css': () => 'body {\n  color: rgb(1, 2, 3);\n}\n',
          'app/main.js': (source) => `import './app.css';\n${source}`,
        },
        update: 'reload',
        shows: { ...STARTER_START, color: 'rgb(1, 2, 3)' },
      },
      {
        before: twoClicks,
        files: { 'app/app.css': () => 'body {\n  color: rgb(9, 8, 7);\n}\n' },
        update: 'hot',
        shows: { count: 'Count: 2', total: 'Total: 2', color: 'rgb(9, 8, 7)' },
        click: [INCREMENT, { count: 'Count: 3', total: 'Total: 3' }],
      },
    ],
    restore: { update: 'reload', shows: { ...STARTER_START, color: 'rgb(0, 0, 0)' } },
  },
];
// Edits of the starter app with the files of the guide's Engines section: the
// template of the mounted engine, and a route template that is a class.
const rename = async (page) => {
  await page.click('[data-test-rename]', { timeout: 5000 });
  await page.waitForFunction(
    () => document.querySelector('[data-test-chat]')?.textContent.trim() === 'Chat with Tomster',
    null,
    { timeout: 5000 }
  );
};
const ENGINE_START = { ...STARTER_START, chat: 'Chat with Zoey' };
const ENGINE_EDITS = [
  {
    name: 'the template of a mounted engine',
    steps: [
      {
        before: rename,
        files: { 'app/engines/chat/templates/application.gjs': swap('Chat with', 'Talk with') },
        update: 'reload',
        shows: { ...STARTER_START, chat: 'Talk with Zoey' },
      },
    ],
    restore: { update: 'reload', shows: ENGINE_START },
  },
  {
    name: 'a route template that is a component class',
    steps: [
      {
        before: rename,
        files: {
          'app/templates/index.gjs': swap(
            '<Counter />',
            '<Counter />\n    <p data-test-edited>edited</p>'
          ),
        },
        update: 'reload',
        shows: { ...ENGINE_START, edited: 'edited' },
      },
    ],
    restore: { update: 'reload', shows: { ...ENGINE_START, edited: null } },
  },
];

// After a step that changed files of the new app: its app/ directory holds
// the files of the starter app, as they are in the starter.
function starterAppAgain(step) {
  const left = filesUnder(join(appDir, 'app'));
  check(
    `${step}: the app is the starter app again`,
    JSON.stringify(left) === JSON.stringify(filesUnder(join(STARTER, 'app'))) &&
      left.every((f) => readFileSync(join(appDir, 'app', f)).equals(readFileSync(join(STARTER, 'app', f)))),
    `${left.length} files in app/`
  );
}

function filesUnder(dir, base = dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) filesUnder(full, base, acc);
    else acc.push(relative(base, full));
  }
  return acc.sort();
}

const tarballDir = resolve(ROOT, TARBALL_DIR);
const appDir = resolve(ROOT, APP_DIR);
{
  // The guide's commands create and fill these directories: never the
  // checkout itself or a directory inside it.
  const root = realpathSync(ROOT);
  const parent = realpathSync(dirname(tarballDir));
  if (parent === root || parent.startsWith(root + '/')) {
    throw new Error(`${tarballDir} is inside the checkout`);
  }
}
if (flag('--clean')) rmSync(tarballDir, { recursive: true, force: true });

// 1. Get the package.
if (!runBlock('package', '.')) abort('the guide built no package');
const tarballs = existsSync(tarballDir)
  ? readdirSync(tarballDir).filter((f) => /^ember-source-gxt-native-.*\.tgz$/.test(f))
  : [];
if (
  !check(
    `the guide's build packs one tarball into ${TARBALL_DIR}`,
    tarballs.length === 1,
    tarballs.join(', ')
  )
) {
  finish();
}

// 2. The tarball holds this guide and this starter app.
{
  const unpacked = mkdtempSync(join(tmpdir(), 'gxt-native-guide-'));
  try {
    const r = spawnSync('tar', ['-xzf', join(tarballDir, tarballs[0]), '-C', unpacked], {
      encoding: 'utf8',
    });
    if (r.status !== 0) throw new Error(`tar failed: ${r.stderr}`);
    const shipped = blocksOf(
      readFileSync(join(unpacked, 'package/README.md'), 'utf8'),
      'package/README.md'
    );
    const same =
      shipped.length === blocks.length &&
      shipped.every(
        (b, i) =>
          b.marker?.kind === blocks[i].marker?.kind &&
          b.marker?.arg === blocks[i].marker?.arg &&
          (!b.marker || b.code === blocks[i].code)
      );
    check(
      'tarball: its README.md is this guide (same checked blocks)',
      same,
      `${shipped.length} code blocks`
    );
    const mine = filesUnder(STARTER);
    const theirs = existsSync(join(unpacked, 'package/starter'))
      ? filesUnder(join(unpacked, 'package/starter'))
      : [];
    const differing = [...new Set([...mine, ...theirs])].filter(
      (f) =>
        !mine.includes(f) ||
        !theirs.includes(f) ||
        !readFileSync(join(STARTER, f)).equals(readFileSync(join(unpacked, 'package/starter', f)))
    );
    check(
      'tarball: starter/ is the starter app of this directory, file for file',
      mine.length > 0 && differing.length === 0,
      differing.length ? `differs: ${differing.join(', ')}` : `${mine.length} files`
    );
  } finally {
    rmSync(unpacked, { recursive: true, force: true });
  }
}

// 3. A new app.
if (!runBlock('new-app', TARBALL_DIR)) abort('the guide created no app');
{
  const created = filesUnder(appDir).filter((f) => f !== 'ember-source-gxt-native.tgz');
  const expected = filesUnder(STARTER);
  check(
    'new app: the directory holds the starter files and the tarball',
    JSON.stringify(created) === JSON.stringify(expected) &&
      existsSync(join(appDir, 'ember-source-gxt-native.tgz')),
    `${created.length} files`
  );
}
if (GXT_TGZ) {
  // Not the guide: the package pins a gxt version whose npm release is not the
  // build it was made with.
  const manifestPath = join(appDir, 'package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.dependencies['@lifeart/gxt'] = `file:${GXT_TGZ}`;
  manifest.overrides = { ...manifest.overrides, '@lifeart/gxt': '$@lifeart/gxt' };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  log(
    `NOT THE GUIDE: the app lists @lifeart/gxt from ${GXT_TGZ} and pins it with an \`overrides\` entry (--gxt)`
  );
}
// The starter app is on Vite 8. For Vite 7, the command of the guide's Vite 7
// section changes its package.json before the install.
if (VITE === '7') {
  if (!runBlock('vite-7', APP_DIR)) abort('the guide did not move the app to Vite 7');
} else {
  log("NOT RUN here (it is with --vite 7): the command of the guide's Vite 7 section");
}
if (!runBlock('install-build', APP_DIR)) abort('the guide installed or built no app');

const nm = join(appDir, 'node_modules');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const installed = readJson(join(nm, 'ember-source/package.json'));
check(
  'install: the package is installed as `ember-source`',
  installed.name === 'ember-source-gxt-native',
  `${installed.name}@${installed.version}`
);
const lock = readJson(join(appDir, 'package-lock.json')).packages;
const lockedAs = (name) =>
  Object.keys(lock).filter(
    (key) => key === `node_modules/${name}` || key.endsWith(`/node_modules/${name}`)
  );
{
  const gxt = lockedAs('@lifeart/gxt');
  const pinned = installed.dependencies['@lifeart/gxt'];
  const entry = lock[gxt[0]] ?? {};
  const fromNpm = String(entry.resolved).startsWith('https://registry.npmjs.org/');
  const direct = readJson(join(appDir, 'package.json'));
  const listed = '@lifeart/gxt' in { ...direct.dependencies, ...direct.devDependencies };
  check(
    'install: one @lifeart/gxt, the version the package pins' +
      (GXT_TGZ ? ' (from the --gxt tarball)' : ', from npm; the app does not list it'),
    gxt.length === 1 && entry.version === pinned && (GXT_TGZ ? true : fromNpm && !listed),
    `${gxt.join(', ')} @ ${entry.version} (pinned ${pinned}) from ${entry.resolved}`
  );
  const typescript = lockedAs('typescript');
  check(
    'install: no `typescript` package (the app has .ts and .gts files and does not need it)',
    typescript.length === 0,
    typescript.join(', ') || 'none installed'
  );
  log(
    `installed versions: ${Object.keys({ ...direct.dependencies, ...direct.devDependencies })
      .map((name) => `${name}@${lock[`node_modules/${name}`]?.version}`)
      .join(', ')}; node ${process.version}`
  );
}
{
  const vite = readJson(join(nm, 'vite/package.json')).version;
  check(`install: the app is on Vite ${VITE}`, vite.startsWith(`${VITE}.`), `vite@${vite}`);
}
check('build: `npm run build` wrote dist/index.html', existsSync(join(appDir, 'dist/index.html')));
// The JavaScript of that build, for what the Ember Inspector check compares.
const starterScriptBytes = existsSync(join(appDir, 'dist/assets')) ? scriptBytes(appDir) : 0;
{
  // The app's config names no minifier: Vite 8 minifies with Oxc, and on
  // Vite 7 the preset names terser. A minified bundle is a few long lines.
  const assets = join(appDir, 'dist/assets');
  const bundles = existsSync(assets) ? readdirSync(assets).filter((f) => f.endsWith('.js')) : [];
  const sizes = bundles.map((f) => {
    const code = readFileSync(join(assets, f));
    return {
      lines: code.toString('utf8').split('\n').length,
      text: `${f}: ${code.byteLength} B raw / ${gzipSync(code).byteLength} gzip / ${brotliCompressSync(code).byteLength} brotli`,
    };
  });
  check(
    `build: the production build is minified (Vite ${VITE})`,
    bundles.length > 0 && sizes.every(({ lines }) => lines < 100),
    sizes.map(({ lines, text }) => `${text}, in ${lines} lines`).join(', ')
  );
  // No file of the starter app uses `<Input>` or `<Textarea>`.
  const held = builtInsIn(assets);
  check(
    'build: the production build holds neither `<Input>` nor `<Textarea>` (no file of the app uses them)',
    bundles.length > 0 && held.length === 0,
    held.join(', ') || 'none of their class names'
  );
  // The starter app does not set Ember's `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES`
  // build flag: the preset defines it as false, so no read of the flag (and
  // neither branch behind one) is left for the page to evaluate.
  const flagReads = bundles.filter((f) =>
    readFileSync(join(assets, f), 'utf8').includes('UNSTABLE_EMBER_DROP_CLASSIC_FEATURES')
  );
  check(
    `build: the production build reads Ember's \`UNSTABLE_EMBER_DROP_CLASSIC_FEATURES\` flag nowhere (the app does not set it; Vite ${VITE})`,
    bundles.length > 0 && flagReads.length === 0,
    flagReads.join(', ') || 'no read of the flag'
  );
}

// The module a compiled template that writes `{{mount}}` imports the keyword
// from, as the dev server serves it: the dist entry the package's contract
// names.
const mountModule = `/ember-source/dist/dev/packages/${
  readJson(join(nm, 'ember-source/dist/gxt-native-contract.json')).compilerOptions.mountRuntime
    .import
}.js`;
const fromDistDev = {
  name: 'Ember is served from the package dist/dev',
  include: '/ember-source/dist/dev/',
  exclude: '/ember-source/dist/prod/',
};
// In pnpm's store the directory of the package has the package's own name.
const fromDistDevPnpm = {
  name: 'Ember is served from the package dist/dev',
  include: `/${installed.name}/dist/dev/`,
  exclude: `/${installed.name}/dist/prod/`,
};

await serveBlock('preview', APP_DIR, (url) => checkApp('production build', url));
await serveBlock('dev', APP_DIR, async (url) => {
  await checkApp('dev server', url, {
    scriptsFrom: fromDistDev,
    scriptNever: {
      name: 'the `{{mount}}` keyword module is not served (no template writes the keyword)',
      path: mountModule,
    },
    testPage: 'tests/index.html',
  });
  await checkEdits('dev server', url, appDir, STARTER_EDITS, {
    ...STARTER_EDIT_OPTIONS,
    testPage: {
      path: 'tests/index.html',
      file: 'app/components/counter.gjs',
      change: swap('>+1</button>', '>plus one</button>'),
    },
  });
});
starterAppAgain('edits');
await checkColdStart('dev server', appDir, guideBlock('dev', 'serve', APP_DIR).code);

// 4. Tests.
runBlock('test', APP_DIR);
// The same tests in another browser of Playwright: the block of the guide
// names Firefox, and the guide says that `webkit` is the other name.
if (BROWSER === 'chromium') {
  log(
    'NOT RUN here (it is with --browser firefox and --browser webkit): the tests of the starter app in another browser'
  );
} else {
  const named = guideBlock('test-browser', 'run', APP_DIR).code.split('firefox').length - 1;
  const output = runBlockOutput(
    'test-browser',
    APP_DIR,
    BROWSER === 'firefox' ? null : (code) => code.replaceAll('firefox', BROWSER)
  );
  const tests =
    testsIn(join(STARTER, 'tests/counter-test.gjs')) + testsIn(join(STARTER, 'tests/navigation-test.js'));
  // What the block printed, also when it failed.
  const printed = runBlockOutput.printed;
  const run = testRunOf(printed, TEST_MODULES, tests);
  check(
    `tests: with TEST_BROWSER=${BROWSER}, \`npm test\` runs the ${tests} tests of the starter app in that browser, and they pass`,
    named === 2 && output !== null && run.ok && printed.includes(` in ${BROWSER}: `),
    `the block names the browser ${named} times; ${run.detail}`
  );
  // From here on the `test` script of every app runs in that browser too.
  process.env.TEST_BROWSER = BROWSER;
}

// With --starter the run ends here, after the Yarn commands of the guide.
if (STARTER_ONLY) {
  if (GXT_TGZ) log('NOT RUN: the Yarn commands of the guide (--gxt)');
  else if (BROWSER !== 'chromium') log(`NOT RUN with --browser ${BROWSER}: the Yarn commands of the guide (they are run in Chromium)`);
  else await checkYarn();
  finish();
}
log('NOT RUN here (it is with --starter): the Yarn commands of the guide');

// The form of the Tests section (suite/app/components/note-form.gjs) at the
// `notes` route of the app at `url`: an `<Input>`, a `<Textarea>` and a
// checkbox `<Input>`, each bound to a property of the component, and a
// paragraph that shows those properties. What the page holds at first, after
// text was typed into the fields and the checkbox was checked, and after the
// note was saved; `failure` when the page did not get that far.
const FORM_NOTE = { draft: 'Call Zoey', details: 'At noon' };
async function formPage(url) {
  const browser = await launch();
  const errors = [];
  const states = {};
  let failure = null;
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(String(e.message).split('\n')[0]));
    const state = () =>
      page.evaluate(() => ({
        classes: ['draft', 'details', 'urgent'].map(
          (field) => document.querySelector(`[data-test-${field}]`).className
        ),
        draft: document.querySelector('[data-test-draft]').value,
        details: document.querySelector('[data-test-details]').value,
        urgent: document.querySelector('[data-test-urgent]').checked,
        preview: document.querySelector('[data-test-preview]').textContent,
        notes: [...document.querySelectorAll('[data-test-note]')].map((note) => note.textContent),
      }));
    try {
      await page.goto(new URL('notes', url).href, { waitUntil: 'load' });
      await page.waitForSelector('[data-test-note]', { timeout: 30_000 });
      states.start = await state();
      await page.fill('[data-test-draft]', FORM_NOTE.draft);
      await page.fill('[data-test-details]', FORM_NOTE.details);
      await page.check('[data-test-urgent]');
      states.typed = await state();
      await page.click('[data-test-save]');
      await page.waitForFunction(
        () => document.querySelectorAll('[data-test-note]').length === 2,
        null,
        { timeout: 10_000 }
      );
      states.saved = await state();
    } catch (error) {
      // Reported by the checks of the page, with what the page got to.
      failure = String(error.message).split('\n')[0];
    }
    return { ...states, failure, errors };
  } finally {
    await browser.close();
  }
}
// The checks of that page. `label` names the build.
function checkFormPage(label, { start, typed, saved, failure, errors }) {
  const note = `${FORM_NOTE.draft}: ${FORM_NOTE.details} (urgent)`;
  const empty = { draft: '', details: '', urgent: false, preview: '' };
  const classes = [
    'ember-text-field ember-view',
    'ember-text-area ember-view',
    'ember-checkbox ember-view',
  ];
  const same = (state, expected) =>
    state !== undefined && JSON.stringify(state) === JSON.stringify({ classes, ...expected });
  const shown = (state) =>
    `${state === undefined ? 'not reached' : JSON.stringify(state)}${failure ? `; ${failure}` : ''}${errors.length ? `; page errors: ${errors.join(' | ')}` : ''}`;
  check(
    `${label}: the form renders an \`<Input>\`, a \`<Textarea>\` and a checkbox \`<Input>\`, with Ember's classes and empty`,
    same(start, { ...empty, notes: ['Buy milk'] }),
    shown(start)
  );
  check(
    `${label}: what is typed into the fields, and the checked box, is what the component they are bound to shows`,
    same(typed, { ...FORM_NOTE, urgent: true, preview: note, notes: ['Buy milk'] }),
    shown(typed)
  );
  check(
    `${label}: the saved note is in the list, and the fields follow the properties the component emptied`,
    same(saved, { ...empty, notes: ['Buy milk', note] }) && failure === null && errors.length === 0,
    shown(saved)
  );
}
// The class names of `<Input>` and `<Textarea>` that the .js files of the
// build in `assets` hold: the components are in a build that holds them.
function builtInsIn(assets) {
  const code = existsSync(assets)
    ? readdirSync(assets)
        .filter((file) => file.endsWith('.js'))
        .map((file) => readFileSync(join(assets, file), 'utf8'))
        .join('\n')
    : '';
  return ['ember-text-field', 'ember-checkbox', 'ember-text-area'].filter((name) =>
    code.includes(name)
  );
}

// The tests of the Tests section besides the starter's two (suite/ in this
// directory), in the app. The tests of the app's `test` script: the starter's
// and these, without the ones that must fail.
const SUITE_TOTAL = [
  ...filesUnder(join(STARTER, 'tests')).map((file) => join(STARTER, 'tests', file)),
  ...filesUnder(join(SUITE, 'tests')).map((file) => join(SUITE, 'tests', file)),
]
  .filter((file) => /-test\.\w+$/.test(file) && !file.endsWith('/failing-test.gjs'))
  .reduce((total, file) => total + testsIn(file), 0);
// A package of the name that the tests import `hbs` from, as an app that
// comes from ember-cli has one installed: a v1 addon, whose main file is
// code of an ember-cli build. The preset removes the import, so no build
// reads the package.
function installHbsPackage(modules) {
  const dir = join(modules, 'ember-cli-htmlbars');
  mkdirSync(join(dir, 'lib'), { recursive: true });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'ember-cli-htmlbars',
      version: '7.0.0',
      keywords: ['ember-addon'],
      main: 'lib/index.js',
      'ember-addon': {},
    })
  );
  writeFileSync(
    join(dir, 'lib/index.js'),
    `'use strict';\nthrow new Error('ember-cli-htmlbars is code of an ember-cli build');\n`
  );
  return () => rmSync(dir, { recursive: true, force: true });
}
if (runBlock('test-waiters', APP_DIR)) {
  const restore = overlay(SUITE, appDir);
  const removeHbsPackage = installHbsPackage(nm);
  try {
    {
      const t = spawnSync('npm', ['test'], { cwd: appDir, encoding: 'utf8', timeout: 300_000 });
      const output = `${t.stdout}${t.stderr}`;
      process.stdout.write(output);
      const run = testRunOf(output, [...TEST_MODULES, ...SUITE_MODULES], SUITE_TOTAL);
      check(
        `tests: \`npm test\` passes with the ${SUITE_TOTAL} tests of the starter app and of the Tests section, under the test isolation validation of ember-qunit`,
        !t.error && t.status === 0 && run.ok,
        `exit ${t.error ? String(t.error) : (t.status ?? t.signal)}; ${run.detail}`
      );
    }
    // A production build of the app with the form of the suite, which is made
    // of `<Input>` and `<Textarea>`.
    {
      const outDir = join(appDir, 'dist-guide-check');
      const b = spawnSync(join(nm, '.bin/vite'), ['build', '--outDir', outDir], {
        cwd: appDir,
        encoding: 'utf8',
        timeout: 300_000,
      });
      try {
        const held = b.status === 0 ? builtInsIn(join(outDir, 'assets')) : [];
        if (
          check(
            'form: `vite build` builds the app with the form, and the build holds `<Input>` and `<Textarea>`',
            b.status === 0 && held.length === 3,
            b.status === 0
              ? `class names in the build: ${held.join(', ') || 'none'}`
              : `exit ${b.status ?? b.signal}: ${`${b.stdout}${b.stderr}`.trim().slice(-600)}`
          )
        ) {
          await serve(
            'form: vite preview of the production build',
            'node_modules/.bin/vite preview --outDir dist-guide-check',
            appDir,
            async (url) => checkFormPage('form, production build', await formPage(url))
          );
        }
      } finally {
        rmSync(outDir, { recursive: true, force: true });
      }
    }
    // A development build of the app, which has the test page: Vite builds
    // with NODE_ENV=production whatever the mode is, and the preset sets
    // NODE_ENV for a build with Ember's development dist. The macros of
    // @embroider/macros go by it: the waiters of @ember/test-waiters, which
    // the tests of `settled()` wait for, are there in a development build
    // only.
    {
      const outDir = join(appDir, 'dist-guide-check');
      const b = spawnSync(
        join(nm, '.bin/vite'),
        ['build', '--mode', 'development', '--outDir', outDir],
        { cwd: appDir, encoding: 'utf8', timeout: 300_000 }
      );
      try {
        if (
          check(
            'tests: `vite build --mode development` builds the app with its test page',
            b.status === 0 && existsSync(join(outDir, 'tests/index.html')),
            b.status === 0
              ? 'dist/tests/index.html'
              : `exit ${b.status ?? b.signal}: ${`${b.stdout}${b.stderr}`.trim().slice(-600)}`
          )
        ) {
          await serve(
            'tests: vite preview of the development build',
            'node_modules/.bin/vite preview --outDir dist-guide-check',
            appDir,
            async (url) => {
              const { run } = await testPageRun(url);
              const failed = (run?.tests ?? []).filter((t) => t.status !== 'passed');
              check(
                `tests: the test page of the development build passes the ${SUITE_TOTAL} tests, the ones that wait for a test waiter among them (the macros are evaluated for development)`,
                run !== null &&
                  run.status === 'passed' &&
                  run.counts.total === SUITE_TOTAL &&
                  failed.length === 0,
                run === null
                  ? 'the test run did not end'
                  : `${JSON.stringify(run.counts)}${failed.length ? `; ${failed.map((t) => `${t.name}: ${JSON.stringify(t.errors)}`).join('; ')}` : ''}`
              );
            }
          );
        }
      } finally {
        rmSync(outDir, { recursive: true, force: true });
      }
    }
    await serve('tests: npm run dev', guideBlock('dev', 'serve', APP_DIR).code, appDir, async (url) => {
      const { run, written } = await testPageRun(url, '?failing');
      const failing = `${SUITE_FAILING_MODULE} > `;
      const tests = run?.tests ?? [];
      const mustFail = tests.filter((t) => t.name.startsWith(failing));
      // A test that an error fails has that one message; one that left
      // something behind has the message of the validation first.
      const wrong = Object.entries(SUITE_FAILURES)
        .filter(([name, message]) => {
          const t = mustFail.find((t) => t.name === failing + name);
          return (
            t === undefined ||
            t.status !== 'failed' ||
            !String(t.errors[0]).includes(message) ||
            (message !== NOT_ISOLATED && t.errors.length !== 1)
          );
        })
        .map(([name]) => {
          const t = mustFail.find((t) => t.name === failing + name);
          return `${name}: ${t ? `${t.status} ${JSON.stringify(t.errors)}` : 'did not run'}`;
        });
      const others = tests.filter((t) => !t.name.startsWith(failing) && t.status !== 'passed');
      const expected = Object.keys(SUITE_FAILURES).length;
      check(
        `tests, dev server: at /tests/index.html?failing, each of the ${expected} tests that must fail does, with the message it must have, and the other ${SUITE_TOTAL} pass`,
        run !== null &&
          mustFail.length === expected &&
          wrong.length === 0 &&
          others.length === 0 &&
          run.counts.total === SUITE_TOTAL + expected &&
          run.counts.failed === expected,
        run === null
          ? 'the test run did not end'
          : wrong.length > 0 || others.length > 0
            ? [...wrong, ...others.map((t) => `${t.name}: ${t.status} ${JSON.stringify(t.errors)}`)].join('; ')
            : JSON.stringify(run.counts)
      );
      const unwritten = SUITE_FAILURES_CONSOLE.filter(
        (text) => !written.some((line) => line.includes(text))
      );
      check(
        'tests, dev server: the console of the page names the timer and the waiter that a test left behind',
        unwritten.length === 0,
        unwritten.length ? `not written: ${unwritten.join(', ')}` : SUITE_FAILURES_CONSOLE.join(', ')
      );
      checkFormPage('form, dev server', await formPage(url));
    });
    {
      const metadata = join(nm, '.vite/deps/_metadata.json');
      const optimized = existsSync(metadata) ? Object.keys(readJson(metadata).optimized ?? {}) : [];
      check(
        'tests: the dev server pre-bundled no module of the package that the tests import `hbs` from',
        optimized.length > 0 && !optimized.some((id) => id.startsWith('ember-cli-htmlbars')),
        `pre-bundled: ${optimized.join(', ') || 'nothing'}`
      );
    }
    // What the guide says is refused: `hbs` where the preset does not
    // compile it. tests/index.js loads every `*-test` file of its directory.
    for (const [name, file, source, message] of [
      [
        'refused: a build with a template tagged with `hbs` in a .gjs file fails, and names the file',
        'tests/guide-check-test.gjs',
        "import { hbs } from 'ember-cli-htmlbars';\n\nexport default hbs`<p>A template</p>`;\n",
        'where the preset does not compile a template tagged with `hbs`',
      ],
      [
        'refused: a build with a `${}` placeholder in a template tagged with `hbs` fails, and names the file',
        'tests/guide-check-test.js',
        "import { hbs } from 'ember-cli-htmlbars';\n\nconst name = 'Zoey';\nexport default hbs`<p>${name}</p>`;\n",
        'so it cannot hold a `${}` placeholder',
      ],
      [
        'refused: a build with the curly form `{{input …}}` in a template tagged with `hbs` fails, and names the file',
        'tests/guide-check-test.js',
        "import { hbs } from 'ember-cli-htmlbars';\n\nexport default hbs`{{input value=this.name}}`;\n",
        'the curly form of `<Input>`, which the gxt-native build does not have',
      ],
      [
        'refused: a build with the curly form `{{textarea …}}` in a `precompileTemplate()` call fails, and names the file',
        'tests/guide-check-test.js',
        "import { precompileTemplate } from '@ember/template-compilation';\n\nexport default precompileTemplate('<p>{{textarea value=this.text}}</p>');\n",
        'the curly form of `<Textarea>`, which the gxt-native build does not have',
      ],
      [
        'refused: a build with the curly form `{{#link-to …}}` in a `precompileTemplate()` call fails, and names the file',
        'tests/guide-check-test.js',
        "import { precompileTemplate } from '@ember/template-compilation';\n\nexport default precompileTemplate('{{#link-to route=\"about\"}}About{{/link-to}}');\n",
        'the curly form of `<LinkTo>`, which the gxt-native build does not have',
      ],
    ]) {
      writeFileSync(join(appDir, file), source);
      try {
        refusedTestBuild(name, `export { default } from './vite.config.mjs';\n`, message, `/${file}`);
      } finally {
        rmSync(join(appDir, file), { force: true });
      }
    }
  } finally {
    removeHbsPackage();
    restore();
  }
  starterAppAgain('tests');
}

// 5. An engine: the files of the guide's Engines section in the app, which
// is built and served by the guide's own commands for the app.
{
  const files = filesUnder(ENGINE).map((file) => {
    const path = join(appDir, file);
    return { file, path, original: existsSync(path) ? readFileSync(path) : null };
  });
  for (const { file, path } of files) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, readFileSync(join(ENGINE, file)));
  }
  log(
    `engine: ${files.map(({ file, original }) => `${file} (${original === null ? 'new' : 'replaced'})`).join(', ')}`
  );
  try {
    const r = spawnSync('npm', ['run', 'build'], { cwd: appDir, stdio: 'inherit', timeout: 300_000 });
    if (
      check(
        'engine: `npm run build` builds the app with the engine',
        !r.error && r.status === 0,
        `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
      )
    ) {
      await serve(
        'engine: npm run preview',
        guideBlock('preview', 'serve', APP_DIR).code,
        appDir,
        (url) => checkApp('engine, production build', url, { engine: true })
      );
    }
    await serve(
      'engine: npm run dev',
      guideBlock('dev', 'serve', APP_DIR).code,
      appDir,
      async (url) => {
        await checkApp('engine, dev server', url, {
          engine: true,
          scriptsFrom: fromDistDev,
          scriptOnce: {
            name: 'the `{{mount}}` keyword module is served once, from the package dist/dev',
            path: mountModule,
          },
        });
        await checkEdits('engine, dev server', url, appDir, ENGINE_EDITS, {
          ...STARTER_EDIT_OPTIONS,
          start: ENGINE_START,
        });
      }
    );
  } finally {
    // The app as the guide's commands made it, for the steps below.
    for (const { path, original } of files) {
      if (original === null) rmSync(path, { force: true });
      else writeFileSync(path, original);
    }
    rmSync(join(appDir, 'app/engines'), { recursive: true, force: true });
  }
  starterAppAgain('engine');
}

// 6. Type checking.
// `file(line,column): error TS…: message` lines of a tsc run, as `file:line`.
function diagnosticsOf(output) {
  return output
    .replace(ANSI, '')
    .split('\n')
    .map((line) => DIAGNOSTIC.exec(line))
    .filter(Boolean)
    .map(([, file, line, code, message]) => ({ at: `${file}:${line}`, code, message }));
}
// Runs a type-check command in an app that holds the TYPE_ERRORS files with
// one of `extensions`: it must fail, with a diagnostic on each line marked as
// an error and on no other.
function typeErrorsAreReported(name, dir, command, args, extensions, sources = TYPE_ERRORS) {
  const files = Object.entries(sources)
    .filter(([file]) => extensions.some((extension) => file.endsWith(extension)))
    .map(([file, source]) => {
      const path = join(dir, file);
      const original = existsSync(path) ? readFileSync(path, 'utf8') : null;
      return { file, path, original, content: (original ?? '') + source };
    });
  const expected = files
    .flatMap(({ file, content }) =>
      content
        .split('\n')
        .map((line, i) => (/(\/\/ error|\{\{! error \}\})$/.test(line) ? `${file}:${i + 1}` : null))
        .filter(Boolean)
    )
    .sort();
  for (const { path, content } of files) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  try {
    const r = spawnSync(command, args, { cwd: dir, encoding: 'utf8', timeout: 300_000 });
    const output = `${r.stdout}${r.stderr}`;
    const diagnostics = diagnosticsOf(output);
    const reported = [...new Set(diagnostics.map((d) => d.at))].sort();
    const ok = !r.error && r.status !== 0 && JSON.stringify(reported) === JSON.stringify(expected);
    check(
      name,
      ok,
      ok
        ? diagnostics.map((d) => `${d.at} ${d.code}`).join(', ')
        : `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}; expected ${expected.join(', ')}; got:\n${output.trim().slice(-6000)}`
    );
  } finally {
    for (const { path, original } of files) {
      if (original === null) rmSync(path, { force: true });
      else writeFileSync(path, original);
    }
  }
}
// MB of a directory, as `du` counts it.
function megabytes(dir) {
  const r = spawnSync('du', ['-sk', dir], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`du -sk ${dir} failed: ${r.stderr}`);
  return Number(r.stdout.split('\t')[0]) / 1024;
}
// The packages of a lockfile that are in node_modules (an optional package for
// another platform is in the lockfile only).
const installedCount = (packages) =>
  Object.keys(packages).filter((key) => key !== '' && existsSync(join(appDir, key))).length;
if (VITE === '7') {
  log("NOT RUN with --vite 7: the type-check commands of the guide (they are run on the starter's Vite 8)");
} else {
  const sizeBefore = megabytes(nm);
  const packagesBefore = installedCount(lock);
  if (runBlock('typecheck', APP_DIR)) {
    const lockAfter = readJson(join(appDir, 'package-lock.json')).packages;
    const versions = TYPECHECK_PACKAGES.map(
      (name) => `${name}@${lockAfter[`node_modules/${name}`]?.version}`
    );
    const manifest = readJson(join(appDir, 'package.json'));
    check(
      'type check: the guide installs the type-check packages as devDependencies of the app',
      TYPECHECK_PACKAGES.every(
        (name) => name in manifest.devDependencies && lockAfter[`node_modules/${name}`]
      ),
      `${versions.join(', ')}; ${installedCount(lockAfter) - packagesBefore} more packages (${packagesBefore} before), ` +
        `${(megabytes(nm) - sizeBefore).toFixed(0)} MB more in node_modules (${sizeBefore.toFixed(0)} MB before)`
    );
    // Not the guide: the compiler without Glint sees the .ts files (and the
    // Vite config), not the .gts files.
    {
      const r = spawnSync(join(nm, '.bin/tsc'), ['--noEmit'], {
        cwd: appDir,
        encoding: 'utf8',
        timeout: 300_000,
      });
      check(
        'type check: `tsc --noEmit` (no Glint: the .ts files and the Vite config) passes',
        r.status === 0,
        `exit ${r.status ?? r.signal}${r.status === 0 ? '' : `:\n${`${r.stdout}${r.stderr}`.trim().slice(-6000)}`}`
      );
    }
    typeErrorsAreReported(
      'type check: `npm run typecheck` reports each deliberate type error of a .ts file, of a .gts template and of the Vite config, and nothing else',
      appDir,
      'npm',
      ['run', 'typecheck'],
      ['.ts', '.gts', '.mjs']
    );
    typeErrorsAreReported(
      'type check: `tsc --noEmit` reports each deliberate type error of the .ts file and of the Vite config',
      appDir,
      join(nm, '.bin/tsc'),
      ['--noEmit'],
      ['.ts', '.mjs']
    );
    // Not the guide: Ember apps skip the check of declaration files
    // (`skipLibCheck`, from @ember/app-tsconfig). With that check on, the
    // declaration files of the package have no error; those of other packages
    // do (they need type packages the app does not install).
    {
      const r = spawnSync(join(nm, '.bin/tsc'), ['--noEmit', '--skipLibCheck', 'false'], {
        cwd: appDir,
        encoding: 'utf8',
        timeout: 300_000,
      });
      const output = `${r.stdout}${r.stderr}`;
      const diagnostics = diagnosticsOf(output);
      const own = diagnostics.filter((d) => d.at.startsWith('node_modules/ember-source/'));
      const perPackage = new Map();
      for (const { at } of diagnostics) {
        const name = /^node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(at)?.[1] ?? at;
        perPackage.set(name, (perPackage.get(name) ?? 0) + 1);
      }
      check(
        'type check: with `skipLibCheck` off, the declaration files of the package have no error',
        !r.error && own.length === 0 && (r.status === 0 || diagnostics.length > 0),
        own.length > 0
          ? own.map((d) => `${d.at} ${d.code} ${d.message}`).join('\n')
          : diagnostics.length > 0
            ? `${diagnostics.length} errors, in declaration files of ${[...perPackage].map(([name, count]) => `${name} (${count})`).join(', ')}`
            : `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}: ${output.trim().slice(-2000)}`
      );
    }
    // Not the guide: with the type-check packages installed (`typescript` is
    // an optional peer of @lifeart/gxt), the app builds and its tests pass as
    // before.
    {
      const r = spawnSync('bash', ['-euo', 'pipefail', '-c', 'npm run build && npm test'], {
        cwd: appDir,
        stdio: 'inherit',
        timeout: 600_000,
      });
      check(
        'type check: with the type-check packages installed, `npm run build` and `npm test` still pass',
        !r.error && r.status === 0,
        `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
      );
    }
    // Not the guide's commands: the type check with the other TypeScript
    // versions the guide names, and then the app on the guide's own again.
    {
      const typescriptOf = () => readJson(join(nm, 'typescript/package.json')).version;
      const install = (spec) =>
        spawnSync('npm', ['install', '--save-dev', `typescript@${spec}`], {
          cwd: appDir,
          encoding: 'utf8',
          timeout: 300_000,
        });
      const ofGuide = /\btypescript@(\S+)/.exec(guideBlock('typecheck', 'run', APP_DIR).code)[1];
      for (const version of TYPESCRIPT_ALSO) {
        const i = install(version);
        const t =
          i.status === 0
            ? spawnSync('npm', ['run', 'typecheck'], { cwd: appDir, encoding: 'utf8', timeout: 300_000 })
            : i;
        if (
          check(
            `type check: \`npm run typecheck\` passes with TypeScript ${version}`,
            i.status === 0 && t.status === 0 && typescriptOf() === version,
            t.status === 0
              ? `typescript@${typescriptOf()}`
              : `exit ${t.status ?? t.signal}:\n${`${t.stdout}${t.stderr}`.trim().slice(-3000)}`
          )
        ) {
          typeErrorsAreReported(
            `type check: with TypeScript ${version}, \`npm run typecheck\` reports each deliberate type error of a .ts file, of a .gts template and of the Vite config, and nothing else`,
            appDir,
            'npm',
            ['run', 'typecheck'],
            ['.ts', '.gts', '.mjs']
          );
        }
      }
      const back = install(ofGuide);
      if (
        !check(
          `type check: the app is on the TypeScript of the guide again (typescript@${ofGuide})`,
          back.status === 0 && !TYPESCRIPT_ALSO.includes(typescriptOf()),
          back.status === 0 ? `typescript@${typescriptOf()}` : `${back.stdout}${back.stderr}`.trim().slice(-1000)
        )
      ) {
        finish();
      }
    }
  }
}

// A build of the app with a changed copy of its Vite config must fail, and
// say each of `messages`.
function refusedBuild(name, configSource, ...messages) {
  refusedBuildOf([], name, configSource, messages);
}
// The same for a development build, which has the test page.
function refusedTestBuild(name, configSource, ...messages) {
  refusedBuildOf(['--mode', 'development'], name, configSource, messages);
}
function refusedBuildOf(args, name, configSource, messages) {
  const config = join(appDir, 'vite.guide-check.config.mjs');
  const outDir = join(appDir, 'dist-guide-check');
  writeFileSync(config, configSource);
  try {
    const r = spawnSync(
      join(nm, '.bin/vite'),
      ['build', ...args, '--config', config, '--outDir', outDir],
      { cwd: appDir, encoding: 'utf8', timeout: 120_000 }
    );
    const out = `${r.stdout}${r.stderr}`.replace(ANSI, '');
    const line = out.split('\n').find((l) => l.includes(`[${installed.name}@`)) ?? out.trim();
    check(
      name,
      r.status !== 0 && messages.every((message) => out.includes(message)),
      `exit ${r.status ?? r.signal}: ${line.trim().slice(0, 400)}`
    );
  } finally {
    rmSync(config, { force: true });
    rmSync(outDir, { recursive: true, force: true });
  }
}

// 7. What the guide says is refused.
{
  const requireFromApp = createRequire(join(appDir, 'package.json'));
  let message = null;
  try {
    // As ember-cli and @embroider/compat load an addon: its `main` file.
    requireFromApp(join(nm, 'ember-source', installed.main));
  } catch (error) {
    message = error.message;
  }
  check(
    'refused: loading the package as an ember-cli addon throws',
    message !== null && message.includes('ember-cli and @embroider/compat builds'),
    String(message).slice(0, 160)
  );

  refusedBuild(
    "refused: a build that also has @embroider/vite's plugins fails",
    `import base from './vite.config.mjs';\n` +
      `// The name of @embroider/vite's resolver() plugin.\n` +
      `export default { ...base, plugins: [...base.plugins, { name: 'embroider-resolver' }] };\n`,
    "remove @embroider/vite's ember() / templateTag() / hbs() / resolver()"
  );
  refusedBuild(
    'refused: `@ember/-internals/glimmer` imported by the app (only @ember/test-helpers gets a module for it)',
    `import base from './vite.config.mjs';\n` +
      `const imports = {\n` +
      `  name: 'guide-check-import',\n` +
      `  enforce: 'pre',\n` +
      `  transform(code, id) {\n` +
      `    if (id.endsWith('/app/main.js')) return \`import '@ember/-internals/glimmer';\\n\${code}\`;\n` +
      `  },\n` +
      `};\n` +
      `export default { ...base, plugins: [...base.plugins, imports] };\n`,
    '`@ember/-internals/glimmer` is not shipped'
  );
  if (VITE === '7') {
    // Vite 8 has no such build: its esbuild minifier does not depend on the
    // `esbuild` option.
    refusedBuild(
      "refused: on Vite 7, a production build whose `build.minify` is 'esbuild' fails (esbuild is off: Vite would not minify)",
      `import base from './vite.config.mjs';\n` +
        `export default { ...base, build: { minify: 'esbuild' } };\n`,
      'this production build would not be minified'
    );
  }
  {
    const template = join(appDir, 'app/templates/guide-check.hbs');
    writeFileSync(template, '<p>A template</p>\n');
    try {
      refusedBuild(
        'refused: a build of an app that has a `.hbs` template file fails, and names the file',
        `export { default } from './vite.config.mjs';\n`,
        '`.hbs` template file(s), which this package does not build',
        'app/templates/guide-check.hbs'
      );
    } finally {
      rmSync(template, { force: true });
    }
  }
  {
    // A v1 addon: an ember-cli addon whose package says nothing of a v2
    // format and has no `exports`.
    const addon = join(nm, 'guide-check-v1-addon');
    mkdirSync(addon);
    writeFileSync(
      join(addon, 'package.json'),
      JSON.stringify({
        name: 'guide-check-v1-addon',
        version: '1.0.0',
        keywords: ['ember-addon'],
        main: 'index.js',
        'ember-addon': {},
      })
    );
    writeFileSync(join(addon, 'index.js'), `'use strict';\nmodule.exports = { name: 'guide-check-v1-addon' };\n`);
    try {
      refusedBuild(
        'refused: an import of a v1 addon by a file of the app fails the build, and names the addon and the file',
        `import base from './vite.config.mjs';\n` +
          `const imports = {\n` +
          `  name: 'guide-check-import',\n` +
          `  enforce: 'pre',\n` +
          `  transform(code, id) {\n` +
          `    if (id.endsWith('/app/main.js')) return \`import 'guide-check-v1-addon';\\n\${code}\`;\n` +
          `  },\n` +
          `};\n` +
          `export default { ...base, plugins: [...base.plugins, imports] };\n`,
        '`guide-check-v1-addon` is a v1 addon',
        '/app/main.js imports `guide-check-v1-addon`'
      );
    } finally {
      rmSync(addon, { recursive: true, force: true });
    }
  }
}

// Not the guide: a class field of a .ts file is a field in a build, as it is
// on the dev server, whatever tsconfig.json says of class fields. The bundler
// of Vite 8 compiles a module of a .ts file as TypeScript, by that
// tsconfig.json, unless it is told that the module is JavaScript: Babel has
// compiled it by then.
{
  const service = join(appDir, 'app/services/guide-check.ts');
  const tsconfigPath = join(appDir, 'tsconfig.json');
  const tsconfig = readFileSync(tsconfigPath, 'utf8');
  const outDir = join(appDir, 'dist-guide-check');
  // In the build through the `modules` of app/app.js (./services/*).
  writeFileSync(
    service,
    `import Service from '@ember/service';\n\nexport default class GuideCheckService extends Service {\n  label: string = 'a field of guide-check';\n}\n`
  );
  const withoutDefine = JSON.parse(tsconfig);
  withoutDefine.compilerOptions.useDefineForClassFields = false;
  writeFileSync(tsconfigPath, JSON.stringify(withoutDefine, null, 2) + '\n');
  try {
    const r = spawnSync(join(nm, '.bin/vite'), ['build', '--minify', 'false', '--outDir', outDir], {
      cwd: appDir,
      encoding: 'utf8',
      timeout: 120_000,
    });
    const code =
      r.status === 0
        ? readdirSync(join(outDir, 'assets'))
            .filter((file) => file.endsWith('.js'))
            .map((file) => readFileSync(join(outDir, 'assets', file), 'utf8'))
            .join('\n')
        : '';
    // `label = '…'` in the class body, not `this.label = '…'` in a constructor.
    const field = /(this\.)?label\s*=\s*["']a field of guide-check["']/.exec(code);
    check(
      'build: a class field of a .ts file is a field in the bundle, also with `useDefineForClassFields: false` in tsconfig.json',
      r.status === 0 && field !== null && field[1] === undefined,
      r.status === 0
        ? (field?.[0] ?? 'the field is not in the bundle')
        : `exit ${r.status ?? r.signal}: ${`${r.stdout}${r.stderr}`.trim().slice(-600)}`
    );
  } finally {
    rmSync(service, { force: true });
    writeFileSync(tsconfigPath, tsconfig);
    rmSync(outDir, { recursive: true, force: true });
  }
}

// Not the guide's commands: what it says of `build.target`. Vite 8 lowers
// the bundle to the target: a build for ES2020 parses as ES2020, which the
// default build (in dist/, the starter app as it is) does not, and the page
// works. Vite 7 lowers nothing while esbuild is off: the preset fails a
// build for a target below the syntax of the package, and one for a list of
// browsers. A build for `esnext` works on both.
{
  const config = join(appDir, 'vite.guide-check.config.mjs');
  const outDir = join(appDir, 'dist-guide-check');
  const configFor = (target) =>
    `import base from './vite.config.mjs';\n` +
    `export default { ...base, build: { ...base.build, target: ${JSON.stringify(target)} } };\n`;
  // The parser of the checkout's ESLint, which parses for an edition of
  // the language: what a later edition added is a syntax error.
  const espree = createRequire(createRequire(join(ROOT, 'package.json')).resolve('eslint'))('espree');
  const syntaxError = (code, ecmaVersion) => {
    try {
      espree.parse(code, { ecmaVersion, sourceType: 'module' });
      return null;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return error.message;
    }
  };
  const bundlesIn = (dir) =>
    existsSync(join(dir, 'assets'))
      ? readdirSync(join(dir, 'assets'))
          .filter((file) => file.endsWith('.js'))
          .map((file) => readFileSync(join(dir, 'assets', file), 'utf8'))
      : [];
  for (const [target, edition] of VITE === '8' ? [['es2020', 2020], ['esnext', null]] : [['esnext', null]]) {
    writeFileSync(config, configFor(target));
    try {
      const r = spawnSync(join(nm, '.bin/vite'), ['build', '--config', config, '--outDir', outDir], {
        cwd: appDir,
        encoding: 'utf8',
        timeout: 120_000,
      });
      const bundles = r.status === 0 ? bundlesIn(outDir) : [];
      const errors = edition === null ? [] : bundles.map((code) => syntaxError(code, edition)).filter(Boolean);
      const asItIs =
        edition === null ? [] : bundlesIn(join(appDir, 'dist')).map((code) => syntaxError(code, edition));
      if (
        check(
          edition === null
            ? `build.target: a build for \`${target}\` succeeds (Vite ${VITE})`
            : `build.target: a build for \`${target}\` is lowered to it: its bundle parses as ES${edition}, and the bundle of the default build does not (Vite ${VITE})`,
          r.status === 0 &&
            bundles.length > 0 &&
            errors.length === 0 &&
            (edition === null || (asItIs.length > 0 && asItIs.every((error) => error !== null))),
          r.status === 0
            ? edition === null
              ? `${bundles.length} bundle(s)`
              : `as ES${edition}: ${errors.join('; ') || 'parses'}; the default build: ${asItIs.join('; ') || 'no bundle in dist/'}`
            : `exit ${r.status ?? r.signal}: ${`${r.stdout}${r.stderr}`.trim().slice(-600)}`
        )
      ) {
        await serve(
          `build.target ${target}: vite preview of the build`,
          'node_modules/.bin/vite preview --outDir dist-guide-check',
          appDir,
          (url) => checkApp(`build.target ${target}, production build`, url)
        );
      }
    } finally {
      rmSync(config, { force: true });
      rmSync(outDir, { recursive: true, force: true });
    }
  }
  if (VITE === '7') {
    // Vite 8 has no such build: Rolldown lowers the bundle.
    for (const target of ['es2020', ['chrome87', 'safari14']]) {
      refusedBuild(
        `refused: on Vite 7, a build whose \`build.target\` is ${JSON.stringify(target)} fails (esbuild is off: nothing would lower the bundle)`,
        configFor(target),
        `\`build.target\` is ${JSON.stringify(target)}, and on Vite 7 nothing lowers the bundle to it`
      );
    }
  }
}

// 8. Addons: the addons of the guide's Addons section, installed by its
// commands, and the files of that section in the app.

// Puts the files under `from` into the app in `dir`, at their paths, and
// returns the function that puts the app back as it was.
function overlay(from, dir) {
  const files = filesUnder(from).map((file) => {
    const path = join(dir, file);
    return { file, path, original: existsSync(path) ? readFileSync(path) : null };
  });
  for (const { file, path } of files) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, readFileSync(join(from, file)));
  }
  log(
    `${relative(HERE, from)}: ${files.map(({ file, original }) => `${file} (${original === null ? 'new' : 'replaced'})`).join(', ')}`
  );
  return () => {
    for (const { path, original } of files) {
      if (original === null) rmSync(path, { force: true });
      else writeFileSync(path, original);
    }
  };
}
// Every package under a node_modules directory, nested ones and those of
// pnpm's store included, as `{ dir, manifest }`. A linked directory is not
// followed: its target is in the store, which is walked itself.
function packagesUnder(modules, acc = []) {
  if (!existsSync(modules)) return acc;
  for (const entry of readdirSync(modules)) {
    const full = join(modules, entry);
    if (!lstatSync(full).isDirectory()) continue;
    if (entry === '.pnpm') {
      for (const stored of readdirSync(full)) packagesUnder(join(full, stored, 'node_modules'), acc);
    } else if (entry.startsWith('@')) {
      for (const scoped of readdirSync(full)) packageAt(join(full, scoped), acc);
    } else if (!entry.startsWith('.')) {
      packageAt(full, acc);
    }
  }
  return acc;
}
function packageAt(dir, acc) {
  if (!lstatSync(dir).isDirectory()) return;
  const manifest = join(dir, 'package.json');
  if (existsSync(manifest)) acc.push({ dir, manifest: readJson(manifest) });
  packagesUnder(join(dir, 'node_modules'), acc);
}
// The files a build with source maps was made from, by their real paths.
function sourcesOf(outDir) {
  const assets = join(outDir, 'assets');
  return readdirSync(assets)
    .filter((file) => file.endsWith('.js.map'))
    .flatMap((file) => readJson(join(assets, file)).sources.map((source) => resolve(assets, source)))
    .map((file) => (existsSync(file) ? realpathSync(file) : file));
}
// What the preset's `emberAddons()` returns for the app in `dir` must be the
// v2 addons that are installed there (this package, a v2 addon by its
// manifest, is not one of them), `expected` among them: by default the ones
// of the first command of the Addons section.
function emberAddonsAreTheInstalledOnes(
  name,
  dir,
  expected = [...ADDON_PACKAGES, ...TRANSITIVE_ADDON_PACKAGES]
) {
  const r = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      "import { emberAddons } from 'ember-source/vite'; console.log(JSON.stringify(emberAddons()));",
    ],
    { cwd: dir, encoding: 'utf8', timeout: 60_000 }
  );
  if (r.status !== 0) {
    check(name, false, `exit ${r.status ?? r.signal}: ${r.stderr.trim().slice(-1000)}`);
    return [];
  }
  const listed = JSON.parse(r.stdout);
  const installedAddons = [
    ...new Set(
      packagesUnder(join(dir, 'node_modules'))
        .filter(
          ({ manifest }) =>
            manifest['ember-addon']?.version === 2 && manifest.name !== installed.name
        )
        .map(({ manifest }) => manifest.name)
    ),
  ].sort();
  check(
    name,
    JSON.stringify(listed) === JSON.stringify(installedAddons) &&
      expected.every((addon) => listed.includes(addon)),
    JSON.stringify(listed) === JSON.stringify(installedAddons)
      ? listed.join(', ')
      : `emberAddons(): ${listed.join(', ')}; installed: ${installedAddons.join(', ')}`
  );
  return listed;
}
// Not the guide: the fixture addon and the files of MACROS, in an app that
// has the addons of the Addons section.

// Packs the fixture addon as a published addon is packed, with the inner
// addon in its node_modules (its bundled dependency), and returns the
// tarball, which an app installs.
function packFixtureAddon() {
  const dir = mkdtempSync(join(tmpdir(), 'gxt-native-guide-'));
  const source = join(dir, 'package');
  mkdirSync(source);
  cpSync(join(FIXTURE_ADDON, 'package.json'), join(source, 'package.json'));
  cpSync(join(FIXTURE_ADDON, 'addon'), join(source, 'addon'), { recursive: true });
  cpSync(join(FIXTURE_ADDON, 'inner'), join(source, 'node_modules', FIXTURE_INNER_ADDON_NAME), {
    recursive: true,
  });
  const r = spawnSync('npm', ['pack', source, '--pack-destination', dir], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 120_000,
  });
  if (r.status !== 0) throw new Error(`npm pack ${FIXTURE_ADDON} failed: ${r.stderr}`);
  const tarball = readdirSync(dir).find((file) => file.endsWith('.tgz'));
  if (!tarball) throw new Error(`npm pack ${FIXTURE_ADDON} wrote no tarball`);
  return join(dir, tarball);
}
// The inner addon of the fixture addon that the app in `dir` has installed:
// its directory, which is inside the fixture addon's.
function innerFixtureAddon(dir) {
  return join(realpathSync(join(dir, 'node_modules', FIXTURE_ADDON_NAME)), 'node_modules', FIXTURE_INNER_ADDON_NAME);
}
// The Vite config of the starter app with a configuration in the options of
// `buildMacros()`.
function viteConfigWithMacrosConfig(dir) {
  const config = readFileSync(join(dir, 'vite.config.mjs'), 'utf8');
  const withConfig = config.replace(
    'buildMacros().babelMacros',
    `buildMacros(${JSON.stringify(MACROS_CONFIG)}).babelMacros`
  );
  if (withConfig === config) throw new Error('the Vite config does not call buildMacros()');
  return withConfig;
}
// What the component of MACROS reports in an app whose Vite config has
// MACROS_CONFIG. The ranges are the ones the fixture addon asks
// `dependencySatisfies('ember-source', …)` for; the answers are those of the
// `semver` that the app's @embroider/macros depends on, for the version of
// this package, with prereleases included, as the macro matches a range.
function expectedMacrosReport(dir) {
  const requireFromApp = createRequire(join(dir, 'package.json'));
  const semver = createRequire(requireFromApp.resolve('@embroider/macros/babel'))('semver');
  const ranges = [
    ...readFileSync(join(FIXTURE_ADDON, 'addon/index.js'), 'utf8').matchAll(
      /^ {2}'([^']+)': dependencySatisfies\('ember-source', '\1'\),$/gm
    ),
  ].map(([, range]) => range);
  const emberSource = Object.fromEntries(
    ranges.map((range) => [
      range,
      semver.satisfies(installed.version, range, { includePrerelease: true }),
    ])
  );
  const answers = Object.values(emberSource);
  if (ranges.length < 8 || !answers.includes(true) || !answers.includes(false)) {
    throw new Error(
      `the ranges of the fixture addon do not tell versions apart: ${JSON.stringify(emberSource)}`
    );
  }
  return {
    own: MACROS_CONFIG.setOwnConfig,
    qunit: MACROS_CONFIG.setConfig['ember-qunit'],
    unset: null,
    addon: MACROS_CONFIG.setConfig[FIXTURE_ADDON_NAME],
    emberSource,
    branch: 'ember 4 or newer',
    appEmberSource: true,
    unlisted: false,
    peer: [true, false],
    attempt: 'done on attempt 2',
  };
}
// The page of that app: what its component reports once the addon's retry
// has ended (null when it renders no report), the page's errors and, with
// `testPage`, the position of the container that the tests render into, as
// the style sheets of the test page set it.
async function macrosPage(url, { testPage = false } = {}) {
  const browser = await launch();
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(String(e.message).split('\n')[0]));
    await page.goto(url, { waitUntil: 'load' });
    let report = null;
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      try {
        const text = await page.evaluate(
          () => document.querySelector('[data-test-macros]')?.textContent ?? null
        );
        report = text === null ? null : JSON.parse(text);
        if (report !== null && report.attempt !== 'pending') break;
      } catch (error) {
        // The dev server reloads the page when it has pre-bundled a
        // dependency it met.
        if (!/Execution context was destroyed|navigat/.test(error.message)) throw error;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    let container = null;
    if (testPage) {
      await page.goto(new URL('tests/index.html', url).href, { waitUntil: 'load' });
      try {
        await page.waitForFunction(() => window.testRun, null, { timeout: 60_000 });
        container = await page.evaluate(
          () => getComputedStyle(document.getElementById('ember-testing-container')).position
        );
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
      }
    }
    return { report, container, errors };
  } finally {
    await browser.close();
  }
}
// The checks of that page. `label` names the app and the build.
function checkMacrosPage(label, dir, { report, errors }) {
  const expected = expectedMacrosReport(dir);
  const same = (...keys) =>
    report !== null && keys.every((key) => JSON.stringify(report[key]) === JSON.stringify(expected[key]));
  const shown = (...keys) =>
    report === null
      ? `no report; page errors: ${errors.join(' | ') || 'none'}`
      : JSON.stringify(Object.fromEntries(keys.map((key) => [key, report[key]])));
  check(
    `${label}: \`getOwnConfig()\` and \`getConfig()\` answer with the configuration of \`buildMacros()\`, in a file of the app and in an addon`,
    same('own', 'qunit', 'unset', 'addon'),
    shown('own', 'qunit', 'unset', 'addon')
  );
  check(
    `${label}: \`dependencySatisfies('ember-source', …)\` answers for the version of this package (${installed.version}), in an addon that has \`ember-source\` as a peer and in a file of the app, and false in an addon that does not list \`ember-source\``,
    same('emberSource', 'branch', 'appEmberSource', 'unlisted'),
    shown('emberSource', 'branch', 'appEmberSource', 'unlisted')
  );
  check(
    `${label}: the addon loads ${COMMONJS_PEER.name}, its CommonJS peer, which no file of the app imports`,
    same('peer') && errors.length === 0,
    `${shown('peer')}${errors.length ? `; page errors: ${errors.join(' | ')}` : ''}`
  );
  check(
    `${label}: the addon inside the fixture addon runs, and ${NESTED_COMMONJS.via}, the ES module package it imports, loads its CommonJS dependency ${NESTED_COMMONJS.name}`,
    same('attempt') && errors.length === 0,
    `${shown('attempt')}${errors.length ? `; page errors: ${errors.join(' | ')}` : ''}`
  );
}
// The dependencies that the dev server of the app in `dir` pre-bundled.
function prebundled(dir) {
  const metadata = join(dir, 'node_modules/.vite/deps/_metadata.json');
  return existsSync(metadata) ? Object.keys(readJson(metadata).optimized ?? {}) : [];
}
function checkCommonJsIsPrebundled(label, dir) {
  const optimized = prebundled(dir);
  const peer = `${FIXTURE_ADDON_NAME} > ${COMMONJS_PEER.name}`;
  const entry = `${FIXTURE_ADDON_NAME} > ${FIXTURE_INNER_ADDON_NAME} > ${NESTED_COMMONJS.via} > ${NESTED_COMMONJS.name}`;
  check(
    `${label}: the dev server pre-bundled the peer as \`${peer}\` and ${NESTED_COMMONJS.name} as \`${entry}\` (the packages from the app to it), and not ${NESTED_COMMONJS.via}, whose modules it serves`,
    optimized.includes(peer) &&
      optimized.includes(entry) &&
      !optimized.some((id) => id.endsWith(NESTED_COMMONJS.via)),
    `pre-bundled: ${optimized.join(', ') || 'nothing'}`
  );
}
// More addons: the routes of MORE_ADDON_USES in a browser.

// Runs the steps of one use in `page` and returns what failed, or null. A
// step is `[kind, …]`:
//   text, selector, expected      the element's text becomes `expected`
//   match, selector, pattern      … matches the regular expression
//   count, selector, n            `n` elements match the selector
//   eval, expression, expected    the expression's value becomes `expected`
//   path, pathname                the page's path becomes `pathname`
//   still, selector, text, ms     after `ms`, the element's text is `text`
//   frozen, selector, ms          the element's text is the same after `ms`
//   click / fill / focus / press / reload / goto: what a visitor does.
// What is waited for has five seconds. Text is compared with its white space
// collapsed (a formatted number holds a no-break space).
async function addonUseSteps(page, base, steps) {
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const poll = async (read, accept) => {
    const deadline = Date.now() + 5000;
    for (;;) {
      let last;
      try {
        last = await read();
      } catch (error) {
        // The page is on its way to another document (a reload, a sign-out).
        if (!/Execution context was destroyed|navigat/.test(error.message)) throw error;
        last = undefined;
      }
      if (accept(last)) return { ok: true };
      if (Date.now() > deadline) return { ok: false, last };
      await sleep(50);
    }
  };
  const textOf = (selector) =>
    page.evaluate(
      (s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null,
      selector
    );
  // How long each step took, for the report of a step that failed: some
  // steps must fit into a time that the page sets (a second click while a
  // task runs).
  const took = [];
  for (const [index, step] of steps.entries()) {
    const [kind, a, b, c] = step;
    const begun = Date.now();
    let failure = null;
    try {
      if (kind === 'text') {
        const { ok, last } = await poll(() => textOf(a), (text) => text === b);
        if (!ok) failure = `the text is ${JSON.stringify(last)}`;
      } else if (kind === 'match') {
        const { ok, last } = await poll(
          () => textOf(a),
          (text) => typeof text === 'string' && new RegExp(b).test(text)
        );
        if (!ok) failure = `the text is ${JSON.stringify(last)}`;
      } else if (kind === 'count') {
        const { ok, last } = await poll(
          () => page.evaluate((s) => document.querySelectorAll(s).length, a),
          (count) => count === b
        );
        if (!ok) failure = `${last} elements`;
      } else if (kind === 'eval') {
        const { ok, last } = await poll(
          () => page.evaluate(a),
          (value) => JSON.stringify(value) === JSON.stringify(b)
        );
        if (!ok) failure = `the value is ${JSON.stringify(last)}`;
      } else if (kind === 'path') {
        const { ok, last } = await poll(
          () => page.evaluate(() => location.pathname),
          (path) => path === a
        );
        if (!ok) failure = `the path is ${last}`;
      } else if (kind === 'still') {
        await sleep(c);
        const text = await textOf(a);
        if (text !== b) failure = `the text is ${JSON.stringify(text)} after ${c} ms`;
      } else if (kind === 'frozen') {
        const before = await textOf(a);
        await sleep(b);
        const after = await textOf(a);
        if (before !== after) failure = `the text went from ${before} to ${after} in ${b} ms`;
      } else if (kind === 'click') {
        await page.click(a, { timeout: 5000 });
      } else if (kind === 'fill') {
        await page.fill(a, b, { timeout: 5000 });
      } else if (kind === 'focus') {
        await page.focus(a, { timeout: 5000 });
      } else if (kind === 'press') {
        await page.keyboard.press(a);
      } else if (kind === 'reload') {
        await page.reload({ waitUntil: 'load' });
      } else if (kind === 'goto') {
        await page.goto(new URL(a, base).href, { waitUntil: 'load' });
      } else {
        throw new Error(`unknown step ${kind}`);
      }
    } catch (error) {
      if (error.name !== 'TimeoutError') throw error;
      failure = 'the element is not in the page';
    }
    took.push(Date.now() - begun);
    if (failure !== null) {
      return `step ${index + 1} of ${steps.length}, ${JSON.stringify(step)}: ${failure}; the steps took ${took.join(', ')} ms`;
    }
  }
  return null;
}

// One check for each use: the app at `url` shows the use's route, every step
// holds, and the page has no error. The uses share a browser context, so the
// browser loads a module of the app once; a use that keeps something in the
// browser's storage (`storage`: a session) gets a context of its own.
async function checkAddonUses(label, url, uses) {
  const browser = await launch();
  try {
    const shared = await browser.newContext();
    for (const { addon, path, what, steps, storage = false } of uses) {
      const context = storage ? await browser.newContext() : shared;
      const errors = [];
      const page = await context.newPage();
      try {
        page.on('pageerror', (e) => errors.push(String(e.message).split('\n')[0]));
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text().split('\n')[0].slice(0, 300));
        });
        await page.goto(new URL(path, url).href, { waitUntil: 'load' });
        const failure = await addonUseSteps(page, url, steps);
        check(
          `${label}: ${addon}: ${what}`,
          failure === null && errors.length === 0,
          `${failure ?? `${steps.length} steps at ${path}`}${errors.length ? `; page errors: ${errors.slice(0, 4).join(' | ')}` : ''}`
        );
      } finally {
        await page.close();
        if (storage) await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}
{
  // What the guide says about npm and the peer range of an addon: without
  // the `overrides` entry its first command writes, npm does not install it.
  const block = guideBlock('addons', 'run', APP_DIR);
  const spec = new RegExp(` (${PEER_RANGE_ADDON}@\\S+)`).exec(block.code)?.[1];
  if (!spec) throw new Error(`the guide's addons block does not install ${PEER_RANGE_ADDON}`);
  const peerRange = spawnSync('npm', ['install', '--dry-run', '--no-audit', '--no-fund', spec], {
    cwd: appDir,
    encoding: 'utf8',
    timeout: 300_000,
  });
  const output = `${peerRange.stdout}${peerRange.stderr}`;
  check(
    `addons: without the \`overrides\` entry of the guide, npm refuses ${spec} for its \`ember-source\` peer range`,
    peerRange.status !== 0 && output.includes('ERESOLVE') && /peer ember-source@/.test(output),
    `exit ${peerRange.status ?? peerRange.signal}: ${
      output
        .split('\n')
        .filter((l) => /ERESOLVE|peer ember-source@/.test(l))
        .map((l) => l.trim())
        .join(' | ') || output.trim().slice(-600)
    }`
  );
}
if (runBlock('addons', APP_DIR)) {
  const lockAfter = readJson(join(appDir, 'package-lock.json')).packages;
  log(
    `addons: ${[...ADDON_PACKAGES, ...TRANSITIVE_ADDON_PACKAGES, '@embroider/macros', '@glimmer/component']
      .map((name) => `${name}@${lockAfter[`node_modules/${name}`]?.version}`)
      .join(', ')}`
  );
  const addonNames = emberAddonsAreTheInstalledOnes(
    'addons: `emberAddons()` of the preset names every v2 addon npm installed',
    appDir
  );
  const restore = overlay(ADDONS, appDir);
  try {
    const r = spawnSync('npm', ['run', 'build'], { cwd: appDir, stdio: 'inherit', timeout: 300_000 });
    if (
      check(
        'addons: `npm run build` builds the app with the addons',
        !r.error && r.status === 0,
        `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
      )
    ) {
      await serve(
        'addons: npm run preview',
        guideBlock('preview', 'serve', APP_DIR).code,
        appDir,
        (url) => checkApp('addons, production build', url, { addons: true })
      );
    }
    // The same build with source maps, for the files that are in it: the
    // addons, Ember from the package's dist/prod only, and the one
    // @glimmer/component of the package, although npm installed another one
    // for the addons that have it as a peer. (A module that the minifier
    // inlined whole, as a one-line helper, is not in the source map.)
    {
      const outDir = join(appDir, 'dist-guide-check');
      const b = spawnSync(join(nm, '.bin/vite'), ['build', '--sourcemap', '--outDir', outDir], {
        cwd: appDir,
        encoding: 'utf8',
        timeout: 300_000,
      });
      try {
        const sources = b.status === 0 ? sourcesOf(outDir) : [];
        const modules = realpathSync(nm);
        const inPackage = (sub) =>
          sources.filter((file) => file.startsWith(join(modules, 'ember-source', sub) + '/'));
        const present = [...ADDON_PACKAGES, ...TRANSITIVE_ADDON_PACKAGES].filter((name) =>
          sources.some((file) => file.startsWith(join(modules, name) + '/'))
        );
        const otherGlimmerComponent = sources.filter((file) =>
          file.startsWith(join(modules, '@glimmer/component') + '/')
        );
        check(
          'addons, production build: the bundle holds the addons, Ember from dist/prod only, and one @glimmer/component, the one of the package',
          b.status === 0 &&
            present.includes('ember-basic-dropdown') &&
            inPackage('dist/prod').length > 0 &&
            inPackage('dist/dev').length === 0 &&
            inPackage('dist/glimmer-component').length === 1 &&
            otherGlimmerComponent.length === 0 &&
            existsSync(join(nm, '@glimmer/component/package.json')),
          b.status === 0
            ? `${sources.length} files; addons: ${present.join(', ')}; dist/prod ${inPackage('dist/prod').length}, dist/dev ${inPackage('dist/dev').length}, the package's @glimmer/component ${inPackage('dist/glimmer-component').length}, the installed one ${otherGlimmerComponent.length}`
            : `exit ${b.status ?? b.signal}: ${`${b.stdout}${b.stderr}`.trim().slice(-600)}`
        );
      } finally {
        rmSync(outDir, { recursive: true, force: true });
      }
    }
    await serve('addons: npm run dev', guideBlock('dev', 'serve', APP_DIR).code, appDir, (url) =>
      checkApp('addons, dev server', url, {
        addons: true,
        scriptsFrom: fromDistDev,
        addonScripts: {
          addons: addonNames,
          served: [...ADDON_PACKAGES, ...TRANSITIVE_ADDON_PACKAGES],
        },
        testPage: 'tests/index.html',
        testModules: [...TEST_MODULES, ADDONS_TEST_MODULE],
      })
    );
    {
      const metadata = join(nm, '.vite/deps/_metadata.json');
      const optimized = existsSync(metadata) ? Object.keys(readJson(metadata).optimized ?? {}) : [];
      const addonsOptimized = optimized.filter((id) =>
        addonNames.some((name) => id === name || id.startsWith(`${name}/`))
      );
      check(
        'addons: the dev server pre-bundled no module of a v2 addon',
        optimized.length > 0 && addonsOptimized.length === 0,
        `pre-bundled: ${optimized.join(', ') || 'nothing'}`
      );
    }
    {
      // The app's own `test` script, with the test of the Addons section.
      const t = spawnSync('npm', ['test'], { cwd: appDir, encoding: 'utf8', timeout: 300_000 });
      const output = `${t.stdout}${t.stderr}`;
      process.stdout.write(output);
      check(
        'addons: `npm test` passes, with the rendering test of the addon components',
        !t.error && t.status === 0 && new RegExp(`^ok: ${ADDONS_TEST_MODULE} > `, 'm').test(output),
        `exit ${t.error ? String(t.error) : (t.status ?? t.signal)}`
      );
    }
    // What the guide says is refused: a build in which no Babel block runs
    // the macros of the addons.
    {
      const config = readFileSync(join(appDir, 'vite.config.mjs'), 'utf8');
      const withoutAddons = config.replace('const ADDONS = emberAddons();', 'const ADDONS = [];');
      if (withoutAddons === config) throw new Error('the Vite config does not call emberAddons()');
      refusedBuild(
        'refused: a build that leaves the macros of an addon in fails, and names the module',
        withoutAddons,
        'a module that the Babel plugins of `buildMacros()` did not compile',
        '`@embroider/macros` is imported by ',
        '/node_modules/'
      );
    }
  } finally {
    restore();
  }

  // The type declarations of three of the addons, in the type check of the
  // app (the `typecheck` script; its packages are installed on Vite 8).
  if (VITE === '8') {
    typeErrorsAreReported(
      'addons, type check: `npm run typecheck` reports each deliberate type error of a .gts file that uses ember-modifier, ember-page-title and tracked-built-ins, and nothing else',
      appDir,
      'npm',
      ['run', 'typecheck'],
      ['.gts'],
      ADDON_TYPE_ERRORS
    );
  }
  // Not the guide: the fixture addon, installed from its tarball, and the
  // files of MACROS in the app, whose Vite config sets a configuration.
  {
    const tarball = packFixtureAddon();
    const install = spawnSync(
      'bash',
      [
        '-euo',
        'pipefail',
        '-c',
        `npm pkg set 'overrides.${FIXTURE_ADDON_NAME}.ember-source=$ember-source' && npm install --no-audit --no-fund ${JSON.stringify(tarball)} ${COMMONJS_PEER.name}@${COMMONJS_PEER.version}`,
      ],
      { cwd: appDir, encoding: 'utf8', timeout: 300_000 }
    );
    log(`NOT THE GUIDE: the app has ${FIXTURE_ADDON_NAME} (${relative(ROOT, FIXTURE_ADDON)}), installed from its tarball`);
    if (
      check(
        `macros: npm installs ${FIXTURE_ADDON_NAME} from its tarball and ${COMMONJS_PEER.name}, its peer, with ${FIXTURE_INNER_ADDON_NAME} inside it (not in the app's node_modules), ${NESTED_COMMONJS.via} and ${NESTED_COMMONJS.name}`,
        install.status === 0 &&
          existsSync(join(nm, FIXTURE_ADDON_NAME, 'addon/index.js')) &&
          !lstatSync(join(nm, FIXTURE_ADDON_NAME)).isSymbolicLink() &&
          existsSync(join(innerFixtureAddon(appDir), 'addon/index.js')) &&
          !existsSync(join(nm, FIXTURE_INNER_ADDON_NAME)) &&
          existsSync(join(nm, NESTED_COMMONJS.via, 'package.json')) &&
          existsSync(join(nm, NESTED_COMMONJS.name, 'package.json')),
        install.status === 0
          ? `${NESTED_COMMONJS.via}@${readJson(join(nm, NESTED_COMMONJS.via, 'package.json')).version}, ${NESTED_COMMONJS.name}@${readJson(join(nm, NESTED_COMMONJS.name, 'package.json')).version}`
          : `exit ${install.status ?? install.signal}: ${`${install.stdout}${install.stderr}`.trim().slice(-600)}`
      )
    ) {
      const restoreFiles = overlay(MACROS, appDir);
      const configPath = join(appDir, 'vite.config.mjs');
      const config = readFileSync(configPath, 'utf8');
      writeFileSync(configPath, viteConfigWithMacrosConfig(appDir));
      try {
        const r = spawnSync('npm', ['run', 'build'], { cwd: appDir, stdio: 'inherit', timeout: 300_000 });
        if (
          check(
            'macros: `npm run build` builds the app with a configuration in `buildMacros()`',
            !r.error && r.status === 0,
            `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
          )
        ) {
          await serve(
            'macros: npm run preview',
            guideBlock('preview', 'serve', APP_DIR).code,
            appDir,
            async (url) => checkMacrosPage('macros, production build', appDir, await macrosPage(url))
          );
        }
        await serve('macros: npm run dev', guideBlock('dev', 'serve', APP_DIR).code, appDir, async (url) => {
          const page = await macrosPage(url, { testPage: true });
          checkMacrosPage('macros, dev server', appDir, page);
          // ember-qunit reads its own configuration with `getOwnConfig()`:
          // with `disableContainerStyles`, it does not import the style
          // sheet that fixes the container of the tests to a corner.
          check(
            'macros, dev server: ember-qunit reads the configuration that `buildMacros()` sets for it (`disableContainerStyles`): the container of the tests is not positioned',
            page.container === 'static',
            `position: ${page.container}`
          );
        });
        checkCommonJsIsPrebundled('macros', appDir);
      } finally {
        writeFileSync(configPath, config);
        restoreFiles();
      }
    }
  }

  // More addons: the second install command of the Addons section, and the
  // files of MORE_ADDONS in the app.
  if (runBlock('more-addons', APP_DIR)) {
    const moreAddons = MORE_ADDON_USES.flatMap(({ addon, plain, transitive = [] }) =>
      plain ? transitive : [addon, ...transitive]
    );
    const moreNames = emberAddonsAreTheInstalledOnes(
      'more addons: `emberAddons()` of the preset names every v2 addon npm installed',
      appDir,
      moreAddons
    );
    const lockMore = readJson(join(appDir, 'package-lock.json')).packages;
    log(
      `more addons: ${MORE_ADDON_USES.map(({ addon }) => `${addon}@${lockMore[`node_modules/${addon}`]?.version}`).join(', ')}`
    );
    const tests =
      testsIn(join(STARTER, 'tests/counter-test.gjs')) +
      testsIn(join(STARTER, 'tests/navigation-test.js')) +
      MORE_ADDONS_TEST_FILES.reduce((sum, file) => sum + testsIn(join(MORE_ADDONS, file)), 0);
    const modules = [...TEST_MODULES, ...MORE_ADDONS_TEST_MODULES];
    const restore = overlay(MORE_ADDONS, appDir);
    try {
      const r = spawnSync('npm', ['run', 'build'], { cwd: appDir, stdio: 'inherit', timeout: 300_000 });
      if (
        check(
          'more addons: `npm run build` builds the app with the addons',
          !r.error && r.status === 0,
          `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
        )
      ) {
        await serve(
          'more addons: npm run preview',
          guideBlock('preview', 'serve', APP_DIR).code,
          appDir,
          (url) => checkAddonUses('more addons, production build', url, MORE_ADDON_USES)
        );
      }
      await serve('more addons: npm run dev', guideBlock('dev', 'serve', APP_DIR).code, appDir, async (url) => {
        await checkAddonUses('more addons, dev server', url, MORE_ADDON_USES);
        // The test page: the tests of the starter app and of the files of
        // MORE_ADDONS pass.
        const { run } = await testPageRun(url);
        const passed = (run?.tests ?? []).filter(({ status }) => status === 'passed');
        const failed = (run?.tests ?? []).filter(({ status }) => status === 'failed');
        const without = modules.filter((name) => !passed.some((t) => t.name.startsWith(`${name} > `)));
        const failures = failed
          .map(({ name, errors }) => `${name}: ${errors.join(' | ').slice(0, 300)}`)
          .join(' ;; ');
        check(
          `more addons, dev server: the ${tests} tests (${modules.join(', ')}) pass at /tests/index.html`,
          run !== null &&
            run.status === 'passed' &&
            passed.length === tests &&
            without.length === 0,
          run === null
            ? 'the run did not end'
            : `${run.status}; ${JSON.stringify(run.counts)}${without.length ? `; no passing test of: ${without.join(', ')}` : ''}${failures ? `; failed: ${failures}` : ''}`
        );
      });
      // Before the check of what was pre-bundled: after a cold start, that
      // is every package the app imports.
      await checkColdStart('more addons', appDir, guideBlock('dev', 'serve', APP_DIR).code);
      {
        const optimized = prebundled(appDir);
        const addonsOptimized = optimized.filter((id) =>
          moreNames.some((name) => id === name || id.startsWith(`${name}/`))
        );
        check(
          'more addons: the dev server pre-bundled no module of a v2 addon',
          optimized.length > 0 && addonsOptimized.length === 0,
          `pre-bundled: ${optimized.join(', ') || 'nothing'}`
        );
      }
      {
        const t = spawnSync('npm', ['test'], { cwd: appDir, encoding: 'utf8', timeout: 300_000 });
        const output = `${t.stdout}${t.stderr}`;
        process.stdout.write(output);
        const run = testRunOf(output, modules, tests);
        check(
          `more addons: \`npm test\` passes with the ${tests} tests of the starter app and of the addons`,
          !t.error && t.status === 0 && run.ok,
          `exit ${t.error ? String(t.error) : (t.status ?? t.signal)}; ${run.detail}`
        );
      }
    } finally {
      restore();
    }
    starterAppAgain('more addons');
  }
}

// 8b. Not the guide's commands: the starter app on the oldest release of
// the Vite major of this run, where the peer range of the package starts.
// It installs, builds, renders from the production build and from the dev
// server, and passes its tests.
if (GXT_TGZ) {
  log('NOT RUN: the starter app on the oldest release of Vite (--gxt)');
} else {
  const floor = VITE_FLOOR[VITE];
  const floorApp = join(tarballDir, 'my-floor-app');
  mkdirSync(floorApp);
  const tarball = join(tarballDir, tarballs[0]);
  const unpack = spawnSync(
    'tar',
    ['-xzf', tarball, '-C', floorApp, '--strip-components=2', 'package/starter'],
    { encoding: 'utf8' }
  );
  if (unpack.status !== 0) throw new Error(`tar failed: ${unpack.stderr}`);
  cpSync(tarball, join(floorApp, 'ember-source-gxt-native.tgz'));
  // For Vite 7, the guide's command first: the app needs terser there.
  if (VITE === '8' || runBlock('vite-7', APP_DIR, floorApp)) {
    const r = spawnSync(
      'bash',
      ['-euo', 'pipefail', '-c', `npm pkg set devDependencies.vite=${floor} && npm install && npm run build`],
      { cwd: floorApp, stdio: 'inherit', timeout: 600_000 }
    );
    const manifest = join(floorApp, 'node_modules/vite/package.json');
    const version = existsSync(manifest) ? readJson(manifest).version : null;
    if (
      check(
        `Vite ${floor}: the starter app installs with that release, the oldest of Vite ${VITE}, and builds`,
        !r.error && r.status === 0 && version === floor,
        `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}; vite@${version}`
      )
    ) {
      await serve(`Vite ${floor}: npm run preview`, guideBlock('preview', 'serve', APP_DIR).code, floorApp, (url) =>
        checkApp(`Vite ${floor}, production build`, url)
      );
      await serve(`Vite ${floor}: npm run dev`, guideBlock('dev', 'serve', APP_DIR).code, floorApp, (url) =>
        checkApp(`Vite ${floor}, dev server`, url, { scriptsFrom: fromDistDev, testPage: 'tests/index.html' })
      );
      const tests =
        testsIn(join(STARTER, 'tests/counter-test.gjs')) + testsIn(join(STARTER, 'tests/navigation-test.js'));
      const t = spawnSync('npm', ['test'], { cwd: floorApp, encoding: 'utf8', timeout: 300_000 });
      const output = `${t.stdout}${t.stderr}`;
      process.stdout.write(output);
      const run = testRunOf(output, TEST_MODULES, tests);
      check(
        `Vite ${floor}: \`npm test\` passes with the ${tests} tests of the starter app`,
        !t.error && t.status === 0 && run.ok,
        `exit ${t.error ? String(t.error) : (t.status ?? t.signal)}; ${run.detail}`
      );
    }
  }
}

// The starter app with Yarn, by the guide's commands: Yarn 4 with a
// node_modules directory, and Yarn 1. With Yarn 4 the app installs, builds,
// is served (the production build and the dev server, in a browser), passes
// its tests and its type check, which reports the deliberate type errors,
// and gets the addons of the first command of the Addons section without a
// `resolutions` entry: with the files of that section it builds and shows
// what each addon does. With Plug'n'Play in place of node_modules, the
// preset fails the build with the message the guide quotes. With Yarn 1 the
// app installs, builds, is served and passes its tests.
async function checkYarn() {
  // On CI, Yarn 4 installs only what a lockfile already names
  // (`enableImmutableInstalls`), and a new app has no lockfile. A reader's
  // machine is not CI.
  process.env.YARN_ENABLE_IMMUTABLE_INSTALLS = 'false';
  const yarnVersion = (dir) =>
    spawnSync('yarn', ['--version'], { cwd: dir, encoding: 'utf8' }).stdout.trim();
  // The package as `ember-source` in the node_modules of `dir`, and the
  // @lifeart/gxt packages there.
  const installedBy = (dir) => {
    const modules = join(dir, 'node_modules');
    const manifest = join(modules, 'ember-source/package.json');
    const gxt = packagesUnder(modules).filter(({ manifest: m }) => m.name === '@lifeart/gxt');
    return {
      name: existsSync(manifest) ? readJson(manifest).name : null,
      gxt: gxt.map(({ manifest: m }) => m.version),
    };
  };
  const pinned = installed.dependencies['@lifeart/gxt'];
  if (runBlock('yarn', TARBALL_DIR)) {
    const yarnApp = resolve(ROOT, YARN_APP_DIR);
    const modules = join(yarnApp, 'node_modules');
    const version = yarnVersion(yarnApp);
    const { name, gxt } = installedBy(yarnApp);
    check(
      'Yarn: Yarn 4 installs the package as `ember-source` into node_modules, with one @lifeart/gxt, the version the package pins',
      version.startsWith('4.') &&
        name === installed.name &&
        gxt.length === 1 &&
        gxt[0] === pinned &&
        existsSync(join(yarnApp, 'yarn.lock')) &&
        !existsSync(join(yarnApp, '.pnp.cjs')),
      `yarn ${version}; ember-source is ${name}; @lifeart/gxt ${gxt.join(', ')} (pinned ${pinned})`
    );
    await serve('Yarn app: yarn preview', 'yarn preview', yarnApp, (url) =>
      checkApp('Yarn production build', url)
    );
    await serve('Yarn app: yarn dev', 'yarn dev', yarnApp, (url) =>
      checkApp('Yarn dev server', url, { scriptsFrom: fromDistDev, testPage: 'tests/index.html' })
    );
    if (runBlock('yarn-typecheck', YARN_APP_DIR)) {
      typeErrorsAreReported(
        'Yarn type check: `yarn typecheck` reports each deliberate type error of a .ts file, of a .gts template and of the Vite config, and nothing else',
        yarnApp,
        'yarn',
        ['typecheck'],
        ['.ts', '.gts', '.mjs']
      );
    }
    if (runBlock('yarn-addons', YARN_APP_DIR)) {
      emberAddonsAreTheInstalledOnes(
        'Yarn addons: `emberAddons()` of the preset names every v2 addon Yarn installed',
        yarnApp
      );
      // The addon whose peer range does not hold this package gets it all
      // the same, and the app has no entry that says so.
      const others = packagesUnder(modules).filter(({ manifest }) => manifest.name === 'ember-source');
      const peer = createRequire(
        join(realpathSync(join(modules, PEER_RANGE_ADDON)), 'package.json')
      ).resolve('ember-source/package.json');
      check(
        `Yarn addons: the \`ember-source\` of ${PEER_RANGE_ADDON} is this package, Yarn installed no other Ember for it, and the app's package.json has no \`resolutions\``,
        others.length === 0 &&
          readJson(peer).name === installed.name &&
          readJson(join(yarnApp, 'package.json')).resolutions === undefined,
        others.length > 0
          ? others.map(({ dir, manifest }) => `${relative(yarnApp, dir)} = ${manifest.name}@${manifest.version}`).join(', ')
          : `${relative(yarnApp, dirname(peer))} = ${readJson(peer).name}`
      );
      const restore = overlay(ADDONS, yarnApp);
      try {
        const r = spawnSync('yarn', ['build'], { cwd: yarnApp, stdio: 'inherit', timeout: 300_000 });
        if (
          check(
            'Yarn addons: `yarn build` builds the app with the addons',
            !r.error && r.status === 0,
            `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
          )
        ) {
          await serve('Yarn addons: yarn preview', 'yarn preview', yarnApp, (url) =>
            checkApp('Yarn addons, production build', url, { addons: true })
          );
        }
      } finally {
        restore();
      }
    }
    // What the guide says is refused: Plug'n'Play, which this app is moved
    // to last.
    {
      const r = spawnSync(
        'bash',
        ['-euo', 'pipefail', '-c', 'yarn config set nodeLinker pnp && yarn install && yarn build'],
        { cwd: yarnApp, encoding: 'utf8', timeout: 600_000 }
      );
      const out = `${r.stdout}${r.stderr}`.replace(ANSI, '');
      const line = out.split('\n').find((l) => l.includes(`[${installed.name}@`)) ?? out.trim().slice(-600);
      check(
        "refused: with Yarn's Plug'n'Play (`nodeLinker: pnp`) the app installs, and its build fails: the preset finds addons in node_modules only",
        r.status !== 0 &&
          existsSync(join(yarnApp, '.pnp.cjs')) &&
          out.includes("Yarn's Plug'n'Play installs none"),
        `exit ${r.status ?? r.signal}: ${line.trim().slice(0, 400)}`
      );
    }
  }
  if (runBlock('yarn-1', TARBALL_DIR)) {
    const yarnApp = resolve(ROOT, YARN_1_APP_DIR);
    const version = yarnVersion(yarnApp);
    const { name, gxt } = installedBy(yarnApp);
    check(
      'Yarn 1: it installs the package as `ember-source`, with one @lifeart/gxt, the version the package pins',
      version.startsWith('1.') && name === installed.name && gxt.length === 1 && gxt[0] === pinned,
      `yarn ${version}; ember-source is ${name}; @lifeart/gxt ${gxt.join(', ')} (pinned ${pinned})`
    );
    await serve('Yarn 1 app: yarn preview', 'yarn preview', yarnApp, (url) =>
      checkApp('Yarn 1 production build', url)
    );
    await serve('Yarn 1 app: yarn dev', 'yarn dev', yarnApp, (url) =>
      checkApp('Yarn 1 dev server', url, { scriptsFrom: fromDistDev, testPage: 'tests/index.html' })
    );
  }
}

// 9. The same app with pnpm.
if (GXT_TGZ) {
  log('NOT RUN: the pnpm commands of the guide (--gxt)');
} else if (VITE === '7') {
  log("NOT RUN with --vite 7: the pnpm commands of the guide (they are run on the starter's Vite 8)");
} else if (runBlock('pnpm', TARBALL_DIR)) {
  const pnpmApp = resolve(ROOT, PNPM_APP_DIR);
  const viaPnpm = realpathSync(join(pnpmApp, 'node_modules/ember-source'));
  check(
    'pnpm: the package is installed as `ember-source`, in the pnpm store layout',
    readJson(join(viaPnpm, 'package.json')).name === 'ember-source-gxt-native' &&
      viaPnpm.includes('/node_modules/.pnpm/') &&
      !existsSync(join(pnpmApp, 'node_modules/@lifeart')),
    relative(pnpmApp, viaPnpm)
  );
  // The guide names no command that serves this build: Vite's preview, as
  // the app's `preview` script runs it.
  await serve('pnpm app: vite preview', 'node_modules/.bin/vite preview', pnpmApp, (url) =>
    checkApp('pnpm production build', url)
  );
  // The tests of the Tests section, in pnpm's layout: the app's own files
  // import @ember/test-waiters, and the preset runs the Babel that
  // @lifeart/gxt depends on.
  if (runBlock('pnpm-test-waiters', PNPM_APP_DIR)) {
    const restore = overlay(SUITE, pnpmApp);
    try {
      const t = spawnSync('pnpm', ['test'], { cwd: pnpmApp, encoding: 'utf8', timeout: 300_000 });
      const output = `${t.stdout}${t.stderr}`;
      process.stdout.write(output);
      const run = testRunOf(output, [...TEST_MODULES, ...SUITE_MODULES], SUITE_TOTAL);
      check(
        `pnpm tests: \`pnpm test\` passes with the ${SUITE_TOTAL} tests of the starter app and of the Tests section`,
        !t.error && t.status === 0 && run.ok,
        `exit ${t.error ? String(t.error) : (t.status ?? t.signal)}; ${run.detail}`
      );
    } finally {
      restore();
    }
  }
  if (runBlock('pnpm-typecheck', PNPM_APP_DIR)) {
    typeErrorsAreReported(
      'pnpm type check: `pnpm typecheck` reports each deliberate type error of a .ts file, of a .gts template and of the Vite config, and nothing else',
      pnpmApp,
      'pnpm',
      ['typecheck'],
      ['.ts', '.gts', '.mjs']
    );
  }
  // The addons of the guide's Addons section, in pnpm's layout.
  if (runBlock('pnpm-addons', PNPM_APP_DIR)) {
    emberAddonsAreTheInstalledOnes(
      'pnpm addons: `emberAddons()` of the preset names every v2 addon pnpm installed',
      pnpmApp
    );
    // The addon whose peer range does not hold this package gets it all the
    // same: pnpm installs no `ember-source` from the registry for it.
    const fromRegistry = packagesUnder(join(pnpmApp, 'node_modules')).filter(
      ({ manifest }) => manifest.name === 'ember-source'
    );
    const peer = join(
      realpathSync(join(pnpmApp, 'node_modules', PEER_RANGE_ADDON)),
      '../ember-source/package.json'
    );
    check(
      `pnpm addons: the \`ember-source\` of ${PEER_RANGE_ADDON} is this package, and pnpm installed no other Ember for it`,
      fromRegistry.length === 0 && existsSync(peer) && readJson(peer).name === installed.name,
      fromRegistry.length > 0
        ? fromRegistry.map(({ dir, manifest }) => `${relative(pnpmApp, dir)} = ${manifest.name}@${manifest.version}`).join(', ')
        : existsSync(peer)
          ? `${relative(pnpmApp, realpathSync(dirname(peer)))} = ${readJson(peer).name}`
          : `${relative(pnpmApp, peer)} does not exist`
    );
    const restore = overlay(ADDONS, pnpmApp);
    try {
      const r = spawnSync('pnpm', ['build'], { cwd: pnpmApp, stdio: 'inherit', timeout: 300_000 });
      if (
        check(
          'pnpm addons: `pnpm build` builds the app with the addons',
          !r.error && r.status === 0,
          `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
        )
      ) {
        await serve(
          'pnpm addons: vite preview',
          'node_modules/.bin/vite preview',
          pnpmApp,
          (url) => checkApp('pnpm addons, production build', url, { addons: true })
        );
      }
    } finally {
      restore();
    }
    // Not the guide: the fixture addon and the files of MACROS, in pnpm's
    // layout, where a package finds only the packages it lists.
    {
      const tarball = packFixtureAddon();
      const install = spawnSync('pnpm', ['add', tarball, `${COMMONJS_PEER.name}@${COMMONJS_PEER.version}`], {
        cwd: pnpmApp,
        encoding: 'utf8',
        timeout: 300_000,
      });
      log(`NOT THE GUIDE: the pnpm app has ${FIXTURE_ADDON_NAME} (${relative(ROOT, FIXTURE_ADDON)}), installed from its tarball`);
      if (
        check(
          `pnpm macros: pnpm installs ${FIXTURE_ADDON_NAME} from its tarball and ${COMMONJS_PEER.name}, its peer, with ${FIXTURE_INNER_ADDON_NAME} inside it, and the app cannot resolve that one, ${NESTED_COMMONJS.via} or ${NESTED_COMMONJS.name} itself`,
          install.status === 0 &&
            existsSync(join(pnpmApp, 'node_modules', FIXTURE_ADDON_NAME, 'addon/index.js')) &&
            existsSync(join(innerFixtureAddon(pnpmApp), 'addon/index.js')) &&
            !existsSync(join(pnpmApp, 'node_modules', FIXTURE_INNER_ADDON_NAME)) &&
            !existsSync(join(pnpmApp, 'node_modules', NESTED_COMMONJS.via)) &&
            !existsSync(join(pnpmApp, 'node_modules', NESTED_COMMONJS.name)),
          install.status === 0
            ? relative(pnpmApp, realpathSync(join(pnpmApp, 'node_modules', FIXTURE_ADDON_NAME)))
            : `exit ${install.status ?? install.signal}: ${`${install.stdout}${install.stderr}`.trim().slice(-600)}`
        )
      ) {
        const restoreFiles = overlay(MACROS, pnpmApp);
        const configPath = join(pnpmApp, 'vite.config.mjs');
        const config = readFileSync(configPath, 'utf8');
        writeFileSync(configPath, viteConfigWithMacrosConfig(pnpmApp));
        try {
          const r = spawnSync('pnpm', ['build'], { cwd: pnpmApp, stdio: 'inherit', timeout: 300_000 });
          if (
            check(
              'pnpm macros: `pnpm build` builds the app with a configuration in `buildMacros()`',
              !r.error && r.status === 0,
              `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
            )
          ) {
            await serve('pnpm macros: vite preview', 'node_modules/.bin/vite preview', pnpmApp, async (url) =>
              checkMacrosPage('pnpm macros, production build', pnpmApp, await macrosPage(url))
            );
          }
          await serve('pnpm macros: vite', 'node_modules/.bin/vite', pnpmApp, async (url) =>
            checkMacrosPage('pnpm macros, dev server', pnpmApp, await macrosPage(url))
          );
          checkCommonJsIsPrebundled('pnpm macros', pnpmApp);
        } finally {
          writeFileSync(configPath, config);
          restoreFiles();
        }
      }
    }
  }
}

// 10. An app made by Ember's app blueprint, moved to the package by the
// commands and the file of the guide's section 3.

// A package of the registry, unpacked: the directory that holds its files.
function unpackFromRegistry(spec) {
  const dir = mkdtempSync(join(tmpdir(), 'gxt-native-guide-'));
  const packed = spawnSync('npm', ['pack', spec, '--pack-destination', dir], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 120_000,
  });
  if (packed.status !== 0) throw new Error(`npm pack ${spec} failed: ${packed.stderr}`);
  const tarball = readdirSync(dir).find((file) => file.endsWith('.tgz'));
  const unpacked = spawnSync('tar', ['-xzf', join(dir, tarball), '-C', dir], { encoding: 'utf8' });
  if (unpacked.status !== 0) throw new Error(`tar failed: ${unpacked.stderr}`);
  return join(dir, 'package');
}
// The package of the blueprint, unpacked once for each version.
const blueprintPackages = new Map();
function blueprintPackageOf(version) {
  if (!blueprintPackages.has(version)) {
    blueprintPackages.set(version, unpackFromRegistry(`${BLUEPRINT}@${version}`));
  }
  return blueprintPackages.get(version);
}
// The files of an app that are not its build: those under app/, tests/ and
// config/, and its HTML page, by path.
const APP_DIRECTORIES = ['app', 'tests', 'config'];
function appFiles(dir) {
  const files = new Map([['index.html', readFileSync(join(dir, 'index.html'))]]);
  for (const name of APP_DIRECTORIES) {
    for (const file of filesUnder(join(dir, name))) {
      files.set(join(name, file), readFileSync(join(dir, name, file)));
    }
  }
  return files;
}
function differingFiles(before, after) {
  return [...new Set([...before.keys(), ...after.keys()])].filter(
    (file) => !before.has(file) || !after.has(file) || !before.get(file).equals(after.get(file))
  );
}
// What the app's `test` script printed is a passing testem run of exactly
// `tests`: each has an `ok` line, and the totals are theirs (what the
// blueprint's own suite expects of a generated app).
function testemRunOf(output, tests) {
  const lines = output
    .replace(ANSI, '')
    .split('\n')
    .map((line) => line.trim());
  const missing = tests.filter(
    (name) => !lines.some((line) => line.startsWith('ok ') && line.includes(name))
  );
  const totals = [
    `# tests ${tests.length}`,
    `# pass  ${tests.length}`,
    '# skip  0',
    '# todo  0',
    '# fail  0',
    '# ok',
  ];
  const wrong = totals.filter((total) => !lines.includes(total));
  return {
    ok: missing.length === 0 && wrong.length === 0,
    detail:
      missing.length === 0 && wrong.length === 0
        ? totals.join(', ')
        : `no \`ok\` line for: ${missing.join(', ') || 'none'}; not printed: ${wrong.join(', ') || 'none'}; printed: ${lines.filter((line) => line.startsWith('#') || line.startsWith('not ok')).join(' | ')}`,
  };
}
// What the blueprint app shows, for checkEdits: its route, the heading of the
// welcome page, the paragraph of the second route with the color that
// app/styles/app.css gives it, a key of the configuration in the page, and
// what an initializer of BLUEPRINT_EDITS sets on the application (which
// @embroider/legacy-inspector-support lists).
const blueprintEditState = () => {
  const purple = document.querySelector('p.purple');
  const meta = document.querySelector('meta[name$="/config/environment"]');
  return {
    path: location.pathname,
    heading: document.querySelector('h1')?.textContent.trim() ?? null,
    fancy: purple?.textContent.trim() ?? null,
    fancyColor: purple ? getComputedStyle(purple).color : null,
    appEdited: meta
      ? (JSON.parse(decodeURIComponent(meta.getAttribute('content'))).APP?.edited ?? null)
      : null,
    initializerEdited: globalThis.emberInspectorApps?.[0]?.app?.__edited ?? null,
  };
};
const enterFancy = async (page) => {
  await page.click('[data-test-a]', { timeout: 5000 });
  await page.waitForFunction(
    () => location.pathname === '/fancy' && document.querySelector('p.purple') !== null,
    null,
    { timeout: 5000 }
  );
};
const BLUEPRINT_START = { path: '/', heading: 'Congratulations, you made it!' };
// Edits of the blueprint app: what it has and the starter app has not. Its
// style sheet is a `<link>` of index.html, its modules are found by the
// module map the preset makes, and its configuration is a file that no
// module imports.
const BLUEPRINT_EDITS = [
  {
    name: 'the style sheet that index.html links',
    steps: [
      {
        before: enterFancy,
        files: { 'app/styles/app.css': swap('rebeccapurple', 'rgb(1, 2, 3)') },
        update: 'hot',
        shows: { path: '/fancy', fancyColor: 'rgb(1, 2, 3)' },
      },
    ],
    restore: { update: 'hot', shows: { path: '/fancy', fancyColor: 'rgb(102, 51, 153)' } },
  },
  {
    name: 'a .gts route template',
    steps: [
      {
        before: enterFancy,
        files: { 'app/templates/fancy.gts': swap('>Fancy</p>', '>Fancier</p>') },
        update: 'reload',
        shows: { path: '/fancy', fancy: 'Fancier' },
      },
    ],
    restore: { update: 'reload', shows: { path: '/fancy', fancy: 'Fancy' } },
  },
  {
    name: 'a new initializer, a new file that the module map finds',
    steps: [
      {
        files: {
          'app/initializers/edit-check.ts': () =>
            "export default {\n  initialize(application) {\n    application.__edited = 'yes';\n  },\n};\n",
        },
        update: 'reload',
        shows: { ...BLUEPRINT_START, initializerEdited: 'yes' },
      },
    ],
    removed: { update: 'reload', shows: { ...BLUEPRINT_START, initializerEdited: null } },
  },
  {
    name: 'config/environment.js',
    steps: [
      {
        files: { 'config/environment.js': swap('APP: {', "APP: {\n      edited: 'yes',") },
        update: 'reload',
        shows: { ...BLUEPRINT_START, appEdited: 'yes' },
      },
    ],
    restore: { update: 'reload', shows: { ...BLUEPRINT_START, appEdited: null } },
  },
];
// The blueprint app in a browser. `steps` are `[name, action, expected]`:
// after `action` (a function of the page, or null) the page shows `expected`.
// `scriptsFrom`: what the page's script URLs must (not) hold. `testPage`: the
// QUnit page, and the tests that must pass on it. `what`: the name of the
// check.
async function checkBlueprintApp(
  label,
  url,
  steps,
  { scriptsFrom = null, testPage = null, what = "the app renders what the blueprint's suite expects of it" } = {}
) {
  const browser = await launch();
  const errors = [];
  const consoleErrors = [];
  const scripts = [];
  const results = [];
  const record = (name, ok, detail) => results.push({ name, ok, detail });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(String(e.stack || e.message).slice(0, 1500)));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 500));
    });
    page.on('request', (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) scripts.length = 0;
    });
    page.on('response', (r) => {
      if (r.request().resourceType() === 'script') scripts.push(r.url());
    });
    const state = () =>
      page.evaluate(() => {
        const text = (selector) =>
          document.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
        const image = document.querySelector('img[alt="Under construction"]');
        const purple = document.querySelector('p.purple');
        const meta = document.querySelector('meta[name$="/config/environment"]');
        // @embroider/legacy-inspector-support, which the app sets up, lists
        // the application here.
        const application = globalThis.emberInspectorApps?.[0]?.app;
        return {
          path: location.pathname,
          title: document.title,
          heading: text('h1'),
          subheading: text('h2'),
          // Rules of the style sheet of ember-welcome-page (for the class the
          // component gives the page) and of app/styles/app.css.
          background: getComputedStyle(document.body).backgroundColor,
          fancy: text('p.purple'),
          fancyColor: purple ? getComputedStyle(purple).color : null,
          // A public asset of ember-welcome-page.
          image: image ? image.complete && image.naturalWidth > 0 : null,
          environment: meta
            ? JSON.parse(decodeURIComponent(meta.getAttribute('content'))).environment
            : null,
          asyncObservers: globalThis.EmberENV?._DEFAULT_ASYNC_OBSERVERS ?? null,
          initializer: application?.__test_init ?? null,
          instanceInitializer: application
            ? ([...application._applicationInstances][0]?.__instance_test_init ?? null)
            : null,
        };
      });
    // The state of the document the page shows: the dev server reloads the
    // page when it has pre-bundled a dependency it met, and a read of the
    // document that goes away fails.
    const read = async () => {
      for (;;) {
        try {
          return await state();
        } catch (error) {
          if (!/Execution context was destroyed|navigat/.test(error.message)) throw error;
          await page.waitForLoadState('load');
        }
      }
    };
    const shows = async (name, expected, timeout = 20000) => {
      const deadline = Date.now() + timeout;
      let current = await read();
      const matches = () =>
        Object.entries(expected).every(([key, value]) => current[key] === value);
      while (!matches() && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
        current = await read();
      }
      record(
        name,
        matches(),
        matches()
          ? JSON.stringify(expected)
          : `expected ${JSON.stringify(expected)}, got ${JSON.stringify(current)}`
      );
    };
    if (scriptsFrom) {
      // After a cold start the dev server reloads the page once (it
      // pre-bundles dependencies as the first modules ask for them): the
      // checks run on a load after that one.
      await page.goto(url, { waitUntil: 'load' });
      await shows('the app renders on the first load of the dev server', steps[0][2], 30000);
    }
    await page.goto(url, { waitUntil: 'load' });
    for (const [name, action, expected] of steps) {
      if (action) {
        try {
          await action(page);
        } catch (error) {
          if (error.name !== 'TimeoutError') throw error;
          // What the action needs is not on the page: the steps end here.
          record(
            name,
            false,
            `${error.message.split('\n')[0]}; the page: ${JSON.stringify(await read())}`
          );
          break;
        }
      }
      await shows(name, expected);
    }
    record('no uncaught page errors', errors.length === 0, errors[0]?.split('\n')[0] ?? '');
    if (scriptsFrom) {
      const from = scripts.filter((u) => u.includes(scriptsFrom.include));
      const not = scripts.filter((u) => u.includes(scriptsFrom.exclude));
      record(
        scriptsFrom.name,
        from.length > 0 && not.length === 0,
        `${from.length} / ${not.length}`
      );
    }
    if (testPage) {
      // The QUnit page of the app, which reports in the page: its banner
      // gets a class when the run ends, and every test is a list item.
      await page.goto(new URL(testPage.path, url).href, { waitUntil: 'load' });
      let ended = true;
      try {
        await page.waitForFunction(
          () => /qunit-(pass|fail)/.test(document.querySelector('#qunit-banner')?.className ?? ''),
          null,
          { timeout: 90_000 }
        );
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
        ended = false;
      }
      const run = await page.evaluate(() => {
        const names = (selector) =>
          [...document.querySelectorAll(selector)].map(
            (item) =>
              `${item.querySelector('.module-name')?.textContent}: ${item.querySelector('.test-name')?.textContent}`
          );
        return {
          banner: document.querySelector('#qunit-banner')?.className ?? null,
          passed: names('#qunit-tests > li.pass'),
          failed: names('#qunit-tests > li.fail'),
          summary: document.querySelector('#qunit-testresult-display')?.textContent ?? null,
          // What the `isTesting()` macro of @embroider/macros answers on this
          // page: the global configuration its runtime reads.
          isTesting:
            globalThis.__embroider_macros__runtime_config__?.global?.['@embroider/macros']
              ?.isTesting ?? null,
        };
      });
      const missing = testPage.tests.filter(
        (name) => !run.passed.some((test) => test.includes(name))
      );
      record(
        `the ${testPage.tests.length} tests pass at /${testPage.path}`,
        ended &&
          run.banner?.includes('qunit-pass') &&
          run.failed.length === 0 &&
          run.passed.length === testPage.tests.length &&
          missing.length === 0,
        JSON.stringify(run)
      );
      record(
        'the `isTesting()` macro answers true on the test page',
        run.isTesting === true,
        String(run.isTesting)
      );
    }
  } finally {
    await browser.close();
  }
  for (const error of errors) log(`${label}: page error: ${error}`);
  for (const error of consoleErrors) log(`${label}: console error: ${error}`);
  const failed = results.filter((r) => !r.ok);
  for (const r of results)
    log(`  ${r.ok ? 'ok' : 'NOT OK'} ${label}: ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  check(
    `${label}: ${what}`,
    results.length > 1 && failed.length === 0,
    failed.length
      ? failed.map((r) => `${r.name} (${r.detail})`).join('; ')
      : `${results.length}/${results.length}`
  );
}
// What the app with BLUEPRINT_FIXTURES shows, for the environment of a build.
const blueprintSteps = (environment) => [
  [
    'the welcome page of ember-welcome-page renders, with its style sheet and its image',
    null,
    {
      path: '/',
      heading: 'Congratulations, you made it!',
      background: 'rgb(244, 246, 248)',
      image: true,
    },
  ],
  [
    'ember-page-title sets the title (the app finds the service of the addon by name)',
    null,
    { title: 'TestApp' },
  ],
  [
    'the page holds the configuration of config/environment.js for the build, and `EmberENV` the optional feature of config/optional-features.json',
    null,
    { environment, asyncObservers: true },
  ],
  [
    'the initializer and the instance initializer of the app ran',
    null,
    {
      initializer: 'coming from the initializer',
      instanceInitializer: 'set in the instance initializer',
    },
  ],
  [
    'a click on the link enters the second route: its template, the style of app/styles/app.css, its title',
    (page) => page.click('[data-test-a]', { timeout: 5000 }),
    { path: '/fancy', fancy: 'Fancy', fancyColor: 'rgb(102, 51, 153)', title: 'Fancy | TestApp' },
  ],
  ['back leaves the route', (page) => page.goBack(), { path: '/', fancy: null, title: 'TestApp' }],
];
// What the app with BLUEPRINT_WARP_DRIVE_FIXTURES shows.
const WARP_DRIVE_STEPS = [
  [
    'the record that the store request of the route returns renders (`<Request>` of @warp-drive/ember)',
    null,
    { path: '/', heading: 'Welcome Luke Skywalker', title: 'MyTestApp' },
  ],
];

// The files of an app that are not its build, as `files` (appFiles) holds
// them.
function appFilesAre(dir, files) {
  for (const name of APP_DIRECTORIES) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
  for (const [file, content] of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  }
}
// The addons that apps most often have, in an app of the app blueprint that
// was moved to the package and is as the blueprint generated it: `app`, which
// `manager` (npm or pnpm) installed. The guide's block `block` installs the
// addons (in `dir`, when that is not the directory the guide names for it),
// and the files of MIGRATE_ADDONS use them the way their READMEs say for
// such an app. `warpDrive`: the app has WarpDrive; without it, its Vite
// config is the starter's with the two additions, and its app/app.ts does
// not load WarpDrive. `scriptsFrom`: where the dev server serves Ember from.
async function checkBlueprintAddons(label, app, { manager, block, dir, warpDrive, scriptsFrom }) {
  const t0 = Date.now();
  const run = (script) => (manager === 'npm' ? ['run', script] : [script]);
  const start = manager === 'npm' ? guideBlock('migrate-dev', 'serve', BLUEPRINT_APP_DIR).code : 'pnpm start';
  const preview =
    manager === 'npm'
      ? guideBlock('migrate-preview', 'serve', BLUEPRINT_APP_DIR).code
      : 'node_modules/.bin/vite preview';
  if (!runBlock(block, dir, app)) return;
  const addons = MIGRATE_ADDON_USES.flatMap(({ addon, plain, transitive = [] }) =>
    plain ? transitive : [addon, ...transitive]
  );
  const names = emberAddonsAreTheInstalledOnes(
    `${label}: \`emberAddons()\` of the preset names every v2 addon ${manager} installed`,
    app,
    [...new Set(addons)]
  );
  // The files that use the addons.
  overlay(MIGRATE_ADDONS, app);
  for (const file of MIGRATE_ADDONS_SHARED) {
    mkdirSync(dirname(join(app, file)), { recursive: true });
    writeFileSync(join(app, file), readFileSync(join(MORE_ADDONS, file)));
  }
  if (!warpDrive) {
    const appTs = readFileSync(join(MIGRATE_ADDONS, 'app/app.ts'), 'utf8');
    if (!appTs.startsWith(WARP_DRIVE_INSTALL)) {
      throw new Error('app/app.ts of migrate-addons/ does not start with the import of WarpDrive');
    }
    writeFileSync(join(app, 'app/app.ts'), appTs.slice(WARP_DRIVE_INSTALL.length));
    writeFileSync(join(app, 'vite.config.mjs'), readFileSync(join(MORE_ADDONS, 'vite.config.mjs')));
    log(
      `NOT THE GUIDE: ${label}: app/app.ts without its first line, the import of WarpDrive, and the vite.config.mjs of ${relative(HERE, MORE_ADDONS)}/ (the starter's, with the same two additions)`
    );
  }
  // The type check of the app, which is a part of its `lint` script: the
  // .ts and .gts files of MIGRATE_ADDONS against the type declarations of
  // the addons.
  {
    const r = spawnSync(manager, run('lint:types'), { cwd: app, encoding: 'utf8', timeout: 300_000 });
    const output = `${r.stdout}${r.stderr}`;
    check(
      `${label}, type check: the \`lint:types\` script of the app (\`ember-tsc --noEmit\`) passes with the files that use the addons: routes, services, a session store, an authenticator and an ability in .ts files, route templates in .gts files, tests in .ts and .gts files`,
      !r.error && r.status === 0,
      `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}${r.status === 0 ? '' : `:\n${output.trim().slice(-6000)}`}`
    );
    typeErrorsAreReported(
      `${label}, type check: the same script reports each deliberate type error of a .gts file that uses ember-intl, ember-cli-flash, ember-simple-auth, ember-concurrency, ember-can, ember-power-select, ember-focus-trap and ember-sortable, and its import of tracked-toolbox, which ships no type declarations, and nothing else`,
      app,
      manager,
      run('lint:types'),
      ['.gts'],
      MIGRATE_ADDON_TYPE_ERRORS
    );
  }
  const tests = [...BLUEPRINT_PLAIN_TESTS, ...MIGRATE_ADDONS_TESTS];
  const index = [
    'the index route renders, under the title that ember-page-title sets',
    null,
    { path: '/', heading: 'Addons', title: 'TestApp' },
  ];
  const b = spawnSync(manager, run('build'), { cwd: app, stdio: 'inherit', timeout: 300_000 });
  if (
    check(
      `${label}: \`${[manager, ...run('build')].join(' ')}\` builds the app with the addons`,
      !b.error && b.status === 0,
      `exit ${b.error ? String(b.error) : (b.status ?? b.signal)}`
    )
  ) {
    await serve(`${label}: ${preview.trim()}`, preview, app, (url) =>
      checkAddonUses(`${label}, production build`, url, MIGRATE_ADDON_USES)
    );
  }
  await serve(`${label}: ${start.trim()}`, start, app, async (url) => {
    // The first load of a dev server that has pre-bundled nothing yet, and
    // the tests of MIGRATE_ADDONS on its test page.
    await checkBlueprintApp(`${label}, dev server`, url, [index], {
      scriptsFrom,
      testPage: { path: 'tests/index.html', tests },
      what: `the app renders, and the ${tests.length} tests pass on the test page: the validation of ember-qunit and the tests of the addons, with their test helpers and with templates tagged with \`hbs\` that find helpers, components and modifiers of the addons by name`,
    });
    await checkAddonUses(`${label}, dev server`, url, MIGRATE_ADDON_USES);
    // A test that is written now names a helper that the module map of the
    // page does not hold yet.
    const added = join(app, MIGRATE_ADDONS_NEW_TEST.file);
    writeFileSync(added, MIGRATE_ADDONS_NEW_TEST.source);
    try {
      await checkBlueprintApp(`${label}, dev server, a new test`, url, [index], {
        testPage: { path: 'tests/index.html', tests: [...tests, MIGRATE_ADDONS_NEW_TEST.name] },
        what: 'a test written while the dev server runs, whose template names a helper of an addon that no template named before, passes on the test page with the others',
      });
    } finally {
      rmSync(added, { force: true });
    }
  });
  {
    const optimized = prebundled(app);
    const addonsOptimized = optimized.filter((id) =>
      names.some((name) => id === name || id.startsWith(`${name}/`))
    );
    check(
      `${label}: the dev server pre-bundled no module of a v2 addon`,
      optimized.length > 0 && addonsOptimized.length === 0,
      `pre-bundled: ${optimized.join(', ') || 'nothing'}`
    );
  }
  {
    const t = spawnSync(manager, ['test'], { cwd: app, encoding: 'utf8', timeout: 600_000 });
    const output = `${t.stdout}${t.stderr}`;
    process.stdout.write(output);
    const result = testemRunOf(output, tests);
    check(
      `${label}: \`${manager} test\` (a development build, run by testem) passes with the ${MIGRATE_ADDONS_TESTS.length} tests of the addons`,
      !t.error && t.status === 0 && result.ok,
      `exit ${t.error ? String(t.error) : (t.status ?? t.signal)}; ${result.detail}`
    );
  }
  log(`${label} took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

if (GXT_TGZ) {
  log('NOT RUN: the commands of the guide that move an app made by the app blueprint (--gxt)');
} else if (VITE === '7') {
  log('NOT RUN with --vite 7: the commands of the guide that move an app made by the app blueprint (the app stays on its Vite 8)');
} else if (runBlock('migrate-new', TARBALL_DIR)) {
  const blueprintApp = resolve(ROOT, BLUEPRINT_APP_DIR);
  const blueprintNm = join(blueprintApp, 'node_modules');
  const version = new RegExp(` --blueprint ${BLUEPRINT}@(\\S+)`).exec(
    guideBlock('migrate-new', 'run', TARBALL_DIR).code
  )?.[1];
  if (!version) throw new Error(`the guide's migrate-new block names no version of ${BLUEPRINT}`);
  {
    const manifest = readJson(join(blueprintApp, 'package.json'));
    const holds = (file, text) =>
      existsSync(join(blueprintApp, file)) &&
      readFileSync(join(blueprintApp, file), 'utf8').includes(text);
    const expected = [
      ['app/app.ts', '@embroider/virtual/compat-modules'],
      ['app/app.ts', "from 'ember-resolver'"],
      ['app/app.ts', "from 'ember-load-initializers'"],
      ['app/app.ts', "from 'test-app/config/environment'"],
      ['app/app.ts', "from '@embroider/macros'"],
      ['app/app.ts', '@embroider/legacy-inspector-support'],
      ['app/app.ts', '@warp-drive/ember/install'],
      ['app/router.ts', "from '@embroider/router'"],
      ['app/config/environment.ts', '@embroider/config-meta-loader'],
      ['app/deprecation-workflow.ts', 'ember-cli-deprecation-workflow'],
      ['app/services/store.ts', '@warp-drive/core'],
      ['app/templates/application.gts', 'ember-welcome-page'],
      ['app/templates/application.gts', 'ember-page-title'],
      ['index.html', '{{content-for "head"}}'],
      ['index.html', '/@embroider/virtual/vendor.js'],
      ['tests/index.html', '/@embroider/virtual/test-support.js'],
      ['tests/test-helper.ts', "from 'qunit-dom'"],
      ['vite.config.mjs', "from '@embroider/vite'"],
      ['config/ember-cli-update.json', `"version": "${version}"`],
    ];
    const absent = expected.filter(([file, text]) => !holds(file, text));
    check(
      `blueprint app: the guide's command generates the app of ${BLUEPRINT} ${version}: built by @embroider/vite, in TypeScript, with the welcome page and WarpDrive`,
      manifest.name === 'test-app' &&
        absent.length === 0 &&
        manifest.scripts.test === 'vite build --mode development && testem ci --port 0',
      absent.length
        ? `not found: ${absent.map(([file, text]) => `${text} in ${file}`).join('; ')}`
        : `test script: ${manifest.scripts.test}; ${['ember-source', 'vite', '@embroider/vite', 'ember-resolver', 'ember-qunit', 'qunit', '@warp-drive/core', 'ember-welcome-page'].map((name) => `${name} ${manifest.devDependencies[name]}`).join(', ')}`
    );
  }
  // The Vite version the blueprint wrote, which the migration keeps.
  const blueprintVite = readJson(join(blueprintApp, 'package.json')).devDependencies.vite;
  // Not the guide: an app as its owner has it, with routes, components,
  // initializers and tests. These are the files that the blueprint's own test
  // suite puts into the app it generates.
  const generated = appFiles(blueprintApp);
  const blueprintPackage = blueprintPackageOf(version);
  overlay(join(blueprintPackage, BLUEPRINT_FIXTURES), blueprintApp);
  log(`NOT THE GUIDE: the app has the files of ${BLUEPRINT_FIXTURES} of ${BLUEPRINT} ${version}`);
  const before = appFiles(blueprintApp);
  const migrated = runBlock('migrate', BLUEPRINT_APP_DIR);
  overlay(MIGRATE, blueprintApp);
  if (migrated) {
    const changed = differingFiles(before, appFiles(blueprintApp));
    const manifest = readJson(join(blueprintApp, 'package.json'));
    check(
      'blueprint app: the migration leaves the files under app/, tests/ and config/ and index.html as they are',
      changed.length === 0,
      changed.length ? `changed: ${changed.join(', ')}` : `${before.size} files`
    );
    check(
      'blueprint app: its package.json has this package as `ember-source`, no @embroider/vite and no ember-cli, and the Vite version and the `test` script of the blueprint',
      manifest.devDependencies['ember-source'] === 'file:./ember-source-gxt-native.tgz' &&
        !('@embroider/vite' in manifest.devDependencies) &&
        !('ember-cli' in manifest.devDependencies) &&
        manifest.devDependencies.vite === blueprintVite &&
        manifest.scripts.test === 'vite build --mode development && testem ci --port 0',
      `ember-source ${manifest.devDependencies['ember-source']}, vite ${manifest.devDependencies.vite}`
    );
  }
  if (migrated && runBlock('migrate-install', BLUEPRINT_APP_DIR)) {
    {
      const own = readJson(join(blueprintNm, 'ember-source/package.json'));
      const others = packagesUnder(blueprintNm).filter(
        ({ manifest }) => manifest.name === 'ember-source' || manifest.name === '@embroider/vite'
      );
      const vite = readJson(join(blueprintNm, 'vite/package.json')).version;
      check(
        'blueprint app, install: this package is its `ember-source`, with no classic `ember-source` and no @embroider/vite next to it, on Vite 8',
        own.name === installed.name && others.length === 0 && vite.startsWith('8.'),
        `${own.name}@${own.version}, vite ${vite}${others.length ? `; also installed: ${others.map(({ dir }) => relative(blueprintApp, dir)).join(', ')}` : ''}`
      );
      const asset = join(blueprintApp, 'dist/ember-welcome-page/construction.png');
      check(
        'blueprint app, build: `npm run build` wrote dist/index.html and the public asset of ember-welcome-page',
        existsSync(join(blueprintApp, 'dist/index.html')) && existsSync(asset),
        relative(blueprintApp, asset)
      );
    }
    await serveBlock('migrate-preview', BLUEPRINT_APP_DIR, (url) =>
      checkBlueprintApp('blueprint app, production build', url, blueprintSteps('production'))
    );
    await serveBlock('migrate-dev', BLUEPRINT_APP_DIR, async (url) => {
      await checkBlueprintApp('blueprint app, dev server', url, blueprintSteps('development'), {
        scriptsFrom: fromDistDev,
        testPage: { path: 'tests/index.html', tests: BLUEPRINT_TESTS },
      });
      await checkEdits('blueprint app, dev server', url, blueprintApp, BLUEPRINT_EDITS, {
        state: blueprintEditState,
        start: BLUEPRINT_START,
      });
    });
    {
      const output = runBlockOutput('migrate-test', BLUEPRINT_APP_DIR);
      if (output !== null) {
        const run = testemRunOf(output, BLUEPRINT_TESTS);
        check(
          `blueprint app: \`npm test\` runs the ${BLUEPRINT_TESTS.length} tests the blueprint's suite expects, and they pass`,
          run.ok,
          run.detail
        );
        // The `test` script builds for development: there the macros of
        // @embroider/macros that have a runtime form are calls into the
        // runtime of that package, which a production build does not hold.
        const assets = join(blueprintApp, 'dist/assets');
        const runtime = readdirSync(assets).filter(
          (file) =>
            file.endsWith('.js') &&
            readFileSync(join(assets, file), 'utf8').includes('_embroider_macros_runtime_config')
        );
        check(
          'blueprint app: the build of the `test` script evaluates the macros for development (it holds the runtime of @embroider/macros) and has the test page',
          runtime.length > 0 && existsSync(join(blueprintApp, 'dist/tests/index.html')),
          `in ${runtime.join(', ') || 'no file of dist/assets'}`
        );
      }
    }
    // Tests as a suite of an ember-cli app writes them, with the
    // tests/test-helper.ts of the guide: the `test` script, a development
    // build that testem runs, passes with them and with the tests above.
    {
      const restore = overlay(MIGRATE_SUITE, blueprintApp);
      try {
        const t = spawnSync('npm', ['test'], { cwd: blueprintApp, encoding: 'utf8', timeout: 600_000 });
        const output = `${t.stdout}${t.stderr}`;
        process.stdout.write(output);
        const run = testemRunOf(output, [...BLUEPRINT_TESTS, ...MIGRATE_SUITE_TESTS]);
        check(
          `blueprint app: \`npm test\` passes with ${MIGRATE_SUITE_TESTS.length} more tests, written as a suite of an ember-cli app writes them (a template tagged with \`hbs\` that reads the test as \`this\` and names a component of the app, a test waiter, setupOnerror)`,
          !t.error && t.status === 0 && run.ok,
          `exit ${t.error ? String(t.error) : (t.status ?? t.signal)}; ${run.detail}`
        );
      } finally {
        restore();
      }
    }
    // The app as the blueprint generated it: the files of its suite are not
    // written to pass a type check or a linter.
    appFilesAre(blueprintApp, generated);
    // The guide's commands format the files of the guide as the app formats
    // its files, and run the app's `lint` script: the type check, ESLint,
    // the template and style linters, and Prettier. The tests/test-helper.ts
    // of the guide is one of those files.
    {
      const helper = join(blueprintApp, 'tests/test-helper.ts');
      writeFileSync(helper, readFileSync(join(MIGRATE_SUITE, 'tests/test-helper.ts')));
      runBlock('migrate-lint', BLUEPRINT_APP_DIR);
      writeFileSync(helper, generated.get('tests/test-helper.ts'));
    }
    // The same app with the files that the blueprint's suite uses for
    // WarpDrive: a route whose model is a store request, a template that
    // renders its result, and a test of that.
    {
      overlay(join(blueprintPackage, BLUEPRINT_WARP_DRIVE_FIXTURES), blueprintApp);
      log(
        `NOT THE GUIDE: the app has the files of ${BLUEPRINT_WARP_DRIVE_FIXTURES} of ${BLUEPRINT} ${version}`
      );
      const r = spawnSync('npm', ['run', 'build'], {
        cwd: blueprintApp,
        stdio: 'inherit',
        timeout: 300_000,
      });
      if (
        check(
          'blueprint app, WarpDrive: `npm run build` builds the app',
          !r.error && r.status === 0,
          `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
        )
      ) {
        await serve(
          'blueprint app, WarpDrive: npx vite preview',
          guideBlock('migrate-preview', 'serve', BLUEPRINT_APP_DIR).code,
          blueprintApp,
          (url) => checkBlueprintApp('blueprint app, WarpDrive, production build', url, WARP_DRIVE_STEPS)
        );
      }
      await serve(
        'blueprint app, WarpDrive: npm start',
        guideBlock('migrate-dev', 'serve', BLUEPRINT_APP_DIR).code,
        blueprintApp,
        (url) =>
          checkBlueprintApp('blueprint app, WarpDrive, dev server', url, WARP_DRIVE_STEPS, {
            scriptsFrom: fromDistDev,
          })
      );
      const t = spawnSync('npm', ['test'], { cwd: blueprintApp, encoding: 'utf8', timeout: 600_000 });
      const output = `${t.stdout}${t.stderr}`;
      process.stdout.write(output);
      const run = testemRunOf(output, BLUEPRINT_WARP_DRIVE_TESTS);
      check(
        `blueprint app, WarpDrive: \`npm test\` runs the ${BLUEPRINT_WARP_DRIVE_TESTS.length} tests the blueprint's suite expects, and they pass`,
        !t.error && t.status === 0 && run.ok,
        `exit ${t.error ? String(t.error) : (t.status ?? t.signal)}; ${run.detail}`
      );
    }
    // The addons that apps most often have, in the app as the blueprint
    // generated it.
    appFilesAre(blueprintApp, generated);
    await checkBlueprintAddons('blueprint app, addons', blueprintApp, {
      manager: 'npm',
      block: 'migrate-addons',
      dir: BLUEPRINT_APP_DIR,
      warpDrive: true,
      scriptsFrom: fromDistDev,
    });
  }
}

// 11. The app that the blueprint generates in JavaScript, for pnpm, moved by
// the same commands and files.
if (GXT_TGZ) {
  log('NOT RUN: the commands of the guide that move the JavaScript app of the app blueprint with pnpm (--gxt)');
} else if (VITE === '7') {
  log('NOT RUN with --vite 7: the commands of the guide that move the JavaScript app of the app blueprint with pnpm (the app stays on its Vite 8)');
} else if (runBlock('migrate-js-new', TARBALL_DIR)) {
  const t0 = Date.now();
  const jsApp = resolve(ROOT, BLUEPRINT_JS_APP_DIR);
  const jsNm = join(jsApp, 'node_modules');
  const version = new RegExp(` --blueprint ${BLUEPRINT}@(\\S+)`).exec(
    guideBlock('migrate-js-new', 'run', TARBALL_DIR).code
  )?.[1];
  if (!version) throw new Error(`the guide's migrate-js-new block names no version of ${BLUEPRINT}`);
  {
    const manifest = readJson(join(jsApp, 'package.json'));
    const holds = (file, text) =>
      existsSync(join(jsApp, file)) && readFileSync(join(jsApp, file), 'utf8').includes(text);
    const expected = [
      ['app/app.js', '@embroider/virtual/compat-modules'],
      ['app/app.js', '@warp-drive/ember/install'],
      ['app/templates/application.gjs', 'ember-welcome-page'],
      ['tests/test-helper.js', "from 'qunit-dom'"],
      ['vite.config.mjs', "from '@embroider/vite'"],
      ['config/ember-cli-update.json', `"version": "${version}"`],
      ['config/ember-cli-update.json', '"--pnpm"'],
    ];
    const absent = expected.filter(([file, text]) => !holds(file, text));
    const typescript = ['tsconfig.json', 'app/app.ts'].filter((file) => existsSync(join(jsApp, file)));
    check(
      `blueprint app, JavaScript: the guide's command generates the app of ${BLUEPRINT} ${version} in JavaScript, for pnpm, with the welcome page and WarpDrive`,
      manifest.name === 'test-app' &&
        absent.length === 0 &&
        typescript.length === 0 &&
        !('typescript' in manifest.devDependencies) &&
        !('@babel/plugin-transform-typescript' in manifest.devDependencies) &&
        manifest.scripts.lint.includes('pnpm:lint:'),
      absent.length || typescript.length
        ? `not found: ${absent.map(([file, text]) => `${text} in ${file}`).join('; ') || 'none'}; TypeScript files: ${typescript.join(', ') || 'none'}`
        : `lint script: ${manifest.scripts.lint}`
    );
  }
  // Not the guide: the files that the blueprint's own test suite puts into
  // the JavaScript app it generates.
  const generated = appFiles(jsApp);
  overlay(join(blueprintPackageOf(version), BLUEPRINT_JS_FIXTURES), jsApp);
  log(`NOT THE GUIDE: the app has the files of ${BLUEPRINT_JS_FIXTURES} of ${BLUEPRINT} ${version}`);
  const before = appFiles(jsApp);
  // The commands of step 1 as they are written for the first app, and the
  // files of steps 2 and 3. Step 4 is for an app with a tsconfig.json.
  const migrated = runBlock('migrate', BLUEPRINT_APP_DIR, jsApp);
  for (const file of filesUnder(MIGRATE)) {
    if (file !== 'tsconfig.json') writeFileSync(join(jsApp, file), readFileSync(join(MIGRATE, file)));
  }
  if (migrated) {
    const changed = differingFiles(before, appFiles(jsApp));
    check(
      'blueprint app, JavaScript: the migration leaves the files under app/, tests/ and config/ and index.html as they are',
      changed.length === 0,
      changed.length ? `changed: ${changed.join(', ')}` : `${before.size} files`
    );
  }
  // Not the guide: an addon whose loose-mode templates find components and
  // helpers by name, and a rendering test of one of its components.
  {
    const r = spawnSync(
      'npm',
      ['pkg', 'set', `devDependencies.${BY_NAME_ADDON.name}=${BY_NAME_ADDON.version}`],
      { cwd: jsApp, encoding: 'utf8', timeout: 60_000 }
    );
    if (r.status !== 0) throw new Error(`npm pkg set failed: ${r.stderr}`);
    overlay(MIGRATE_JS, jsApp);
    log(`NOT THE GUIDE: the app lists ${BY_NAME_ADDON.name} ${BY_NAME_ADDON.version} and has a test of it`);
  }
  const tests = [...BLUEPRINT_TESTS, ...MIGRATE_JS_TESTS];
  const output = migrated ? runBlockOutput('migrate-js', BLUEPRINT_JS_APP_DIR) : null;
  if (migrated) {
    // Also when the block failed: the tests that did not pass.
    const run = testemRunOf(runBlockOutput.printed, tests);
    check(
      `blueprint app, JavaScript: \`pnpm test\` runs the ${BLUEPRINT_TESTS.length} tests the blueprint's suite expects and the test of ${BY_NAME_ADDON.name}, whose templates find components and helpers by name, and they pass`,
      output !== null && run.ok,
      run.detail
    );
  }
  if (output !== null) {
    {
      const own = realpathSync(join(jsNm, 'ember-source'));
      const others = packagesUnder(jsNm).filter(
        ({ manifest }) => manifest.name === 'ember-source' || manifest.name === '@embroider/vite'
      );
      const vite = readJson(join(jsNm, 'vite/package.json')).version;
      // The Vite config names @babel/plugin-transform-typescript, which the
      // app does not list: the build of the block above found the copy that
      // is installed for @lifeart/gxt.
      const listed = '@babel/plugin-transform-typescript' in readJson(join(jsApp, 'package.json')).devDependencies;
      check(
        'blueprint app, JavaScript, install: this package is its `ember-source`, in the pnpm store layout, with no classic `ember-source` and no @embroider/vite next to it, on Vite 8, and the app does not list @babel/plugin-transform-typescript',
        readJson(join(own, 'package.json')).name === installed.name &&
          own.includes('/node_modules/.pnpm/') &&
          others.length === 0 &&
          vite.startsWith('8.') &&
          !listed,
        `${relative(jsApp, own)}, vite ${vite}${others.length ? `; also installed: ${others.map(({ dir }) => relative(jsApp, dir)).join(', ')}` : ''}${listed ? '; the app lists @babel/plugin-transform-typescript' : ''}`
      );
    }
    // The `test` script left its development build in dist/.
    const r = spawnSync('pnpm', ['build'], { cwd: jsApp, stdio: 'inherit', timeout: 300_000 });
    if (
      check(
        'blueprint app, JavaScript, build: `pnpm build` wrote dist/index.html and the public asset of ember-welcome-page',
        !r.error &&
          r.status === 0 &&
          existsSync(join(jsApp, 'dist/index.html')) &&
          existsSync(join(jsApp, 'dist/ember-welcome-page/construction.png')),
        `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}`
      )
    ) {
      await serve('blueprint app, JavaScript: vite preview', 'node_modules/.bin/vite preview', jsApp, (url) =>
        checkBlueprintApp('blueprint app, JavaScript, production build', url, blueprintSteps('production'))
      );
    }
    await serve('blueprint app, JavaScript: pnpm start', 'pnpm start', jsApp, (url) =>
      checkBlueprintApp('blueprint app, JavaScript, dev server', url, blueprintSteps('development'), {
        scriptsFrom: fromDistDevPnpm,
        testPage: { path: 'tests/index.html', tests },
      })
    );
    // The app as the blueprint generated it, for the linters.
    appFilesAre(jsApp, generated);
    runBlock('migrate-js-lint', BLUEPRINT_JS_APP_DIR);
  }
  log(`the JavaScript app of the app blueprint with pnpm took ${((Date.now() - t0) / 1000).toFixed(1)}s after its generation`);
}

// 12. The app that the blueprint generates without the welcome page and
// without WarpDrive (in TypeScript, for pnpm), moved by the same commands:
// its Vite config is the starter's as it is.
if (GXT_TGZ) {
  log('NOT RUN: the move of the app of the app blueprint without the welcome page and WarpDrive (--gxt)');
} else if (VITE === '7') {
  log('NOT RUN with --vite 7: the move of the app of the app blueprint without the welcome page and WarpDrive (the app stays on its Vite 8)');
} else {
  const t0 = Date.now();
  const plainDir = resolve(ROOT, BLUEPRINT_PLAIN_DIR);
  const plainApp = join(plainDir, 'test-app');
  mkdirSync(plainDir);
  cpSync(join(tarballDir, tarballs[0]), join(plainDir, tarballs[0]));
  const command = `${guideBlock('migrate-new', 'run', TARBALL_DIR).code.trim()} ${BLUEPRINT_PLAIN_OPTIONS}`;
  if (command.includes('\n')) throw new Error("the guide's migrate-new block is more than one command");
  log(`NOT THE GUIDE: RUN (in ${plainDir}):\n${command}`);
  const generation = spawnSync('bash', ['-euo', 'pipefail', '-c', command], {
    cwd: plainDir,
    stdio: 'inherit',
    timeout: 900_000,
  });
  const holds = (file, text) =>
    existsSync(join(plainApp, file)) && readFileSync(join(plainApp, file), 'utf8').includes(text);
  const dependencies =
    generation.status === 0 ? readJson(join(plainApp, 'package.json')).devDependencies : {};
  const unexpected = ['ember-welcome-page', '@warp-drive/core', '@warp-drive/ember'].filter(
    (name) => name in dependencies
  );
  if (
    check(
      `blueprint app, plain: the guide's command with \`${BLUEPRINT_PLAIN_OPTIONS}\` generates an app without the welcome page and without WarpDrive`,
      generation.status === 0 &&
        unexpected.length === 0 &&
        holds('app/templates/application.gts', 'Welcome to Ember') &&
        !holds('app/app.ts', '@warp-drive') &&
        !holds('tests/test-helper.ts', '@warp-drive'),
      generation.status === 0
        ? `listed: ${unexpected.join(', ') || 'neither'}`
        : `exit ${generation.status ?? generation.signal}`
    )
  ) {
    // The blueprint writes the store service of WarpDrive for this app as
    // well, a file that imports a package the app does not have: no build
    // of the app as it is generated can resolve it.
    {
      const store = join(plainApp, 'app/services/store.ts');
      if (existsSync(store) && readFileSync(store, 'utf8').includes("from '@warp-drive/core'")) {
        rmSync(store);
        log('NOT THE GUIDE: removed app/services/store.ts, which the blueprint writes for an app without WarpDrive and which imports @warp-drive/core');
      }
    }
    const before = appFiles(plainApp);
    const migrated = runBlock('migrate', BLUEPRINT_APP_DIR, plainApp);
    // Step 2 for an app without WarpDrive: the starter's file as it is.
    writeFileSync(join(plainApp, 'vite.config.mjs'), readFileSync(join(STARTER, 'vite.config.mjs')));
    for (const file of ['babel.config.mjs', 'tsconfig.json']) {
      writeFileSync(join(plainApp, file), readFileSync(join(MIGRATE, file)));
    }
    if (migrated) {
      const changed = differingFiles(before, appFiles(plainApp));
      const r = spawnSync(
        'bash',
        ['-euo', 'pipefail', '-c', 'pnpm install && pnpm test && pnpm build'],
        { cwd: plainApp, encoding: 'utf8', timeout: 900_000, maxBuffer: 64 * 1024 * 1024 }
      );
      const output = `${r.stdout}${r.stderr}`;
      process.stdout.write(output);
      const run = testemRunOf(output, BLUEPRINT_PLAIN_TESTS);
      if (
        check(
          "blueprint app, plain: with the starter's vite.config.mjs as it is and no file under app/, tests/ or config/ changed, `pnpm install`, `pnpm test` (the one test of a generated app) and `pnpm build` pass",
          !r.error && r.status === 0 && run.ok && changed.length === 0,
          `exit ${r.error ? String(r.error) : (r.status ?? r.signal)}; ${run.detail}${changed.length ? `; changed: ${changed.join(', ')}` : ''}`
        )
      ) {
        await serve('blueprint app, plain: vite preview', 'node_modules/.bin/vite preview', plainApp, (url) =>
          checkBlueprintApp(
            'blueprint app, plain, production build',
            url,
            [
              [
                'the application template renders, ember-page-title sets the title, and the page holds the configuration',
                null,
                {
                  path: '/',
                  subheading: 'Welcome to Ember',
                  title: 'TestApp',
                  environment: 'production',
                  asyncObservers: true,
                },
              ],
            ],
            { what: 'the app renders its application template, with its title and its configuration' }
          )
        );
        // The linters, the type check among them, in pnpm's layout.
        runBlock('migrate-js-lint', BLUEPRINT_JS_APP_DIR, plainApp);
        // The addons that apps most often have, in pnpm's layout.
        await checkBlueprintAddons('blueprint app, plain, addons', plainApp, {
          manager: 'pnpm',
          block: 'migrate-addons-pnpm',
          dir: BLUEPRINT_JS_APP_DIR,
          warpDrive: false,
          scriptsFrom: fromDistDevPnpm,
        });
      }
    }
  }
  log(`the app of the app blueprint without the welcome page and WarpDrive took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

// 18. Ember Inspector: the published extension over the starter app with the
// command and the files of the guide's Ember Inspector section.

// The JavaScript of a build, in bytes.
function scriptBytes(dir) {
  const assets = join(dir, 'dist/assets');
  return readdirSync(assets)
    .filter((file) => file.endsWith('.js'))
    .reduce((sum, file) => sum + readFileSync(join(assets, file)).byteLength, 0);
}

// The rows of the Inspector's component tree for the index route of the
// starter app: route templates, components, the elements that have a
// modifier, and their arguments. `greeting` and `counter`: the names of the
// two components that are classes.
const inspectorTree = (greeting, counter) => [
  'Application',
  'LinkTo @route="index"',
  'a data-test-link-index=""',
  'on',
  'LinkTo @route="about"',
  'a data-test-link-about=""',
  'on',
  'Index',
  `${greeting} @name="Ember"`,
  counter,
  'button data-test-increment="" type="button"',
  'on',
];
// What the Inspector reports for its Routes pane with the router of this
// Ember version, on the Glimmer VM as well.
const INSPECTOR_ROUTES_ERROR = "Cannot read properties of undefined (reading 'replace')";
// What the page's console has when the Inspector starts: it reaches for the
// element builder of the Glimmer VM.
const INSPECTOR_CONSOLE = 'error: failed to setup in element support';

// `development`: the app is served by the dev server. `named`: the build
// keeps the names of classes and functions.
async function checkInspector(label, url, extension, { development, named = development }) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const show = (value) => JSON.stringify(value);
  // The build that keeps names is used up to the component tree.
  const treeOnly = named && !development;
  let seen;
  try {
    seen = await inspect(url, extension, { development, treeOnly });
  } catch (error) {
    check(
      `${label}: Ember Inspector runs over the app`,
      false,
      String(error.stack ?? error).slice(0, 1500)
    );
    return;
  }
  log(`${label}: milliseconds per part: ${JSON.stringify(seen.took)}`);
  check(
    `${label}: the extension ${INSPECTOR.version} runs in the page (its script before the page's own, its content script) and finds the application that ${INSPECTOR_SUPPORT} lists`,
    seen.extension === INSPECTOR.version &&
      same(seen.page, {
        debugRenderTree: true,
        contentScript: '1',
        apps: 1,
        ember: installed.version,
      }),
    `extension ${seen.extension}; ${show(seen.page)}`
  );
  check(
    `${label}: the extension's icon names Ember and its version`,
    seen.title === `Ember ${installed.version}`,
    show(seen.title)
  );
  if (
    !check(
      `${label}: the Inspector's panel finds the booted application`,
      seen.booted && seen.applicationBooted === true,
      seen.booted ? `booted: ${seen.applicationBooted}` : `the panel shows: ${seen.panelText}`
    )
  ) {
    return;
  }
  // A production build names a component that is a class by what the
  // minifier made of the name of the class: the rows of the tree have that
  // name with a capital, the object inspector has it as it is.
  const [greeting, counter] = named
    ? ['Greeting', 'Counter']
    : [seen.tree[8]?.split(' ')[0], seen.tree[9]];
  check(
    `${label}: the component tree lists the route templates, the components, the elements with a modifier and their arguments` +
      (named ? '' : ', the two classes by their names in the minified build'),
    same(seen.tree, inspectorTree(greeting, counter)) &&
      (named || (greeting !== 'Greeting' && counter !== 'Counter')),
    show(seen.tree)
  );
  if (treeOnly) return;
  // The parts of the session, in their order: one that could not be
  // finished fails the checks of what it did not see, and the ones after
  // it were not used.
  const {
    counter: component = {},
    picked = {},
    treeFollows = {},
    routes = {},
    container = {},
    deprecations = {},
    render = {},
    promises = [],
    libraries: listed = {},
  } = seen;
  check(
    `${label}: every part of the session with the panel was finished`,
    seen.failed === undefined,
    seen.failed === undefined
      ? Object.keys(seen.took).join(', ')
      : `${seen.failed}; the page then: ${JSON.stringify(seen.shown)}`
  );
  const [greetingClass, counterClass] = named
    ? ['Greeting', 'Counter']
    : [picked.object, component.object?.name];

  // A component: its row, its elements, its object.
  check(
    `${label}: a row of the tree highlights the elements of the component in the page`,
    Array.isArray(component.highlight) &&
      same(component.highlight, component.elements) &&
      component.tooltip === `<${counter}>`,
    `highlight ${show(component.highlight)}, the elements ${show(component.elements)}, tooltip ${component.tooltip}`
  );
  // In a development build the component names what gxt keeps on it, and
  // the Inspector leaves it out.
  const own = development ? ['args', 'increment'] : ['args', 'increment', 'template'];
  check(
    `${label}: the object inspector has the component, with its own properties (${own.join(', ')}) and those of its class (a service, a tracked property)`,
    typeof counterClass === 'string' &&
      counterClass.toLowerCase() === String(counter).toLowerCase() &&
      same(component.object, {
        name: counterClass,
        groups: [
          { name: 'Own Properties', properties: own },
          { name: counterClass, properties: ['clicks', 'count'] },
        ],
      }) &&
      component.shown?.name === counterClass &&
      component.shown.properties.includes('count: 0'),
    `${show(component.object)}; shown: ${show(component.shown)}`
  );
  check(
    `${label}: a value edited in the object inspector is set on the component, and the page shows it`,
    same(component.saved, ['count: 41']) && component.edited === 'Count: 41',
    `saved ${show(component.saved)}; the page: ${component.edited}`
  );
  check(
    `${label}: a click in the page changes the value that the object inspector shows`,
    component.clicked === 'Count: 42' &&
      component.updated === 'count: 42' &&
      component.shownAfter?.includes('count: 42') === true,
    `the page: ${component.clicked}; update: ${component.updated}; shown: ${show(component.shownAfter)}`
  );
  check(
    `${label}: with "select a component" on, the component under the pointer is highlighted, and a click selects it in the tree and opens it`,
    picked.started === true &&
      Array.isArray(picked.highlight) &&
      same(picked.highlight, picked.elements) &&
      picked.tooltip === `<${greeting}>` &&
      picked.same === true &&
      picked.row === `${greeting}@name="Ember"` &&
      typeof greetingClass === 'string' &&
      greetingClass.toLowerCase() === String(greeting).toLowerCase(),
    show(picked)
  );
  check(
    `${label}: the tree follows the page to another route and back, with every row`,
    same(treeFollows.about, [...inspectorTree(greeting, counter).slice(0, 7), 'About']) &&
      same(treeFollows.back, inspectorTree(greeting, counter)),
    `on the other route: ${show(treeFollows.about)}; back: ${show(treeFollows.back)}`
  );
  check(
    `${label}: the Routes pane lists no route and reports the error the guide quotes; the current route is followed`,
    routes.error === INSPECTOR_ROUTES_ERROR &&
      routes.rows === 0 &&
      routes.current === 'index /' &&
      routes.after === 'about /about',
    show(routes)
  );
  const service = development ? /^<ClicksService:ember\d+>$/ : /^<\w+:ember\d+>$/;
  check(
    `${label}: the Container pane lists the types and the services; the service opens in the object inspector, and an edit of its tracked property changes the page`,
    same(container.types, ['controller', 'location', 'renderer', 'route', 'router', 'service']) &&
      same(container.services, ['service:-routing', 'service:clicks', 'service:router']) &&
      service.test(container.object?.name ?? '') &&
      same(container.object.groups[1]?.properties, ['add', 'total']) &&
      container.shown.properties.some((property) => property.startsWith('total: ')) &&
      container.edited === 'Total: 10',
    show(container)
  );
  check(
    development
      ? `${label}: the Deprecations pane lists a deprecation`
      : `${label}: the Deprecations pane is empty (a production build reports no deprecation)`,
    deprecations.watched === true &&
      (development
        ? same(deprecations.added, ['a deprecation for Ember Inspector (1)']) &&
          deprecations.shown === true
        : deprecations.added.length === 0 && deprecations.empty === true),
    show(deprecations)
  );
  check(
    `${label}: the Render Performance pane lists the route that a transition renders`,
    render.watched === true && render.profiles.includes('View Rendering > about:main'),
    show(render)
  );
  check(
    `${label}: the Promises pane lists the promises of a transition`,
    promises.some((promise) => promise.startsWith("Router: 'application.about':")),
    show(promises)
  );
  check(
    `${label}: the Data pane finds no data adapter (the app has no data library)`,
    seen.data === false,
    show(seen.data)
  );
  const libraries = [`Ember Inspector ${INSPECTOR.version}`, `Ember ${installed.version}`];
  check(
    `${label}: the Info pane lists the libraries`,
    same(listed.sent, libraries) && same(listed.shown, libraries),
    show(listed)
  );
  const errored = seen.console.filter((line) =>
    /Ember Inspector has errored|^uncaught/.test(line)
  );
  check(
    `${label}: in the page, the Inspector reports no error of its own and nothing is thrown; the console has the message the guide quotes`,
    errored.length === 0 && seen.console.includes(INSPECTOR_CONSOLE),
    show(seen.console)
  );
}

if (VITE === '7') {
  log("NOT RUN with --vite 7: Ember Inspector (it is run on the starter's Vite 8)");
} else if (BROWSER !== 'chromium') {
  log(`NOT RUN with --browser ${BROWSER}: Ember Inspector (the extension is loaded into Chromium)`);
} else {
  const t0 = Date.now();
  let extension;
  try {
    extension = await fetchInspector();
  } catch (error) {
    abort(error.message);
  }
  check(
    `Ember Inspector: the extension ${INSPECTOR.version} is the tarball of the registry, by its checksum`,
    true,
    INSPECTOR.tarball
  );
  if (runBlock('inspector', APP_DIR)) {
    const restore = overlay(INSPECTOR_FILES, appDir);
    try {
      const build = spawnSync('npm', ['run', 'build'], { cwd: appDir, stdio: 'inherit', timeout: 300_000 });
      let minified = 0;
      if (
        check(
          'Ember Inspector: `npm run build` builds the app with the support for the Inspector',
          !build.error && build.status === 0,
          `exit ${build.error ? String(build.error) : (build.status ?? build.signal)}`
        )
      ) {
        minified = scriptBytes(appDir);
        const scripts = readdirSync(join(appDir, 'dist/assets')).filter((file) => file.endsWith('.js'));
        check(
          'Ember Inspector: the build has a file of its own for the modules that the Inspector loads, and about a fifth more JavaScript than the build without the support (10% to 30%)',
          scripts.some((file) => file.startsWith('modules-4-12')) &&
            minified > starterScriptBytes * 1.1 &&
            minified < starterScriptBytes * 1.3,
          `${scripts.join(', ')}; ${starterScriptBytes} B of JavaScript without the support, ${minified} B with it (${((minified / starterScriptBytes - 1) * 100).toFixed(1)}% more)`
        );
        await serve(
          'Ember Inspector: npm run preview',
          guideBlock('preview', 'serve', APP_DIR).code,
          appDir,
          (url) => checkInspector('Ember Inspector, production build', url, extension, { development: false })
        );
      }
      await serve('Ember Inspector: npm run dev', guideBlock('dev', 'serve', APP_DIR).code, appDir, (url) =>
        checkInspector('Ember Inspector, dev server', url, extension, { development: true })
      );
      // The build of the second Vite config, which keeps the names of
      // classes and functions: the tree has the names the app's files have.
      if (runBlock('inspector-names', APP_DIR)) {
        const named = scriptBytes(appDir);
        check(
          'Ember Inspector: the build that keeps names has about an eighth more JavaScript (5% to 20%)',
          minified > 0 && named > minified * 1.05 && named < minified * 1.2,
          `${minified} B of JavaScript, ${named} B with names (${((named / minified - 1) * 100).toFixed(1)}% more)`
        );
        await serve(
          'Ember Inspector: npm run preview (names kept)',
          guideBlock('preview', 'serve', APP_DIR).code,
          appDir,
          (url) =>
            checkInspector('Ember Inspector, production build that keeps names', url, extension, {
              development: false,
              named: true,
            })
        );
      }
    } finally {
      restore();
    }
    starterAppAgain('Ember Inspector');
  }
  log(`Ember Inspector took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

finish();
