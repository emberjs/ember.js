import { renderComponent } from '@ember/renderer';
import Component from '@glimmer/component';
import {
  assertDestroyablesDestroyed,
  associateDestroyableChild,
  destroy,
  enableDestroyableTracking,
  isDestroyed,
  registerDestructor,
  unregisterDestructor,
} from '@ember/destroyable';
import {
  _hasDestroyableChildren,
  registerDestructor as registerInternalDestructor,
} from '@glimmer/destroyable';
import { capabilities, setModifierManager } from '@ember/modifier';
import { DEBUG } from '@glimmer/env';
import { module, test } from 'qunit';
import { settled } from '@ember/test-helpers';

class TrackedModifierManager {
  capabilities = capabilities('3.22');

  createModifier(fn) {
    return { fn };
  }

  installModifier() {}

  updateModifier() {}

  destroyModifier(state) {
    state.fn();
  }
}

function teardownModifier(fn) {
  return setModifierManager(() => new TrackedModifierManager(), fn);
}

module('Destroyables lifecycle integration (.gjs)', function () {
  test('destroying an owner still tears down rendered Glimmer components and modifiers if an earlier child eager destructor throws', async function (assert) {
    let boom = new Error('eager teardown failure');
    let childInstance;

    class Child extends Component {
      constructor(owner, args) {
        super(owner, args);
        childInstance = this;
        registerDestructor(this, () => assert.step('child-deferred'));
      }

      willDestroy() {
        super.willDestroy();
        assert.step('child-willDestroy');
      }

      <template>
        <span>rendered</span>
      </template>
    }

    let onElementTeardown = teardownModifier(() => assert.step('modifier-destroyed'));

    if (DEBUG) {
      enableDestroyableTracking();
    }

    let owner = {};
    let throwingChild = associateDestroyableChild(owner, {});
    registerInternalDestructor(
      throwingChild,
      () => {
        assert.step('throwing-child-eager');
        throw boom;
      },
      true
    );
    registerDestructor(throwingChild, () => assert.step('throwing-child-deferred'));

    let element = document.createElement('div');
    document.querySelector('#qunit-fixture').append(element);

    try {
      renderComponent(
        <template>
          <div {{onElementTeardown}}>
            <Child />
          </div>
        </template>,
        { into: element, owner }
      );

      await settled();
      assert.strictEqual(element.textContent.trim(), 'rendered');

      let caught;
      try {
        destroy(owner);
      } catch (error) {
        caught = error;
      }

      assert.strictEqual(caught, boom, 'rethrows eager destructor error');

      await settled();

      assert.true(isDestroyed(throwingChild), 'throwing child finished destruction');
      assert.true(isDestroyed(childInstance), 'GlimmerComponent finished destruction');
      assert.true(isDestroyed(owner), 'owner finished destruction');
      assert.strictEqual(element.textContent.trim(), '', 'rendered DOM was cleared');
    } finally {
      element.remove();
      if (DEBUG) {
        assertDestroyablesDestroyed();
      }
    }

    assert.verifySteps([
      'throwing-child-eager',
      'throwing-child-deferred',
      'modifier-destroyed',
      'child-willDestroy',
      'child-deferred',
    ]);
  });

  test('associating an already destroying or destroyed resource with a GlimmerComponent does not leak references', async function (assert) {
    let componentInstance;
    let destroyedResource = {};
    destroy(destroyedResource);
    await settled();

    let destroyingResource = {};
    destroy(destroyingResource);

    class ResourceHost extends Component {
      constructor(owner, args) {
        super(owner, args);
        componentInstance = this;
        associateDestroyableChild(this, destroyedResource);
        associateDestroyableChild(this, destroyingResource);
      }

      <template>
        <span>host</span>
      </template>
    }

    let owner = {};
    let element = document.createElement('div');
    document.querySelector('#qunit-fixture').append(element);

    try {
      let result = renderComponent(
        <template><ResourceHost /></template>,
        {
          into: element,
          owner,
        }
      );

      await settled();

      assert.false(
        _hasDestroyableChildren(componentInstance),
        'component does not retain references to already destroying/destroyed children'
      );

      result.destroy();
      destroy(owner);
      await settled();

      assert.true(isDestroyed(componentInstance), 'component destroyed cleanly');
    } finally {
      element.remove();
    }
  });

  test('unregistering an absent or already-removed destructor on a GlimmerComponent preserves sibling destructors', async function (assert) {
    let unknown = () => {};
    let unknownError;
    let doubleRemoveError;

    class MultiDestructorComponent extends Component {
      constructor(owner, args) {
        super(owner, args);
        let first = registerDestructor(this, () => assert.step('first'));
        registerDestructor(this, () => assert.step('second'));

        try {
          unregisterDestructor(this, unknown);
        } catch (error) {
          unknownError = error;
        }

        unregisterDestructor(this, first);

        try {
          unregisterDestructor(this, first);
        } catch (error) {
          doubleRemoveError = error;
        }
      }

      <template>
        <span>multi</span>
      </template>
    }

    let owner = {};
    let element = document.createElement('div');
    document.querySelector('#qunit-fixture').append(element);

    try {
      let result = renderComponent(
        <template><MultiDestructorComponent /></template>,
        {
          into: element,
          owner,
        }
      );

      await settled();
      result.destroy();
      destroy(owner);
      await settled();
    } finally {
      element.remove();
    }

    assert.strictEqual(
      Boolean(unknownError),
      DEBUG,
      'unregistering an unknown destructor throws in DEBUG and is a no-op in prod'
    );
    assert.strictEqual(
      Boolean(doubleRemoveError),
      DEBUG,
      'double-unregistering throws in DEBUG and is a no-op in prod'
    );
    assert.verifySteps(['second'], 'sibling component destructor still ran on unmount');
  });
});
