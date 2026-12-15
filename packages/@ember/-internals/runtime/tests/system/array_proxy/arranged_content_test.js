import { run } from '@ember/runloop';
import { objectAt } from '@ember/-internals/metal';
import ArrayProxy from '@ember/array/proxy';
import { A as emberA } from '@ember/array';
import { moduleFor, AbstractTestCase, expectDeprecation, testUnless } from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

const { DEPRECATE_ARRAY_PROXY, DEPRECATE_EMBER_ARRAY_A } = DEPRECATIONS;
const REMOVED = DEPRECATE_ARRAY_PROXY.isRemoved || DEPRECATE_EMBER_ARRAY_A.isRemoved;
const ENABLED = DEPRECATE_ARRAY_PROXY.isEnabled || DEPRECATE_EMBER_ARRAY_A.isEnabled;
const DEPRECATION = /`ArrayProxy` is deprecated|`A` from `@ember\/array` is deprecated/;

let proxy;

moduleFor(
  'ArrayProxy - arrangedContent matching content',
  class extends AbstractTestCase {
    beforeEach() {
      expectDeprecation(DEPRECATION, ENABLED);
      run(function () {
        proxy = ArrayProxy.create({
          content: emberA([1, 2, 4, 5]),
        });
      });
    }

    afterEach() {
      run(function () {
        proxy.destroy();
      });
    }

    [`${testUnless(REMOVED)} @test insertAt - inserts object at specified index`](assert) {
      run(function () {
        proxy.insertAt(2, 3);
      });
      assert.deepEqual(proxy.get('content'), [1, 2, 3, 4, 5]);
    }

    [`${testUnless(REMOVED)} @test replace - does a standard array replace`](assert) {
      run(function () {
        proxy.replace(1, 2, [3]);
      });
      assert.deepEqual(proxy.get('content'), [1, 3, 5]);
    }

    [`${testUnless(REMOVED)} @test reverseObjects - reverses content`](assert) {
      run(function () {
        proxy.reverseObjects();
      });
      assert.deepEqual(proxy.get('content'), [5, 4, 2, 1]);
    }
  }
);

moduleFor(
  'ArrayProxy - with transforms',
  class extends AbstractTestCase {
    beforeEach() {
      expectDeprecation(DEPRECATION, ENABLED);
      run(function () {
        proxy = class extends ArrayProxy {
          objectAtContent(idx) {
            let obj = objectAt(this.get('arrangedContent'), idx);
            return obj && obj.toString();
          }
        }.create({
          content: emberA([1, 2, 4, 5]),
        });
      });
    }

    afterEach() {
      run(function () {
        proxy.destroy();
      });
    }

    [`${testUnless(REMOVED)} @test popObject - removes last object in arrangedContent`](assert) {
      let popped = proxy.popObject();
      assert.equal(popped, '5', 'returns last object');
      assert.deepEqual(proxy.toArray(), ['1', '2', '4'], 'removes from content');
    }

    [`${testUnless(REMOVED)} @test removeObject - removes object from content`](assert) {
      proxy.removeObject('2');
      assert.deepEqual(proxy.toArray(), ['1', '4', '5']);
    }

    [`${testUnless(REMOVED)} @test removeObjects - removes objects from content`](assert) {
      proxy.removeObjects(['2', '4', '6']);
      assert.deepEqual(proxy.toArray(), ['1', '5']);
    }

    [`${testUnless(REMOVED)} @test shiftObject - removes from start of arrangedContent`](assert) {
      let shifted = proxy.shiftObject();
      assert.equal(shifted, '1', 'returns first object');
      assert.deepEqual(proxy.toArray(), ['2', '4', '5'], 'removes object from content');
    }
  }
);
