import DataAdapter from '@ember/debug/data-adapter';
import ContainerDebugAdapter from '@ember/debug/container-debug-adapter';
import EmberObject from '@ember/object/lib/ember-object';
import { getOwner } from '@ember/owner';
import { isDestroyed, registerDestructor } from '@ember/destroyable';
import { buildOwner, moduleFor, runDestroy, AbstractTestCase } from 'internal-test-helpers';

function buildDebugOwner() {
  let owner = buildOwner();
  let resolver = {};

  owner.register('resolver-for-debugging:main', resolver, { instantiate: false });
  owner.register('container-debug-adapter:main', ContainerDebugAdapter);

  return { owner, resolver };
}

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: debug adapters',
    class extends AbstractTestCase {
      ['@test the base classes of the debug adapters extend no other class'](assert) {
        for (let Adapter of [DataAdapter, ContainerDebugAdapter]) {
          let Base = Object.getPrototypeOf(Adapter);

          assert.strictEqual(Object.getPrototypeOf(Base), Function.prototype);
          assert.strictEqual(Object.getPrototypeOf(Base.prototype), Object.prototype);
          assert.notOk(Adapter.prototype instanceof EmberObject);
        }
      }

      ['@test the owner passes itself to the ContainerDebugAdapter constructor'](assert) {
        let { owner, resolver } = buildDebugOwner();

        class MainContainerDebugAdapter extends ContainerDebugAdapter {
          constructor(owner) {
            super(owner);
            assert.step('constructor');
            assert.strictEqual(getOwner(this), owner, 'the owner is set in the constructor');
          }
        }

        owner.register('container-debug-adapter:main', MainContainerDebugAdapter);

        let adapter = owner.lookup('container-debug-adapter:main');

        assert.verifySteps(['constructor']);
        assert.ok(adapter instanceof MainContainerDebugAdapter);
        assert.strictEqual(adapter.resolver, resolver);
        assert.false(adapter.canCatalogEntriesByType('model'));
        assert.true(adapter.canCatalogEntriesByType('route'));

        runDestroy(owner);

        assert.true(isDestroyed(adapter));
      }

      ['@test the owner passes itself to the DataAdapter constructor'](assert) {
        let { owner } = buildDebugOwner();

        class MainDataAdapter extends DataAdapter {
          constructor(owner) {
            super(owner);
            assert.step('constructor');
            assert.strictEqual(getOwner(this), owner, 'the owner is set in the constructor');
          }
        }

        owner.register('data-adapter:main', MainDataAdapter);

        let adapter = owner.lookup('data-adapter:main');

        assert.verifySteps(['constructor']);
        assert.ok(adapter instanceof MainDataAdapter);
        assert.notOk(adapter instanceof EmberObject);
        assert.strictEqual(
          adapter.containerDebugAdapter,
          owner.lookup('container-debug-adapter:main')
        );

        runDestroy(owner);
      }

      ['@test create() assigns its properties after the class fields'](assert) {
        let owner = buildOwner();

        owner.register(
          'data-adapter:main',
          class extends DataAdapter {
            name = 'field';
            other = 'field';
          }
        );
        owner.register(
          'container-debug-adapter:main',
          class extends ContainerDebugAdapter {
            name = 'field';
            other = 'field';
          }
        );

        let dataAdapter = owner.factoryFor('data-adapter:main').create({ name: 'prop' });
        let containerDebugAdapter = owner
          .factoryFor('container-debug-adapter:main')
          .create({ name: 'prop' });

        assert.strictEqual(dataAdapter.name, 'prop', 'the property replaces the class field');
        assert.strictEqual(dataAdapter.other, 'field', 'a class field without a property stays');

        assert.strictEqual(
          containerDebugAdapter.name,
          'prop',
          'the property replaces the class field'
        );
        assert.strictEqual(
          containerDebugAdapter.other,
          'field',
          'a class field without a property stays'
        );

        runDestroy(owner);
      }

      ['@test destroying the owner releases the DataAdapter watchers'](assert) {
        let { owner } = buildDebugOwner();
        let records = [{ name: 'Tomster' }];

        class MainDataAdapter extends DataAdapter {
          constructor(owner) {
            super(owner);
            registerDestructor(this, () => assert.step('destructor'));
          }

          getModelTypes() {
            return [{ klass: 'post', name: 'post' }];
          }

          detect() {
            return true;
          }

          getRecords() {
            return records;
          }
        }

        owner.register('data-adapter:main', MainDataAdapter);

        let adapter = owner.lookup('data-adapter:main');

        adapter.watchModelTypes(
          (types) => assert.step(`types added: ${types[0].name} ${types[0].count}`),
          () => assert.step('types updated')
        );
        adapter.watchRecords(
          'post',
          (added) => assert.step(`records added: ${added.length}`),
          () => assert.step('records updated'),
          () => assert.step('records removed')
        );

        assert.verifySteps(['types added: post 1', 'records added: 1']);
        assert.strictEqual(adapter.releaseMethods.length, 1);
        assert.notStrictEqual(adapter.flushWatchers, null);

        runDestroy(owner);

        assert.verifySteps(['destructor']);
        assert.strictEqual(adapter.releaseMethods.length, 0);
        assert.strictEqual(adapter.typeWatchers.size, 0);
        assert.strictEqual(adapter.recordsWatchers.size, 0);
        assert.strictEqual(adapter.flushWatchers, null);
        assert.true(isDestroyed(adapter));
      }

      ['@test the container does not call willDestroy on a DataAdapter'](assert) {
        let { owner } = buildDebugOwner();

        class MainDataAdapter extends DataAdapter {
          willDestroy() {
            assert.step('willDestroy');
          }
        }

        owner.register('data-adapter:main', MainDataAdapter);

        let adapter = owner.lookup('data-adapter:main');

        runDestroy(owner);

        assert.verifySteps([]);
        assert.true(isDestroyed(adapter));
      }
    }
  );
}
