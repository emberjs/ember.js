import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';
import isArrayLike from '@ember/array/lib/is-array-like';

module('@ember/array/lib/is-array-like', function () {
  test('native arrays are array-like', function (assert) {
    assert.true(isArrayLike([1, 2, 3]), '[1, 2, 3]');
    assert.true(isArrayLike(['Hello', 'Hi']), "['Hello', 'Hi']");
    assert.true(isArrayLike([]), '[]');
  });

  test('objects with a numeric length are array-like', function (assert) {
    assert.true(isArrayLike({ length: 12 }), '{ length: 12 }');
    assert.true(isArrayLike({ length: 0 }), '{ length: 0 }');
  });

  test('other values are not array-like', function (assert) {
    assert.false(isArrayLike(undefined), 'undefined');
    assert.false(isArrayLike(null), 'null');
    assert.false(isArrayLike(23), '23');
    assert.false(isArrayLike('Hello'), "'Hello'");
    assert.false(isArrayLike({}), '{}');
    assert.false(isArrayLike({ length: 'yes' }), "{ length: 'yes' }");
    assert.false(isArrayLike({ length: NaN }), '{ length: NaN }');
    assert.false(isArrayLike(globalThis), 'globalThis');
    assert.false(
      isArrayLike(function () {}),
      'function () {}'
    );
    assert.false(
      isArrayLike(async function () {}),
      'async function () {}'
    );
  });

  test('a FileList is not array-like', function (assert) {
    let input = document.createElement('input');
    input.type = 'file';

    assert.false(isArrayLike(input.files), 'FileList');
  });
});

module('@ember/array/lib/is-array-like | {{#if}} truthiness', function (hooks) {
  setupRenderingTest(hooks);

  test('an empty array-like value is falsy', async function (assert) {
    let empty = [];
    let emptyArrayLike = { length: 0 };

    await render(
      <template>
        {{#if empty}}truthy{{else}}falsy{{/if}}
        {{#if emptyArrayLike}}truthy{{else}}falsy{{/if}}
      </template>
    );

    assert.dom().hasText('falsy falsy');
  });

  test('a non-empty array-like value is truthy', async function (assert) {
    let full = [1];
    let fullArrayLike = { length: 1 };

    await render(
      <template>
        {{#if full}}truthy{{else}}falsy{{/if}}
        {{#if fullArrayLike}}truthy{{else}}falsy{{/if}}
      </template>
    );

    assert.dom().hasText('truthy truthy');
  });
});
