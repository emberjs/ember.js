# Memory snapshots (browser tests)

Find what the browser test suite keeps in memory.
The scripts run the tests in headless Chrome, take a V8 heap snapshot before the first test and after the last test, and print what keeps the new objects alive.

## Run

1. Build the tests in the repository root:

   ```sh
   pnpm vite build --mode development
   ```

2. Take the two snapshots. This runs the full suite, which takes about 4 minutes. The script prints progress every 10 seconds, and it prints each error that the page throws. Some tests throw errors on purpose, so a few `Page error:` lines are normal:

   ```sh
   node snapshot-tests.js /tmp/heap
   ```

3. Print what holds the new objects. This takes about 1 minute and about 8 GB of memory:

   ```sh
   node --max-old-space-size=12000 retainers.js /tmp/heap
   ```

To snapshot only some tests, give a QUnit query string as the second argument:

```sh
node snapshot-tests.js /tmp/heap 'filter=Helpers'
```

To print root paths for other classes, give a comma-separated list as the second argument:

```sh
node --max-old-space-size=12000 retainers.js /tmp/heap 'Router,Container'
```

Set `CHROME` to use a Chrome binary other than `google-chrome`. On macOS:

```sh
CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node snapshot-tests.js /tmp/heap
```

The scripts need Node 22.4 or later, for the global `WebSocket`.

## Read the output

`retainers.js` prints two parts:

- The new objects, grouped by the first object from the "before" snapshot that holds them. QUnit keeps a report for each test until the run ends, so the script shows that total on its own line.
- For each class: how many instances are alive, and the path from a GC root to the first few new ones.

The paths skip weak edges, WeakMap entries, and the console. Chrome keeps each value that a test logs, and that is not a leak in ember-source.

## The heap check in CI

`pnpm test` also prints the heap growth over the full suite, after `gc()`.
See `packages/internal-test-helpers/lib/ember-dev/setup-memory-check.ts`.
