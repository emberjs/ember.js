import Application from '@ember/application';
import Engine from '@ember/engine';
import { isDestroyed } from '@ember/destroyable';
import {
  moduleFor,
  runDestroy,
  runTask,
  AbstractTestCase,
  ModuleBasedTestResolver,
} from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'EMBER_DROP_CLASSIC_FEATURES build flag: Application',
    class extends AbstractTestCase {
      ['@test Application extends only Engine'](assert) {
        assert.strictEqual(Object.getPrototypeOf(Application), Engine);
        assert.strictEqual(Application.extend, undefined);
      }

      async ['@test a subclass with fields boots and builds instances'](assert) {
        class App extends Application {
          Resolver = ModuleBasedTestResolver;
          autoboot = false;
          rootElement = '#qunit-fixture';

          ready() {
            assert.step('ready');
            return super.ready();
          }
        }

        App.initializer({
          name: 'test',
          initialize(app) {
            assert.step(`initializer: ${app.rootElement}`);
          },
        });

        let app = runTask(() => App.create({ name: 'TestApp' }));

        assert.strictEqual(String(app), 'TestApp');
        assert.strictEqual(app.__deprecatedInstance__, undefined, 'no autoboot');

        await runTask(() => app.boot());

        assert.verifySteps(['initializer: #qunit-fixture'], 'ready runs only with autoboot');

        let instance = runTask(() => app.buildInstance());

        runDestroy(app);

        assert.true(app.isDestroyed);
        assert.true(isDestroyed(instance), 'destroying the app destroys its instances');
      }

      ['@test the destructor does not call willDestroy'](assert) {
        class App extends Application {
          Resolver = ModuleBasedTestResolver;
          autoboot = false;

          willDestroy() {
            assert.step('willDestroy');
          }
        }

        let app = runTask(() => App.create());

        runDestroy(app);

        assert.verifySteps([]);
        assert.true(isDestroyed(app));
      }
    }
  );
}
