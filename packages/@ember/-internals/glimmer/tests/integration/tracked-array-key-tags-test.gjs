import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import { trackedArray } from '@ember/reactive/collections';

module('trackedArray | per-index tags', function (hooks) {
  setupRenderingTest(hooks);

  test('Object.values re-renders after push', async function (assert) {
    let state = {
      arr: trackedArray(['a']),
      get values() {
        return Object.values(this.arr).join(',');
      },
    };

    await render(<template>{{state.values}}</template>);
    assert.dom().hasText('a');

    state.arr.push('b');
    await settled();

    assert.dom().hasText('a,b');
  });

  test('reading the last index re-renders after push when push was read but not called', async function (assert) {
    let state = {
      arr: trackedArray(['a', 'b']),
      get last() {
        return this.arr[this.arr.length - 1];
      },
    };

    // Passing `arr.push` as a callback without calling it is enough.
    state.arr.push;

    await render(<template>{{state.last}}</template>);
    assert.dom().hasText('b');

    state.arr.push('c');
    await settled();

    assert.dom().hasText('c');
  });

  let lengthChanges = {
    'push(d)': (arr) => arr.push('d'),
    'pop()': (arr) => arr.pop(),
    'shift()': (arr) => arr.shift(),
    'unshift(z)': (arr) => arr.unshift('z'),
    'splice(1, 1)': (arr) => arr.splice(1, 1),
    'splice(1, 0, x, y)': (arr) => arr.splice(1, 0, 'x', 'y'),
    'length = 1': (arr) => (arr.length = 1),
    'length = 5': (arr) => (arr.length = 5),
  };

  // One read per test, because a `length` read consumes the whole collection
  // and hides a missing dependency in the other reads.
  let reads = {
    'Object.values': (arr) => Object.values(arr).join(','),
    'arr[0]': (arr) => arr[0],
    'arr[arr.length - 1]': (arr) => arr[arr.length - 1],
    'arr.length': (arr) => arr.length,
  };

  for (let [changeName, change] of Object.entries(lengthChanges)) {
    for (let [readName, read] of Object.entries(reads)) {
      test(`${changeName} re-renders ${readName}`, async function (assert) {
        let expected = ['a', 'b', 'c'];
        change(expected);

        let state = {
          arr: trackedArray(['a', 'b', 'c']),
          get text() {
            return String(read(this.arr));
          },
        };

        await render(<template>{{state.text}}</template>);
        assert.dom().hasText(String(read(['a', 'b', 'c'])));

        change(state.arr);
        await settled();

        assert.dom().hasText(String(read(expected)));
      });
    }
  }
});
