import Component from '@glimmer/component';
import { DEBUG } from '@glimmer/env';
import { tracked } from '@glimmer/tracking';
import { getValue } from '@glimmer/tracking/primitives/cache';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import Helper, { helper } from '@ember/component/helper';
import { capabilities, invokeHelper, setHelperManager } from '@ember/helper';
import { destroy, isDestroyed, registerDestructor } from '@ember/destroyable';
import { getOwner } from '@ember/owner';
import Service, { service } from '@ember/service';

class State {
  @tracked value;

  constructor(value) {
    this.value = value;
  }
}

module('Helpers test: invokeHelper', function (hooks) {
  setupRenderingTest(hooks);

  test('it works with a component', async function (assert) {
    class PlusOneHelper extends Helper {
      compute([num]) {
        return num + 1;
      }
    }

    class PlusOne extends Component {
      plusOne = invokeHelper(this, PlusOneHelper, () => {
        return {
          positional: [this.args.number],
        };
      });

      get value() {
        return getValue(this.plusOne);
      }

      <template>{{this.value}}</template>
    }

    let state = new State(4);

    await render(<template><PlusOne @number={{state.value}} /></template>);

    await assert.stableRender('5');

    state.value = 5;
    await settled();

    assert.dom().hasText('6');
  });

  test('it works with simple helpers', async function (assert) {
    let PlusOneHelper = helper(([num]) => num + 1);

    class PlusOne extends Component {
      plusOne = invokeHelper(this, PlusOneHelper, () => {
        return {
          positional: [this.args.number],
        };
      });

      get value() {
        return getValue(this.plusOne);
      }

      <template>{{this.value}}</template>
    }

    let state = new State(4);

    await render(<template><PlusOne @number={{state.value}} /></template>);

    await assert.stableRender('5');

    state.value = 5;
    await settled();

    assert.dom().hasText('6');
  });

  test('services can be injected if there is an owner', async function (assert) {
    let numberService;

    this.owner.register(
      'service:number',
      class extends Service {
        constructor() {
          super(...arguments);
          numberService = this;
        }

        @tracked value = 4;
      }
    );

    class PlusOneHelper extends Helper {
      @service number;

      compute() {
        return this.number.value + 1;
      }
    }

    class PlusOne extends Component {
      plusOne = invokeHelper(this, PlusOneHelper, () => {
        return {
          positional: [this.args.number],
        };
      });

      get value() {
        return getValue(this.plusOne);
      }

      <template>{{this.value}}</template>
    }

    await render(<template><PlusOne /></template>);

    await assert.stableRender('5');

    numberService.value = 5;
    await settled();

    assert.dom().hasText('6');
  });

  test('works if there is no owner', function (assert) {
    class PlusOneHelper extends Helper {
      compute([num]) {
        return num + 1;
      }
    }

    class PlusOne {
      constructor(number) {
        this.number = number;
      }

      plusOne = invokeHelper(this, PlusOneHelper, () => {
        return { positional: [this.number] };
      });

      get value() {
        return getValue(this.plusOne);
      }
    }

    let instance = new PlusOne(4);

    assert.notOk(getOwner(instance), 'no owner exists on the wrapper');
    assert.equal(instance.value, 5, 'helper works without an owner');
  });

  test('tracking for arguments works for tracked properties', function (assert) {
    let count = 0;

    class PlusOneHelper extends Helper {
      compute([num]) {
        count++;
        return num + 1;
      }
    }

    class PlusOne {
      @tracked number;

      constructor(number) {
        this.number = number;
      }

      plusOne = invokeHelper(this, PlusOneHelper, () => {
        return { positional: [this.number] };
      });

      get value() {
        return getValue(this.plusOne);
      }
    }

    let instance = new PlusOne(4);

    assert.equal(instance.value, 5, 'helper works');
    assert.equal(instance.value, 5, 'helper works');
    assert.equal(count, 1, 'helper only called once');

    instance.number = 5;

    assert.equal(instance.value, 6, 'helper works');
    assert.equal(count, 2, 'helper called a second time');
  });

  test('computeArgs only called when consumed values change', function (assert) {
    let count = 0;

    class PlusNHelper extends Helper {
      compute([num], { n }) {
        return num + n;
      }
    }

    class PlusN {
      @tracked number;
      @tracked n;

      constructor(number, n) {
        this.number = number;
        this.n = n;
      }

      plusOne = invokeHelper(this, PlusNHelper, () => {
        count++;
        return {
          positional: [this.number],
          named: {
            n: this.n,
          },
        };
      });

      get value() {
        return getValue(this.plusOne);
      }
    }

    let instance = new PlusN(4, 1);

    assert.equal(count, 0, 'computeArgs not called yet');

    assert.equal(instance.value, 5, 'helper works');
    assert.equal(instance.value, 5, 'helper works');
    assert.equal(count, 1, 'computeArgs only called once');

    instance.number = 5;

    assert.equal(instance.value, 6, 'helper works');
    assert.equal(instance.value, 6, 'helper works');
    assert.equal(count, 2, 'computeArgs called a second time');

    instance.n = 5;

    assert.equal(instance.value, 10, 'helper works');
    assert.equal(instance.value, 10, 'helper works');
    assert.equal(count, 3, 'computeArgs called a third time');
  });

  test('helper updates based on internal state changes', function (assert) {
    let count = 0;
    let helper;

    class PlusOneHelper extends Helper {
      @tracked number = 4;

      constructor() {
        super(...arguments);
        helper = this;
      }

      compute() {
        count++;
        return this.number + 1;
      }
    }

    class PlusOne {
      plusOne = invokeHelper(this, PlusOneHelper);

      get value() {
        return getValue(this.plusOne);
      }
    }

    let instance = new PlusOne();

    assert.equal(instance.value, 5, 'helper works');
    assert.equal(instance.value, 5, 'helper works');
    assert.equal(count, 1, 'helper only called once');

    helper.number = 5;

    assert.equal(instance.value, 6, 'helper works');
    assert.equal(count, 2, 'helper called a second time');
  });

  test('helper that with constant args is constant', function (assert) {
    let count = 0;

    class PlusOneHelper extends Helper {
      compute([num]) {
        count++;
        return num + 1;
      }
    }

    class PlusOne {
      number;

      constructor(number) {
        this.number = number;
      }

      plusOne = invokeHelper(this, PlusOneHelper, () => {
        return { positional: [this.number] };
      });

      get value() {
        return getValue(this.plusOne);
      }
    }

    let instance = new PlusOne(4);

    assert.equal(instance.value, 5, 'helper works');
    assert.equal(instance.value, 5, 'helper works');
    assert.equal(count, 1, 'helper only called once');

    instance.number = 5;

    assert.equal(instance.value, 5, 'helper works');
    assert.equal(count, 1, 'helper not called a second time');
  });

  test('helper destroys correctly when context object is destroyed', async function (assert) {
    let context = {};
    let instance;

    class TestHelper extends Helper {
      constructor() {
        super(...arguments);
        instance = this;
      }

      /** HelperInstance */
      compute() {}
    }

    let cache = invokeHelper(context, TestHelper);

    registerDestructor(context, () => assert.step('context'));
    registerDestructor(cache, () => assert.step('cache'));
    registerDestructor(instance, () => assert.step('instance'));

    destroy(context);
    await settled();

    assert.ok(isDestroyed(context), 'context destroyed');
    assert.ok(isDestroyed(cache), 'cache destroyed');
    assert.ok(isDestroyed(instance), 'instance destroyed');

    assert.verifySteps(['instance', 'cache', 'context'], 'destructors ran in correct order');
  });

  test('helper destroys correctly when helper cache is destroyed', async function (assert) {
    let context = {};
    let instance;

    class TestHelper extends Helper {
      constructor() {
        super(...arguments);
        instance = this;
      }

      compute() {}
    }

    let cache = invokeHelper(context, TestHelper);

    registerDestructor(context, () => assert.step('context'));
    registerDestructor(cache, () => assert.step('cache'));
    registerDestructor(instance, () => assert.step('instance'));

    destroy(cache);
    await settled();

    assert.notOk(isDestroyed(context), 'context NOT destroyed');
    assert.ok(isDestroyed(cache), 'cache destroyed');
    assert.ok(isDestroyed(instance), 'instance destroyed');

    assert.verifySteps(['instance', 'cache'], 'destructors ran in correct order');
  });

  test('simple helper destroys correctly when context object is destroyed', async function (assert) {
    let context = {};

    let TestHelper = helper(() => {});
    let cache = invokeHelper(context, TestHelper);

    registerDestructor(context, () => assert.step('context'));
    registerDestructor(cache, () => assert.step('cache'));

    destroy(context);
    await settled();

    assert.ok(isDestroyed(context), 'context destroyed');
    assert.ok(isDestroyed(cache), 'cache destroyed');

    assert.verifySteps(['cache', 'context'], 'destructors ran in correct order');
  });

  test('throws an error if value is accessed after it is destroyed', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      // eslint-disable-next-line qunit/no-early-return -- debug-only assertion
      return;
    }

    let helper = invokeHelper(
      {},
      class extends Helper {
        compute() {}
      }
    );

    destroy(helper);
    await settled();

    assert.throws(() => {
      getValue(helper);
    }, /You attempted to get the value of a helper after the helper was destroyed, which is not allowed/);
  });

  test('asserts if no context object is passed', function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      // eslint-disable-next-line qunit/no-early-return -- debug-only assertion
      return;
    }

    assert.throws(() => {
      invokeHelper(undefined, class extends Helper {});
    }, /Expected a context object to be passed as the first parameter to invokeHelper, got undefined/);
  });
});

class TestHelperManager {
  capabilities = capabilities('3.23', {
    hasValue: true,
    hasDestroyable: true,
  });

  createHelper(Helper, args) {
    return new Helper(args);
  }

  getValue(instance) {
    return instance.value();
  }

  getDestroyable(instance) {
    return instance;
  }
}

class TestHelper {
  constructor(args) {
    this.args = args;

    registerDestructor(this, () => this.willDestroy());
  }

  willDestroy() {}

  /** HelperInstance */
  compute() {}
  destroy() {}
}

setHelperManager((owner) => new TestHelperManager(owner), TestHelper);

module('Helpers test: invokeHelper with custom helper managers', function (hooks) {
  setupRenderingTest(hooks);

  test('it works with custom helper managers', async function (assert) {
    class PlusOneHelper extends TestHelper {
      value() {
        return this.args.positional[0] + 1;
      }
    }

    class PlusOne extends Component {
      plusOne = invokeHelper(this, PlusOneHelper, () => {
        return {
          positional: [this.args.number],
        };
      });

      get value() {
        return getValue(this.plusOne);
      }

      <template>{{this.value}}</template>
    }

    let state = new State(4);

    await render(<template><PlusOne @number={{state.value}} /></template>);

    await assert.stableRender('5');

    state.value = 5;
    await settled();

    assert.dom().hasText('6');
  });

  test('helper that accesses no args is constant', function (assert) {
    let count = 0;

    class PlusOneHelper extends TestHelper {
      value() {
        count++;
        return 123;
      }
    }

    class PlusOne {
      @tracked number;

      constructor(number) {
        this.number = number;
      }

      plusOne = invokeHelper(this, PlusOneHelper, () => {
        return { positional: [this.number] };
      });

      get value() {
        return getValue(this.plusOne);
      }
    }

    let instance = new PlusOne(4);

    assert.equal(instance.value, 123, 'helper works');
    assert.equal(instance.value, 123, 'helper works');
    assert.equal(count, 1, 'helper only called once');

    instance.number = 5;

    assert.equal(instance.value, 123, 'helper works');
    assert.equal(count, 1, 'helper not called a second time');
  });

  test('helper destroys correctly when context object is destroyed', async function (assert) {
    let context = {};
    let instance;

    class MyTestHelper extends TestHelper {
      constructor() {
        super(...arguments);
        instance = this;
      }
    }

    let cache = invokeHelper(context, MyTestHelper);

    registerDestructor(context, () => assert.step('context'));
    registerDestructor(cache, () => assert.step('cache'));
    registerDestructor(instance, () => assert.step('instance'));

    destroy(context);
    await settled();

    assert.ok(isDestroyed(context), 'context destroyed');
    assert.ok(isDestroyed(cache), 'cache destroyed');
    assert.ok(isDestroyed(instance), 'instance destroyed');

    assert.verifySteps(['instance', 'cache', 'context'], 'destructors ran in correct order');
  });

  test('args are frozen in debug builds', function (assert) {
    if (!DEBUG) {
      assert.expect(0);
    } else {
      assert.expect(1);

      class PlusOneHelper extends TestHelper {
        value() {
          assert.ok(Object.isFrozen(this.args), 'args are frozen');
          return 123;
        }
      }

      class PlusOne {
        number;

        constructor(number) {
          this.number = number;
        }

        plusOne = invokeHelper(this, PlusOneHelper, () => {
          return { positional: [this.number] };
        });

        get value() {
          return getValue(this.plusOne);
        }
      }

      /** Read the value to trigger the assertion. */
      new PlusOne(4).value;
    }
  });
});
