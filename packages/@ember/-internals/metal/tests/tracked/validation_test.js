import { get, set, tracked } from '../..';

import { AbstractTestCase, moduleFor } from 'internal-test-helpers';
import { track, valueForTag, validateTag } from '@glimmer/validator';

moduleFor(
  '@tracked get validation',
  class extends AbstractTestCase {
    [`@test autotracking should work with tracked fields`](assert) {
      class Tracked {
        @tracked first = undefined;
        constructor(first) {
          this.first = first;
        }
      }

      let obj = new Tracked('Tom', 'Dale');

      let tag = track(() => obj.first);
      let snapshot = valueForTag(tag);

      assert.equal(obj.first, 'Tom', 'The full name starts correct');
      assert.equal(validateTag(tag, snapshot), true);

      snapshot = valueForTag(tag);
      assert.equal(validateTag(tag, snapshot), true);

      obj.first = 'Thomas';

      assert.equal(validateTag(tag, snapshot), false);

      assert.equal(obj.first, 'Thomas');
      snapshot = valueForTag(tag);

      assert.equal(validateTag(tag, snapshot), true);
    }

    [`@test autotracking should work with initializers (${import.meta.env.VITE_STABLE_DECORATORS ? 'stable' : 'legacy'} decorators)`](
      assert
    ) {
      class Tracked {
        @tracked first = `first: ${this.second}`;
        @tracked second = 'second';
      }

      let obj = new Tracked();

      let tag = track(() => obj.first);
      let snapshot = valueForTag(tag);

      let expectedInitialValue = import.meta.env.VITE_STABLE_DECORATORS
        ? 'first: undefined'
        : 'first: second';

      assert.equal(obj.first, expectedInitialValue, 'The value initializes correctly');
      assert.equal(validateTag(tag, snapshot), true);

      snapshot = valueForTag(tag);
      assert.equal(validateTag(tag, snapshot), true);

      obj.second = '2nd';

      // See: https://github.com/glimmerjs/glimmer-vm/pull/1018
      // assert.equal(validate(tag, snapshot), true);

      assert.equal(obj.first, expectedInitialValue, 'The value stays the same once initialized');
      snapshot = valueForTag(tag);

      assert.equal(validateTag(tag, snapshot), true);

      obj.first = 'FIRST!!!';

      assert.equal(validateTag(tag, snapshot), false);

      assert.equal(obj.first, 'FIRST!!!');
      snapshot = valueForTag(tag);

      assert.equal(validateTag(tag, snapshot), true);
    }

    [`@test autotracking should work with native getters`](assert) {
      class Tracked {
        @tracked first = undefined;
        @tracked last = undefined;
        constructor(first, last) {
          this.first = first;
          this.last = last;
        }

        get full() {
          return `${this.first} ${this.last}`;
        }
      }

      let obj = new Tracked('Tom', 'Dale');

      let tag = track(() => obj.full);
      let snapshot = valueForTag(tag);

      assert.equal(obj.full, 'Tom Dale', 'The full name starts correct');
      assert.equal(validateTag(tag, snapshot), true);

      snapshot = valueForTag(tag);
      assert.equal(validateTag(tag, snapshot), true);

      obj.first = 'Thomas';

      assert.equal(validateTag(tag, snapshot), false);

      assert.equal(obj.full, 'Thomas Dale');
      snapshot = valueForTag(tag);

      assert.equal(validateTag(tag, snapshot), true);
    }

    [`@test autotracking should work with native setters`](assert) {
      class Tracked {
        @tracked first = undefined;
        @tracked last = undefined;
        constructor(first, last) {
          this.first = first;
          this.last = last;
        }

        get full() {
          return `${this.first} ${this.last}`;
        }

        set full(value) {
          let [first, last] = value.split(' ');

          this.first = first;
          this.last = last;
        }
      }

      let obj = new Tracked('Tom', 'Dale');

      let tag = track(() => obj.full);
      let snapshot = valueForTag(tag);

      assert.equal(obj.full, 'Tom Dale', 'The full name starts correct');
      assert.equal(validateTag(tag, snapshot), true);

      snapshot = valueForTag(tag);
      assert.equal(validateTag(tag, snapshot), true);

      obj.full = 'Melanie Sumner';

      assert.equal(validateTag(tag, snapshot), false);

      assert.equal(obj.full, 'Melanie Sumner');
      assert.equal(obj.first, 'Melanie');
      assert.equal(obj.last, 'Sumner');
      snapshot = valueForTag(tag);

      assert.equal(validateTag(tag, snapshot), true);
    }

    [`@test interaction with Ember object model (tracked property depending on Ember property)`](
      assert
    ) {
      class Tracked {
        constructor(name) {
          this.name = name;
        }

        get full() {
          return `${get(this, 'name.first')} ${get(this, 'name.last')}`;
        }
      }

      let tom = { first: 'Tom', last: 'Dale' };

      let obj = new Tracked(tom);

      let tag = track(() => obj.full);
      assert.equal(obj.full, 'Tom Dale');

      let snapshot = valueForTag(tag);
      assert.equal(validateTag(tag, snapshot), true);

      set(tom, 'first', 'Thomas');
      assert.equal(validateTag(tag, snapshot), false, 'invalid after setting with Ember set');

      assert.equal(obj.full, 'Thomas Dale');
      snapshot = valueForTag(tag);

      assert.equal(validateTag(tag, snapshot), true);

      set(obj, 'name', { first: 'Ricardo', last: 'Mendes' });

      assert.equal(validateTag(tag, snapshot), false, 'invalid after setting with Ember set');

      assert.equal(obj.full, 'Ricardo Mendes');
      snapshot = valueForTag(tag);

      assert.equal(validateTag(tag, snapshot), true);
    }

    ['@test gives helpful assertion when a tracked property is mutated after access in with an autotracking transaction']() {
      class MyObject {
        @tracked value;
        toString() {
          return 'MyObject';
        }
      }

      let obj = new MyObject();

      expectAssertion(() => {
        track(() => {
          obj.value;
          obj.value = 123;
        });
      }, /You attempted to update `value` on `MyObject`, but it had already been used previously in the same computation/);
    }
  }
);
