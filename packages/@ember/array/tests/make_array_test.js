import { makeArray } from '..';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import {
  moduleFor,
  AbstractTestCase as TestCase,
  expectDeprecation,
  testUnless,
} from 'internal-test-helpers';

let { isEnabled, isRemoved } = DEPRECATIONS.DEPRECATE_EMBER_ARRAY_FUNCTIONS;

moduleFor(
  'Ember.makeArray',
  class extends TestCase {
    [`${testUnless(isRemoved)} @test undefined`](assert) {
      expectDeprecation(/`makeArray` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(makeArray(), []);
      assert.deepEqual(makeArray(undefined), []);
    }

    [`${testUnless(isRemoved)} @test null`](assert) {
      expectDeprecation(/`makeArray` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(makeArray(null), []);
    }

    [`${testUnless(isRemoved)} @test string`](assert) {
      expectDeprecation(/`makeArray` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(makeArray('lindsay'), ['lindsay']);
    }

    [`${testUnless(isRemoved)} @test number`](assert) {
      expectDeprecation(/`makeArray` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(makeArray(0), [0]);
      assert.deepEqual(makeArray(1), [1]);
    }

    [`${testUnless(isRemoved)} @test array`](assert) {
      expectDeprecation(/`makeArray` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(makeArray([1, 2, 42]), [1, 2, 42]);
    }

    [`${testUnless(isRemoved)} @test true`](assert) {
      expectDeprecation(/`makeArray` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(makeArray(true), [true]);
    }

    [`${testUnless(isRemoved)} @test false`](assert) {
      expectDeprecation(/`makeArray` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(makeArray(false), [false]);
    }

    [`${testUnless(isRemoved)} @test object`](assert) {
      expectDeprecation(/`makeArray` from `@ember\/array` is deprecated/, isEnabled);

      assert.deepEqual(makeArray({}), [{}]);
    }
  }
);
