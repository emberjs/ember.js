import { isEmpty } from '@ember/utils';
import { moduleFor, AbstractTestCase, expectDeprecation, testUnless } from 'internal-test-helpers';
import ObjectProxy from '@ember/object/proxy';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let UTILS = DEPRECATIONS.DEPRECATE_EMBER_UTILS;

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: isEmpty',
    class extends AbstractTestCase {
      [`${testUnless(UTILS.isRemoved)} @test isEmpty`](assert) {
        expectDeprecation(/from `@ember\/utils` is deprecated/, UTILS.isEnabled);

        let string = 'string';
        let fn = function () {};
        let object = { length: 0 };

        assert.equal(true, isEmpty(null), 'for null');
        assert.equal(true, isEmpty(undefined), 'for undefined');
        assert.equal(true, isEmpty(''), 'for an empty String');
        assert.equal(false, isEmpty('  '), 'for a whitespace String');
        assert.equal(false, isEmpty('\n\t'), 'for another whitespace String');
        assert.equal(false, isEmpty(true), 'for true');
        assert.equal(false, isEmpty(false), 'for false');
        assert.equal(false, isEmpty(string), 'for a String');
        assert.equal(false, isEmpty(fn), 'for a Function');
        assert.equal(false, isEmpty(0), 'for 0');
        assert.equal(true, isEmpty([]), 'for an empty Array');
        assert.equal(false, isEmpty({}), 'for an empty Object');
        assert.equal(true, isEmpty(object), "for an Object that has zero 'length'");
      }

      [`${testUnless(DEPRECATIONS.DEPRECATE_OBJECT_PROXY.isRemoved || UTILS.isRemoved)} @test isEmpty with an ObjectProxy`](
        assert
      ) {
        expectDeprecation(/from `@ember\/utils` is deprecated/, UTILS.isEnabled);

        expectDeprecation(
          /`ObjectProxy` is deprecated/,
          DEPRECATIONS.DEPRECATE_OBJECT_PROXY.isEnabled
        );

        let proxy = ObjectProxy.create({ content: { size: 0 } });

        assert.equal(true, isEmpty(proxy), "for a proxy that has zero 'size'");
      }
    }
  );
}
