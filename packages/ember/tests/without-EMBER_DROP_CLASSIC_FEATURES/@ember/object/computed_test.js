import { notifyPropertyChange } from '@ember/-internals/metal';
import { alias, oneWay as reads } from '@ember/object/computed';
import { isArray, A as emberA } from '@ember/array';
import EmberObject, { defineProperty, get, set, computed, observer } from '@ember/object';
import { moduleFor, AbstractTestCase, expectDeprecation, testUnless } from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let EMBER_A = DEPRECATIONS.DEPRECATE_EMBER_ARRAY_A;

  function K() {
    return this;
  }

  function testGet(assert, expect, x, y) {
    assert.equal(get(x, y), expect);
    assert.equal(get(x, y), expect);
    assert.equal(x.get(y), expect);
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: EmberObject computed property',
    class extends AbstractTestCase {
      ['@test computed property on instance'](assert) {
        let MyClass = class extends EmberObject {
          @computed
          get foo() {
            return 'FOO';
          }
        };

        testGet(assert, 'FOO', MyClass.create(), 'foo');
      }

      ['@test computed property on subclass'](assert) {
        let MyClass = class extends EmberObject {
          @computed
          get foo() {
            return 'FOO';
          }
        };

        let Subclass = class extends MyClass {
          @computed
          get foo() {
            return 'BAR';
          }
        };

        testGet(assert, 'BAR', Subclass.create(), 'foo');
      }

      ['@test replacing computed property with regular val'](assert) {
        let MyClass = class extends EmberObject {
          @computed
          get foo() {
            return 'FOO';
          }
        };

        let Subclass = class extends MyClass {
          foo = 'BAR';
        };

        testGet(assert, 'BAR', Subclass.create(), 'foo');
      }

      ['@test complex dependent keys'](assert) {
        let MyClass = class extends EmberObject {
          init() {
            super.init(...arguments);
            set(this, 'bar', { baz: 'BIFF' });
          }

          count = 0;

          @computed('bar.baz')
          get foo() {
            set(this, 'count', get(this, 'count') + 1);
            return get(get(this, 'bar'), 'baz') + ' ' + get(this, 'count');
          }
        };

        let Subclass = class extends MyClass {
          count = 20;
        };

        let obj1 = MyClass.create();
        let obj2 = Subclass.create();

        testGet(assert, 'BIFF 1', obj1, 'foo');
        testGet(assert, 'BIFF 21', obj2, 'foo');

        set(get(obj1, 'bar'), 'baz', 'BLARG');

        testGet(assert, 'BLARG 2', obj1, 'foo');
        testGet(assert, 'BIFF 21', obj2, 'foo');

        set(get(obj2, 'bar'), 'baz', 'BOOM');

        testGet(assert, 'BLARG 2', obj1, 'foo');
        testGet(assert, 'BOOM 22', obj2, 'foo');
      }

      ['@test complex dependent keys changing complex dependent keys'](assert) {
        let MyClass = class extends EmberObject {
          init() {
            super.init(...arguments);
            set(this, 'bar', { baz: 'BIFF' });
          }

          count = 0;

          @computed('bar.baz')
          get foo() {
            set(this, 'count', get(this, 'count') + 1);
            return get(get(this, 'bar'), 'baz') + ' ' + get(this, 'count');
          }
        };

        let Subclass = class extends MyClass {
          init() {
            super.init(...arguments);
            set(this, 'bar2', { baz: 'BIFF2' });
          }

          count = 0;

          @computed('bar2.baz')
          get foo() {
            set(this, 'count', get(this, 'count') + 1);
            return get(get(this, 'bar2'), 'baz') + ' ' + get(this, 'count');
          }
        };

        let obj2 = Subclass.create();

        testGet(assert, 'BIFF2 1', obj2, 'foo');

        set(get(obj2, 'bar'), 'baz', 'BLARG');
        testGet(assert, 'BIFF2 1', obj2, 'foo'); // should not invalidate property

        set(get(obj2, 'bar2'), 'baz', 'BLARG');
        testGet(assert, 'BLARG 2', obj2, 'foo'); // should not invalidate property
      }

      ['@test can retrieve metadata for a computed property'](assert) {
        let MyClass = EmberObject.extend({
          computedProperty: computed(function () {}).meta({ key: 'keyValue' }),
        });

        assert.equal(
          get(MyClass.metaForProperty('computedProperty'), 'key'),
          'keyValue',
          'metadata saved on the computed property can be retrieved'
        );

        let ClassWithNoMetadata = class extends EmberObject {
          @computed
          get computedProperty() {
            return undefined;
          }

          staticProperty = 12;
        };

        assert.equal(
          typeof ClassWithNoMetadata.metaForProperty('computedProperty'),
          'object',
          'returns empty hash if no metadata has been saved'
        );

        expectAssertion(function () {
          ClassWithNoMetadata.metaForProperty('nonexistentProperty');
        }, "metaForProperty() could not find a computed property with key 'nonexistentProperty'.");

        expectAssertion(function () {
          ClassWithNoMetadata.metaForProperty('staticProperty');
        }, "metaForProperty() could not find a computed property with key 'staticProperty'.");
      }

      [`${testUnless(DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test overriding a computed property with null removes it from eachComputedProperty iteration`](
        assert
      ) {
        expectDeprecation(
          /from `@ember\/object(\/observers)?` is deprecated/,
          DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled
        );

        let MyClass = EmberObject.extend({
          foo: computed(function () {}),

          fooDidChange: observer('foo', function () {}),

          bar: computed(function () {}),
        });

        let SubClass = MyClass.extend({
          foo: null,
        });

        let list = [];

        SubClass.eachComputedProperty((name) => list.push(name));

        assert.deepEqual(
          list.sort(),
          ['bar'],
          'overridding with null removes from eachComputedProperty listing'
        );
      }

      [`${testUnless(DEPRECATIONS.DEPRECATE_COMPUTED_MACROS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test can iterate over a list of computed properties for a class`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(
          /from `@ember\/object\/computed` is deprecated/,
          DEPRECATIONS.DEPRECATE_COMPUTED_MACROS.isEnabled
        );

        let MyClass = EmberObject.extend({
          foo: computed(function () {}),

          fooDidChange: observer('foo', function () {}),

          bar: computed(function () {}),

          qux: alias('foo'),
        });

        let SubClass = MyClass.extend({
          baz: computed(function () {}),
        });

        SubClass.reopen({
          bat: computed(function () {}).meta({ iAmBat: true }),
        });

        let list = [];

        MyClass.eachComputedProperty(function (name) {
          list.push(name);
        });

        assert.deepEqual(
          list.sort(),
          ['bar', 'foo', 'qux'],
          'watched and unwatched computed properties are iterated'
        );

        list = [];

        SubClass.eachComputedProperty(function (name, meta) {
          list.push(name);

          if (name === 'bat') {
            assert.deepEqual(meta, { iAmBat: true });
          } else {
            assert.deepEqual(meta, {});
          }
        });

        assert.deepEqual(
          list.sort(),
          ['bar', 'bat', 'baz', 'foo', 'qux'],
          'all inherited properties are included'
        );
      }

      [`${testUnless(DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test list of properties updates when an additional property is added (such cache busting)`](
        assert
      ) {
        expectDeprecation(
          /from `@ember\/object(\/observers)?` is deprecated/,
          DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled
        );

        let MyClass = EmberObject.extend({
          foo: computed(K),

          fooDidChange: observer('foo', function () {}),

          bar: computed(K),
        });

        let list = [];

        MyClass.eachComputedProperty(function (name) {
          list.push(name);
        });

        assert.deepEqual(list.sort(), ['bar', 'foo'].sort(), 'expected two computed properties');

        MyClass.reopen({
          baz: computed(K),
        });

        MyClass.create().destroy(); // force apply mixins

        list = [];

        MyClass.eachComputedProperty(function (name) {
          list.push(name);
        });

        assert.deepEqual(
          list.sort(),
          ['bar', 'foo', 'baz'].sort(),
          'expected three computed properties'
        );

        defineProperty(MyClass.prototype, 'qux', computed(K));

        list = [];

        MyClass.eachComputedProperty(function (name) {
          list.push(name);
        });

        assert.deepEqual(
          list.sort(),
          ['bar', 'foo', 'baz', 'qux'].sort(),
          'expected four computed properties'
        );
      }

      ['@test Calling _super in call outside the immediate function of a CP getter works'](assert) {
        let macroCalls = 0;
        function macro(callback) {
          return computed(function () {
            macroCalls++;
            return callback.call(this);
          });
        }

        let MyClass = EmberObject.extend({
          foo: computed(function () {
            return 'FOO';
          }),
        });

        let SubClass = MyClass.extend({
          foo: macro(function () {
            return this._super();
          }),
        });

        assert.strictEqual(get(SubClass.create(), 'foo'), 'FOO', 'super value is fetched');
        assert.strictEqual(macroCalls, 1, "the macro's getter is used");
      }

      ['@test Calling _super in apply outside the immediate function of a CP getter works'](
        assert
      ) {
        let macroCalls = 0;
        function macro(callback) {
          return computed(function () {
            macroCalls++;
            return callback.apply(this);
          });
        }

        let MyClass = EmberObject.extend({
          foo: computed(function () {
            return 'FOO';
          }),
        });

        let SubClass = MyClass.extend({
          foo: macro(function () {
            return this._super();
          }),
        });

        assert.strictEqual(get(SubClass.create(), 'foo'), 'FOO', 'super value is fetched');
        assert.strictEqual(macroCalls, 1, "the macro's getter is used");
      }

      [`${testUnless(DEPRECATIONS.DEPRECATE_COMPUTED_MACROS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test observing prop installed with computed macro reads and overriding it in create() works`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(
          /from `@ember\/object\/computed` is deprecated/,
          DEPRECATIONS.DEPRECATE_COMPUTED_MACROS.isEnabled
        );

        let Obj = EmberObject.extend({
          name: reads('model.name'),
          nameDidChange: observer('name', function () {}),
        });

        let obj1 = Obj.create({ name: '1' });
        let obj2 = Obj.create({ name: '2' });

        assert.equal(obj1.get('name'), '1');
        assert.equal(obj2.get('name'), '2');

        obj1.destroy();
        obj2.destroy();
      }

      ['@test native getters and setters work'](assert) {
        let MyClass = class extends EmberObject {
          bar = 123;

          @computed
          get foo() {
            return this.bar;
          }

          set foo(value) {
            this.bar = value;
          }
        };

        let instance = MyClass.create();

        assert.equal(instance.foo, 123, 'getters work');
        instance.foo = 456;
        assert.equal(instance.bar, 456, 'setters work');
      }

      [`${testUnless(EMBER_A.isRemoved)} @test @each on maybe array`](assert) {
        expectDeprecation(/`A` from `@ember\/array` is deprecated/, EMBER_A.isEnabled);

        let Normalizer = EmberObject.extend({
          options: null, // null | undefined | { value: any } | Array<{ value: any }>

          // Normalize into Array<any>
          normalized: computed('options', 'options.value', 'options.@each.value', function () {
            let { options } = this;

            if (isArray(options)) {
              return options.map((item) => item.value);
            } else if (options !== null && typeof options === 'object') {
              return [options.value];
            } else {
              return [];
            }
          }),
        });

        let n = Normalizer.create();
        assert.deepEqual(n.normalized, []);

        n.set('options', { value: 'foo' });
        assert.deepEqual(n.normalized, ['foo']);

        n.set('options.value', 'bar');
        assert.deepEqual(n.normalized, ['bar']);

        n.set('options', { extra: 'wat', value: 'baz' });
        assert.deepEqual(n.normalized, ['baz']);

        n.set('options', emberA([{ value: 'foo' }]));
        assert.deepEqual(n.normalized, ['foo']);

        n.options.pushObject({ value: 'bar' });
        assert.deepEqual(n.normalized, ['foo', 'bar']);

        n.options.pushObject({ extra: 'wat', value: 'baz' });
        assert.deepEqual(n.normalized, ['foo', 'bar', 'baz']);

        n.options.clear();
        assert.deepEqual(n.normalized, []);

        n.set('options', [{ value: 'foo' }, { value: 'bar' }]);
        assert.deepEqual(n.normalized, ['foo', 'bar']);

        set(n.options[0], 'value', 'FOO');
        assert.deepEqual(n.normalized, ['FOO', 'bar']);

        n.set('options', null);
        assert.deepEqual(n.normalized, []);
      }

      ['@test @each works on array with falsy values'](assert) {
        let obj = class extends EmberObject {
          falsy = [null, undefined, false, '', 0, {}];
          truthy = [true, 'foo', 123];

          @computed('falsy.@each.foo')
          get falsyComputed() {
            assert.ok(true, 'falsy computed');
            return false;
          }

          @computed('truthy.@each.foo')
          get truthyComputed() {
            assert.ok(true, 'truthy computed');
            return true;
          }
        }.create();

        // should throw no errors
        obj.falsyComputed;

        expectAssertion(() => {
          obj.truthyComputed;
        }, /When using @each to observe the array `true,foo,123`, the items in the array must be objects/);
      }

      ['@test @each works with array-likes'](assert) {
        class ArrayLike {
          constructor(arr = []) {
            this.inner = arr;
          }

          get length() {
            return this.inner.length;
          }

          objectAt(index) {
            return this.inner[index];
          }

          map(fn) {
            return this.inner.map(fn);
          }
        }

        let Normalizer = EmberObject.extend({
          options: null, // null | ArrayLike<{ value: any }>

          // Normalize into Array<any>
          normalized: computed('options.@each.value', function () {
            let options = this.options || [];
            return options.map((item) => item.value);
          }),
        });

        let n = Normalizer.create();
        assert.deepEqual(n.normalized, []);

        let options = new ArrayLike([{ value: 'foo' }]);

        n.set('options', options);
        assert.deepEqual(n.normalized, ['foo']);

        set(options.objectAt(0), 'value', 'bar');
        assert.deepEqual(n.normalized, ['bar']);
      }

      [`${testUnless(DEPRECATIONS.DEPRECATE_COMPUTED_MACROS.isRemoved)} @test lazy computation cannot cause infinite cycles`](
        assert
      ) {
        expectDeprecation(
          /from `@ember\/object\/computed` is deprecated/,
          DEPRECATIONS.DEPRECATE_COMPUTED_MACROS.isEnabled
        );

        // This is based off a real world bug found in ember-cp-validations:
        // https://github.com/offirgolan/ember-cp-validations/issues/659
        let CycleObject = class extends EmberObject {
          @computed
          get foo() {
            return class extends EmberObject {
              parent = this;
              @alias('parent.foo')
              alias;
            }.create();
          }

          @computed('foo.alias')
          get bar() {
            return true;
          }
        };

        let obj = CycleObject.create();

        obj.bar;
        obj.foo;

        assert.ok(true);
      }

      ['@test computeds can have cycles'](assert) {
        class CycleObject {
          // eslint-disable-next-line getter-return
          @computed('bar')
          get foo() {}

          // eslint-disable-next-line getter-return
          @computed('foo')
          get bar() {}
        }

        let obj = new CycleObject();

        obj.bar;
        obj.foo;

        notifyPropertyChange(obj, 'bar');

        obj.foo;

        assert.ok(true);
      }
    }
  );
}
