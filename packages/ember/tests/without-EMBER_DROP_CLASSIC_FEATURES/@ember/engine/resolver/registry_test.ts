import Application from '@ember/application';
import Service from '@ember/service';
import { run } from '@ember/runloop';
import type ApplicationInstance from '@ember/application/instance';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  const { module, test } = QUnit;

  module(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: strict-resolver | Application with modules',
    function (hooks) {
      let app: Application | undefined;
      let instance: ApplicationInstance | undefined;

      hooks.afterEach(function () {
        run(() => {
          instance?.destroy();
          app?.destroy();
        });
        instance = undefined;
        app = undefined;
      });

      test('registered stuff can be looked up', async function (assert) {
        class Foo {
          static create() {
            return new this();
          }

          two = 2;
        }

        app = Application.create({
          modules: {},
          rootElement: document.querySelector('#qunit-fixture')!,
          autoboot: false,
        });

        instance = (await app.visit('/', {})) as ApplicationInstance;

        instance.register('not-standard:main', Foo);

        let value = instance.lookup('not-standard:main') as Foo;

        assert.strictEqual(value.two, 2);
      });

      test('resolves modules provided via modules property', async function (assert) {
        class MyService extends Service {
          weDidIt = true;
        }

        app = Application.create({
          modules: {
            './services/my-thing': { default: MyService },
          },
          rootElement: document.querySelector('#qunit-fixture')!,
          autoboot: false,
        });

        instance = (await app.visit('/', {})) as ApplicationInstance;
        let service = instance.lookup('service:my-thing') as MyService;

        assert.ok(service, 'service was found');
        assert.ok(service.weDidIt, 'service has the right property');
      });
    }
  );
}
