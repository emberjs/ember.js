import { uniqBy } from '..';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import {
  moduleFor,
  AbstractTestCase as TestCase,
  expectDeprecation,
  testUnless,
} from 'internal-test-helpers';

let { isEnabled, isRemoved } = DEPRECATIONS.DEPRECATE_EMBER_ARRAY_FUNCTIONS;

moduleFor(
  'uniqBy from @ember/array',
  class extends TestCase {
    [`${testUnless(isRemoved)} @test removes duplicates by key`](assert) {
      expectDeprecation(/`uniqBy` from `@ember\/array` is deprecated/, isEnabled);

      let a = { id: 1, name: 'a' };
      let b = { id: 2, name: 'b' };

      assert.deepEqual(uniqBy([a, b, { id: 1, name: 'c' }], 'id'), [a, b]);
    }

    [`${testUnless(isRemoved)} @test removes duplicates by function`](assert) {
      expectDeprecation(/`uniqBy` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(uniqBy([2.2, 2.1, 3.2, 3.3], Math.floor), [2.2, 3.2]);
    }

    [`${testUnless(isRemoved)} @test removes duplicates by identity`](assert) {
      expectDeprecation(/`uniqBy` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(uniqBy([1, 2, 1, 3, 2]), [1, 2, 3]);
    }
  }
);
