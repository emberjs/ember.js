import {
  defineProperty,
  get,
  getProperties,
  notifyPropertyChange,
  set,
  setProperties,
  trySet,
} from '@ember/object';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: property functions of @ember/object',
    class extends AbstractTestCase {
      ['@test the property functions are not exported'](assert) {
        let exports = {
          defineProperty,
          get,
          getProperties,
          notifyPropertyChange,
          set,
          setProperties,
          trySet,
        };

        for (let [name, value] of Object.entries(exports)) {
          assert.strictEqual(value, undefined, name);
        }
      }
    }
  );
}
