import { get } from '@ember/object';
import Mixin, { mixin } from '@ember/object/mixin';
import { moduleFor, AbstractTestCase, expectDeprecation, testUnless } from 'internal-test-helpers';
import { DEPRECATIONS } from '../../../../../../../@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  function K() {}

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Mixin.apply',
    class extends AbstractTestCase {
      [`${testUnless(DEPRECATIONS.DEPRECATE_MIXINS.isRemoved)} @test using apply() should apply properties`](
        assert
      ) {
        expectDeprecation(/Using mixins is deprecated/, DEPRECATIONS.DEPRECATE_MIXINS.isEnabled);

        let MixinA = Mixin.create({ foo: 'FOO', baz: K });
        let obj = {};
        mixin(obj, MixinA);

        assert.equal(get(obj, 'foo'), 'FOO', 'should apply foo');
        assert.equal(get(obj, 'baz'), K, 'should apply foo');
      }

      ['@test applying anonymous properties'](assert) {
        let obj = {};
        mixin(obj, {
          foo: 'FOO',
          baz: K,
        });

        assert.equal(get(obj, 'foo'), 'FOO', 'should apply foo');
        assert.equal(get(obj, 'baz'), K, 'should apply foo');
      }

      ['@test applying null values']() {
        expectAssertion(() => mixin({}, null));
      }

      ['@test applying a property with an undefined value'](assert) {
        let obj = { tagName: '' };
        mixin(obj, { tagName: undefined });

        assert.strictEqual(get(obj, 'tagName'), '');
      }
    }
  );
}
