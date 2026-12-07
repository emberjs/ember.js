import Application from '@ember/application';
import ApplicationInstance from '@ember/application/instance';
import EngineInstance from '@ember/engine/instance';
import EmberObject from '@ember/object/lib/ember-object';
import { run } from '@ember/runloop';
import {
  moduleFor,
  ModuleBasedTestResolver,
  AbstractTestCase as TestCase,
} from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let application;

  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: ApplicationInstance',
    class extends TestCase {
      constructor() {
        super();
        application = run(() =>
          Application.create({ autoboot: false, Resolver: ModuleBasedTestResolver })
        );
      }

      teardown() {
        if (application) {
          run(application, 'destroy');
          application = undefined;
        }
      }

      ['@test ApplicationInstance extends EngineInstance and no classic class'](assert) {
        assert.strictEqual(Object.getPrototypeOf(ApplicationInstance), EngineInstance);
        assert.notOk(ApplicationInstance.prototype instanceof EmberObject);
        assert.strictEqual(ApplicationInstance.extend, undefined);
      }

      ['@test buildInstance registers and watches the instance'](assert) {
        let instance = application.buildInstance();

        assert.strictEqual(instance.application, application);
        assert.strictEqual(instance.base, application);
        assert.strictEqual(instance.lookup('-application-instance:main'), instance);
        assert.true(application._applicationInstances.has(instance));

        run(instance, 'destroy');

        assert.false(application._applicationInstances.has(instance));
        assert.true(instance.isDestroyed);
      }

      ['@test destroying the application destroys its instances'](assert) {
        let instance = application.buildInstance();

        run(application, 'destroy');
        application = undefined;

        assert.true(instance.isDestroyed);
      }
    }
  );
}
