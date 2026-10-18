#!/usr/bin/env node
// Boot + interaction check for a built modern-app variant (NOT a test-runner
// invocation): static-serves dist/<variant>, loads it in a headless browser of
// Playwright (Chromium; `--browser firefox | webkit` or GXT_BROWSER for another) and
// asserts render, a tracked update, the tracked collection, the custom modifier,
// URL sanitization of a bound attribute, LinkTo navigation across both routes,
// and that the app's decorators need no `dt7948` global. The loose app also
// renders SVG: in an `<svg>` of a template and into an SVG element of the page
// (`--compat`, for a build on the compat backend, reads the first only).
//
//   node smoke-tests/modern-app/boot-check.mjs <distDir> [--json out.json] [--flavor strict|loose|lists|mount]
//     [--browser chromium|firefox|webkit] [--compat]
//   node smoke-tests/modern-app/boot-check.mjs --url <running app URL> [--json out.json]
//     (--url: check an already-served app, e.g. a vite dev server, instead of
//     static-serving a build)
//
// `--flavor lists` checks the lists app (app-lists/) instead: a list keyed by
// position and an `{{#each-in}}` render their rows, and after each list's
// source is replaced the rows update in place (a positional row keeps its DOM
// node and shows the item now at its position; the each-in rows are keyed by
// entry).
//
// `--flavor mount` checks the mount app (app-mount/): `{{mount}}` renders a
// routeless engine's application template with the model, in place (no element
// around it), and the engine follows the model. Its template uses the
// keywords `on`, `gt`, `gte`, `lt`, `lte` and `neq` without importing them.
//
// Exit 0 = every check passed; 1 = some check failed (details printed).
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { browserName, launchBrowser } from '../../scripts/gxt-test-runner/browser.mjs';

const argOf = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
};
const jsonOut = argOf('--json');
const appUrl = argOf('--url');
const flavor = argOf('--flavor') ?? 'strict';
const compat = process.argv.includes('--compat');
const browserKind = browserName(argOf('--browser'));
if (!['strict', 'loose', 'lists', 'mount'].includes(flavor)) {
  console.error(`[boot-check] unknown --flavor ${flavor}; expected strict | loose | lists | mount`);
  process.exit(2);
}
const distDir = appUrl ? null : resolve(process.argv[2] || '');

let server = null;
let url = appUrl;
if (!appUrl) {
  const htmlFile = existsSync(distDir)
    ? readdirSync(distDir).find((f) => f.endsWith('.html'))
    : null;
  if (!htmlFile) {
    console.error(`[boot-check] no .html entry in ${distDir}`);
    process.exit(2);
  }
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  server = createServer((req, res) => {
    const path = (req.url || '/').split('?')[0].split('#')[0];
    const file = join(distDir, path === '/' ? htmlFile : path);
    if (file.startsWith(distDir) && existsSync(file)) {
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(readFileSync(file));
    } else {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}/`;
}

const checks = [];
const pageErrors = [];
const consoleErrors = [];
const scripts = [];
function record(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`[boot-check] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const browser = await launchBrowser(browserKind);
// The name and the version of the build that Playwright launched.
const browserVersion = `${browserKind} ${browser.version()}`;
console.log(`[boot-check] browser: ${browserVersion}`);
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e.stack || e.message).slice(0, 1500)));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 500));
  });
  page.on('response', (r) => {
    if (r.request().resourceType() === 'script') scripts.push(r.url());
  });

  const text = async (sel) => {
    const el = await page.$(sel);
    return el ? (await el.textContent()).replace(/\s+/g, ' ').trim() : null;
  };
  const waitText = async (name, sel, expected, timeout = 5000) => {
    try {
      await page.waitForFunction(
        ([s, e]) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() === e,
        [sel, expected],
        { timeout }
      );
      record(name, true, `${sel} = "${expected}"`);
      return true;
    } catch {
      record(name, false, `${sel}: expected "${expected}", got ${JSON.stringify(await text(sel))}`);
      return false;
    }
  };
  const count = (sel) => page.$$eval(sel, (els) => els.length);
  const texts = (sel) =>
    page.$$eval(sel, (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  // Wait until the elements' texts are exactly `expected`.
  const waitTexts = async (name, sel, expected, timeout = 5000) => {
    try {
      await page.waitForFunction(
        ([s, e]) =>
          JSON.stringify(
            [...document.querySelectorAll(s)].map((el) => el.textContent.replace(/\s+/g, ' ').trim())
          ) === e,
        [sel, JSON.stringify(expected)],
        { timeout }
      );
      record(name, true, `${sel} = ${JSON.stringify(expected)}`);
      return true;
    } catch {
      record(name, false, `${sel}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(await texts(sel))}`);
      return false;
    }
  };
  // Tag each element matching `sel` with its position, so a later read tells
  // whether the same DOM nodes are still there.
  const mark = (sel) =>
    page.$$eval(sel, (els) => els.forEach((el, i) => (el.__bootCheckMark = i)));
  const marks = (sel) => page.$$eval(sel, (els) => els.map((el) => el.__bootCheckMark ?? null));

  await page.goto(url, { waitUntil: 'load' });
  if (flavor === 'mount') {
    const booted = await waitText('render: mount app', '[data-test-title]', 'Mount app', 15000);
    if (booted) {
      await waitText(
        'render: the mounted engine renders its application template with the model',
        '[data-test-mounted] > [data-test-engine]',
        'Chat with Zoey'
      );
      await waitText(
        'render: the keyword helper `gt`, which the template does not import',
        '[data-test-length]',
        'short'
      );
      await waitText(
        'render: the keyword helpers `gte`, `lt`, `lte` and `neq`, which it does not import either',
        '[data-test-compare]',
        '- lt lte -'
      );
      // The button has its listener from the keyword modifier `on`, which the
      // template does not import either.
      await page.click('[data-test-rename]');
      await waitText(
        'update: the mounted engine follows the model',
        '[data-test-mounted] > [data-test-engine]',
        'Chat with Tomster'
      );
      await waitText('update: the keyword helper follows the name', '[data-test-length]', 'long');
      await waitText(
        'update: the other keyword helpers follow the name',
        '[data-test-compare]',
        'gte - - neq'
      );
    }
  } else if (flavor === 'lists') {
    const booted = await waitText('render: lists app', '[data-test-title]', 'Lists app', 15000);
    if (booted) {
      await waitTexts(
        'render: list keyed by position (key="@index")',
        '[data-test-positional] li',
        ['0: apple', '1: pear', '2: plum']
      );
      await waitTexts('render: {{#each-in}} rows', '[data-test-each-in] li', ['ann=1', 'bob=2']);
      await mark('[data-test-positional] li');
      await mark('[data-test-each-in] li');

      await page.click('[data-test-shift]');
      await waitTexts(
        'update: positional rows show the items now at their positions',
        '[data-test-positional] li',
        ['0: pear', '1: plum']
      );
      const kept = await marks('[data-test-positional] li');
      record(
        'update: positional rows keep their DOM nodes (the first two rows)',
        JSON.stringify(kept) === JSON.stringify([0, 1]),
        `row marks ${JSON.stringify(kept)}`
      );

      await page.click('[data-test-add-score]');
      await waitTexts(
        'update: each-in rows follow the replaced object',
        '[data-test-each-in] li',
        ['ann=1', 'bob=2', 'cid=3']
      );
      const keptEachIn = await marks('[data-test-each-in] li');
      record(
        'update: each-in rows of the kept entries keep their DOM nodes',
        JSON.stringify(keptEachIn) === JSON.stringify([0, 1, null]),
        `row marks ${JSON.stringify(keptEachIn)}`
      );
    }
  } else {
  const booted = await waitText(
    'render: route template + h1',
    '[data-test-title]',
    'Modern app',
    15000
  );
  if (booted) {
    // The app's decorators (`@tracked`, `@action`, `@service`, in .js and
    // .gjs) import decorator-transforms' runtime; none needs a global.
    record('decorators: no dt7948 global', !(await page.evaluate(() => 'dt7948' in globalThis)));
    await waitText('render: class component @tracked', '[data-test-count]', 'Count: 0 (x2 = 0)');
    await waitText(
      'render: plain-function helper + service getter',
      '[data-test-total]',
      'Total: $1.50'
    );
    const tagged = await page
      .$eval('.counter', (el) => el.getAttribute('data-tagged'))
      .catch(() => null);
    record(
      'modifier: setModifierManager function modifier',
      tagged === 'main',
      `data-tagged=${tagged}`
    );
    const formUrl = await page
      .$eval('[data-test-form-url]', (el) => el.getAttribute('formaction'))
      .catch(() => null);
    record(
      'attributes: a bound camelCased URL attribute (formAction) is sanitized',
      formUrl === 'unsafe:javascript:alert(1)',
      `formaction=${formUrl}`
    );
    record(
      'each/let: template-only component list',
      (await count('[data-test-items] li')) === 1,
      `li=${await count('[data-test-items] li')}`
    );
    await waitText('if: conditional block', '[data-test-item-count]', '1 items');
    if (flavor === 'loose') {
      // The loose app has an `<svg>` in a template and renders a `<rect>` into
      // an SVG element of the page (components/chart.js). With `--compat` the
      // `<rect>` is not read: on the compat backend gxt creates the elements
      // of an `{{#in-element}}` block with the dom api of the place the block
      // is written in, so that `<rect>` is an HTML element there.
      const selectors = ['[data-test-chart]', '[data-test-chart] circle'];
      if (!compat) selectors.push('#legend > [data-test-legend]');
      const namespaces = await page.evaluate(
        (list) => list.map((selector) => document.querySelector(selector)?.namespaceURI ?? null),
        selectors
      );
      record(
        compat
          ? 'render: SVG elements in an <svg> of a template'
          : 'render: SVG elements, in an <svg> of a template and in an {{#in-element}} into an SVG element of the page',
        namespaces.every((namespace) => namespace === 'http://www.w3.org/2000/svg'),
        `namespaces: ${JSON.stringify(namespaces)}`
      );
    }

    await page.click('[data-test-increment]');
    await waitText('update: {{on}} click -> @tracked', '[data-test-count]', 'Count: 1 (x2 = 2)');
    await waitText('update: trackedArray push -> getter', '[data-test-total]', 'Total: $2.50');
    await waitText('update: trackedArray push -> each', '[data-test-item-count]', '2 items');
    record(
      'update: each row added',
      (await count('[data-test-items] li')) === 2,
      `li=${await count('[data-test-items] li')}`
    );

    await page.click('[data-test-link-about]');
    await waitText(
      'route: LinkTo -> about (model + service)',
      '[data-test-about]',
      'About: 2 items for guest'
    );
    record('route: index torn down', (await page.$('[data-test-title]')) === null);

    await page.click('[data-test-link-index]');
    await waitText('route: LinkTo -> index again', '[data-test-title]', 'Modern app');
    await waitText('route: service state survives navigation', '[data-test-item-count]', '2 items');
  }
  }
  record(
    'no uncaught page errors',
    pageErrors.length === 0,
    pageErrors.length ? pageErrors[0].split('\n')[0] : ''
  );
} finally {
  await browser.close();
  server?.close();
}

const failed = checks.filter((c) => !c.ok);
const summary = {
  distDir,
  url: appUrl,
  browser: browserVersion,
  passed: checks.length - failed.length,
  total: checks.length,
  checks,
  pageErrors,
  consoleErrors: consoleErrors.slice(0, 20),
  scripts,
};
if (pageErrors.length) console.log(`[boot-check] first page error:\n${pageErrors[0]}`);
if (consoleErrors.length)
  console.log(`[boot-check] console errors (${consoleErrors.length}), first: ${consoleErrors[0]}`);
console.log(`[boot-check] ${summary.passed}/${summary.total} checks passed`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(summary, null, 2));
process.exit(failed.length ? 1 : 0);
