import { service } from '@ember/service';
import EmberObject from '@ember/object';
import { AbstractTestCase, buildOwner, moduleFor, runDestroy } from 'internal-test-helpers';

if (!import.meta.env?.EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without EMBER_DROP_CLASSIC_FEATURES: service - class keys',
    class extends AbstractTestCase {
      ['@test @service(Key) works in a subclass of EmberObject'](assert) {
        let owner = buildOwner();

        class Counter {
          constructor() {
            assert.step('constructor');
          }
        }

        class Demo extends EmberObject {
          @service(Counter) counter;
        }

        owner.register('demo:main', Demo);

        let demo = owner.lookup('demo:main');

        assert.verifySteps([], 'nothing is made before the first access');
        assert.strictEqual(demo.counter, service(owner, Counter));
        assert.verifySteps(['constructor']);

        runDestroy(owner);
      }

      ['@test service(this, Key) works in a field of a subclass of EmberObject'](assert) {
        let owner = buildOwner();

        class Counter {}

        class Demo extends EmberObject {
          counter = service(this, Counter);
        }

        owner.register('demo:main', Demo);

        assert.strictEqual(owner.lookup('demo:main').counter, service(owner, Counter));

        runDestroy(owner);
      }

      ['@test assignment replaces the value on one instance of EmberObject'](assert) {
        let owner = buildOwner();

        class Counter {}

        class Demo extends EmberObject {
          @service(Counter) counter;
        }

        owner.register('demo:main', Demo, { singleton: false });

        let stubbed = owner.lookup('demo:main');
        let stub = {};

        stubbed.counter = stub;

        assert.strictEqual(stubbed.counter, stub);
        assert.strictEqual(owner.lookup('demo:main').counter, service(owner, Counter));

        runDestroy(owner);
      }

      ['@test a class key works in a classic class'](assert) {
        let owner = buildOwner();

        class Counter {}

        let Demo = EmberObject.extend({
          counter: service(Counter),
        });

        owner.register('demo:main', Demo);

        assert.strictEqual(owner.lookup('demo:main').counter, service(owner, Counter));

        runDestroy(owner);
      }
    }
  );
}
