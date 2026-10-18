// Ember Inspector against an app, for guide-check.mjs: the extension as it is
// published, loaded into the Chromium of Playwright, and the Inspector's own
// pages, with the app that the guide's Ember Inspector section describes.
//
// What is the extension's own: the script that sets `EmberENV` before the
// page's scripts, the content script, the script it puts into the page, the
// service worker, `ember_debug` (which the content script loads into the page
// when the Inspector asks for it) and the page of the Inspector's panel, an
// Ember app that renders the panes and exchanges messages with `ember_debug`
// through the service worker and the content script.
//
// What is not: DevTools. The page of the panel is opened in a tab, where
// `chrome.devtools` does not exist; what it reads of it (the id of the
// inspected tab, the color theme, `inspectedWindow.eval()`) is given to it
// here, and the messages of its port are recorded on the way. The panes are
// then driven as a developer drives them, with clicks and keys, and what
// they show is read from them and from the messages.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The extension, as the `ember-inspector` package on npm holds it built
// (`dist/chrome`, the directory that the Chrome Web Store package is made
// of). `integrity` is what the registry records for the tarball.
export const INSPECTOR = {
  version: '4.17.0',
  tarball: 'https://registry.npmjs.org/ember-inspector/-/ember-inspector-4.17.0.tgz',
  integrity:
    'sha512-wRV2xA/C9FeokwKXoD09HKcL9qlPNXg4A58+Vmo3epffk4t+QwiipOwESM2pxjjC5y4ta8qb/X+x5m8Ke/8EUA==',
};
// The directory of the panes that `devtools.js` of that version opens.
const PANES = 'panes-3-16-0';

// Downloads the tarball, checks it against `integrity` and unpacks the
// extension into a new directory, which it returns. Throws when the download
// fails, when the tarball is another one, or when the extension is not the
// version above.
export async function fetchInspector() {
  let response;
  try {
    response = await fetch(INSPECTOR.tarball);
  } catch (error) {
    throw new Error(`Ember Inspector: ${INSPECTOR.tarball} could not be downloaded (${error})`, {
      cause: error,
    });
  }
  if (!response.ok) {
    throw new Error(
      `Ember Inspector: ${INSPECTOR.tarball} could not be downloaded (HTTP ${response.status})`
    );
  }
  const tarball = Buffer.from(await response.arrayBuffer());
  const integrity = `sha512-${createHash('sha512').update(tarball).digest('base64')}`;
  if (integrity !== INSPECTOR.integrity) {
    throw new Error(
      `Ember Inspector: ${INSPECTOR.tarball} is not the tarball of ${INSPECTOR.version} (${integrity}, not ${INSPECTOR.integrity})`
    );
  }
  const dir = mkdtempSync(join(tmpdir(), 'ember-inspector-'));
  const file = join(dir, 'ember-inspector.tgz');
  writeFileSync(file, tarball);
  const r = spawnSync('tar', ['-xzf', file, '-C', dir, 'package/dist/chrome'], {
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    throw new Error(`Ember Inspector: the tarball could not be unpacked: ${r.stderr}`);
  }
  const extension = join(dir, 'package/dist/chrome');
  const manifest = JSON.parse(readFileSync(join(extension, 'manifest.json'), 'utf8'));
  if (manifest.version !== INSPECTOR.version || !existsSync(join(extension, PANES))) {
    throw new Error(
      `Ember Inspector: the tarball holds the extension ${manifest.version} without ${PANES}/, not ${INSPECTOR.version}`
    );
  }
  return extension;
}

// What the panel reads of DevTools, and a record of the messages of its
// ports. Runs in the page of the panel before its scripts.
function panelSetup(tabId) {
  const log = (window.__inspector = { received: [], sent: [], evaluated: [] });
  chrome.devtools = {
    inspectedWindow: {
      tabId,
      eval(code, callback) {
        log.evaluated.push(String(code));
        callback?.(true);
      },
      reload() {},
    },
    network: { onNavigated: { addListener() {} } },
    panels: { themeName: 'default', openResource() {} },
  };
  const connect = chrome.runtime.connect.bind(chrome.runtime);
  chrome.runtime.connect = (...args) => {
    const port = connect(...args);
    const post = port.postMessage.bind(port);
    port.postMessage = (message) => {
      log.sent.push(message);
      return post(message);
    };
    port.onMessage.addListener((message) => log.received.push(message));
    return port;
  };
}

// Drives the Inspector over the starter app at `url` (with the files of the
// guide's Ember Inspector section) and returns what it showed, part by part
// (`failed`: the part that could not be finished, when there is one).
// `development`: the app is a development build, where a deprecation is
// reported. `treeOnly`: up to the component tree.
export async function inspect(url, extension, { development, treeOnly = false }) {
  const { chromium } = await import('playwright');
  const profile = mkdtempSync(join(tmpdir(), 'ember-inspector-profile-'));
  // Extensions need the new headless mode, which is the `chromium` channel.
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  context.setDefaultTimeout(8000);
  // `took`: the milliseconds each part took.
  const seen = { took: {} };
  let last = Date.now();
  const part = (name) => {
    seen.took[name] = Date.now() - last;
    last = Date.now();
  };
  // A part of the session with the panel. When one cannot be finished (a
  // row or a value that does not come), `failed` says which and why, and
  // the ones after it are left out: `seen` has what was seen until then.
  const use = async (name, steps) => {
    if (seen.failed !== undefined) return;
    try {
      await steps();
    } catch (error) {
      seen.failed = `${name}: ${String(error.message ?? error)
        .split('\n')
        .slice(0, 3)
        .join(' ')}`;
      seen.shown = await shown();
    }
    part(name);
  };
  // What the page shows when a part cannot be finished: where it is, what the
  // router says, the document, the render tree, how often the document was
  // loaded (a reload by the dev server is a second load) and the last
  // messages of its console. Set once the page is open.
  let shown = async () => null;
  try {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker', { timeout: 30_000 });
    const extensionId = worker.url().split('/')[2];
    seen.extension = await worker.evaluate(() => chrome.runtime.getManifest().version);

    // ---------------------------------------------------------- the app
    // The errors and warnings of the page's console, and what the page throws.
    const app = await context.newPage();
    seen.console = [];
    app.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') {
        seen.console.push(
          `${m.type()}: ${m.text().split('\n').slice(0, 3).join(' / ').slice(0, 300)}`
        );
      }
    });
    app.on('pageerror', (e) =>
      seen.console.push(`uncaught: ${String(e.stack || e).slice(0, 300)}`)
    );
    const loads = [];
    const messages = [];
    const started = Date.now();
    app.on('load', () => loads.push(Date.now() - started));
    app.on('console', (m) => {
      messages.push(`${Date.now() - started} ${m.type()}: ${m.text().split('\n')[0].slice(0, 160)}`);
      if (messages.length > 12) messages.shift();
    });
    shown = async () => {
      let page;
      try {
        page = await app.evaluate(async () => {
          const listed = globalThis.emberInspectorApps?.[0];
          const application = listed?.app;
          const instance =
            application?.__deprecatedInstance__ ?? [...(application?._applicationInstances ?? [])][0];
          let route = null;
          let tree = null;
          try {
            const router = instance?.lookup('service:router');
            route = router ? `${router.currentRouteName} ${router.currentURL}` : null;
          } catch (error) {
            route = `error: ${error}`;
          }
          try {
            const { Debug } = await listed.loadCompatInspector();
            const names = (nodes) =>
              nodes
                .map((node) =>
                  node.children.length > 0
                    ? `${node.type}:${node.name}(${names(node.children)})`
                    : `${node.type}:${node.name}`
                )
                .join(',');
            tree = names(Debug.captureRenderTree(instance)).slice(0, 800);
          } catch (error) {
            tree = `error: ${error}`;
          }
          return {
            url: location.href,
            route,
            tree,
            body: document.body.innerHTML.replace(/\s+/g, ' ').slice(0, 1200),
          };
        });
      } catch (error) {
        page = { error: String(error.message ?? error).split('\n')[0] };
      }
      return { ...page, loads, messages };
    };
    await app.goto(url, { waitUntil: 'load' });
    await app.waitForSelector('[data-test-count]', { timeout: 30_000 });
    const text = (selector) =>
      app.evaluate((s) => document.querySelector(s)?.textContent.trim() ?? null, selector);
    const waitText = (selector, expected) =>
      app
        .waitForFunction(
          ([s, e]) => document.querySelector(s)?.textContent.trim() === e,
          [selector, expected],
          { timeout: 5000 }
        )
        .then(
          () => expected,
          () => text(selector)
        );
    // The highlight and the tooltip that `ember_debug` draws over the page,
    // and where the elements from `first` to `last` are.
    const highlighted = (first, last = first) =>
      app.evaluate(
        ([from, to]) => {
          const box = (rect) =>
            rect ? [rect.left, rect.top, rect.width, rect.height].map(Math.round) : null;
          const shown = (selector) => {
            const element = document.querySelector(selector);
            return element && getComputedStyle(element).display !== 'none' ? element : null;
          };
          const range = document.createRange();
          range.setStartBefore(document.querySelector(from));
          range.setEndAfter(document.querySelector(to));
          return {
            highlight: box(shown('[id^="ember-inspector-highlight-"]')?.getBoundingClientRect()),
            tooltip:
              shown('[id^="ember-inspector-tooltip-"]')
                ?.querySelector('.ember-inspector-tooltip-title')
                ?.innerText.trim() ?? null,
            elements: box(range.getBoundingClientRect()),
          };
        },
        [first, last]
      );

    // What the extension made of the page: the script that runs before the
    // page's own, the content script, and the icon of the tab.
    seen.page = await app.evaluate(async () => ({
      debugRenderTree: globalThis.EmberENV?._DEBUG_RENDER_TREE ?? null,
      contentScript: document.documentElement.dataset.emberExtension ?? null,
      apps: globalThis.emberInspectorApps?.length ?? 0,
      ember:
        (await globalThis.emberInspectorApps?.[0]?.loadCompatInspector())?.VERSION.default ?? null,
    }));
    const tabId = await worker.evaluate(async (prefix) => {
      const tabs = await chrome.tabs.query({});
      return tabs.find((tab) => tab.url?.startsWith(prefix))?.id ?? null;
    }, url);
    // The title of the extension's icon for the tab, once it names a library.
    seen.title = null;
    for (let i = 0; i < 40 && tabId !== null; i++) {
      seen.title = await worker.evaluate((id) => chrome.action.getTitle({ tabId: id }), tabId);
      if (!/not running Ember/.test(seen.title)) break;
      await new Promise((done) => setTimeout(done, 250));
    }

    part('page');

    // ---------------------------------------------------------- the panel
    // In a window of its own, as DevTools is when it is not docked: a tab
    // behind another one is not painted and runs its timers once a second,
    // and both the app and the panel are used here.
    const opened = context.waitForEvent('page');
    const session = await context.newCDPSession(app);
    await session.send('Target.createTarget', { url: 'about:blank', newWindow: true });
    const panel = await opened;
    await panel.addInitScript(panelSetup, tabId);
    await panel.goto(`chrome-extension://${extensionId}/${PANES}/index.html`);

    const pause = (ms) => new Promise((done) => setTimeout(done, ms));
    // What `read` returns once `test` accepts it, or what it returns when
    // the time is up.
    const eventually = async (read, test, timeout = 5000) => {
      const deadline = Date.now() + timeout;
      for (;;) {
        const value = await read();
        if (test(value) || Date.now() > deadline) return value;
        await pause(100);
      }
    };
    const mark = () => panel.evaluate(() => window.__inspector.received.length);
    // The first message of `type` after `since` that `test` accepts, or
    // undefined when none comes.
    const received = (type, since = 0, test = () => true, timeout = 5000) =>
      eventually(
        async () =>
          (
            await panel.evaluate(
              ([t, s]) => window.__inspector.received.slice(s).filter((m) => m?.type === t),
              [type, since]
            )
          ).find(test),
        (message) => message !== undefined,
        timeout
      );
    const sent = (type) =>
      panel.evaluate((t) => window.__inspector.sent.filter((m) => m?.type === t), type);
    const pane = async (hash) => {
      const since = await mark();
      await panel.evaluate((h) => {
        location.hash = h;
      }, hash);
      return since;
    };
    const texts = (selector) =>
      panel.evaluate(
        (s) =>
          [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()),
        selector
      );
    // The rows of the component tree (the object inspector lists the parents
    // of a component with such rows too): the name each one shows and the
    // arguments and attributes it shows as strings, but the ones that Ember
    // gives a link.
    const TREE = '.split-main .component-tree-item';
    const treeRows = () =>
      panel.evaluate(
        (selector) =>
          [...document.querySelectorAll(selector)]
            .filter((row) => row.querySelector('.component-name'))
            .map((row) =>
              [
                row.querySelector('.component-name').innerText.trim(),
                ...[...row.querySelectorAll('.arg-token')]
                  .map((arg) => arg.innerText.replace(/\s+/g, ''))
                  .filter((arg) => /^@?[\w-]+="/.test(arg) && !/^(id|class|href)=/.test(arg)),
              ].join(' ')
            ),
        TREE
      );
    const hasButton = (rows) => rows.some((row) => row.startsWith('button '));
    // The row of the component whose template has the element with
    // `attribute`: the one before the row of that element.
    const rowOfComponentWith = async (attribute) => {
      const index = await panel.evaluate(
        ([selector, a]) =>
          [...document.querySelectorAll(selector)].findIndex((row) => row.innerText.includes(a)),
        [TREE, attribute]
      );
      return panel.locator(TREE).nth(index - 1);
    };
    // The object inspector of the panel: the name it shows and its rows.
    const objectShown = async () => ({
      name: (await texts('.split-panel-hd code.font-bold'))[0] ?? null,
      properties: await panel.evaluate(() =>
        [...document.querySelectorAll('.mixin-property')].map(
          (row) =>
            `${row.querySelector('.mixin-property-name')?.innerText.trim()}: ${row.querySelector('.mixin-property-value')?.innerText.trim()}`
        )
      ),
    });
    const edit = async (property, value) => {
      const row = panel.locator('.mixin-property', {
        has: panel.locator('.mixin-property-name', {
          hasText: new RegExp(`^\\s*${property}\\s*$`),
        }),
      });
      await row.first().locator('.mixin-property-value').click();
      const field = panel.locator('.mixin-property-value-txt');
      await field.fill(value);
      await field.press('Enter');
    };
    // The groups of an object that `ember_debug` sent, with their properties.
    const groupsOf = (message) =>
      (message?.details ?? []).map((group) => ({
        name: group.name,
        properties: group.properties.map((p) => p.name),
      }));
    // A click in the page ends the selection that a pinned component holds
    // and goes no further: the Escape key ends it first.
    const unpin = () => app.keyboard.press('Escape');

    seen.booted = await panel.waitForSelector('.split', { timeout: 20_000 }).then(
      () => true,
      () => false
    );
    if (!seen.booted) {
      seen.panelText = (await panel.evaluate(() => document.body.innerText)).slice(0, 300);
      return seen;
    }
    seen.applicationBooted =
      (await received('general:applicationBooted', 0, (m) => m.booted === true))?.booted ?? null;

    // ---------------------------------------------------------- Components
    part('panel');
    await pane('#/component-tree');
    seen.tree = await eventually(treeRows, hasButton);
    part('tree');
    if (treeOnly) return seen;

    // A row of the tree: the component's elements are highlighted in the
    // page, and the component is in the object inspector.
    await use('component', async () => {
      const since = await mark();
      const row = await rowOfComponentWith('data-test-increment');
      await row.locator('.component-name').click();
      const object = await received('objectInspector:updateObject', since);
      seen.counter = {
        ...(await eventually(
          () => highlighted('[data-test-count]', '[data-test-increment]'),
          ({ highlight }) => highlight !== null,
          3000
        )),
        object: object ? { name: object.name, groups: groupsOf(object).slice(0, 2) } : null,
        shown: await objectShown(),
      };
      // A value changed in the object inspector changes the page.
      await edit('count', '41');
      seen.counter.saved = (await sent('objectInspector:saveProperty')).map(
        ({ property, value }) => `${property}: ${value}`
      );
      seen.counter.edited = await waitText('[data-test-count]', 'Count: 41');
      // A change in the page changes the object inspector.
      await unpin();
      const before = await mark();
      await app.click('[data-test-increment]');
      const update = await received(
        'objectInspector:updateProperty',
        before,
        (m) => m.property === 'count'
      );
      seen.counter.clicked = await waitText('[data-test-count]', 'Count: 42');
      seen.counter.updated = update ? `${update.property}: ${update.value?.inspect}` : null;
      seen.counter.shownAfter = await eventually(
        async () => (await objectShown()).properties,
        (properties) => properties.includes('count: 42'),
        3000
      );
    });
    // An element of the page: with the Inspector's "select a component"
    // button on, the component under the pointer is highlighted, and a click
    // selects it in the tree and opens it in the object inspector.
    await use('pick', async () => {
      const since = await mark();
      await panel.locator('.toolbar-icon-button').first().click();
      const started = await received('view:startInspecting', since);
      await app.hover('[data-test-greeting]');
      const preview = await received('view:previewComponent', since);
      const hovered = await eventually(
        () => highlighted('[data-test-greeting]'),
        ({ highlight }) => highlight !== null,
        3000
      );
      await app.click('[data-test-greeting]');
      const pinned = await received('view:inspectComponent', since);
      const object = await received('objectInspector:updateObject', since);
      const rows = await eventually(
        () => texts(`${TREE}.component-tree-item-pinned`),
        (pinnedRows) => pinnedRows.length > 0,
        3000
      );
      seen.picked = {
        started: started !== undefined,
        ...hovered,
        same: preview !== undefined && pinned !== undefined && preview.id === pinned.id,
        row: rows[0]?.replace(/\s+/g, '') ?? null,
        object: object?.name ?? null,
      };
      await unpin();
    });
    // The tree follows the page to another route and back.
    await use('follow', async () => {
      await app.click('[data-test-link-about]');
      await app.waitForSelector('[data-test-about]');
      const about = await eventually(treeRows, (rows) => !hasButton(rows));
      await app.click('[data-test-link-index]');
      await app.waitForSelector('[data-test-count]');
      const back = await eventually(treeRows, hasButton);
      seen.treeFollows = { about, back };
    });
    // ---------------------------------------------------------- Routes
    await use('routes', async () => {
      const since = await pane('#/route-tree');
      const tree = await received('route:routeTree', since);
      const current = await received('route:currentRoute', since);
      const before = await mark();
      await app.click('[data-test-link-about]');
      await app.waitForSelector('[data-test-about]');
      const after = await received('route:currentRoute', before, (m) => m.name === 'about');
      seen.routes = {
        error: tree?.error ?? null,
        rows: (await texts('.js-route-tree-item')).length,
        current: current ? `${current.name} ${current.url}` : null,
        after: after ? `${after.name} ${after.url}` : null,
      };
      await app.click('[data-test-link-index]');
      await app.waitForSelector('[data-test-count]');
    });
    // ---------------------------------------------------------- Container
    await use('container', async () => {
      const since = await pane('#/container-types');
      const types = await received('container:types', since);
      const before = await pane('#/container-types/service');
      const instances = await received('container:instances', before);
      const opened = await mark();
      await panel
        .locator('.is-link', { hasText: /^\s*clicks\s*$/ })
        .first()
        .click();
      const object = await received('objectInspector:updateObject', opened);
      await eventually(
        objectShown,
        ({ properties }) => properties.some((property) => property.startsWith('total: ')),
        3000
      );
      seen.container = {
        types: (types?.types ?? []).map((type) => type.name).sort(),
        services: (instances?.instances ?? []).map((instance) => instance.fullName).sort(),
        object: object ? { name: object.name, groups: groupsOf(object).slice(0, 2) } : null,
        shown: await objectShown(),
      };
      await edit('total', '10');
      seen.container.edited = await waitText('[data-test-total]', 'Total: 10');
    });
    // ---------------------------------------------------------- Deprecations
    await use('deprecations', async () => {
      const since = await pane('#/deprecations');
      const watched = await received('deprecation:deprecationsAdded', since);
      const before = await mark();
      await app.evaluate(async () => {
        const { Debug } = await globalThis.emberInspectorApps[0].loadCompatInspector();
        Debug.deprecate('a deprecation for Ember Inspector', false, {
          id: 'inspector-check',
          until: '99.0.0',
          for: 'inspector-check',
          since: { available: '1.0.0', enabled: '1.0.0' },
        });
      });
      const added = development
        ? await received('deprecation:deprecationsAdded', before, (m) => m.deprecations.length > 0)
        : await received('deprecation:deprecationsAdded', before, () => true, 1000);
      if (added) {
        await eventually(
          () => texts('.js-deprecations'),
          (lists) => lists.length > 0,
          3000
        );
      }
      seen.deprecations = {
        watched: watched !== undefined,
        added: (added?.deprecations ?? []).map((d) => `${d.message} (${d.count})`),
        shown: (await texts('.js-deprecations')).length > 0,
        empty: (await texts('.js-page-refresh')).length > 0,
      };
    });
    // ---------------------------------------------------------- Render Performance
    await use('render', async () => {
      const since = await pane('#/render-tree');
      const watched = await received('render:profilesAdded', since);
      const before = await mark();
      await app.click('[data-test-link-about]');
      await app.waitForSelector('[data-test-about]');
      const added = await received('render:profilesAdded', before, (m) => m.profiles.length > 0);
      seen.render = {
        watched: watched !== undefined,
        profiles: (added?.profiles ?? []).flatMap((profile) =>
          profile.children.map((child) => `${profile.name} > ${child.name}`)
        ),
      };
      await app.click('[data-test-link-index]');
      await app.waitForSelector('[data-test-count]');
    });
    // ---------------------------------------------------------- Promises
    await use('promises', async () => {
      const since = await pane('#/promise-tree');
      const before = await mark();
      await received('promise:promisesUpdated', since);
      await app.click('[data-test-link-about]');
      await app.waitForSelector('[data-test-about]');
      const updated = await received('promise:promisesUpdated', before, (m) =>
        m.promises.some((promise) => /about/.test(promise.label ?? ''))
      );
      seen.promises = [
        ...new Set(
          (updated?.promises ?? [])
            .map((promise) => promise.label ?? '')
            .filter((label) => /about/.test(label))
        ),
      ].sort();
      await app.click('[data-test-link-index]');
      await app.waitForSelector('[data-test-count]');
    });
    // ---------------------------------------------------------- Data, Info
    await use('info', async () => {
      const since = await pane('#/data');
      seen.data = (await received('data:hasAdapter', since))?.hasAdapter ?? null;
      const before = await pane('#/info/libraries');
      const libraries = await received('general:libraries', before);
      seen.libraries = {
        sent: (libraries?.libraries ?? []).map((library) => `${library.name} ${library.version}`),
        shown: await eventually(
          () => texts('.js-library-row'),
          (rows) => rows.length > 0,
          3000
        ),
      };
    });
    return seen;
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
}
