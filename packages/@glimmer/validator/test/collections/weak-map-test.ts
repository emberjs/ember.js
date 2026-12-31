import { track, trackedWeakMap, validateTag, valueForTag } from '@glimmer/validator';
import { expectTypeOf } from 'expect-type';

import { module, test } from '../-utils';

expectTypeOf<ReturnType<typeof trackedWeakMap<object, number>>>().toMatchTypeOf<
  WeakMap<object, number>
>();

module('@glimmer/validator: trackedWeakMap()', function () {
  test('constructor', (assert) => {
    const obj = {};
    const map = trackedWeakMap([[obj, 123]]);

    assert.strictEqual(map.get(obj), 123);
    assert.ok(map instanceof WeakMap);
  });

  test('does not work with built-ins', (assert) => {
    const map = trackedWeakMap();
    const pattern =
      /(Invalid value used as weak map key)|(WeakMap key must be an object)|(Attempted to set a non-object key in a WeakMap)|(must be an object or an unregistered symbol)|(WeakMap keys must be objects or non-registered symbols)/u;

    assert.throws(
      // @ts-expect-error -- point is testing constructor error
      () => map.set('aoeu', 123),
      pattern
    );
    assert.throws(
      // @ts-expect-error -- point is testing constructor error
      () => map.set(true, 123),
      pattern
    );
    assert.throws(
      // @ts-expect-error -- point is testing constructor error
      () => map.set(123, 123),
      pattern
    );
    assert.throws(
      // @ts-expect-error -- point is testing constructor error
      () => map.set(undefined, 123),
      pattern
    );
  });

  test('get/set', (assert) => {
    const obj = {};
    const map = trackedWeakMap();

    map.set(obj, 123);
    assert.strictEqual(map.get(obj), 123);

    map.set(obj, 456);
    assert.strictEqual(map.get(obj), 456);
  });

  test('has', (assert) => {
    const obj = {};
    const map = trackedWeakMap();

    assert.false(map.has(obj));
    map.set(obj, 123);
    assert.true(map.has(obj));
  });

  test('delete', (assert) => {
    const obj = {};
    const map = trackedWeakMap();

    assert.false(map.has(obj));
    assert.false(map.delete(obj), 'returns false when key does not exist');

    map.set(obj, 123);
    assert.true(map.has(obj));

    assert.true(map.delete(obj), 'returns true when key exists');
    assert.false(map.has(obj));
  });

  test('getOrInsert and getOrInsertComputed invalidate what they insert', (assert) => {
    type Upsert = {
      getOrInsert(key: object, value: number): number;
      getOrInsertComputed(key: object, callbackfn: (key: object) => number): number;
    };
    const foo = {};
    const bar = {};
    const map = trackedWeakMap<object, number>() as WeakMap<object, number> & Upsert;

    let fooTag = track(() => map.get(foo));
    let fooSnapshot = valueForTag(fooTag);

    assert.strictEqual(map.getOrInsert(foo, 123), 123);
    assert.false(validateTag(fooTag, fooSnapshot), 'getOrInsert invalidates the inserted key');

    const barTag = track(() => map.get(bar));
    const barSnapshot = valueForTag(barTag);

    assert.strictEqual(
      map.getOrInsertComputed(bar, () => 456),
      456
    );
    assert.false(validateTag(barTag, barSnapshot), 'getOrInsertComputed invalidates the key');

    fooTag = track(() => map.get(foo));
    fooSnapshot = valueForTag(fooTag);

    assert.strictEqual(map.getOrInsert(foo, 789), 123, 'returns the existing value');
    assert.true(validateTag(fooTag, fooSnapshot), 'an existing key is not invalidated');
  });
});
