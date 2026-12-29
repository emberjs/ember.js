import { extractQueryParams, getChangelist } from '../lib/utils';

QUnit.module('utils');

QUnit.test('getChangelist', function (assert) {
  let result = getChangelist({}, { foo: '123' });
  assert.deepEqual(result, {
    all: { foo: '123' },
    changed: { foo: '123' },
    removed: {},
  });

  result = getChangelist({ foo: '123' }, { foo: '123' });
  assert.notOk(result);

  result = getChangelist({ foo: '123' }, {});
  assert.deepEqual(result, { all: {}, changed: {}, removed: { foo: '123' } });

  result = getChangelist({ foo: '123', bar: '456' }, { foo: '123' });
  assert.deepEqual(result, {
    all: { foo: '123' },
    changed: {},
    removed: { bar: '456' },
  });

  result = getChangelist({ foo: '123', bar: '456' }, { foo: '456' });
  assert.deepEqual(result, {
    all: { foo: '456' },
    changed: { foo: '456' },
    removed: { bar: '456' },
  });
});

QUnit.test('extractQueryParams', function (assert) {
  let model = { id: 1 };
  assert.deepEqual(extractQueryParams([model, { queryParams: { page: '2' } }]), [
    [model],
    { page: '2' },
  ]);

  // A model that merely has a `queryParams` property is not a container
  // unless that property is a query params object.
  for (let queryParams of [null, 'page=2', ['page=2']]) {
    let candidate = { queryParams };
    assert.deepEqual(
      extractQueryParams([candidate] as any),
      [[candidate], null],
      `queryParams: ${JSON.stringify(queryParams)} is treated as a model`
    );
  }
});
