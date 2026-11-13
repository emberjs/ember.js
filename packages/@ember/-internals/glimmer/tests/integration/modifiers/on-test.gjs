import Component from '@glimmer/component';
import { DEBUG } from '@glimmer/env';
import { getInternalModifierManager } from '@glimmer/manager';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest, setupTest } from 'ember-qunit';
import { click, find, findAll, render, settled, setupRenderingContext } from '@ember/test-helpers';
import { on } from '@ember/modifier';

class State {
  @tracked callback;
  @tracked once;
  @tracked showButton;
  @tracked otherThing;

  constructor({ callback, once, showButton, otherThing }) {
    this.callback = callback;
    this.once = once;
    this.showButton = showButton;
    this.otherThing = otherThing;
  }
}

/**
 * Leverages private APIs, this can be deleted if these APIs change,
 * but it has been useful to verify some internal details.
 */
function getOnManagerInstance() {
  return getInternalModifierManager(on);
}

let startingCounters;

function setupCounters(hooks) {
  hooks.beforeEach(function () {
    /** Might error if getOnManagerInstance fails. */
    startingCounters = getOnManagerInstance().counters;
  });
}

function assertCounts(assert, expected) {
  let { counters } = getOnManagerInstance();

  assert.deepEqual(
    counters,
    {
      adds: expected.adds + startingCounters.adds,
      removes: expected.removes + startingCounters.removes,
    },
    `counters have incremented by ${JSON.stringify(expected)}`
  );
}

module('{{on}} Modifier', function (hooks) {
  setupRenderingTest(hooks);
  setupCounters(hooks);

  test('it adds an event listener', async function (assert) {
    let count = 0;
    let callback = () => count++;

    await render(
      <template>
        <button {{on 'click' callback}}>Click Me</button>
      </template>
    );

    assert.equal(count, 0, 'not called on initial render');

    await assert.stableRender();
    assertCounts(assert, { adds: 1, removes: 0 });
    assert.equal(count, 0, 'not called on a rerender');

    await click('button');
    assert.equal(count, 1, 'has been called 1 time');

    await click('button');
    assert.equal(count, 2, 'has been called 2 times');

    assertCounts(assert, { adds: 1, removes: 0 });
  });

  test('passes the event to the listener', async function (assert) {
    let event;
    let callback = (evt) => (event = evt);

    await render(
      <template>
        <button {{on 'click' callback}}>Click Me</button>
      </template>
    );

    await click('button');
    assert.strictEqual(event.target, find('button'), 'has a valid event with a target');

    assertCounts(assert, { adds: 1, removes: 0 });
  });

  test('the listener callback is bound', async function (assert) {
    let first = 0;
    let second = 0;
    let firstCallback = () => first++;
    let secondCallback = () => second++;
    let state = new State({ callback: firstCallback });

    await render(
      <template>
        <button {{on 'click' state.callback}}>Click Me</button>
      </template>
    );

    assert.equal(first, 0, 'precond - first not called on initial render');
    assert.equal(second, 0, 'precond - second not called on initial render');

    await click('button');
    assert.equal(first, 1, 'first has been called 1 time');
    assert.equal(second, 0, 'second not called on initial render');

    state.callback = secondCallback;
    await settled();
    await click('button');

    assert.equal(first, 1, 'first has been called 1 time');
    assert.equal(second, 1, 'second has been called 1 times');

    assertCounts(assert, { adds: 2, removes: 1 });
  });

  test('setting once named argument ensures the callback is only called once', async function (assert) {
    let count = 0;
    let callback = () => count++;

    await render(
      <template>
        <button {{on 'click' callback once=true}}>Click Me</button>
      </template>
    );

    assert.equal(count, 0, 'not called on initial render');

    await assert.stableRender();
    assert.equal(count, 0, 'not called on a rerender');

    await click('button');
    assert.equal(count, 1, 'has been called 1 time');

    await click('button');
    assert.equal(count, 1, 'has been called 1 times');

    assertCounts(assert, { adds: 1, removes: 0 });
  });

  test('changing from `once=false` to `once=true` ensures the callback can only be called once', async function (assert) {
    let count = 0;
    let state = new State({ callback: () => count++, once: false });

    await render(
      <template>
        <button {{on 'click' state.callback once=state.once}}>Click Me</button>
      </template>
    );

    await click('button');
    assert.equal(count, 1, 'has been called 1 time');

    await click('button');
    assert.equal(count, 2, 'has been called 2 times');

    state.once = true;
    await settled();
    await click('button');
    assert.equal(count, 3, 'has been called 3 time');

    await click('button');
    assert.equal(count, 3, 'is not called again');

    assertCounts(assert, { adds: 2, removes: 1 });
  });

  test('by default bubbling is used (capture: false)', async function (assert) {
    let handleOuterClick = () => assert.step('outer clicked');
    let handleInnerClick = () => assert.step('inner clicked');

    await render(
      <template>
        <div class='outer' {{on 'click' handleOuterClick}}>
          <div class='inner' {{on 'click' handleInnerClick}}></div>
        </div>
      </template>
    );

    await click('.inner');

    assert.verifySteps(['inner clicked', 'outer clicked'], 'uses capture: false by default');
  });

  test('specifying capture named argument uses capture semantics', async function (assert) {
    let handleOuterClick = () => assert.step('outer clicked');
    let handleInnerClick = () => assert.step('inner clicked');

    await render(
      <template>
        <div class='outer' {{on 'click' handleOuterClick capture=true}}>
          <div class='inner' {{on 'click' handleInnerClick}}></div>
        </div>
      </template>
    );

    await click('.inner');

    assert.verifySteps(['outer clicked', 'inner clicked'], 'capture works');
  });

  test('can use capture and once together', async function (assert) {
    let handleOuterClick = () => assert.step('outer clicked');
    let handleInnerClick = () => assert.step('inner clicked');

    await render(
      <template>
        <div class='outer' {{on 'click' handleOuterClick once=true capture=true}}>
          <div class='inner' {{on 'click' handleInnerClick}}></div>
        </div>
      </template>
    );

    await click('.inner');

    assert.verifySteps(['outer clicked', 'inner clicked'], 'capture works');

    await click('.inner');
    assert.verifySteps(['inner clicked'], 'once works');
  });

  test('it removes the modifier when the element is removed', async function (assert) {
    let count = 0;
    let state = new State({ callback: () => count++, showButton: true });

    await render(
      <template>
        {{#if state.showButton}}
          <button {{on 'click' state.callback}}>Click Me</button>
        {{/if}}
      </template>
    );

    assertCounts(assert, { adds: 1, removes: 0 });

    await click('button');
    assert.equal(count, 1, 'has been called 1 time');

    state.showButton = false;
    await settled();

    assertCounts(assert, { adds: 1, removes: 1 });
  });

  test('it throws a helpful error when callback is undefined', async function (assert) {
    if (DEBUG) {
      let expectedMessage = /You must pass a function as the second argument to the `on` modifier/;

      await assert.rejects(
        render(
          <template>
            <button {{on 'click' undefined}}>Click Me</button>
          </template>
        ),
        expectedMessage
      );
    } else {
      assert.expect(0);
    }
  });

  test('it throws a helpful error when callback is null', async function (assert) {
    if (DEBUG) {
      let expectedMessage = /You must pass a function as the second argument to the `on` modifier/;

      await assert.rejects(
        render(
          <template>
            <button {{on 'click' null}}>Click Me</button>
          </template>
        ),
        expectedMessage
      );
    } else {
      assert.expect(0);
    }
  });

  test('setting passive named argument prevents calling preventDefault', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let matcher =
      /You marked this listener as 'passive', meaning that you must not call 'event.preventDefault\(\)'/u;

    let callback = (event) => {
      assert.throws(() => {
        event.preventDefault();
      }, matcher);
    };

    await render(
      <template>
        <button {{on 'click' callback passive=true}}>Click Me</button>
      </template>
    );

    await click('button');
  });

  test('unrelated updates to `this` context does not result in removing + re-adding', async function (assert) {
    let called = false;
    let state = new State({ callback: () => (called = true), otherThing: 0 });

    await render(
      <template>
        <button {{on 'click' state.callback}}>Click Me</button>
      </template>
    );

    assertCounts(assert, { adds: 1, removes: 0 });

    await click('button');

    assert.true(called, 'callback is being invoked');

    state.otherThing = 1;
    await settled();
    assertCounts(assert, { adds: 1, removes: 0 });
  });

  test('asserts when eventName is missing', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let callback = () => {};

    await assert.rejects(
      render(
        <template>
          <button {{on undefined callback}}>Click Me</button>
        </template>
      ),
      /You must pass a valid DOM event name as the first argument to the `on` modifier/u
    );
  });

  test('asserts when eventName is a bound undefined value', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let state = { callback() {} };

    await assert.rejects(
      render(
        <template>
          <button {{on state.someUndefinedThing state.callback}}>Click Me</button>
        </template>
      ),
      /You must pass a valid DOM event name as the first argument to the `on` modifier/u
    );
  });

  test('asserts when eventName is a function', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let callback = () => {};

    await assert.rejects(
      render(
        <template>
          <button {{on callback}}>Click Me</button>
        </template>
      ),
      /You must pass a valid DOM event name as the first argument to the `on` modifier/u
    );
  });

  test('asserts when callback is missing', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    await assert.rejects(
      render(
        <template>
          <button {{on 'click'}}>Click Me</button>
        </template>
      ),
      /You must pass a function as the second argument to the `on` modifier/u
    );
  });

  test('asserts when callback is a bound undefined value', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    class Subject extends Component {
      foo = undefined;

      <template>
        <button {{on 'click' this.foo}}>Click Me</button>
      </template>
    }

    await assert.rejects(
      render(<template><Subject /></template>),
      /You must pass a function as the second argument to the `on` modifier; you passed undefined. While rendering:\n{2}this.foo/u
    );
  });

  test('asserts when callback is a bound null value', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    class Subject extends Component {
      foo = null;

      <template>
        <button {{on 'click' this.foo}}>Click Me</button>
      </template>
    }

    await assert.rejects(
      render(<template><Subject /></template>),
      /You must pass a function as the second argument to the `on` modifier; you passed null. While rendering:\n{2}this.foo/u
    );
  });

  test('asserts if the provided callback accesses `this` without being bound prior to passing to on', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let state = {
      myFunc() {
        assert.throws(() => {
          return this.arg1;
        }, /You accessed `this.arg1` from a function passed to the `on` modifier, but the function itself was not bound to a valid `this` context. Consider updating to use a bound function/u);
      },

      arg1: 'foo',
    };

    await render(
      <template>
        <button {{on 'click' state.myFunc}}>Click Me</button>
      </template>
    );

    await click('button');
  });

  test('asserts if more than 2 positional parameters are provided', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let callback = () => {};
    let someArg = 'foo';

    await assert.rejects(
      render(
        <template>
          <button {{on 'click' callback someArg}}>Click Me</button>
        </template>
      ),
      /You can only pass two positional arguments \(event name and callback\) to the `on` modifier, but you provided 3. Consider using the `fn` helper to provide additional arguments to the `on` callback./u
    );
  });

  test('it does not clobber a static spellcheck attribute, before or after the modifier (GH#18758)', async function (assert) {
    let callback = () => {};

    await render(
      <template>
        <input spellcheck='false' {{on 'click' callback}} />
        <input {{on 'click' callback}} spellcheck='false' />
      </template>
    );

    let [attrFirst, attrLast] = findAll('input');

    assert.strictEqual(
      attrFirst.getAttribute('spellcheck'),
      'false',
      'attribute before modifier renders as authored'
    );
    assert.strictEqual(
      attrLast.getAttribute('spellcheck'),
      'false',
      'attribute after modifier renders as authored'
    );

    await assert.stableRender();
    assertCounts(assert, { adds: 2, removes: 0 });
  });

  test("listeners from the invocation run before the element's own listeners, wherever ...attributes is (GH#17877)", async function (assert) {
    let calls = [];

    class BeforeSplat extends Component {
      inner = () => calls.push('inner');

      <template>
        <button {{on 'click' this.inner}} ...attributes>Click</button>
      </template>
    }

    class AfterSplat extends Component {
      inner = () => calls.push('inner');

      <template>
        <button ...attributes {{on 'click' this.inner}}>Click</button>
      </template>
    }

    let outer = () => calls.push('outer');

    await render(
      <template>
        <BeforeSplat id='before' {{on 'click' outer}} />
        <AfterSplat id='after' {{on 'click' outer}} />
      </template>
    );

    await click('#before');
    assert.deepEqual(calls, ['outer', 'inner'], 'own modifier before ...attributes');

    calls = [];
    await click('#after');
    assert.deepEqual(calls, ['outer', 'inner'], 'own modifier after ...attributes');
  });

  test("listeners on ancestors in a component run after the caller's listeners, unless propagation is stopped (GH#17877)", async function (assert) {
    let calls = [];

    class WrappedButton extends Component {
      inner = () => calls.push('inner');
      wrapper = () => calls.push('wrapper');

      <template>
        <div {{on 'click' this.wrapper}}>
          <button {{on 'click' this.inner}} ...attributes>Click</button>
        </div>
      </template>
    }

    let stop = false;

    let outer = (event) => {
      calls.push('outer');
      if (stop) event.stopPropagation();
    };

    await render(<template><WrappedButton {{on 'click' outer}} /></template>);

    await click('button');
    assert.deepEqual(calls, ['outer', 'inner', 'wrapper'], 'the ancestor listener runs last');

    calls = [];
    stop = true;
    await click('button');
    assert.deepEqual(
      calls,
      ['outer', 'inner'],
      "stopping propagation in the caller's listener prevents the ancestor listener"
    );
  });

  test('listeners for different events on one element are all added', async function (assert) {
    let calls = [];
    let onEnter = () => calls.push('enter');
    let onClick = () => calls.push('click');

    await render(
      <template>
        <button {{on 'mouseenter' onEnter}} {{on 'click' onClick}}>Click Me</button>
      </template>
    );

    assertCounts(assert, { adds: 2, removes: 0 });

    find('button').dispatchEvent(new Event('mouseenter'));
    await click('button');
    assert.deepEqual(calls, ['enter', 'click'], 'both listeners run');
  });

  test('each {{on}} for the same event on one element adds and updates its own listener', async function (assert) {
    let calls = [];

    class Listeners {
      @tracked first = () => calls.push('first');
      @tracked second = () => calls.push('second');
    }

    let listeners = new Listeners();

    await render(
      <template>
        <button {{on 'click' listeners.first}} {{on 'click' listeners.second}}>Click Me</button>
      </template>
    );

    assertCounts(assert, { adds: 2, removes: 0 });

    await click('button');
    assert.deepEqual(calls, ['first', 'second'], 'both listeners run, in order');

    listeners.first = () => calls.push('first updated');
    await settled();
    assertCounts(assert, { adds: 3, removes: 1 });

    calls = [];
    await click('button');
    assert.deepEqual(
      calls,
      ['second', 'first updated'],
      'the updated listener was removed and added again, after the other one'
    );

    listeners.second = () => calls.push('second updated');
    await settled();
    assertCounts(assert, { adds: 4, removes: 2 });

    calls = [];
    await click('button');
    assert.deepEqual(calls, ['first updated', 'second updated'], 'each listener updated once');
  });
});

module('Rendering test: non-interactive `on` modifier', function (hooks) {
  setupTest(hooks);

  /**
   * The renderer reads `isInteractive` from the boot environment
   * when the first render creates it,
   * so the environment must change before the rendering context
   * is set up.
   */
  hooks.beforeEach(async function () {
    let environment = this.owner.lookup('-environment:main');

    this.owner.unregister('-environment:main');
    this.owner.register(
      '-environment:main',
      Object.assign({}, environment, { isInteractive: false }),
      { instantiate: false }
    );

    await setupRenderingContext(this);
  });

  setupCounters(hooks);

  test("doesn't trigger lifecycle hooks when non-interactive", async function (assert) {
    class FooBar2 extends Component {
      fire() {
        assert.ok(false);
      }

      <template>
        <button {{on 'click' this.fire}}>Fire!</button>
      </template>
    }

    let state = new State({ showButton: true });

    await render(
      <template>
        {{#if state.showButton}}
          <FooBar2 />
        {{/if}}
      </template>
    );

    await assert.stableRender('<button>Fire!</button>');
    assertCounts(assert, { adds: 0, removes: 0 });

    await click('button');

    state.showButton = false;
    await settled();

    assertCounts(assert, { adds: 0, removes: 0 });
  });
});
