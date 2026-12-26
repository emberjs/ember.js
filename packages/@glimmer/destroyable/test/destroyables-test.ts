import { DEBUG } from '@glimmer/env';
import { unwrap } from '@glimmer/debug-util';
import {
  _hasDestroyableChildren,
  assertDestroyablesDestroyed,
  associateDestroyableChild,
  destroy,
  destroyChildren,
  enableDestroyableTracking,
  isDestroyed,
  isDestroying,
  registerDestructor,
  unregisterDestructor,
} from '@glimmer/destroyable';

import { run } from '@ember/runloop';

const { module, test } = QUnit;

let destroyQueue: (() => void)[] = [];
let destroyedQueue: (() => void)[] = [];

function flush() {
  run(() => {
    destroyQueue.forEach((fn) => fn());
    destroyedQueue.forEach((fn) => fn());

    destroyQueue = [];
    destroyedQueue = [];
  });
}

module('Destroyables', (hooks) => {
  hooks.afterEach((assert) => {
    assert.strictEqual(destroyQueue.length, 0, 'destruction flushed');
  });

  test('standard destructors work', (assert) => {
    const destroyable = {};
    let count = 0;

    registerDestructor(destroyable, () => count++);

    assert.false(isDestroying(destroyable), 'not destroying at first');
    assert.false(isDestroyed(destroyable), 'not destroyed at first');

    destroy(destroyable);

    assert.true(isDestroying(destroyable), 'destroying immediately after destroy() called');
    assert.false(isDestroyed(destroyable), 'not destroyed immediately after destroy()');
    assert.strictEqual(count, 0, 'count has not increased');

    flush();

    assert.true(isDestroying(destroyable), 'still destroying after flush');
    assert.true(isDestroyed(destroyable), 'destroyed after flush');
    assert.strictEqual(count, 1, 'destructor was run');
  });

  test('destructors work with functions', (assert) => {
    const destroyable = () => {};
    let count = 0;

    registerDestructor(destroyable, () => count++);

    assert.false(isDestroying(destroyable), 'not destroying at first');
    assert.false(isDestroyed(destroyable), 'not destroyed at first');

    destroy(destroyable);

    assert.true(isDestroying(destroyable), 'destroying immediately after destroy() called');
    assert.false(isDestroyed(destroyable), 'not destroyed immediately after destroy()');
    assert.strictEqual(count, 0, 'count has not increased');

    flush();

    assert.true(isDestroying(destroyable), 'still destroying after flush');
    assert.true(isDestroyed(destroyable), 'destroyed after flush');
    assert.strictEqual(count, 1, 'destructor was run');
  });

  test('can register multiple destructors', (assert) => {
    const destroyable = {};
    let count = 0;

    registerDestructor(destroyable, () => count++);
    registerDestructor(destroyable, () => count++);

    assert.false(isDestroying(destroyable), 'not destroying at first');
    assert.false(isDestroyed(destroyable), 'not destroyed at first');

    destroy(destroyable);

    assert.true(isDestroying(destroyable), 'destroying immediately after destroy() called');
    assert.false(isDestroyed(destroyable), 'not destroyed immediately after destroy()');
    assert.strictEqual(count, 0, 'count has not increased');

    flush();

    assert.true(isDestroying(destroyable), 'still destroying after flush');
    assert.true(isDestroyed(destroyable), 'destroyed after flush');
    assert.strictEqual(count, 2, 'both destructors were run');
  });

  test('destruction only happens once', (assert) => {
    const destroyable = {};
    let count = 0;

    registerDestructor(destroyable, () => count++);

    destroy(destroyable);
    flush();

    assert.true(isDestroying(destroyable), 'destroying after flush');
    assert.true(isDestroyed(destroyable), 'destroyed after flush');
    assert.strictEqual(count, 1, 'destructor was run');

    destroy(destroyable);
    flush();

    assert.true(isDestroying(destroyable), 'destroying after second flush');
    assert.true(isDestroyed(destroyable), 'destroyed after second flush');
    assert.strictEqual(count, 1, 'destructor was not run again');
  });

  test('eager destructors work', (assert) => {
    const destroyable = {};
    let count = 0;

    registerDestructor(destroyable, () => count++, true);

    destroy(destroyable);

    assert.true(isDestroying(destroyable), 'destroying immediately after destroy() called');
    assert.false(isDestroyed(destroyable), 'not destroyed immediately after destroy()');
    assert.strictEqual(count, 1, 'count has increased, eager destructor run');

    flush();

    assert.true(isDestroying(destroyable), 'destroying after flush');
    assert.true(isDestroyed(destroyable), 'destroyed after flush');
    assert.strictEqual(count, 1, 'destructor was not run again');
  });

  test('can unregister a destructor', (assert) => {
    const destroyable = {};
    let count = 0;

    const destructor = registerDestructor(destroyable, () => count++);
    unregisterDestructor(destroyable, destructor);

    destroy(destroyable);
    flush();

    assert.strictEqual(count, 0, 'destructor was not called');
  });

  test('can associate destroyable children', (assert) => {
    const parent = {};
    const child = {};

    associateDestroyableChild(parent, child);
    registerDestructor(parent, () => assert.step('parent'));
    registerDestructor(child, () => assert.step('child'));

    assert.false(isDestroying(parent), 'parent not destroying at first');
    assert.false(isDestroyed(parent), 'parent not destroyed at first');

    assert.false(isDestroying(child), 'child not destroying at first');
    assert.false(isDestroyed(child), 'child not destroyed at first');

    destroy(parent);

    assert.true(isDestroying(parent), 'parent destroying immediately after destroy() called');
    assert.false(isDestroyed(parent), 'parent not destroyed immediately after destroy()');

    assert.true(isDestroying(child), 'child destroying immediately after destroy() called');
    assert.false(isDestroyed(child), 'child not destroyed immediately after destroy()');

    assert.verifySteps([], 'nothing destroyed yet');

    flush();

    assert.true(isDestroying(parent), 'parent still destroying after flush');
    assert.true(isDestroyed(parent), 'parent destroyed after flush');

    assert.true(isDestroying(child), 'child still destroying after flush');
    assert.true(isDestroyed(child), 'child destroyed after flush');

    assert.verifySteps(['child', 'parent'], 'destructors run in correct order');
  });

  test('destroying child before a parent works', (assert) => {
    const parent = {};
    const child = {};

    associateDestroyableChild(parent, child);
    registerDestructor(parent, () => assert.step('parent'));
    registerDestructor(child, () => assert.step('child'));

    assert.false(isDestroying(parent), 'parent not destroying at first');
    assert.false(isDestroyed(parent), 'parent not destroyed at first');

    assert.false(isDestroying(child), 'child not destroying at first');
    assert.false(isDestroyed(child), 'child not destroyed at first');

    destroy(child);

    assert.false(isDestroying(parent), 'parent not immediately after child destroy()');
    assert.false(isDestroyed(parent), 'parent not destroyed after child destroy()');

    assert.true(isDestroying(child), 'child destroying immediately after destroy()');
    assert.false(isDestroyed(child), 'child not destroyed immediately after destroy() called');

    assert.verifySteps([], 'nothing destroyed yet');
    flush();

    assert.false(isDestroying(parent), 'parent still not destroying after flush');
    assert.false(isDestroyed(parent), 'parent not destroyed after flush');

    assert.true(isDestroying(child), 'child still destroying after flush');
    assert.true(isDestroyed(child), 'child destroyed after flush');

    assert.verifySteps(['child'], 'child destructor run');
    destroy(parent);

    assert.true(isDestroying(parent), 'parent destroying after destroy()');
    assert.false(isDestroyed(parent), 'parent not destroyed before flush');

    flush();

    assert.true(isDestroying(parent), 'parent still destroying after flush');
    assert.true(isDestroyed(parent), 'parent destroyed after flush');

    assert.verifySteps(['parent'], 'parent destructor run');
  });

  test('parent can be an array', (assert) => {
    const parent: unknown[] = ['a'];
    const child = {};
    associateDestroyableChild(parent, child);
    registerDestructor(child, () => assert.step('child'));
    destroy(child);
    flush();
    assert.verifySteps(['child'], 'child destructor run');
  });

  test('children can have multiple parents, but only destroy once', (assert) => {
    const parent1 = {};
    const parent2 = {};
    const child = {};

    associateDestroyableChild(parent1, child);
    associateDestroyableChild(parent2, child);

    registerDestructor(parent1, () => assert.step('parent1'));
    registerDestructor(parent2, () => assert.step('parent2'));
    registerDestructor(child, () => assert.step('child'));

    destroy(parent1);
    flush();

    assert.true(isDestroying(parent1), 'parent1 destroying');
    assert.true(isDestroyed(parent1), 'parent1 destroyed');

    assert.false(isDestroying(parent2), 'parent2 not destroying');
    assert.false(isDestroyed(parent2), 'parent2 not destroyed');

    assert.true(isDestroying(child), 'child destroying');
    assert.true(isDestroyed(child), 'child destroyed');

    assert.verifySteps(['child', 'parent1'], 'first parent and child destroyed');

    destroy(parent2);
    flush();

    assert.true(isDestroying(parent1), 'parent1 destroying');
    assert.true(isDestroyed(parent1), 'parent1 destroyed');

    assert.true(isDestroying(parent2), 'parent2 destroying');
    assert.true(isDestroyed(parent2), 'parent2 destroyed');

    assert.true(isDestroying(child), 'child destroying');
    assert.true(isDestroyed(child), 'child destroyed');

    assert.verifySteps(['parent2'], 'second parent destroyed');
  });

  test('can destroy children with the destroyChildren API', (assert) => {
    const parent = {};
    const child = {};

    associateDestroyableChild(parent, child);
    registerDestructor(parent, () => assert.step('parent'));
    registerDestructor(child, () => assert.step('child'));

    assert.false(isDestroying(parent), 'parent not destroying at first');
    assert.false(isDestroyed(parent), 'parent not destroyed at first');

    assert.false(isDestroying(child), 'child not destroying at first');
    assert.false(isDestroyed(child), 'child not destroyed at first');

    destroyChildren(parent);

    assert.false(isDestroying(parent), 'parent not immediately after child destroy()');
    assert.false(isDestroyed(parent), 'parent not destroyed after child destroy()');

    assert.true(isDestroying(child), 'child destroying immediately after destroy()');
    assert.false(isDestroyed(child), 'child not destroyed immediately after destroy() called');

    assert.verifySteps([], 'nothing destroyed yet');

    flush();

    assert.false(isDestroying(parent), 'parent still not destroying after flush');
    assert.false(isDestroyed(parent), 'parent not destroyed after flush');

    assert.true(isDestroying(child), 'child still destroying after flush');
    assert.true(isDestroyed(child), 'child destroyed after flush');

    assert.verifySteps(['child'], 'child destructor called');

    destroy(parent);

    assert.true(isDestroying(parent), 'parent destroying after destroy()');
    assert.false(isDestroyed(parent), 'parent not destroyed before flush');

    flush();

    assert.true(isDestroying(parent), 'parent still destroying after flush');
    assert.true(isDestroyed(parent), 'parent destroyed after flush');

    assert.verifySteps(['parent'], 'parent destructor called');
  });

  test('destroyables are destroying during destruction but not destroyed', (assert) => {
    const parent = {};
    const child = {};

    associateDestroyableChild(parent, child);

    registerDestructor(parent, () => {
      assert.step('parent destructor');

      assert.ok(isDestroying(parent), 'parent is destroying');
      assert.ok(isDestroying(child), 'child is destroying');

      assert.notOk(isDestroyed(parent), 'parent is not destroyed');
      assert.notOk(isDestroyed(child), 'child is not destroyed');
    });

    registerDestructor(child, () => {
      assert.step('child destructor');
      assert.ok(isDestroying(parent), 'parent is destroying');
      assert.ok(isDestroying(child), 'child is destroying');

      assert.notOk(isDestroyed(parent), 'parent is not destroyed');
      assert.notOk(isDestroyed(child), 'child is not destroyed');
    });

    destroy(parent);
    flush();

    assert.verifySteps(['child destructor', 'parent destructor'], 'destructors run bottom up');
  });

  test('destroyables are passed the correct object when destroying', (assert) => {
    const parent = {};
    const child = {};

    associateDestroyableChild(parent, child);
    registerDestructor(parent, (_parent) => {
      assert.step('parent destructor');
      assert.strictEqual(parent, _parent, 'passed the correct value');
    });
    registerDestructor(child, (_child) => {
      assert.step('child destructor');
      assert.strictEqual(child, _child, 'passed the correct value');
    });

    destroy(parent);
    flush();

    assert.verifySteps(['child destructor', 'parent destructor'], 'destructors run bottom up');
  });

  test('parent no longer references child after cascaded destruction', (assert) => {
    const parent = {};
    const child = {};

    associateDestroyableChild(parent, child);

    assert.true(_hasDestroyableChildren(parent), 'parent has children before destruction');

    destroy(parent);
    flush();

    assert.false(
      _hasDestroyableChildren(parent),
      'parent metadata releases child reference during cascaded destruction, allowing GC to reclaim the tree'
    );
  });

  test('a destroyed destroyable can be passed to destroy and destroyChildren again', (assert) => {
    const parent = {};
    const child = {};

    associateDestroyableChild(parent, child);
    registerDestructor(parent, () => assert.step('parent'));
    registerDestructor(parent, () => assert.step('parent eager'), true);
    registerDestructor(child, () => assert.step('child'));
    registerDestructor(child, () => assert.step('child eager'), true);

    destroy(parent);
    flush();

    assert.verifySteps(['child eager', 'parent eager', 'child', 'parent']);

    destroyChildren(parent);
    destroy(child);
    destroy(parent);
    flush();

    assert.true(isDestroyed(parent), 'parent still destroyed');
    assert.true(isDestroyed(child), 'child still destroyed');
    assert.verifySteps([], 'no destructor was run again');
  });

  test('a destroyed child leaves each of its parents', (assert) => {
    const parent1 = {};
    const parent2 = {};
    const child = {};
    const sibling = {};

    associateDestroyableChild(parent1, child);
    associateDestroyableChild(parent2, child);
    associateDestroyableChild(parent2, sibling);
    registerDestructor(child, () => assert.step('child'));
    registerDestructor(sibling, () => assert.step('sibling'));

    destroy(parent1);
    flush();

    assert.verifySteps(['child']);
    assert.false(_hasDestroyableChildren(parent1), 'first parent has no children');
    assert.true(_hasDestroyableChildren(parent2), 'second parent still has the sibling');
    assert.false(isDestroying(sibling), 'sibling is not destroying');

    destroy(parent2);
    flush();

    assert.verifySteps(['sibling'], 'only the sibling was destroyed with the second parent');
    assert.false(_hasDestroyableChildren(parent2), 'second parent has no children');
  });

  test('a destructor can destroy its own destroyable again', (assert) => {
    const parent = {};
    const child = {};

    associateDestroyableChild(parent, child);
    registerDestructor(parent, () => {
      assert.step('parent');
      destroy(parent);
      destroy(child);
    });
    registerDestructor(child, () => {
      assert.step('child');
      destroy(parent);
    });

    destroy(parent);
    flush();

    assert.true(isDestroyed(parent), 'parent destroyed');
    assert.true(isDestroyed(child), 'child destroyed');
    assert.verifySteps(['child', 'parent'], 'each destructor was run once');
  });

  test('unregisterDestructor with an unregistered destructor does not remove sibling destructors', (assert) => {
    const unknown = () => {};

    // Case 1: single registered destructor
    {
      const obj = {};
      let ran = 0;
      registerDestructor(obj, () => ran++);

      if (DEBUG) {
        assert.throws(
          () => unregisterDestructor(obj, unknown),
          /attempted to remove a destructor that was not registered with the destroyable/u
        );
      } else {
        unregisterDestructor(obj, unknown);
      }

      destroy(obj);
      flush();
      assert.strictEqual(ran, 1, 'single sibling destructor still ran');
    }

    // Case 2: multiple registered destructors (BrandedArray length > 1)
    {
      const obj = {};
      const order: string[] = [];
      const first = registerDestructor(obj, () => order.push('first'));
      registerDestructor(obj, () => order.push('second'));

      if (DEBUG) {
        assert.throws(
          () => unregisterDestructor(obj, unknown),
          /attempted to remove a destructor that was not registered with the destroyable/u
        );
      } else {
        unregisterDestructor(obj, unknown);
      }

      // Remove first normally, leaving a length-1 BrandedArray containing only second
      unregisterDestructor(obj, first);

      // Case 3: double-unregistering first against a length-1 BrandedArray
      if (DEBUG) {
        assert.throws(
          () => unregisterDestructor(obj, first),
          /attempted to remove a destructor that was not registered with the destroyable/u
        );
      } else {
        unregisterDestructor(obj, first);
      }

      destroy(obj);
      flush();
      assert.deepEqual(order, ['second'], 'remaining sibling destructor still ran');
    }
  });

  test('destroy completes teardown when an eager destructor throws', (assert) => {
    const parent = {};
    const child = {};
    const boom = new Error('eager boom');

    associateDestroyableChild(parent, child);
    registerDestructor(
      child,
      () => {
        assert.step('eager-1');
        throw boom;
      },
      true
    );
    registerDestructor(child, () => assert.step('eager-2'), true);
    registerDestructor(child, () => assert.step('deferred-1'));
    registerDestructor(child, () => assert.step('deferred-2'));

    let caught: unknown;
    try {
      destroy(child);
    } catch (error) {
      caught = error;
    }

    assert.strictEqual(caught, boom, 'rethrows the eager destructor error');
    assert.true(isDestroying(child), 'child is destroying');
    assert.false(isDestroyed(child), 'child is not yet destroyed before flush');
    assert.verifySteps(['eager-1', 'eager-2'], 'remaining eager destructors ran');

    flush();

    assert.true(isDestroyed(child), 'child transitioned to destroyed after flush');
    assert.false(
      _hasDestroyableChildren(parent),
      'destroyed child was removed from parent after flush'
    );
    assert.verifySteps(['deferred-1', 'deferred-2'], 'deferred destructors still ran');
  });

  test('destroy on a parent still tears down sibling children and parent destructors if a child eager destructor throws', (assert) => {
    const grandParent = {};
    const parent = {};
    const child1 = {};
    const child2 = {};
    const boom = new Error('child1 eager boom');

    associateDestroyableChild(grandParent, parent);
    associateDestroyableChild(parent, child1);
    associateDestroyableChild(parent, child2);

    registerDestructor(
      child1,
      () => {
        assert.step('child1-eager-1');
        throw boom;
      },
      true
    );
    registerDestructor(child1, () => assert.step('child1-eager-2'), true);
    registerDestructor(child1, () => assert.step('child1-deferred'));

    registerDestructor(child2, () => assert.step('child2-eager'), true);
    registerDestructor(child2, () => assert.step('child2-deferred'));

    registerDestructor(parent, () => assert.step('parent-eager'), true);
    registerDestructor(parent, () => assert.step('parent-deferred'));

    let caught: unknown;
    try {
      destroy(parent);
    } catch (error) {
      caught = error;
    }

    assert.strictEqual(caught, boom, 'rethrows first error from child eager destructor');
    assert.true(isDestroying(child1), 'child1 is destroying');
    assert.true(isDestroying(child2), 'child2 is destroying');
    assert.true(isDestroying(parent), 'parent is destroying');
    assert.verifySteps(['child1-eager-1', 'child1-eager-2', 'child2-eager', 'parent-eager']);

    flush();

    assert.true(isDestroyed(child1), 'child1 is destroyed');
    assert.true(isDestroyed(child2), 'child2 is destroyed');
    assert.true(isDestroyed(parent), 'parent is destroyed');
    assert.false(_hasDestroyableChildren(grandParent), 'parent removed from grandParent');
    assert.verifySteps(['child1-deferred', 'child2-deferred', 'parent-deferred']);
  });

  test('destroy rethrows falsy values thrown by an eager destructor after completing teardown', (assert) => {
    const obj = {};
    const falsyError: unknown = undefined;

    registerDestructor(
      obj,
      () => {
        assert.step('eager-throws-undefined');
        throw falsyError;
      },
      true
    );
    registerDestructor(obj, () => assert.step('deferred'));

    let didThrow = false;
    let caught: unknown = 'sentinel';
    try {
      destroy(obj);
    } catch (error) {
      didThrow = true;
      caught = error;
    }

    assert.true(didThrow, 'falsy thrown value was rethrown');
    assert.strictEqual(caught, undefined, 'exact falsy value preserved');

    flush();

    assert.true(isDestroyed(obj), 'object still completed destruction');
    assert.verifySteps(['eager-throws-undefined', 'deferred']);
  });

  test('destroyChildren continues destroying sibling children when one throws in an eager destructor', (assert) => {
    const parent = {};
    const child1 = {};
    const child2 = {};
    const boom = new Error('child1 boom');

    associateDestroyableChild(parent, child1);
    associateDestroyableChild(parent, child2);

    registerDestructor(
      child1,
      () => {
        assert.step('child1-eager');
        throw boom;
      },
      true
    );
    registerDestructor(child1, () => assert.step('child1-deferred'));
    registerDestructor(child2, () => assert.step('child2-eager'), true);
    registerDestructor(child2, () => assert.step('child2-deferred'));

    let caught: unknown;
    try {
      destroyChildren(parent);
    } catch (error) {
      caught = error;
    }

    assert.strictEqual(caught, boom, 'rethrows first child error');
    assert.false(isDestroying(parent), 'parent itself is not destroying');
    assert.true(isDestroying(child1), 'child1 is destroying');
    assert.true(isDestroying(child2), 'child2 is destroying');
    assert.verifySteps(['child1-eager', 'child2-eager']);

    flush();

    assert.true(isDestroyed(child1), 'child1 destroyed');
    assert.true(isDestroyed(child2), 'child2 destroyed');
    assert.false(_hasDestroyableChildren(parent), 'parent no longer references destroyed children');
    assert.verifySteps(['child1-deferred', 'child2-deferred']);
  });

  test('associateDestroyableChild ignores already destroying or destroyed children without leaking references', (assert) => {
    const parent1 = {};
    const alreadyDestroyed = {};
    destroy(alreadyDestroyed);
    flush();

    const returned1 = associateDestroyableChild(parent1, alreadyDestroyed);
    assert.strictEqual(returned1, alreadyDestroyed, 'returns the child');
    assert.false(
      _hasDestroyableChildren(parent1),
      'does not attach an already-destroyed child to parent'
    );

    const parent2 = {};
    const currentlyDestroying = {};
    destroy(currentlyDestroying);

    const returned2 = associateDestroyableChild(parent2, currentlyDestroying);
    assert.strictEqual(returned2, currentlyDestroying, 'returns the destroying child');
    assert.false(
      _hasDestroyableChildren(parent2),
      'does not attach an already-destroying child to parent'
    );

    flush();

    assert.true(isDestroyed(currentlyDestroying), 'destroying child finished destroying');
    assert.false(
      _hasDestroyableChildren(parent2),
      'parent does not retain orphaned reference after flush'
    );
  });

  if (!DEBUG) {
    test('production builds ignore mutating already destroying or destroyed destroyables', (assert) => {
      const destroyedParent = {};
      const child = {};
      destroy(destroyedParent);
      flush();

      assert.strictEqual(
        associateDestroyableChild(destroyedParent, child),
        child,
        'returns child when parent is already destroyed'
      );
      assert.false(
        _hasDestroyableChildren(destroyedParent),
        'does not re-populate children on a destroyed parent'
      );
      assert.false(isDestroying(child), 'child remains live');

      let lateRan = false;
      const lateFn = () => {
        lateRan = true;
      };
      assert.strictEqual(
        registerDestructor(destroyedParent, lateFn),
        lateFn,
        'returns destructor when target is already destroyed'
      );
      assert.false(lateRan, 'late destructor does not run');

      // Mutating during an eager destructor must not corrupt scheduled deferred destructors
      const obj = {};
      const deferred = registerDestructor(obj, () => assert.step('deferred'));
      registerDestructor(
        obj,
        () => {
          assert.step('eager');
          unregisterDestructor(obj, deferred);
          registerDestructor(obj, () => assert.step('late-in-eager'));
        },
        true
      );

      destroy(obj);
      flush();

      assert.true(isDestroyed(obj), 'object destroyed');
      assert.verifySteps(['eager', 'deferred'], 'in-flight deferred destructor preserved');

      // Unregistering on an untouched object is a clean no-op
      const untouched = {};
      unregisterDestructor(untouched, () => {});
      assert.false(isDestroying(untouched), 'untouched object is not destroying');
      assert.false(isDestroyed(untouched), 'untouched object is not destroyed');
      assert.false(_hasDestroyableChildren(untouched), 'untouched object has no children');
    });
  }

  if (DEBUG) {
    test('destroyChildren on an object with no children does not trigger undestroyed tracking', () => {
      unwrap(enableDestroyableTracking)();

      const obj = {};
      destroyChildren(obj);

      unwrap(assertDestroyablesDestroyed)();
    });

    test('assertDestroyablesDestroyed passes after a throwing eager destructor completes teardown', (assert) => {
      unwrap(enableDestroyableTracking)();

      const parent = {};
      const child1 = {};
      const child2 = {};
      const boom = new Error('boom');

      associateDestroyableChild(parent, child1);
      associateDestroyableChild(parent, child2);
      registerDestructor(
        child1,
        () => {
          throw boom;
        },
        true
      );
      registerDestructor(child2, () => assert.step('child2-cleaned'));

      assert.throws(() => destroy(parent), /boom/u);
      flush();

      assert.verifySteps(['child2-cleaned']);
      unwrap(assertDestroyablesDestroyed)();
    });

    test('attempting to unregister a destructor that was not registered throws an error', (assert) => {
      assert.throws(() => {
        unregisterDestructor({}, () => 123);
      }, /attempted to remove a destructor that was not registered with the destroyable/u);
    });

    test('attempting to register a destructor on an object that isDestroying throws an error', (assert) => {
      assert.throws(() => {
        const destroyable = {};
        destroy(destroyable);
        registerDestructor(destroyable, () => 123);
      }, /Attempted to register a destructor with an object that is already destroying or destroyed/u);
    });

    test('attempting to unregister a destructor on an object that isDestroying throws an error', (assert) => {
      assert.throws(() => {
        const destroyable = {};
        destroy(destroyable);
        unregisterDestructor(destroyable, () => 123);
      }, /Attempted to unregister a destructor with an object that is already destroying or destroyed/u);
    });

    test('can track destroyables during tests and assert if they were not destroyed', (assert) => {
      assert.throws(() => {
        unwrap(enableDestroyableTracking)();

        registerDestructor({}, () => {});

        unwrap(assertDestroyablesDestroyed)();
      }, /Some destroyables were not destroyed during this test:/u);
    });

    test('assertion does not throw if destroyables were destroyed', () => {
      unwrap(enableDestroyableTracking)();

      const obj = {};
      registerDestructor(obj, () => {});
      destroy(obj);
      flush();

      unwrap(assertDestroyablesDestroyed)();
    });

    test('checking isDestroying does not trigger assertion', () => {
      unwrap(enableDestroyableTracking)();

      const obj = {};

      isDestroying(obj);

      unwrap(assertDestroyablesDestroyed)();
    });

    test('checking isDestroyed does not trigger assertion', () => {
      unwrap(enableDestroyableTracking)();

      const obj = {};

      isDestroyed(obj);

      unwrap(assertDestroyablesDestroyed)();
    });

    test('error thrown attaches destroyables for helpful debugging', (assert) => {
      unwrap(enableDestroyableTracking)();

      const obj1 = {};
      registerDestructor(obj1, () => {});

      const obj2 = {};
      registerDestructor(obj2, () => {});

      try {
        unwrap(assertDestroyablesDestroyed)();
      } catch (error) {
        assert.step('catch handler');
        assert.deepEqual(
          (error as { destroyables: unknown[] }).destroyables,
          [obj1, obj2],
          'destroyables property'
        );
      }

      assert.verifySteps(['catch handler']);
    });

    test('attempting to call assertDestroyablesDestroyed() before calling enableDestroyableTracking() throws', (assert) => {
      assert.throws(() => {
        unwrap(assertDestroyablesDestroyed)();
      }, /Attempted to assert destroyables destroyed, but you did not start a destroyable test. Did you forget to call `enableDestroyableTracking\(\)`/u);
    });

    test('attempting to call enabledDestroyableTracking() twice before calling assertDestroyablesDestroyed throws', (assert) => {
      assert.throws(() => {
        unwrap(enableDestroyableTracking)();
        unwrap(enableDestroyableTracking)();
      }, /Attempted to start destroyable testing, but you did not end the previous destroyable test. Did you forget to call `assertDestroyablesDestroyed\(\)`/u);
    });

    test('enableDestroyableTracking resets tracking state cleanly after throwing on double start', (assert) => {
      unwrap(enableDestroyableTracking)();

      assert.throws(() => {
        unwrap(enableDestroyableTracking)();
      }, /Attempted to start destroyable testing, but you did not end the previous destroyable test/u);

      assert.throws(() => {
        unwrap(assertDestroyablesDestroyed)();
      }, /Attempted to assert destroyables destroyed, but you did not start a destroyable test/u);

      unwrap(enableDestroyableTracking)();
      try {
        const obj = {};
        registerDestructor(obj, () => {});
        destroy(obj);
        flush();
      } finally {
        unwrap(assertDestroyablesDestroyed)();
      }
    });
  }
});
