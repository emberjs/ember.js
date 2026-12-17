import EmberObject from '@ember/object';
import CoreObject from '@ember/object/core';
import PrivateEmberObject from '@ember/object/lib/ember-object';
import PrivateCoreObject from '@ember/object/lib/core-object';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: @ember/object default exports',
    class extends AbstractTestCase {
      ['@test @ember/object and @ember/object/core export EmberObject and CoreObject'](assert) {
        assert.strictEqual(EmberObject, PrivateEmberObject, '@ember/object');
        assert.strictEqual(CoreObject, PrivateCoreObject, '@ember/object/core');
      }
    }
  );
}
