import { setEmberArray, isEmberArray } from '@ember/array/-internals';
import { isArray } from '@ember/array';
import ArrayProxy from '@ember/array/proxy';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

moduleFor(
  '@ember/-internals/utils Trackable Object',
  class extends AbstractTestCase {
    ['@test classes'](assert) {
      class Test {
        constructor() {
          setEmberArray(this);
        }
      }

      let instance = new Test();

      assert.equal(isEmberArray(instance), true);
    }

    ['@test isArray recognizes ArrayProxy subclass with unknownProperty'](assert) {
      class Errors extends ArrayProxy {
        unknownProperty() {}
      }

      assert.equal(isArray(Errors.create({ content: [] })), true);
      assert.equal(isArray(ArrayProxy.create({ content: [] })), true);
    }
  }
);
