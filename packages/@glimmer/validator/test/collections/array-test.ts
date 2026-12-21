import { track, TrackedArray, trackedArray, validateTag, valueForTag } from '@glimmer/validator';
import { expectTypeOf } from 'expect-type';

import { module, test } from '../-utils';

expectTypeOf<ReturnType<typeof trackedArray>>().toMatchTypeOf<Array<unknown>>();

module('@glimmer/validator: trackedArray()', () => {
  test('Can get values on array directly', (assert) => {
    let arr = trackedArray(['foo']);

    assert.strictEqual(arr[0], 'foo');
  });

  test('Can get length on array directly', (assert) => {
    let arr = trackedArray(['foo']);

    assert.strictEqual(arr.length, 1);
  });

  test('Can set values on array directly', (assert) => {
    let arr = trackedArray();
    arr[0] = 123;

    assert.strictEqual(arr[0], 123);
  });

  test('Can set length on array directly', (assert) => {
    let arr = trackedArray();
    arr.length = 123;

    assert.strictEqual(arr.length, 123);
  });

  test('Can clear array by setting length to 0', (assert) => {
    let arr = trackedArray([123]);
    arr.length = 0;

    assert.strictEqual(arr.length, 0);
    assert.strictEqual(arr[0], undefined);
  });

  test('a write to an index invalidates reads of that index only', (assert) => {
    let arr = trackedArray([1, 2, 3]);

    let firstTag = track(() => arr[0]);
    let secondTag = track(() => arr[1]);
    let joinTag = track(() => arr.join(','));
    let firstSnapshot = valueForTag(firstTag);
    let secondSnapshot = valueForTag(secondTag);
    let joinSnapshot = valueForTag(joinTag);

    arr[1] = 5;

    assert.true(validateTag(firstTag, firstSnapshot), 'a read of another index is still valid');
    assert.false(validateTag(secondTag, secondSnapshot), 'a read of the index is invalidated');
    assert.false(validateTag(joinTag, joinSnapshot), 'iteration is invalidated');
  });

  test('a shorter length invalidates reads of the removed indexes only', (assert) => {
    let arr = trackedArray([1, 2, 3]);

    let firstTag = track(() => arr[0]);
    let lastTag = track(() => arr[2]);
    let firstSnapshot = valueForTag(firstTag);
    let lastSnapshot = valueForTag(lastTag);

    arr.length = 2;

    assert.true(validateTag(firstTag, firstSnapshot), 'a read of a kept index is still valid');
    assert.false(validateTag(lastTag, lastSnapshot), 'a read of a removed index is invalidated');

    let secondTag = track(() => arr[1]);
    let secondSnapshot = valueForTag(secondTag);
    firstSnapshot = valueForTag(firstTag);

    assert.strictEqual(arr.pop(), 2);
    assert.true(validateTag(firstTag, firstSnapshot), 'pop keeps a read of another index');
    assert.false(validateTag(secondTag, secondSnapshot), 'pop invalidates a read of the index');
  });

  test('deleting an index invalidates reads of it', (assert) => {
    let arr = trackedArray([1, 2, 3]);

    let secondTag = track(() => arr[1]);
    let joinTag = track(() => arr.join(','));
    let secondSnapshot = valueForTag(secondTag);
    let joinSnapshot = valueForTag(joinTag);

    // eslint-disable-next-line @typescript-eslint/no-array-delete
    delete arr[1];

    assert.strictEqual(arr[1], undefined);
    assert.false(validateTag(secondTag, secondSnapshot), 'a read of the index is invalidated');
    assert.false(validateTag(joinTag, joinSnapshot), 'iteration is invalidated');

    // copyWithin deletes the target when the source is a hole
    let firstTag = track(() => arr[0]);
    let firstSnapshot = valueForTag(firstTag);

    arr.copyWithin(0, 1, 2);

    assert.strictEqual(arr[0], undefined);
    assert.false(validateTag(firstTag, firstSnapshot), 'copyWithin from a hole invalidates');
  });

  test('only canonical index strings are indexes', (assert) => {
    let arr = trackedArray(['a', 'b']);
    let props = arr as unknown as Record<string, string | undefined>;

    for (let key of ['1.0', '01', ' 1', '1e0', '', '-0', '-1']) {
      props[key] = 'hello';

      assert.strictEqual(props[key], 'hello', `"${key}" reads what was written`);
    }

    assert.deepEqual([...arr], ['a', 'b'], 'the elements are unchanged');
    assert.strictEqual(arr.length, 2);
  });

  test('Can skip creating a copy', (assert) => {
    let original = [123];
    let arr = trackedArray(original);
    original[0]!++; // eslint-disable-line @typescript-eslint/no-non-null-assertion

    assert.strictEqual(arr[0], 123);

    arr = trackedArray(original, { unsafeSkipMakingCopy: true });
    original[0]!++; // eslint-disable-line @typescript-eslint/no-non-null-assertion

    assert.strictEqual(arr[0], 125);
  });

  test('allows creating subtypes', (assert) => {
    class MyTrackedArray extends TrackedArray {
      constructor() {
        super(undefined, { equals: Object.is, description: undefined, unsafeSkipMakingCopy: true });
      }

      foo() {
        return 42;
      }
    }

    let arr = new MyTrackedArray();
    arr.push(1, 2);

    assert.strictEqual(Object.getPrototypeOf(arr).constructor, MyTrackedArray);
    assert.strictEqual(arr.foo(), 42);
    // @ts-expect-error unsure why this doesn't type-check
    assert.deepEqual([].concat(arr), [1, 2]);
    assert.deepEqual([...arr], [1, 2]);
    let index = 0;
    for (const element of arr) {
      assert.strictEqual(element, ++index);
    }
    assert.strictEqual(index, 2);
  });

  module('methods', () => {
    test('isArray', (assert) => {
      let arr = trackedArray();

      assert.ok(Array.isArray(arr));
    });

    test('length', (assert) => {
      let arr = trackedArray();

      assert.strictEqual(arr.length, 0);

      arr[100] = 1;

      assert.strictEqual(arr.length, 101);
    });

    test('concat', (assert) => {
      let arr = trackedArray();
      let arr2 = arr.concat([1], trackedArray([2]));

      assert.deepEqual(arr2, [1, 2]);
    });

    test('copyWithin', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      arr.copyWithin(1, 0, 1);

      assert.deepEqual(arr, [1, 1, 3]);
    });

    test('entries', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let iter = arr.entries();

      assert.deepEqual(iter.next().value, [0, 1]);
      assert.deepEqual(iter.next().value, [1, 2]);
      assert.deepEqual(iter.next().value, [2, 3]);
      assert.true(iter.next().done);
    });

    test('every', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      assert.ok(arr.every((v) => typeof v === 'number'));
      assert.notOk(arr.every((v) => v !== 2));
    });

    test('fill', (assert) => {
      let arr = trackedArray();
      arr.length = 100;
      arr.fill(123);

      let count = 0;
      let isCorrect = true;

      for (let value of arr) {
        count++;
        isCorrect = isCorrect && value === 123;
      }

      assert.strictEqual(count, 100);
      assert.ok(isCorrect);
    });

    test('filter', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let arr2 = arr.filter((v) => v > 1);

      assert.deepEqual(arr2, [2, 3]);
    });

    test('find', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      assert.strictEqual(
        arr.find((v) => v > 1),
        2
      );
    });

    test('findIndex', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      assert.strictEqual(
        arr.findIndex((v) => v > 1),
        1
      );
    });

    test('flat', (assert) => {
      let arr = trackedArray([1, 2, [3]]);

      assert.deepEqual(arr.flat(), [1, 2, 3]);
      assert.deepEqual(arr, [1, 2, [3]]);
    });

    test('flatMap', (assert) => {
      let arr = trackedArray([1, 2, [3]]);

      assert.deepEqual(
        arr.flatMap((v) => (typeof v === 'number' ? v + 1 : v)),
        [2, 3, 3]
      );
      assert.deepEqual(arr, [1, 2, [3]]);
    });

    test('forEach', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      arr.forEach((v, i) => assert.strictEqual(v, i + 1));
    });

    test('includes', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      assert.true(arr.includes(1));
      assert.false(arr.includes(5));
    });

    test('indexOf', (assert) => {
      let arr = trackedArray([1, 2, 1]);

      assert.strictEqual(arr.indexOf(1), 0);
      assert.strictEqual(arr.indexOf(5), -1);
    });

    test('join', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      assert.strictEqual(arr.join(','), '1,2,3');
    });

    test('keys', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let iter = arr.keys();

      assert.strictEqual(iter.next().value, 0);
      assert.strictEqual(iter.next().value, 1);
      assert.strictEqual(iter.next().value, 2);
      assert.true(iter.next().done);
    });

    test('lastIndexOf', (assert) => {
      let arr = trackedArray([3, 2, 3]);

      assert.strictEqual(arr.lastIndexOf(3), 2);
      assert.strictEqual(arr.lastIndexOf(5), -1);
    });

    test('map', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let arr2 = arr.map((v) => v + 1);

      assert.deepEqual(arr2, [2, 3, 4]);
    });

    test('pop', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let val = arr.pop();

      assert.deepEqual(arr, [1, 2]);
      assert.strictEqual(val, 3);
    });

    test('push', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let val = arr.push(4);

      assert.deepEqual(arr, [1, 2, 3, 4]);
      assert.strictEqual(val, 4);
    });

    test('reduce', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      assert.strictEqual(
        arr.reduce((s, v) => s + v, ''),
        '123'
      );
    });

    test('reduceRight', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      assert.strictEqual(
        arr.reduceRight((s, v) => s + v, ''),
        '321'
      );
    });

    test('reverse', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      arr.reverse();

      assert.deepEqual(arr, [3, 2, 1]);
    });

    test('shift', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let val = arr.shift();

      assert.deepEqual(arr, [2, 3]);
      assert.strictEqual(val, 1);
    });

    test('slice', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let arr2 = arr.slice();

      assert.notEqual(arr, arr2);
      assert.deepEqual(arr, arr2);
    });

    test('some', (assert) => {
      let arr = trackedArray([1, 2, 3]);

      assert.ok(arr.some((v) => v > 1));
      assert.notOk(arr.some((v) => v < 1));
    });

    test('sort', (assert) => {
      let arr = trackedArray([3, 1, 2]);
      let arr2 = arr.sort();

      assert.strictEqual(arr, arr2);
      assert.deepEqual(arr, [1, 2, 3]);
    });

    test('sort (with method)', (assert) => {
      let arr = trackedArray([3, 1, 2, 2]);
      let arr2 = arr.sort((a, b) => {
        if (a > b) return -1;
        if (a < b) return 1;
        return 0;
      });

      assert.strictEqual(arr, arr2);
      assert.deepEqual(arr, [3, 2, 2, 1]);
    });

    test('splice', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let arr2 = arr.splice(1, 1);

      assert.deepEqual(arr, [1, 3]);
      assert.deepEqual(arr2, [2]);
    });

    test('unshift', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let val = arr.unshift(0);

      assert.deepEqual(arr, [0, 1, 2, 3]);
      assert.strictEqual(val, 4);
    });

    test('values', (assert) => {
      let arr = trackedArray([1, 2, 3]);
      let iter = arr.values();

      assert.strictEqual(iter.next().value, 1);
      assert.strictEqual(iter.next().value, 2);
      assert.strictEqual(iter.next().value, 3);
      assert.true(iter.next().done);
    });
  });
});
