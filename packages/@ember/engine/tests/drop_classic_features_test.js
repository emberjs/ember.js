import Engine from '@ember/engine';
import EngineInstance from '@ember/engine/instance';
import EmberObject from '@ember/object/lib/ember-object';
import { isDestroyed, registerDestructor } from '@ember/destroyable';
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
  let engine;

  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: EngineInstance',
    class extends TestCase {
      constructor() {
        super();
        engine = run(() => Engine.create({ Resolver: ModuleBasedTestResolver }));
      }

      teardown() {
        run(engine, 'destroy');
        engine = undefined;
      }

      ['@test EngineInstance extends no classic class'](assert) {
        let base = Object.getPrototypeOf(EngineInstance);

        assert.strictEqual(Object.getPrototypeOf(base), Function.prototype);
        assert.strictEqual(Object.getPrototypeOf(base.prototype), Object.prototype);
        assert.notOk(EngineInstance.prototype instanceof EmberObject);
        assert.strictEqual(EngineInstance.extend, undefined);
        assert.strictEqual(EngineInstance.reopen, undefined);
      }

      ['@test create passes its properties to the constructor and assigns them'](assert) {
        let instance = EngineInstance.create({
          base: engine,
          mountPoint: 'foo.bar',
          routable: true,
          extra: 'prop',
        });

        assert.strictEqual(instance.base, engine);
        assert.strictEqual(instance.mountPoint, 'foo.bar');
        assert.true(instance.routable);
        assert.strictEqual(instance.extra, 'prop');

        run(instance, 'destroy');
      }

      ['@test the registry and container proxy methods work'](assert) {
        let instance = EngineInstance.create({ base: engine });

        class Thing {
          static create() {
            assert.step('create');
            return new this();
          }
        }

        instance.register('thing:main', Thing);

        assert.true(instance.hasRegistration('thing:main'));
        assert.strictEqual(instance.resolveRegistration('thing:main'), Thing);
        assert.strictEqual(instance.factoryFor('thing:main').class, Thing);
        assert.ok(instance.lookup('thing:main') instanceof Thing);
        assert.verifySteps(['create']);

        instance.registerOptionsForType('thing', { singleton: false });
        assert.deepEqual(instance.registeredOptionsForType('thing'), { singleton: false });

        instance.unregister('thing:main');
        assert.false(instance.hasRegistration('thing:main'));

        run(instance, 'destroy');
      }

      ['@test destroy runs destructors and destroys the container'](assert) {
        let instance = EngineInstance.create({ base: engine });

        class Thing {
          static create() {
            let thing = new this();
            registerDestructor(thing, () => assert.step('thing destructor'));
            return thing;
          }
        }

        instance.register('thing:main', Thing);
        instance.lookup('thing:main');
        registerDestructor(instance, () => assert.step('instance destructor'));

        run(instance, 'destroy');

        assert.verifySteps(['thing destructor', 'instance destructor']);
        assert.true(isDestroyed(instance));
        assert.true(instance.isDestroyed);
        assert.true(instance.__container__.isDestroyed);
      }
    }
  );
}
