import { AbstractTestCase, runLoopSettled } from 'internal-test-helpers';
import { get } from '@ember/object';
import {
  runArrayTests,
  newFixture,
} from '../../../../../../../@ember/-internals/runtime/tests/helpers/array';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  class UnshiftObjectsTests extends AbstractTestCase {
    '@test returns receiver'() {
      let obj = this.newObject([]);
      let items = newFixture(3);

      this.assert.equal(obj.unshiftObjects(items), obj, 'should return receiver');
    }

    async '@test [].unshiftObjects([A,B,C]) => [A,B,C] + notify'() {
      let before = [];
      let items = newFixture(3);
      let obj = this.newObject(before);
      let observer = this.newObserver(obj, '[]', '@each', 'length', 'firstObject', 'lastObject');

      obj.getProperties('firstObject', 'lastObject'); /* Prime the cache */

      obj.unshiftObjects(items);

      // flush observers
      await runLoopSettled();

      this.assert.deepEqual(this.toArray(obj), items, 'post item results');
      this.assert.equal(get(obj, 'length'), items.length, 'length');

      this.assert.equal(observer.timesCalled('[]'), 1, 'should have notified [] once');
      this.assert.equal(observer.timesCalled('@each'), 0, 'should not have notified @each once');
      this.assert.equal(observer.timesCalled('length'), 1, 'should have notified length once');
      this.assert.equal(
        observer.timesCalled('firstObject'),
        1,
        'should have notified firstObject once'
      );
      this.assert.equal(
        observer.timesCalled('lastObject'),
        1,
        'should have notified lastObject once'
      );

      obj.destroy();
    }

    async '@test [A,B,C].unshiftObjects([X,Y]) => [X,Y,A,B,C] + notify'() {
      let before = newFixture(3);
      let items = newFixture(2);
      let after = items.concat(before);
      let obj = this.newObject(before);
      let observer = this.newObserver(obj, '[]', '@each', 'length', 'firstObject', 'lastObject');

      obj.getProperties('firstObject', 'lastObject'); /* Prime the cache */

      obj.unshiftObjects(items);

      // flush observers
      await runLoopSettled();

      this.assert.deepEqual(this.toArray(obj), after, 'post item results');
      this.assert.equal(get(obj, 'length'), after.length, 'length');

      this.assert.equal(observer.timesCalled('[]'), 1, 'should have notified [] once');
      this.assert.equal(observer.timesCalled('@each'), 0, 'should not have notified @each once');
      this.assert.equal(observer.timesCalled('length'), 1, 'should have notified length once');
      this.assert.equal(
        observer.timesCalled('firstObject'),
        1,
        'should have notified firstObject once'
      );

      this.assert.equal(
        observer.validate('lastObject'),
        false,
        'should NOT have notified lastObject'
      );

      obj.destroy();
    }

    async '@test [A,B,C].unshiftObjects([A,B]) => [A,B,A,B,C] + notify'() {
      let before = newFixture(3);
      let items = [before[0], before[1]]; // note same object as current head. should end up twice
      let after = items.concat(before);
      let obj = this.newObject(before);
      let observer = this.newObserver(obj, '[]', '@each', 'length', 'firstObject', 'lastObject');

      obj.getProperties('firstObject', 'lastObject'); /* Prime the cache */

      obj.unshiftObjects(items);

      // flush observers
      await runLoopSettled();

      this.assert.deepEqual(this.toArray(obj), after, 'post item results');
      this.assert.equal(get(obj, 'length'), after.length, 'length');

      this.assert.equal(observer.timesCalled('[]'), 1, 'should have notified [] once');
      this.assert.equal(observer.timesCalled('@each'), 0, 'should not have notified @each once');
      this.assert.equal(observer.timesCalled('length'), 1, 'should have notified length once');

      this.assert.equal(
        observer.validate('firstObject'),
        true,
        'should NOT have notified firstObject'
      );
      this.assert.equal(
        observer.validate('lastObject'),
        false,
        'should NOT have notified lastObject'
      );

      obj.destroy();
    }
  }

  runArrayTests(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: unshiftObjects',
    UnshiftObjectsTests,
    'MutableArray',
    'NativeArray',
    'ArrayProxy'
  );
}
