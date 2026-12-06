import Engine from '@ember/engine';
import Namespace from '@ember/application/namespace';
import { NAMESPACES } from '@ember/-internals/metal';
import { isDestroyed, registerDestructor } from '@ember/destroyable';
import {
  moduleFor,
  runDestroy,
  AbstractTestCase,
  ModuleBasedTestResolver,
} from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'EMBER_DROP_CLASSIC_FEATURES build flag: Engine',
    class extends AbstractTestCase {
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
