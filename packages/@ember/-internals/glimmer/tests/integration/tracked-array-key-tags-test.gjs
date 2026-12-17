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
});
