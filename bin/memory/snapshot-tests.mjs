/* eslint-disable no-console */
/* eslint-disable n/no-unsupported-features/node-builtins -- needs Node 22.4+ for WebSocket */
/**
 * Runs the browser tests in Chrome and writes two V8 heap snapshots:
 *
 * - `before.heapsnapshot`: after all test modules load, before the first test
 * - `after.heapsnapshot`: after the last test
 *
 * Usage:
 *
 *   pnpm vite build --mode development
 *   node bin/memory/snapshot-tests.mjs <out-dir> [query string]
 *   node bin/memory/retainers.mjs <out-dir>
 *
 * Set `CHROME` to use a Chrome binary other than `google-chrome`.
 */
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../../dist');
const SERVER_PORT = 4411;
const DEBUG_PORT = 9339;
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.map': 'application/json',
};

const [outDir, query = ''] = process.argv.slice(2);

if (!outDir) {
  throw new Error('Usage: node bin/memory/snapshot-tests.mjs <out-dir> [query string]');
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

let profile = await mkdtemp(join(tmpdir(), 'ember-heap-'));
let chrome = spawn(process.env.CHROME ?? 'google-chrome', [
  '--headless',
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--js-flags=--expose-gc',
  '--enable-precise-memory-info',
  'about:blank',
]);

let page = await findPage();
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
  }
});

await send('HeapProfiler.enable');
await send('Page.navigate', {
  url: `http://127.0.0.1:${SERVER_PORT}/index.html?${query}`,
});

while (!(await evaluate(`!!document.querySelector('script[src$="/testem.js"]')`))) {
  await new Promise((resolve) => setTimeout(resolve, 500));
}

await evaluate('window.__testsDone = new Promise((resolve) => QUnit.done(resolve)); true');
await snapshot('before.heapsnapshot');
startTests();

let result = await evaluate('window.__testsDone.then((details) => JSON.stringify(details))');
console.log(`Tests done: ${result}`);
await snapshot('after.heapsnapshot');

socket.close();
chrome.kill();
await new Promise((resolve) => chrome.once('exit', resolve));
server.close();
await rm(profile, { recursive: true, force: true });

async function findPage() {
  for (;;) {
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
  await send('HeapProfiler.collectGarbage');

  snapshotFile = createWriteStream(join(outDir, name));
  await send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  await new Promise((resolve) => snapshotFile.end(resolve));

  let used = await evaluate('performance.memory.usedJSHeapSize');
  console.log(`${name}: ${(used / 1024 / 1024).toFixed(2)} MB used JS heap`);
}
