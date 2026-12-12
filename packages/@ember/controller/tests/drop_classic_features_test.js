import Controller from '@ember/controller';
import EmberObject from '@ember/object';
import { getOwner } from '@ember/owner';
import { isDestroyed, registerDestructor } from '@ember/destroyable';
import { AbstractTestCase, buildOwner, moduleFor, runDestroy } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run these modules.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: Controller',
    class extends AbstractTestCase {
      ['@test the base class of Controller extends no other class'](assert) {
        let Base = Object.getPrototypeOf(Controller);

        assert.strictEqual(Object.getPrototypeOf(Base), Function.prototype);
        assert.strictEqual(Object.getPrototypeOf(Base.prototype), Object.prototype);
        assert.notOk(Controller.prototype instanceof EmberObject);
      }

      ['@test the owner passes itself to the constructor'](assert) {
        let owner = buildOwner();
        let router = {};

        owner.register('router:main', router, { instantiate: false });

        class MainController extends Controller {
          constructor(owner) {
            super(owner);
            assert.step('constructor');
            assert.strictEqual(getOwner(this), owner, 'the owner is set in the constructor');
          }
        }

        owner.register('controller:main', MainController);

        let main = owner.lookup('controller:main');

        assert.verifySteps(['constructor']);
        assert.ok(main instanceof MainController);
        assert.notOk(main instanceof EmberObject);
        assert.true(main.isController);
        assert.strictEqual(main.target, router, 'the target is the router');
        assert.strictEqual(owner.lookup('controller:main'), main, 'the controller is a singleton');

        runDestroy(owner);
      }

      ['@test a destructor runs once when the owner is destroyed'](assert) {
        let owner = buildOwner();

        class MainController extends Controller {
          constructor(owner) {
            super(owner);
            registerDestructor(this, () => assert.step('destructor'));
          }
        }

        owner.register('controller:main', MainController);

        let main = owner.lookup('controller:main');

        assert.verifySteps([]);

        runDestroy(owner);

        assert.verifySteps(['destructor']);
        assert.true(isDestroyed(main));
      }

      ['@test the container does not call willDestroy'](assert) {
        let owner = buildOwner();

        class MainController extends Controller {
          willDestroy() {
            assert.step('willDestroy');
          }
        }

        owner.register('controller:main', MainController);

        let main = owner.lookup('controller:main');

        runDestroy(owner);

        assert.verifySteps([]);
        assert.true(isDestroyed(main));
      }

      ['@test create() without an owner asserts']() {
        expectAssertion(() => {
          Controller.create();
        }, /A controller must be created by its owner/);
      }

      ['@test create() with properties asserts'](assert) {
        let owner = buildOwner();

        owner.register('controller:main', class extends Controller {});

        expectAssertion(() => {
          owner.factoryFor('controller:main').create({ something: 'here' });
        }, /Controller.create\(\) ignores properties .* Set something after creating the controller/);

        assert.ok(
          owner.factoryFor('controller:main').create(),
          'create() without properties works'
        );

        runDestroy(owner);
      }

      ['@test a controller has no destroy method'](assert) {
        let owner = buildOwner();

        owner.register('controller:main', class extends Controller {});

        assert.false('destroy' in owner.lookup('controller:main'));

        runDestroy(owner);
      }
    }
  );
}
