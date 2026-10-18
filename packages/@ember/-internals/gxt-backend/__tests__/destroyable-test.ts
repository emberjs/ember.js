/**
 * Tests for the GXT compat destroyable.ts module.
 *
 * Covers: registerDestructor, destroy, isDestroyed, isDestroying,
 *         nested destruction, double-destroy idempotency.
 *
 * `destroy()` is @glimmer/destroyable's: an eager destructor runs at the call,
 * the others are scheduled in the run loop and run in registration order, a
 * child's before its parent's, and the destroyable is destroying at once and
 * destroyed when they have run.
 */
import { run } from '@ember/runloop';
import { runLoopSettled } from 'internal-test-helpers';

declare const QUnit: any;
// GXT-only suite: under the classic VM backend these exercise gxt-backend
// machinery that is intentionally inert there (the bridge registry reads
// null) — register the whole file as skipped in classic builds. The bare
// __GXT_MODE__ flag is inlined per build by replaceBuildConstant.
declare const __GXT_MODE__: boolean;
const gxtSuiteModule: any = __GXT_MODE__ ? QUnit.module : QUnit.module.skip;

gxtSuiteModule('Compat: destroyable.ts', function () {
  // -------------------------------------------------------- registerDestructor
  QUnit.module('registerDestructor()', function () {
    QUnit.test('registers a destructor that is called on destroy', async function (assert: any) {
      const { registerDestructor, destroy } = await import('../destroyable');
      let called = false;
      const obj = {};
      registerDestructor(obj, () => {
        called = true;
      });
      assert.notOk(called, 'not called before destroy');
      destroy(obj);
      assert.notOk(called, 'not called when destroy returns: it is scheduled');
      await runLoopSettled();
      assert.ok(called, 'called when the run loop has flushed');
    });

    QUnit.test('destructor receives the object as argument', async function (assert: any) {
      const { registerDestructor, destroy } = await import('../destroyable');
      let received: any = null;
      const obj = {};
      registerDestructor(obj, (o: any) => {
        received = o;
      });
      run(() => destroy(obj));
      assert.strictEqual(received, obj, 'destructor received the object');
    });

    QUnit.test('multiple destructors all run', async function (assert: any) {
      const { registerDestructor, destroy } = await import('../destroyable');
      const order: number[] = [];
      const obj = {};
      registerDestructor(obj, () => order.push(1));
      registerDestructor(obj, () => order.push(2));
      registerDestructor(obj, () => order.push(3));
      run(() => destroy(obj));
      assert.strictEqual(order.length, 3, 'all three destructors ran');
      assert.deepEqual(order, [1, 2, 3], 'destructors ran in registration order');
    });

    QUnit.test(
      'third argument (eager flag) does not break registration',
      async function (assert: any) {
        const { registerDestructor, destroy } = await import('../destroyable');
        let called = false;
        const obj = {};
        // Ember sometimes passes a boolean third arg; it must not be treated as a callback
        registerDestructor(
          obj,
          () => {
            called = true;
          },
          true
        );
        destroy(obj);
        assert.ok(called, 'an eager destructor runs when destroy is called');
      }
    );
  });

  // ----------------------------------------------------------------- destroy()
  QUnit.module('destroy()', function () {
    QUnit.test('marks the object as destroyed', async function (assert: any) {
      const { registerDestructor, destroy, isDestroyed, isDestroying } =
        await import('../destroyable');
      const obj = {};
      registerDestructor(obj, () => {});
      assert.notOk(isDestroyed(obj), 'not destroyed before');
      destroy(obj);
      assert.ok(isDestroying(obj), 'destroying when destroy returns');
      assert.notOk(isDestroyed(obj), 'not destroyed yet when destroy returns');
      await runLoopSettled();
      assert.ok(isDestroyed(obj), 'destroyed when the run loop has flushed');
    });

    QUnit.test(
      'runs destructors when the run loop flushes, not at the call',
      async function (assert: any) {
        const { registerDestructor, destroy } = await import('../destroyable');
        let called = false;
        let calledAtReturn: boolean | null = null;
        const obj = {};
        registerDestructor(obj, () => {
          called = true;
        });
        run(() => {
          destroy(obj);
          calledAtReturn = called;
        });
        assert.false(calledAtReturn, 'the destructor had not run when destroy returned');
        assert.ok(called, 'the destructor ran when the run loop ended');
      }
    );
  });

  // -------------------------------------------------------------- isDestroyed()
  QUnit.module('isDestroyed()', function () {
    QUnit.test('returns false for a fresh object', async function (assert: any) {
      const { isDestroyed } = await import('../destroyable');
      assert.notOk(isDestroyed({}), 'fresh object is not destroyed');
    });

    QUnit.test(
      'returns false DURING willDestroy (destructor execution)',
      async function (assert: any) {
        const { registerDestructor, destroy, isDestroyed } = await import('../destroyable');
        let duringDestroy: boolean | null = null;
        const obj = {};
        registerDestructor(obj, () => {
          duringDestroy = isDestroyed(obj);
        });
        run(() => destroy(obj));
        assert.false(duringDestroy, 'isDestroyed is false while destructors are running');
        assert.ok(isDestroyed(obj), 'isDestroyed is true after destroy completes');
      }
    );
  });

  // ------------------------------------------------------------ isDestroying()
  QUnit.module('isDestroying()', function () {
    QUnit.test('returns false for a fresh object', async function (assert: any) {
      const { isDestroying } = await import('../destroyable');
      assert.notOk(isDestroying({}), 'fresh object is not destroying');
    });

    QUnit.test('returns true DURING destructor execution', async function (assert: any) {
      const { registerDestructor, destroy, isDestroying } = await import('../destroyable');
      let duringDestruction: boolean | null = null;
      const obj = {};
      registerDestructor(obj, () => {
        duringDestruction = isDestroying(obj);
      });
      run(() => destroy(obj));
      assert.true(duringDestruction, 'isDestroying is true during destruction');
    });

    QUnit.test('returns true after destroy completes', async function (assert: any) {
      const { registerDestructor, destroy, isDestroying } = await import('../destroyable');
      const obj = {};
      registerDestructor(obj, () => {});
      destroy(obj);
      // After destruction, GXT marks object as destroyed; isDestroying should still report true
      // (or at least isDestroyed is true, which the fallback picks up).
      const result = isDestroying(obj);
      assert.ok(result, 'isDestroying is true after destroy');
    });
  });

  // ---------------------------------------------------- nested destruction
  QUnit.module('nested destruction', function () {
    QUnit.test('destroying parent also destroys children', async function (assert: any) {
      const { registerDestructor, destroy, isDestroyed, associateDestroyableChild } =
        await import('../destroyable');
      let parentDestroyed = false;
      let childDestroyed = false;
      const parent = {};
      const child = {};

      associateDestroyableChild(parent, child);
      registerDestructor(parent, () => {
        parentDestroyed = true;
      });
      registerDestructor(child, () => {
        childDestroyed = true;
      });

      run(() => destroy(parent));

      assert.ok(parentDestroyed, 'parent destructor ran');
      assert.ok(childDestroyed, 'child destructor ran');
      assert.ok(isDestroyed(parent), 'parent is destroyed');
      assert.ok(isDestroyed(child), 'child is destroyed');
    });

    QUnit.test('grandchild is also destroyed', async function (assert: any) {
      const { registerDestructor, destroy, isDestroyed, associateDestroyableChild } =
        await import('../destroyable');
      const log: string[] = [];
      const grandparent = {};
      const parent = {};
      const child = {};

      associateDestroyableChild(grandparent, parent);
      associateDestroyableChild(parent, child);

      registerDestructor(grandparent, () => log.push('grandparent'));
      registerDestructor(parent, () => log.push('parent'));
      registerDestructor(child, () => log.push('child'));

      run(() => destroy(grandparent));

      assert.deepEqual(
        log,
        ['child', 'parent', 'grandparent'],
        "every destructor ran, a child's before its parent's"
      );
      assert.ok(isDestroyed(child), 'child isDestroyed is true');
    });
  });

  // --------------------------------------------------------- double-destroy
  QUnit.module('double-destroy', function () {
    QUnit.test('second destroy call is a no-op', async function (assert: any) {
      const { registerDestructor, destroy } = await import('../destroyable');
      let callCount = 0;
      const obj = {};
      registerDestructor(obj, () => {
        callCount++;
      });

      run(() => {
        destroy(obj);
        destroy(obj);
        destroy(obj);
      });

      assert.strictEqual(callCount, 1, 'destructor called exactly once');
    });
  });

  // ---------------------------------------- enableDestroyableTracking / assertDestroyablesDestroyed
  QUnit.module('tracking stubs', function () {
    QUnit.test('enableDestroyableTracking is a no-op function', async function (assert: any) {
      const { enableDestroyableTracking } = await import('../destroyable');
      if (typeof enableDestroyableTracking !== 'function') {
        // Production parity: upstream @glimmer/destroyable defines the
        // tracking helpers only in debug builds — undefined is the correct
        // production shape for the shim too.
        assert.strictEqual(enableDestroyableTracking, undefined, 'undefined in production');
        assert.ok(true, 'production shape matches upstream');
        return;
      }
      assert.strictEqual(typeof enableDestroyableTracking, 'function', 'is a function');
      enableDestroyableTracking(); // should not throw
      assert.ok(true, 'did not throw');
    });

    QUnit.test('assertDestroyablesDestroyed is a no-op function', async function (assert: any) {
      const { assertDestroyablesDestroyed } = await import('../destroyable');
      if (typeof assertDestroyablesDestroyed !== 'function') {
        // Production parity — see enableDestroyableTracking above.
        assert.strictEqual(assertDestroyablesDestroyed, undefined, 'undefined in production');
        assert.ok(true, 'production shape matches upstream');
        return;
      }
      assert.strictEqual(typeof assertDestroyablesDestroyed, 'function', 'is a function');
      assertDestroyablesDestroyed(); // should not throw
      assert.ok(true, 'did not throw');
    });
  });
});

export {};
