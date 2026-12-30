import { AbstractTestCase, moduleFor } from 'internal-test-helpers';
import {
  computed,
  defineProperty,
  get,
  notifyPropertyChange,
  tagForProperty,
  tracked,
} from '../..';

import { track, valueForTag, validateTag } from '@glimmer/validator';

/*
  A class with a tracked accessor `count`, with the decorator applied by hand.

  The legacy decorator build of the tests cannot compile the `accessor`
  keyword, so this does what a stage 3 transform emits.
*/
function classWithTrackedAccessor(decorator, initial) {
  let decorated;

  class Example {
    #count = decorated.init ? decorated.init.call(this, initial) : initial;

    static storage = {
      get() {
        return this.#count;
      },
      set(value) {
        this.#count = value;
      },
    };

    toString() {
      return 'Example';
    }
  }

  decorated = decorator(Example.storage, {
    kind: 'accessor',
    name: 'count',
    static: false,
    private: false,
    addInitializer() {},
    metadata: {},
  });

  Object.defineProperty(Example.prototype, 'count', {
    configurable: true,
    enumerable: false,
    get: decorated.get,
    set: decorated.set,
  });

  return Example;
}

/*
  A class with a tracked field `count`, with the decorator applied the way a
  legacy decorator transform does it: the field gets an initializer that runs
  at the first read.
*/
function classWithTrackedField(decorator, initial) {
  class Example {
    toString() {
      return 'Example';
    }
  }

  let desc = decorator(Example.prototype, 'count', {
    configurable: true,
    enumerable: true,
    writable: true,
    initializer: () => initial,
  });

  Object.defineProperty(Example.prototype, 'count', desc);

  return Example;
}

const FORMS = [
  ['field', classWithTrackedField],
  ['accessor', classWithTrackedAccessor],
];

for (let [form, classWithTracked] of FORMS) {
  moduleFor(
    `@tracked ${form}`,
    class extends AbstractTestCase {
      ['@test a read gives the initial value and a write invalidates'](assert) {
        let Example = classWithTracked(tracked, 0);
        let obj = new Example();

        let tag = track(() => obj.count);
        let snapshot = valueForTag(tag);

        assert.strictEqual(obj.count, 0);
        assert.true(validateTag(tag, snapshot));

        obj.count = 1;

        assert.false(validateTag(tag, snapshot));
        assert.strictEqual(obj.count, 1);
      }

      ['@test a write before the first read keeps the value'](assert) {
        let Example = classWithTracked(tracked, 0);
        let obj = new Example();

        obj.count = 5;

        assert.strictEqual(obj.count, 5);
      }

      ['@test instances do not share a value or a tag'](assert) {
        let Example = classWithTracked(tracked, 0);
        let first = new Example();
        let second = new Example();

        let tag = track(() => second.count);
        let snapshot = valueForTag(tag);

        first.count = 1;

        assert.true(validateTag(tag, snapshot));
        assert.strictEqual(second.count, 0);
      }

      ['@test a write dirties the tag that tagForProperty gave before the first read or write'](
        assert
      ) {
        let Example = classWithTracked(tracked, 0);
        let obj = new Example();

        let tag = tagForProperty(obj, 'count');
        let snapshot = valueForTag(tag);

        obj.count = 1;

        assert.false(validateTag(tag, snapshot));
      }

      ['@test notifyPropertyChange dirties the tag that a read consumed'](assert) {
        let Example = classWithTracked(tracked, 0);
        let obj = new Example();

        let tag = track(() => obj.count);
        let snapshot = valueForTag(tag);

        notifyPropertyChange(obj, 'count');

        assert.false(validateTag(tag, snapshot));
      }

      ['@test a computed property with the property as a dependent key updates'](assert) {
        let Example = classWithTracked(tracked, 1);

        defineProperty(
          Example.prototype,
          'double',
          computed('count', function () {
            return this.count * 2;
          })
        );

        let obj = new Example();

        assert.strictEqual(get(obj, 'double'), 2);

        obj.count = 2;

        assert.strictEqual(get(obj, 'double'), 4);
      }

      ['@test self-assignment invalidates without an equals option'](assert) {
        let Example = classWithTracked(tracked, 0);
        let obj = new Example();

        let tag = track(() => obj.count);
        let snapshot = valueForTag(tag);

        obj.count = 0;

        assert.false(validateTag(tag, snapshot));
      }

      ['@test the equals option skips a write of an equal value'](assert) {
        let Example = classWithTracked(tracked({ equals: (a, b) => a === b }), 0);
        let obj = new Example();

        let tag = track(() => obj.count);
        let snapshot = valueForTag(tag);

        obj.count = 0;

        assert.true(validateTag(tag, snapshot));

        obj.count = 1;

        assert.false(validateTag(tag, snapshot));
        assert.strictEqual(obj.count, 1);
      }

      ['@test a read of an array value consumes the tag of the array'](assert) {
        let Example = classWithTracked(tracked, []);
        let obj = new Example();

        let tag = track(() => obj.count);
        let snapshot = valueForTag(tag);

        notifyPropertyChange(obj.count, '[]');

        assert.false(validateTag(tag, snapshot));
      }

      ['@test a write after a read in the same computation names the object and the key']() {
        let Example = classWithTracked(tracked, 0);
        let obj = new Example();

        expectAssertion(() => {
          track(() => {
            obj.count;
            obj.count = 1;
          });
        }, /You attempted to update `count` on `Example`, but it had already been used previously in the same computation/);
      }
    }
  );
}

moduleFor(
  '@tracked field initializer',
  class extends AbstractTestCase {
    ['@test the initializer runs at the first read, and a write before it skips it'](assert) {
      class Example {}

      Object.defineProperty(
        Example.prototype,
        'count',
        tracked(Example.prototype, 'count', {
          configurable: true,
          enumerable: true,
          writable: true,
          initializer() {
            assert.step('initializer');
            return 0;
          },
        })
      );

      let read = new Example();
      let written = new Example();

      assert.verifySteps([]);
      assert.strictEqual(read.count, 0);
      assert.strictEqual(read.count, 0);
      assert.verifySteps(['initializer']);

      written.count = 5;
      assert.strictEqual(written.count, 5);
      assert.verifySteps([]);
    }

    ['@test the equals option compares against the initial value before the first read'](assert) {
      let Example = classWithTrackedField(tracked({ equals: (a, b) => a === b }), 0);
      let obj = new Example();

      let tag = tagForProperty(obj, 'count');
      let snapshot = valueForTag(tag);

      obj.count = 0;

      assert.true(validateTag(tag, snapshot));

      obj.count = 1;

      assert.false(validateTag(tag, snapshot));
      assert.strictEqual(obj.count, 1);
    }
  }
);

/*
  `@tracked @inner accessor count = initial`, with the decorators applied by
  hand. Decorators apply bottom-up, so `tracked` gets the `get` and `set` of
  `inner`, and not the storage of the class.
*/
function classWithStackedAccessor(inner, initial) {
  let decorated;

  class Example {
    #count = initial;

    static storage = {
      get() {
        return this.#count;
      },
      set(value) {
        this.#count = value;
      },
    };

    get count() {
      return decorated.get.call(this);
    }

    set count(value) {
      decorated.set.call(this, value);
    }
  }

  let context = {
    kind: 'accessor',
    name: 'count',
    static: false,
    private: false,
    addInitializer() {},
    metadata: {},
  };

  decorated = tracked(inner(Example.storage, context), context);

  return Example;
}

moduleFor(
  '@tracked accessor on top of another accessor decorator',
  class extends AbstractTestCase {
    ['@test the inner decorator gets each write of the user, and no other write'](assert) {
      let Example = classWithStackedAccessor(
        ({ get, set }) => ({
          get,
          set(value) {
            assert.step(`set ${value}`);
            set.call(this, value);
          },
        }),
        5
      );
      let obj = new Example();

      assert.strictEqual(obj.count, 5);
      assert.verifySteps([]);

      obj.count = 50;
      obj.count = 60;

      assert.strictEqual(obj.count, 60);
      assert.verifySteps(['set 50', 'set 60']);
    }

    ['@test an inner decorator that changes the written value still applies'](assert) {
      let Example = classWithStackedAccessor(
        ({ get, set }) => ({
          get,
          set(value) {
            set.call(this, Math.min(value, 10));
          },
        }),
        5
      );
      let obj = new Example();

      assert.strictEqual(obj.count, 5);
      assert.strictEqual(obj.count, 5);

      let tag = track(() => obj.count);
      let snapshot = valueForTag(tag);

      obj.count = 50;

      assert.false(validateTag(tag, snapshot));
      assert.strictEqual(obj.count, 10);
    }
  }
);

moduleFor(
  '@tracked field and the tag registry',
  class extends AbstractTestCase {
    ['@test a read consumes the tag that tagForProperty gives'](assert) {
      let Example = classWithTrackedField(tracked, 0);
      let before = new Example();
      let after = new Example();

      let early = tagForProperty(before, 'count');
      let earlySnapshot = valueForTag(early);
      let read = track(() => before.count);
      let readSnapshot = valueForTag(read);

      before.count = 1;

      assert.false(validateTag(early, earlySnapshot), 'a tag from before the first read');
      assert.false(validateTag(read, readSnapshot));

      after.count;

      let late = tagForProperty(after, 'count');
      let lateSnapshot = valueForTag(late);

      after.count = 1;

      assert.false(validateTag(late, lateSnapshot), 'a tag from after the first read');
    }

    ['@test an initializer that throws runs again at the next read'](assert) {
      class Example {}

      let calls = 0;

      Object.defineProperty(
        Example.prototype,
        'count',
        tracked(Example.prototype, 'count', {
          configurable: true,
          enumerable: true,
          writable: true,
          initializer() {
            assert.step('initializer');

            if (calls++ === 0) {
              throw new Error('not ready');
            }

            return 42;
          },
        })
      );

      let obj = new Example();

      assert.throws(() => obj.count, /not ready/);
      assert.strictEqual(obj.count, 42);
      assert.verifySteps(['initializer', 'initializer']);
    }

    ['@test a write invalidates a computation whose read threw in the initializer'](assert) {
      class Example {}

      Object.defineProperty(
        Example.prototype,
        'count',
        tracked(Example.prototype, 'count', {
          configurable: true,
          enumerable: true,
          writable: true,
          initializer() {
            throw new Error('not ready');
          },
        })
      );

      let obj = new Example();
      let tag = track(() => {
        assert.throws(() => obj.count, /not ready/);
      });
      let snapshot = valueForTag(tag);

      obj.count = 1;

      assert.false(validateTag(tag, snapshot));
      assert.strictEqual(obj.count, 1);
    }
  }
);

moduleFor(
  '@tracked accessor with a TrackedValue as its value',
  class extends AbstractTestCase {
    ['@test a read gives the TrackedValue, from the initializer or from a write'](assert) {
      let inner = tracked(1);
      let Example = classWithTrackedAccessor(tracked, inner);
      let obj = new Example();

      assert.strictEqual(obj.count, inner);

      let other = new Example();
      let next = tracked(2);

      other.count = next;

      assert.strictEqual(other.count, next);
    }
  }
);
