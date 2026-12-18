import Engine from '@ember/engine';
import EngineInstance from '@ember/engine/instance';
import EmberObject from '@ember/object';
import { isDestroyed, registerDestructor } from '@ember/destroyable';
import { run } from '@ember/runloop';
import Namespace from '@ember/application/namespace';
import { NAMESPACES } from '@ember/-internals/metal';
import {
  moduleFor,
  runDestroy,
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

  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: Engine',
    class extends TestCase {
      ['@test Engine has a plain base and no classic API'](assert) {
        let base = Object.getPrototypeOf(Engine);

        assert.strictEqual(Object.getPrototypeOf(base), Function.prototype);
        assert.strictEqual(Object.getPrototypeOf(base.prototype), Object.prototype);
        assert.strictEqual(Engine.extend, undefined);
        assert.strictEqual(Engine.reopenClass, undefined);
        assert.strictEqual(Engine.prototype.set, undefined);
      }

      ['@test the Namespace export is undefined'](assert) {
        assert.strictEqual(Namespace, undefined);
      }

      ['@test create assigns props and fields before the registry is built'](assert) {
        class Resolver extends ModuleBasedTestResolver {}

        class MyEngine extends Engine {
          Resolver = Resolver;

          buildRegistry() {
            assert.step(`buildRegistry: ${this.modulePrefix}`);
            assert.strictEqual(this.Resolver, Resolver, 'the subclass field is set');
            return super.buildRegistry();
          }
        }

        let engine = MyEngine.create({ modulePrefix: 'my-engine' });

        assert.verifySteps(['buildRegistry: my-engine']);
        assert.strictEqual(String(engine), 'my-engine');

        runDestroy(engine);
      }

      ['@test the registry methods use the registry'](assert) {
        let engine = Engine.create({ Resolver: ModuleBasedTestResolver });
        class Foo {}

        engine.register('foo:main', Foo, { singleton: false });

        assert.true(engine.hasRegistration('foo:main'));
        assert.strictEqual(engine.resolveRegistration('foo:main'), Foo);
        assert.false(engine.registeredOption('foo:main', 'singleton'));

        engine.unregister('foo:main');

        assert.false(engine.hasRegistration('foo:main'));

        runDestroy(engine);
      }

      ['@test initializers of a subclass do not change the parent class'](assert) {
        class ParentEngine extends Engine {}
        class ChildEngine extends ParentEngine {}

        ParentEngine.initializer({ name: 'parent', initialize() {} });
        ChildEngine.initializer({ name: 'child', initialize() {} });

        assert.deepEqual(Object.keys(ParentEngine.initializers), ['parent']);
        assert.deepEqual(Object.keys(ChildEngine.initializers), ['child']);
        assert.strictEqual(Engine.initializers.parent, undefined);
        assert.strictEqual(ChildEngine.initializers.parent.name, 'parent', 'inherited');
      }

      ['@test destroy runs destructors and removes the namespace'](assert) {
        let engine = Engine.create({ Resolver: ModuleBasedTestResolver });
        registerDestructor(engine, () => assert.step('destructor'));

        assert.true(NAMESPACES.includes(engine));

        runDestroy(engine);

        assert.verifySteps(['destructor']);
        assert.true(isDestroyed(engine));
        assert.true(engine.isDestroyed);
        assert.false(NAMESPACES.includes(engine));
      }
    }
  );
}
