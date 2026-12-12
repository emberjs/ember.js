import ArrayProxy from '@ember/array/proxy';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: ArrayProxy',
    class extends AbstractTestCase {
      ['@test ArrayProxy is not exported'](assert) {
        assert.strictEqual(ArrayProxy, undefined);
      }
    }
  );
}
