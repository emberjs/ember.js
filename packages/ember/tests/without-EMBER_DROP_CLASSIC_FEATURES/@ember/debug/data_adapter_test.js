import DataAdapter from '@ember/debug/data-adapter';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import {
  moduleFor,
  ApplicationTestCase,
  expectDeprecation,
  testUnless,
} from 'internal-test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let { isEnabled, isRemoved } = DEPRECATIONS.DEPRECATE_EMBER_ARRAY_A;

  class TestDataAdapter extends DataAdapter {
    getModelTypes() {
      return [];
    }
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: DataAdapter releaseMethods',
    class extends ApplicationTestCase {
      constructor() {
        super(...arguments);
        this.add('data-adapter:main', TestDataAdapter);
      }

      async adapter() {
        await this.visit('/');
        return this.applicationInstance.lookup('data-adapter:main');
      }

      async [`${testUnless(isRemoved)} @test releaseMethods supports pushObject and removeObject`](
        assert
      ) {
        let adapter = await this.adapter();
        let release = () => {};

        expectDeprecation(
          () => {
            assert.strictEqual(adapter.releaseMethods.pushObject(release), release);
          },
          /`releaseMethods.pushObject` was used on a `DataAdapter`/,
          isEnabled
        );
        assert.deepEqual(adapter.releaseMethods.slice(), [release]);

        expectDeprecation(
          () => {
            assert.strictEqual(
              adapter.releaseMethods.removeObject(release),
              adapter.releaseMethods
            );
          },
          /`releaseMethods.removeObject` was used on a `DataAdapter`/,
          isEnabled
        );
        assert.deepEqual(adapter.releaseMethods.slice(), []);
      }
    }
  );
}
