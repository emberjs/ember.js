import * as objectExports from '@ember/object';
import * as coreExports from '@ember/object/core';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: @ember/object',
    class extends AbstractTestCase {
      ['@test the flag removes the default exports of @ember/object and @ember/object/core'](
        assert
      ) {
        assert.strictEqual(objectExports.default, undefined, '@ember/object');
        assert.strictEqual(coreExports.default, undefined, '@ember/object/core');
      }
    }
  );
}
