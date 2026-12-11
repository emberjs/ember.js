import { run } from '@ember/runloop';
import Adapter from '@ember/test/adapter';
import EmberObject from '@ember/object';
import { getAdapter, setAdapter } from '../../../../../ember-testing/lib/test/adapter';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let adapter, originalAdapter;

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: ember-testing Adapter',
    class extends AbstractTestCase {
      constructor() {
        super();
        originalAdapter = getAdapter();
        adapter = Adapter.create();
      }

      teardown() {
        setAdapter(originalAdapter);
        run(adapter, adapter.destroy);
      }

      ['@test Adapter is an EmberObject'](assert) {
        assert.ok(adapter instanceof EmberObject);
      }

      ['@test exception throws'](assert) {
        let error = 'Hai';
        let thrown;

        try {
          adapter.exception(error);
        } catch (e) {
          thrown = e;
        }
        assert.equal(thrown, error);
      }

      ['@test Setting a test adapter made with extend and create'](assert) {
        let CustomAdapter = Adapter.extend({
          asyncStart() {
            assert.step('asyncStart');
          },
        });

        let custom = CustomAdapter.create();
        setAdapter(custom);

        getAdapter().asyncStart();

        assert.verifySteps(['asyncStart']);
        run(custom, custom.destroy);
      }
    }
  );
}
