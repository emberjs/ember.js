import { objectAt } from '@ember/-internals/metal';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

moduleFor(
  '@each support',
  class extends AbstractTestCase {
    ['@test `objectAt` returns correct object'](assert) {
      let arr = ['first', 'second', 'third', 'fourth'];
      assert.equal(objectAt(arr, 2), 'third');
      assert.equal(objectAt(arr, 4), undefined);
    }
  }
);
