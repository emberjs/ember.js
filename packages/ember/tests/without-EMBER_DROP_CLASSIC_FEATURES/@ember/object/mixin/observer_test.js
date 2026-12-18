import { set, get, observer } from '@ember/object';
import Mixin, { mixin } from '@ember/object/mixin';
import {
  moduleFor,
  AbstractTestCase,
  runLoopSettled,
  expectDeprecation,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '../../../../../../@ember/-internals/deprecations';
import { destroy } from '@glimmer/destroyable';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let obj;

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Mixin observer',
    class extends AbstractTestCase {
      afterEach() {
        if (obj !== undefined) {
          destroy(obj);
          obj = undefined;
          return runLoopSettled();
        }
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test global observer helper`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let MyMixin = Mixin.create({
          count: 0,

          foo: observer('bar', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        obj = mixin({}, MyMixin);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj, 'bar', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 1, 'should invoke observer after change');
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test global observer helper takes multiple params`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let MyMixin = Mixin.create({
          count: 0,

          foo: observer('bar', 'baz', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        obj = mixin({}, MyMixin);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj, 'bar', 'BAZ');
        await runLoopSettled();

        set(obj, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 2, 'should invoke observer after change');

        destroy(obj);
        await runLoopSettled();
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test replacing observer should remove old observer`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let MyMixin = Mixin.create({
          count: 0,

          foo: observer('bar', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        let Mixin2 = Mixin.create({
          foo: observer('baz', function () {
            set(this, 'count', get(this, 'count') + 10);
          }),
        });

        obj = mixin({}, MyMixin, Mixin2);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj, 'bar', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 0, 'should not invoke observer after change');

        set(obj, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 10, 'should invoke observer after change');
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test observing chain with property before`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let obj2 = { baz: 'baz' };

        let MyMixin = Mixin.create({
          count: 0,
          bar: obj2,
          foo: observer('bar.baz', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        obj = mixin({}, MyMixin);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj2, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 1, 'should invoke observer after change');
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test observing chain with property after`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let obj2 = { baz: 'baz' };

        let MyMixin = Mixin.create({
          count: 0,
          foo: observer('bar.baz', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
          bar: obj2,
        });

        obj = mixin({}, MyMixin);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj2, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 1, 'should invoke observer after change');
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test observing chain with property in mixin applied later`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let obj2 = { baz: 'baz' };

        let MyMixin = Mixin.create({
          count: 0,
          foo: observer('bar.baz', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        let MyMixin2 = Mixin.create({ bar: obj2 });

        obj = mixin({}, MyMixin);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        MyMixin2.apply(obj);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj2, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 1, 'should invoke observer after change');
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test observing chain with existing property`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let obj2 = { baz: 'baz' };

        let MyMixin = Mixin.create({
          count: 0,
          foo: observer('bar.baz', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        obj = mixin({ bar: obj2 }, MyMixin);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj2, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 1, 'should invoke observer after change');
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test observing chain with property in mixin before`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let obj2 = { baz: 'baz' };
        let MyMixin2 = Mixin.create({ bar: obj2 });

        let MyMixin = Mixin.create({
          count: 0,
          foo: observer('bar.baz', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        obj = mixin({}, MyMixin2, MyMixin);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj2, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 1, 'should invoke observer after change');
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test observing chain with property in mixin after`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let obj2 = { baz: 'baz' };
        let MyMixin2 = Mixin.create({ bar: obj2 });

        let MyMixin = Mixin.create({
          count: 0,
          foo: observer('bar.baz', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        obj = mixin({}, MyMixin, MyMixin2);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj2, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 1, 'should invoke observer after change');
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved || DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isRemoved)} @test observing chain with overridden property`](
        assert
      ) {
        if (DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS.isEnabled) {
          expectDeprecation(/from `@ember\/object(\/observers)?` is deprecated/);
        }

        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let obj2 = { baz: 'baz' };
        let obj3 = { baz: 'foo' };

        let MyMixin2 = Mixin.create({ bar: obj3 });

        let MyMixin = Mixin.create({
          count: 0,
          foo: observer('bar.baz', function () {
            set(this, 'count', get(this, 'count') + 1);
          }),
        });

        obj = mixin({ bar: obj2 }, MyMixin, MyMixin2);
        assert.equal(get(obj, 'count'), 0, 'should not invoke observer immediately');

        set(obj2, 'baz', 'BAZ');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 0, 'should not invoke observer after change');

        set(obj3, 'baz', 'BEAR');
        await runLoopSettled();

        assert.equal(get(obj, 'count'), 1, 'should invoke observer after change');
      }
    }
  );
}
