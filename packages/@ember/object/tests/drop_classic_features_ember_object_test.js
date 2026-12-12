import EmberObject from '@ember/object';
import CoreObject from '@ember/object/core';
import PrivateEmberObject from '@ember/object/lib/ember-object';
import PrivateCoreObject from '@ember/object/lib/core-object';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

moduleFor(
  'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: EmberObject',
  class extends AbstractTestCase {
    ['@test the flag removes the EmberObject and CoreObject exports'](assert) {
      /* The flag is a build-time value, so each build checks its own side. */
      let dropped = Boolean(import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES);

      assert.strictEqual(EmberObject, dropped ? undefined : PrivateEmberObject, '@ember/object');
      assert.strictEqual(CoreObject, dropped ? undefined : PrivateCoreObject, '@ember/object/core');
    }
  }
);
