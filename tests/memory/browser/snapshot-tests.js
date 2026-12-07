/**
 * Runs the browser tests in Chrome and writes two V8 heap snapshots:
 *
 * - `before.heapsnapshot`: after all test modules load, before the first test
 * - `after.heapsnapshot`: after the last test
 *
 * It reads the test build in the `dist/` folder of the repository root.
 * See README.md for the steps.
 */
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, rmSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../../../dist');
const SERVER_PORT = 4411;
const DEBUG_PORT = 9339;
const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
/**
 * On macOS, Chrome started through a symlink or wrapper finds the wrong app
 * folder, and its helper processes cannot load the Chrome framework.
 */
const CHROME =
  process.env.CHROME ??
  (process.platform === 'darwin' && existsSync(MAC_CHROME) ? MAC_CHROME : 'google-chrome');
const LOAD_TIMEOUT = 120_000;
const PROGRESS_INTERVAL = 10_000;
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.map': 'application/json',
};

const [outDir, query = ''] = process.argv.slice(2);

if (!outDir) {
  throw new Error('Usage: node snapshot-tests.js <out-dir> [query string]');
}

if (!existsSync(join(DIST, 'index.html'))) {
  throw new Error(
    `No test build in ${DIST}. Run \`pnpm vite build --mode development\` in the repository root.`
  );
}

await mkdir(outDir, { recursive: true });

/**
 * The page asks for `/testem.js` after all test modules ran, and starts
 * QUnit when that request ends.
 *
 * The server holds that request until the "before" snapshot exists.
 */
let startTests;
let testsMayStart = new Promise((resolve) => (startTests = resolve));

let server = createServer(async (request, response) => {
  let path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);

  if (path === '/testem.js') {
    await testsMayStart;
    response.writeHead(404).end();
    return;
  }

  try {
    let body = await readFile(join(DIST, path === '/' ? '/index.html' : path));
    response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(SERVER_PORT, '127.0.0.1');

/**
 * On macOS the temp folder is behind the `/var` symlink, and Chrome's
 * sandbox then blocks reads from the profile.
 */
let profile = await realpath(await mkdtemp(join(tmpdir(), 'ember-heap-')));
let chrome = spawn(
  CHROME,
  [
    '--headless',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    /** The heap does not need a GPU, and a failed GPU process stops Chrome. */
    '--disable-gpu',
    /**
     * Headless Chrome treats the page as in the background and delays its
     * timers. Tests that wait for a timer then take seconds each.
     */
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--js-flags=--expose-gc',
    '--enable-precise-memory-info',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] }
);

/**
 * Chrome stops when its stderr pipe is full, so the script reads it.
 * The last lines go into the error message if Chrome exits.
 */
let chromeLog = [];
chrome.stderr.setEncoding('utf8').on('data', (text) => {
  for (let line of text.split('\n')) {
    if (line.trim()) {
      chromeLog.push(line);
    }
  }

  chromeLog = chromeLog.slice(-20);
});

/** Without these, a Chrome that does not start leaves the script waiting. */
let chromeExited = new Promise((resolve, reject) => {
  chrome.once('error', (error) =>
    reject(
      new Error(
        `Cannot start ${CHROME}: ${error.message}. Set CHROME to the path of a Chrome binary.`
      )
    )
  );
  chrome.once('exit', (code, signal) =>
    reject(
      new Error(
        `${CHROME} exited (code ${code}, signal ${signal}) before the snapshots were done. ` +
          `Last Chrome output:\n${chromeLog.join('\n')}`
      )
    )
  );
});
chromeExited.catch(fail);

console.log(`Starting ${CHROME}`);
let page = await findPage().catch(fail);
let socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => socket.addEventListener('open', resolve));

let lastId = 0;
let pending = new Map();
let snapshotFile;

socket.addEventListener('message', (event) => {
  let message = JSON.parse(event.data);

  if (message.id) {
    pending.get(message.id)(message);
    pending.delete(message.id);
  } else if (message.method === 'HeapProfiler.addHeapSnapshotChunk') {
    snapshotFile.write(message.params.chunk);
  } else if (message.method === 'Runtime.exceptionThrown') {
    let { exception, text } = message.params.exceptionDetails;
    console.error(`Page error: ${(exception?.description ?? text).split('\n')[0]}`);
  } else if (message.method === 'Page.javascriptDialogOpening') {
    /** An open dialog blocks the page, and every later command waits for it. */
    console.error(`Page dialog (closed): ${message.params.message}`);
    send('Page.handleJavaScriptDialog', { accept: false });
  }
});

await send('HeapProfiler.enable');
await send('Runtime.enable');
await send('Page.enable');
console.log('Loading the test modules');
await send('Page.navigate', {
  url: `http://127.0.0.1:${SERVER_PORT}/index.html?${query}`,
});

let loadStart = Date.now();

while (!(await evaluate(`!!document.querySelector('script[src$="/testem.js"]')`))) {
  if (Date.now() - loadStart > LOAD_TIMEOUT) {
    fail(
      new Error(
        `The test modules did not finish loading in ${LOAD_TIMEOUT / 1000} s. ` +
          `Check the page errors above, and build the tests in the repository root first.`
      )
    );
  }

  await new Promise((resolve) => setTimeout(resolve, 500));
}

await evaluate('window.__testsDone = new Promise((resolve) => QUnit.done(resolve)); true');
await snapshot('before.heapsnapshot');
startTests();
console.log('Running the tests');

let progress = setInterval(async () => {
  let status = await evaluate(
    `JSON.stringify({ assertions: QUnit.config.stats.all, test: QUnit.config.current?.testName, module: QUnit.config.current?.module?.name })`
  ).catch(() => null);

  if (status) {
    let { assertions, module, test } = JSON.parse(status);
    console.log(`  ${assertions} assertions, now in: ${module ?? ''}: ${test ?? ''}`);
  }
}, PROGRESS_INTERVAL);

let result = await evaluate('window.__testsDone.then((details) => JSON.stringify(details))');
clearInterval(progress);
console.log(`Tests done: ${result}`);
await snapshot('after.heapsnapshot');

socket.close();
chrome.removeAllListeners('exit');
chrome.kill();
await new Promise((resolve) => chrome.once('exit', resolve));
server.close();
/** Chrome helper processes can still write to the profile after Chrome exits. */
await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

function fail(error) {
  console.error(error.message);
  chrome.kill();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  process.exit(1);
}

async function findPage() {
  let start = Date.now();

  while (Date.now() - start < 30_000) {
    try {
      let response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      let targets = await response.json();
      let target = targets.find((target) => target.type === 'page');

      if (target) {
        return target;
      }
    } catch {
      /** Chrome is still starting. */
    }

    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  throw new Error(`${CHROME} did not open its debugging port ${DEBUG_PORT} in 30 s.`);
}

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    let id = ++lastId;

    pending.set(id, (message) => {
      if (message.error) {
        reject(new Error(`${method}: ${message.error.message}`));
      } else {
        resolve(message.result);
      }
    });

    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  let { result, exceptionDetails } = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });

  if (exceptionDetails) {
    throw new Error(exceptionDetails.text);
  }

  return result.value;
}

/**
 * A snapshot of the full test suite is larger than the longest string V8
 * allows, so the chunks go to the file as they arrive.
 */
async function snapshot(name) {
  console.log(`Taking ${name}`);
  await send('HeapProfiler.collectGarbage');

  snapshotFile = createWriteStream(join(outDir, name));
  await send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  await new Promise((resolve) => snapshotFile.end(resolve));

  let used = await evaluate('performance.memory.usedJSHeapSize');
  console.log(`${name}: ${(used / 1024 / 1024).toFixed(2)} MB used JS heap`);
}
