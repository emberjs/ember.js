import EmberObject, { get } from '@ember/object';
import { compare } from '@ember/utils';
import Comparable from '../../../../../../../@ember/-internals/runtime/lib/mixins/comparable';
import { moduleFor, AbstractTestCase, expectDeprecation, testUnless } from 'internal-test-helpers';
import { DEPRECATIONS } from '../../../../../../../@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  class Rectangle extends EmberObject.extend(Comparable) {
    length = 0;
    width = 0;

    area() {
      return get(this, 'length') * get(this, 'width');
    }

    compare(a, b) {
      return compare(a.area(), b.area());
    }
  }

  let r1, r2;

  let UTILS = DEPRECATIONS.DEPRECATE_EMBER_UTILS;

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Comparable',
    class extends AbstractTestCase {
      beforeEach() {
        expectDeprecation(
          /The `Comparable` mixin is deprecated/,
          DEPRECATIONS.DEPRECATE_COMPARABLE_MIXIN.isEnabled
        );
        r1 = Rectangle.create({ length: 6, width: 12 });
        r2 = Rectangle.create({ length: 6, width: 13 });
      }

      [`${testUnless(DEPRECATIONS.DEPRECATE_COMPARABLE_MIXIN.isRemoved || UTILS.isRemoved)} @test should be comparable and return the correct result`](
        assert
      ) {
        expectDeprecation(/from `@ember\/utils` is deprecated/, UTILS.isEnabled);

        assert.equal(Comparable.detect(r1), true);
        assert.equal(compare(r1, r1), 0);
        assert.equal(compare(r1, r2), -1);
        assert.equal(compare(r2, r1), 1);
      }
    }
  );
}
