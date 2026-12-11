import EmberObject from '@ember/object/lib/ember-object';
import HashLocation from '@ember/routing/hash-location';
import HistoryLocation from '@ember/routing/history-location';
import NoneLocation from '@ember/routing/none-location';
import { getOwner } from '@ember/owner';
import { registerDestructor } from '@ember/destroyable';
import { AbstractTestCase, buildOwner, moduleFor, runDestroy } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run these modules.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: Location',
    class extends AbstractTestCase {
      ['@test the base class of the locations extends no other class'](assert) {
        for (let Location of [HashLocation, HistoryLocation, NoneLocation]) {
          let Base = Object.getPrototypeOf(Location);

          assert.strictEqual(Object.getPrototypeOf(Base), Function.prototype);
          assert.strictEqual(Object.getPrototypeOf(Base.prototype), Object.prototype);
          assert.notOk(Location.prototype instanceof EmberObject);
        }
      }

      ['@test the owner passes itself to the constructor'](assert) {
        let owner = buildOwner();

        class TestLocation extends NoneLocation {
          constructor(owner) {
            super(owner);
            assert.step('constructor');
            assert.strictEqual(getOwner(this), owner, 'the owner is set in the constructor');
          }
        }

        owner.register('location:test', TestLocation);

        let location = owner.lookup('location:test');

        assert.verifySteps(['constructor']);
        assert.ok(location instanceof TestLocation);
        assert.strictEqual(location.path, '');
        assert.strictEqual(location.rootURL, '/');

        runDestroy(owner);
      }

      ['@test a location works without an owner'](assert) {
        class TestLocation extends NoneLocation {
          rootURL = '/app/';
        }

        let location = new TestLocation();

        assert.strictEqual(getOwner(location), undefined);
        assert.strictEqual(location.formatURL('/foo'), '/app/foo');
      }

      ['@test create() assigns its properties after the class fields'](assert) {
        let location = NoneLocation.create({ path: '/prop' });

        assert.strictEqual(location.path, '/prop', 'the property replaces the class field');
        assert.strictEqual(location.rootURL, '/', 'a class field without a property stays');
      }

      ['@test a destructor runs once when the owner is destroyed'](assert) {
        let owner = buildOwner();

        class TestLocation extends HistoryLocation {
          constructor(owner) {
            super(owner);
            registerDestructor(this, () => assert.step('destructor'));
          }
        }

        owner.register('location:test', TestLocation);
        owner.lookup('location:test');

        runDestroy(owner);

        assert.verifySteps(['destructor']);
      }
    }
  );
}
