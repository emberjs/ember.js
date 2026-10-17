import { empty, notEmpty, none } from '@ember/object/computed';
import EmberObject, { get, set, defineProperty } from '@ember/object';
import { A as emberA } from '@ember/array';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { moduleFor, AbstractTestCase, expectDeprecation, testUnless } from 'internal-test-helpers';

const { isEnabled, isRemoved } = DEPRECATIONS.DEPRECATE_EMBER_UTILS;
const EMBER_A = DEPRECATIONS.DEPRECATE_EMBER_ARRAY_A;

moduleFor(
  'CP macros',
  class extends AbstractTestCase {
    [`${testUnless(isRemoved || EMBER_A.isRemoved)} @test empty part 1/2`](assert) {
      expectDeprecation(/`A` from `@ember\/array` is deprecated/, EMBER_A.isEnabled);
      expectDeprecation(/`empty` from `@ember\/object\/computed` is deprecated/, isEnabled);
      expectDeprecation(/`isEmpty` from `@ember\/utils` is deprecated/, isEnabled);

      let obj = class extends EmberObject {
        bestLannister = null;
        lannisters = null;

        @empty('bestLannister') bestLannisterUnspecified;
        @empty('lannisters') noLannistersKnown;
      }.create({
        lannisters: emberA(),
      });

      assert.equal(get(obj, 'bestLannisterUnspecified'), true, 'bestLannister initially empty');
      assert.equal(get(obj, 'noLannistersKnown'), true, 'lannisters initially empty');

      get(obj, 'lannisters').pushObject('Tyrion');
      set(obj, 'bestLannister', 'Tyrion');

      assert.equal(get(obj, 'bestLannisterUnspecified'), false, 'empty respects strings');
      assert.equal(get(obj, 'noLannistersKnown'), false, 'empty respects array mutations');
    }

    [`${testUnless(isRemoved || EMBER_A.isRemoved)} @test notEmpty part 1/2`](assert) {
      expectDeprecation(/`A` from `@ember\/array` is deprecated/, EMBER_A.isEnabled);
      expectDeprecation(/`notEmpty` from `@ember\/object\/computed` is deprecated/, isEnabled);
      expectDeprecation(/`isEmpty` from `@ember\/utils` is deprecated/, isEnabled);

      let obj = class extends EmberObject {
        bestLannister = null;
        lannisters = null;

        @notEmpty('bestLannister') bestLannisterSpecified;
        @notEmpty('lannisters') LannistersKnown;
      }.create({
        lannisters: emberA(),
      });

      assert.equal(get(obj, 'bestLannisterSpecified'), false, 'bestLannister initially empty');
      assert.equal(get(obj, 'LannistersKnown'), false, 'lannisters initially empty');

      get(obj, 'lannisters').pushObject('Tyrion');
      set(obj, 'bestLannister', 'Tyrion');

      assert.equal(get(obj, 'bestLannisterSpecified'), true, 'empty respects strings');
      assert.equal(get(obj, 'LannistersKnown'), true, 'empty respects array mutations');
    }

    [`${testUnless(isRemoved)} @test empty part 2/2`](assert) {
      expectDeprecation(/`empty` from `@ember\/object\/computed` is deprecated/, isEnabled);
      expectDeprecation(/`isEmpty` from `@ember\/utils` is deprecated/, isEnabled);

      let obj = { foo: [], bar: undefined, baz: null, quz: '' };
      defineProperty(obj, 'fooEmpty', empty('foo'));
      defineProperty(obj, 'barEmpty', empty('bar'));
      defineProperty(obj, 'bazEmpty', empty('baz'));
      defineProperty(obj, 'quzEmpty', empty('quz'));

      assert.equal(get(obj, 'fooEmpty'), true);
      set(obj, 'foo', [1]);
      assert.equal(get(obj, 'fooEmpty'), false);
      assert.equal(get(obj, 'barEmpty'), true);
      assert.equal(get(obj, 'bazEmpty'), true);
      assert.equal(get(obj, 'quzEmpty'), true);
      set(obj, 'quz', 'asdf');
      assert.equal(get(obj, 'quzEmpty'), false);
    }

    [`${testUnless(isRemoved)} @test notEmpty part 2/2`](assert) {
      expectDeprecation(/`notEmpty` from `@ember\/object\/computed` is deprecated/, isEnabled);
      expectDeprecation(/`isEmpty` from `@ember\/utils` is deprecated/, isEnabled);

      let obj = { items: [1] };
      defineProperty(obj, 'hasItems', notEmpty('items'));

      assert.equal(get(obj, 'hasItems'), true, 'is not empty');

      set(obj, 'items', []);

      assert.equal(get(obj, 'hasItems'), false, 'is empty');
    }

    [`${testUnless(isRemoved)} @test none`](assert) {
      expectDeprecation(/`none` from `@ember\/object\/computed` is deprecated/, isEnabled);
      expectDeprecation(/`isNone` from `@ember\/utils` is deprecated/, isEnabled);

      let obj = { food: null };
      defineProperty(obj, 'isHungry', none('food'));

      assert.true(get(obj, 'isHungry'), 'null is none');

      set(obj, 'food', 'Banana');

      assert.false(get(obj, 'isHungry'), 'a string is not none');

      set(obj, 'food', undefined);

      assert.true(get(obj, 'isHungry'), 'undefined is none');
    }
  }
);
