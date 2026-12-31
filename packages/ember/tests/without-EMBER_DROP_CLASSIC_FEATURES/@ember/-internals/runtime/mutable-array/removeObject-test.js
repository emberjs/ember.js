import { get } from '@ember/object';
import { AbstractTestCase, runLoopSettled } from 'internal-test-helpers';
import {
  runArrayTests,
  newFixture,
} from '../../../../../../../@ember/-internals/runtime/tests/helpers/array';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  class RemoveObjectTests extends AbstractTestCase {
    '@test should return receiver'() {
      let before = newFixture(3);
      let obj = this.newObject(before);

      this.assert.equal(obj.removeObject(before[1]), obj, 'should return receiver');

      obj.destroy();
    }

    async '@test [A,B,C].removeObject(B) => [A,C] + notify'() {
      let before = newFixture(3);
      let after = [before[0], before[2]];
      let obj = this.newObject(before);
      let observer = this.newObserver(obj, '[]', '@each', 'length', 'firstObject', 'lastObject');

      obj.getProperties('firstObject', 'lastObject'); /* Prime the cache */

      obj.removeObject(before[1]);

      // flush observers
      await runLoopSettled();

      this.assert.deepEqual(this.toArray(obj), after, 'post item results');
      this.assert.equal(get(obj, 'length'), after.length, 'length');

      if (observer.isEnabled) {
        this.assert.equal(observer.timesCalled('[]'), 1, 'should have notified [] once');
        this.assert.equal(observer.timesCalled('@each'), 0, 'should not have notified @each once');
        this.assert.equal(observer.timesCalled('length'), 1, 'should have notified length once');

        this.assert.equal(
          observer.validate('firstObject'),
          false,
          'should NOT have notified firstObject once'
        );
        this.assert.equal(
          observer.validate('lastObject'),
          false,
          'should NOT have notified lastObject once'
        );
      }

      obj.destroy();
    }

    async '@test [A,B,C].removeObject(D) => [A,B,C]'() {
      let before = newFixture(3);
      let after = before;
      let item = newFixture(1)[0];
      let obj = this.newObject(before);
      let observer = this.newObserver(obj, '[]', '@each', 'length', 'firstObject', 'lastObject');

      obj.getProperties('firstObject', 'lastObject'); /* Prime the cache */

      obj.removeObject(item); // note: item not in set

      // flush observers
      await runLoopSettled();

      this.assert.deepEqual(this.toArray(obj), after, 'post item results');
      this.assert.equal(get(obj, 'length'), after.length, 'length');

      if (observer.isEnabled) {
        this.assert.equal(observer.validate('[]'), false, 'should NOT have notified []');
        this.assert.equal(observer.validate('@each'), false, 'should NOT have notified @each');
        this.assert.equal(observer.validate('length'), false, 'should NOT have notified length');

        this.assert.equal(
          observer.validate('firstObject'),
          false,
          'should NOT have notified firstObject once'
        );
        this.assert.equal(
          observer.validate('lastObject'),
          false,
          'should NOT have notified lastObject once'
        );
      }

      obj.destroy();
    }
  }

  runArrayTests(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: removeObject',
    RemoveObjectTests,
    'MutableArray',
    'NativeArray',
    'ArrayProxy'
  );
}
