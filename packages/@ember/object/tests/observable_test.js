import { get } from '@ember/object';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

moduleFor(
  'Ember.get()',
  class extends AbstractTestCase {
    ['@test should get normal properties on standard objects'](assert) {
      let object = { normal: 'value', nullProperty: null };
      assert.equal(get(object, 'normal'), 'value');
    }

    ['@test should return null when property is null on standard objects'](assert) {
      let object = { normal: 'value', nullProperty: null };
      assert.equal(get(object, 'nullProperty'), null);
    }

    ['@test raise if the provided object is undefined']() {
      expectAssertion(function () {
        get(undefined, 'key');
      }, /Cannot call get with 'key' on an undefined object/i);
    }
  }
);

moduleFor(
  'Ember.get() with paths',
  class extends AbstractTestCase {
    ['@test should return a property at a given path relative to the passed object - JavaScript hash'](
      assert
    ) {
      let foo = {
        bar: {
          baz: 'blargh',
        },
      };

      assert.equal(get(foo, 'bar.baz'), 'blargh');
    }
  }
);
