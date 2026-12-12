import ObjectProxy from '@ember/object/proxy';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: ObjectProxy',
    class extends AbstractTestCase {
      ['@test ObjectProxy is not exported'](assert) {
        assert.strictEqual(ObjectProxy, undefined);
      }
    }
  );
}
