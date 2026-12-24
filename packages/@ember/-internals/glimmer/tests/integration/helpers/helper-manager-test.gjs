import { DEBUG } from '@glimmer/env';
import { helperCapabilities, setHelperManager, setModifierManager } from '@glimmer/manager';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import { setOwner } from '@ember/-internals/owner';
import Service, { service } from '@ember/service';
import { registerDestructor } from '@glimmer/destroyable';
import { backtrackingMessageFor } from '../../utils/debug-stack';

class TestHelperManager {
  capabilities = helperCapabilities('3.23', {
    hasValue: true,
    hasDestroyable: true,
  });

  constructor(owner) {
    this.owner = owner;
  }

  createHelper(Helper, args) {
    return new Helper(this.owner, args);
  }

  getValue(instance) {
    return instance.value();
  }

  getDestroyable(instance) {
    return instance;
  }

  getDebugName() {
    return 'TEST_HELPER';
  }
}

class TestHelper {
  constructor(owner, args) {
    setOwner(this, owner);
    this.args = args;

    registerDestructor(this, () => this.willDestroy());
  }

  willDestroy() {}

  /** HelperInstance */
  compute() {}
  destroy() {}
}

setHelperManager((owner) => new TestHelperManager(owner), TestHelper);

class State {
  @tracked foo;

  constructor(foo) {
    this.foo = foo;
  }
}

module('Helpers test: helper managers', function (hooks) {
  setupRenderingTest(hooks);

  test('it works', async function (assert) {
    class Hello extends TestHelper {
      value() {
        return 'hello';
      }
    }

    await render(<template>{{Hello}}</template>);

    await assert.stableRender('hello');
  });

  test('tracks changes to named arguments', async function (assert) {
    let count = 0;
    let state = new State(123);

    class Hello extends TestHelper {
      value() {
        count++;
        return this.args.named.foo;
      }
    }

    await render(<template>{{Hello foo=state.foo}}</template>);

    assert.strictEqual(count, 1, 'rendered once');
    assert.dom().hasText('123');

    await assert.stableRender();

    assert.strictEqual(count, 1, 'rendered once');
    assert.dom().hasText('123');

    state.foo = 456;
    await settled();

    assert.strictEqual(count, 2, 'rendered twice');
    assert.dom().hasText('456');
  });

  test('tracks changes to positional arguments', async function (assert) {
    let count = 0;
    let state = new State(123);

    class Hello extends TestHelper {
      value() {
        count++;
        return this.args.positional[0];
      }
    }

    await render(<template>{{Hello state.foo}}</template>);

    assert.strictEqual(count, 1, 'rendered once');
    assert.dom().hasText('123');

    await assert.stableRender();

    assert.strictEqual(count, 1, 'rendered once');
    assert.dom().hasText('123');

    state.foo = 456;
    await settled();

    assert.strictEqual(count, 2, 'rendered twice');
    assert.dom().hasText('456');
  });

  // https://github.com/emberjs/ember.js/issues/19130
  test('named arguments can be wrapped in a native Proxy', async function (assert) {
    let named;

    class Hello extends TestHelper {
      value() {
        named = this.args.named;

        let wrapped = new Proxy(named, {
          get(target, prop, receiver) {
            return Reflect.get(target, prop, receiver);
          },
        });

        return `${wrapped.foo} ${wrapped.missing}`;
      }
    }

    await render(<template>{{Hello foo=123}}</template>);

    assert.dom().hasText('123 undefined');

    let hasOwn = (prop) => Object.prototype.hasOwnProperty.call(named, prop);

    assert.true(hasOwn('foo'), 'a passed argument is an own property');
    assert.false(hasOwn('missing'), 'a missing argument is not an own property');
    assert.deepEqual(Object.keys(named), ['foo'], 'only passed arguments are enumerated');
  });

  test('tracks changes to tracked properties', async function (assert) {
    let count = 0;
    let instance;

    class Hello extends TestHelper {
      @tracked foo = 123;

      constructor(owner, args) {
        super(owner, args);
        instance = this;
      }

      value() {
        count++;
        return this.foo;
      }
    }

    await render(<template>{{Hello}}</template>);

    assert.strictEqual(count, 1, 'rendered once');
    assert.dom().hasText('123');

    await assert.stableRender();

    assert.strictEqual(count, 1, 'rendered once');
    assert.dom().hasText('123');

    instance.foo = 456;
    await settled();

    assert.strictEqual(count, 2, 'rendered twice');
    assert.dom().hasText('456');
  });

  test('services can be injected', async function (assert) {
    this.owner.register(
      'service:hello',
      class extends Service {
        value = 'hello';
      }
    );

    class Hello extends TestHelper {
      @service hello;

      value() {
        return this.hello.value;
      }
    }

    await render(<template>{{Hello}}</template>);

    assert.dom().hasText('hello');
  });

  test('destroyable is associated correctly', async function (assert) {
    class Hello extends TestHelper {
      value() {
        return 'hello';
      }

      willDestroy() {
        assert.ok(true, 'destructor called');
      }
    }

    await render(<template>{{Hello}}</template>);

    assert.dom().hasText('hello');
  });

  test('debug name is used for backtracking message', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    class Hello extends TestHelper {
      @tracked foo = 123;

      value() {
        this.foo;
        this.foo = 456;
      }
    }

    let expectedMessage = backtrackingMessageFor('foo', '.*', {
      renderTree: ['\\(result of a `TEST_HELPER` helper\\)'],
    });

    await assert.rejects(render(<template>{{Hello}}</template>), expectedMessage);
  });

  test('asserts against using both `hasValue` and `hasScheduledEffect`', function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      // eslint-disable-next-line qunit/no-early-return -- debug-only assertion
      return;
    }

    assert.throws(() => {
      helperCapabilities('3.23', {
        hasValue: true,
        hasScheduledEffect: true,
      });
    }, /You must pass either the `hasValue` OR the `hasScheduledEffect` capability when defining a helper manager. Passing neither, or both, is not permitted./);
  });

  test('asserts requiring either `hasValue` or `hasScheduledEffect`', function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      // eslint-disable-next-line qunit/no-early-return -- debug-only assertion
      return;
    }

    assert.throws(() => {
      helperCapabilities('3.23', {});
    }, /You must pass either the `hasValue` OR the `hasScheduledEffect` capability when defining a helper manager. Passing neither, or both, is not permitted./);
  });

  test('asserts against using `hasScheduledEffect`', function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      // eslint-disable-next-line qunit/no-early-return -- debug-only assertion
      return;
    }

    assert.throws(() => {
      helperCapabilities('3.23', {
        hasScheduledEffect: true,
      });
    }, /The `hasScheduledEffect` capability has not yet been implemented for helper managers. Please pass `hasValue` instead/);
  });

  test('asserts against using incorrect version for capabilities', function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      // eslint-disable-next-line qunit/no-early-return -- debug-only assertion
      return;
    }

    assert.throws(() => {
      helperCapabilities('aoeu', {
        hasScheduledEffect: true,
      });
    }, /Invalid helper manager compatibility specified/);
  });

  test('helper manager and modifier manager can be associated with the same value', async function (assert) {
    setModifierManager(() => ({}), TestHelper);

    class Hello extends TestHelper {
      value() {
        return 'hello';
      }
    }

    await render(<template>{{Hello}}</template>);

    await assert.stableRender('hello');
  });

  test('capabilities helper function must be used to generate capabilities', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    class OverrideTestHelperManager extends TestHelperManager {
      capabilities = {
        hasValue: true,
        hasDestroyable: true,
        hasScheduledEffect: false,
      };
    }

    class TestHelper {
      /** HelperInstance */
      compute() {}
      destroy() {}
    }

    setHelperManager((owner) => new OverrideTestHelperManager(owner), TestHelper);

    class Hello extends TestHelper {
      value() {
        return 'hello';
      }
    }

    await assert.rejects(
      render(<template>{{Hello}}</template>),
      /Custom helper managers must have a `capabilities` property that is the result of calling the `capabilities\('3.23'\)` \(imported via `import \{ capabilities \} from '@ember\/helper';`\). /
    );

    assert.verifySteps([]);
  });

  test('custom helpers gives helpful assertion when reading then mutating a tracked value within constructor', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    class Hello extends TestHelper {
      @tracked foo = 123;

      constructor(owner, args) {
        super(owner, args);

        /** first read the tracked property */
        this.foo;

        /** then attempt to update the tracked property */
        this.foo = 456;
      }

      value() {
        return this.foo;
      }
    }

    let expectedMessage = backtrackingMessageFor('foo');

    await assert.rejects(render(<template>{{Hello}}</template>), expectedMessage);
  });

  test('custom helpers gives helpful assertion when reading then mutating a tracked value within value', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    class Hello extends TestHelper {
      @tracked foo = 123;

      value() {
        /** first read the tracked property */
        this.foo;

        /** then attempt to update the tracked property */
        this.foo = 456;
      }
    }

    let expectedMessage = backtrackingMessageFor('foo', '.*', {
      renderTree: ['\\(result of a `TEST_HELPER` helper\\)'],
    });

    await assert.rejects(render(<template>{{Hello}}</template>), expectedMessage);
  });
});
