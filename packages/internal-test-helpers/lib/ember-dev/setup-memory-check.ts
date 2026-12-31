declare global {
  /** Exists only when Chrome runs with `--js-flags=--expose-gc` (see testem.cjs). */
  var gc: (() => void) | undefined;

  interface Performance {
    /** Chrome only. Exact only with `--enable-precise-memory-info`. */
    memory?: { usedJSHeapSize: number };
  }
}

/**
 * A WeakRef keeps its target alive until the current task ends.
 *
 * FinalizationRegistry callbacks free more memory in a later task.
 *
 * So each gc() runs in a new task.
 */
async function collectedHeapSize(): Promise<number> {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    globalThis.gc!();
  }

  return performance.memory!.usedJSHeapSize;
}

function megabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/**
 * Measures the heap after gc() before the first test,
 * and again after the last test.
 *
 * Growth between the two is memory that the tests did not release.
 *
 * Call this after all test modules are loaded, so that the memory check
 * runs last.
 */
export default function setupMemoryCheck() {
  if (typeof globalThis.gc !== 'function' || !performance.memory) {
    return;
  }

  let before = 0;
  let testCount = 0;

  QUnit.begin(async () => {
    before = await collectedHeapSize();
  });

  QUnit.testDone(() => {
    testCount++;
  });

  QUnit.module('Memory', function () {
    QUnit.test('the heap after all tests', async function (assert) {
      let after = await collectedHeapSize();
      let growth = after - before;
      let message = [
        `before: ${megabytes(before)}`,
        `after: ${megabytes(after)}`,
        `growth: ${megabytes(growth)}`,
        `per test: ${(growth / Math.max(testCount, 1) / 1024).toFixed(2)} KB (${testCount} tests)`,
      ].join(', ');

      /* eslint-disable-next-line no-console */
      console.log(`[memory] ${message}`);
      assert.ok(true, message);
    });
  });
}
