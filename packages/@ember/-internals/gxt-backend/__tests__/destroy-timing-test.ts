/**
 * When `destroy()` of `@ember/destroyable` runs destructors (GXT_MODE and the
 * native backend).
 *
 * Glimmer semantics (@glimmer/destroyable): `destroy()` schedules the
 * destructors in the run loop, where they run in registration order, the same
 * inside and outside a run loop. The destroyable is destroying when
 * `destroy()` returns and destroyed once its destructors have run. (An eager
 * destructor, which runs at the call, is not part of `@ember/destroyable`:
 * its `registerDestructor` takes no third argument.)
 */
import { moduleFor, AbstractTestCase, runLoopSettled } from 'internal-test-helpers';
import { destroy, isDestroyed, isDestroying, registerDestructor } from '@ember/destroyable';
import { run } from '@ember/runloop';

function destroyable(log: number[]): object {
  let object = {};
  registerDestructor(object, () => log.push(1));
  registerDestructor(object, () => log.push(2));
  registerDestructor(object, () => log.push(3));
  return object;
}

moduleFor(
  'GXT destroy(): when destructors run',
  class extends AbstractTestCase {
    async ['@test outside a run loop: no destructor at the call, all of them later, in registration order'](
      assert: QUnit['assert']
    ) {
      let log: number[] = [];
      let object = destroyable(log);

      destroy(object);
      assert.deepEqual(log, [], 'when destroy returns');
      assert.true(isDestroying(object), 'destroying when destroy returns');
      assert.false(isDestroyed(object), 'not destroyed yet when destroy returns');

      await runLoopSettled();
      assert.deepEqual(log, [1, 2, 3], 'when the run loop has flushed');
      assert.true(isDestroying(object), 'still destroying');
      assert.true(isDestroyed(object), 'destroyed when the run loop has flushed');
    }

    ['@test in a run loop: no destructor at the call, all of them when it ends, in registration order'](
      assert: QUnit['assert']
    ) {
      let log: number[] = [];
      let object = destroyable(log);

      run(() => {
        destroy(object);
        assert.deepEqual(log, [], 'when destroy returns');
        assert.true(isDestroying(object), 'destroying when destroy returns');
        assert.false(isDestroyed(object), 'not destroyed yet when destroy returns');
      });

      assert.deepEqual(log, [1, 2, 3], 'when the run loop has ended');
      assert.true(isDestroyed(object), 'destroyed when the run loop has ended');
    }
  }
);
