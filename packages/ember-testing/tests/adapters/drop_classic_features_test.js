import Adapter from '@ember/test/adapter';
import { getAdapter, setAdapter } from '../../lib/test/adapter';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let originalAdapter;

  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: TestAdapter',
    class extends AbstractTestCase {
      constructor() {
        super();
        originalAdapter = getAdapter();
      }

      teardown() {
        setAdapter(originalAdapter);
      }

      ['@test Adapter extends no other class'](assert) {
        assert.strictEqual(Object.getPrototypeOf(Adapter), Function.prototype);
        assert.strictEqual(Object.getPrototypeOf(Adapter.prototype), Object.prototype);
      }

      ['@test Adapter has no classic static methods'](assert) {
        assert.false('create' in Adapter);
        assert.false('extend' in Adapter);
        assert.false('reopen' in Adapter);
      }

      ['@test a subclass receives the hooks'](assert) {
        class CustomAdapter extends Adapter {
          asyncStart() {
            assert.step('asyncStart');
          }

          asyncEnd() {
            assert.step('asyncEnd');
          }
        }

        setAdapter(new CustomAdapter());

        getAdapter().asyncStart();
        getAdapter().asyncEnd();

        assert.verifySteps(['asyncStart', 'asyncEnd']);
      }

      ['@test the default exception hook rethrows'](assert) {
        let error = new Error('boom');

        assert.throws(() => new Adapter().exception(error), error);
      }
    }
  );
}
