import Component from '@glimmer/component';
import { DEBUG } from '@glimmer/env';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, resetOnerror, settled, setupOnerror } from '@ember/test-helpers';
import { capabilities, setModifierManager } from '@ember/modifier';
import { renderComponent } from '@ember/renderer';

class FunctionModifierManager {
  capabilities = capabilities('3.22');

  createModifier(fn) {
    return { fn, teardown: undefined };
  }

  installModifier(state, element) {
    state.teardown = state.fn(element);
  }

  updateModifier() {}

  destroyModifier(state) {
    state.teardown?.();
  }
}

/**
 * A modifier that calls `fn` with the element when it is installed.
 * A function that `fn` returns runs when the modifier is destroyed.
 */
function modifier(fn) {
  return setModifierManager(() => new FunctionModifierManager(), fn);
}

class State {
  @tracked switch = true;
}

module('Errors thrown during render', function (hooks) {
  setupRenderingTest(hooks);

  hooks.afterEach(function () {
    resetOnerror();
  });

  test('it can recover resets the transaction when an error is thrown during initial render', async function (assert) {
    let shouldThrow = true;
    let renderer = this.owner.lookup('renderer:-dom');
    let state = new State();

    class FooBar extends Component {
      constructor(owner, args) {
        super(owner, args);
        if (shouldThrow) {
          throw new Error('silly mistake in init!');
        }
      }

      <template>hello</template>
    }

    /**
     * `render()` renders into the element of the empty template
     * from `setupRenderingTest`, and replaces that render.
     * Apps do not render twice into one element,
     * so this test renders into a new element.
     */
    let element = document.createElement('div');
    this.element.append(element);

    assert.throws(() => {
      renderComponent(
        <template>
          {{#if state.switch}}
            {{#FooBar}}{{FooBar}}{{/FooBar}}
          {{/if}}
        </template>,
        { into: element, owner: this.owner }
      );
    }, /silly mistake in init/);

    assert.false(
      renderer._inRenderTransaction,
      'should not be in a transaction even though an error was thrown'
    );

    assert.dom(element).hasNoText();

    state.switch = false;
    await settled();

    shouldThrow = false;

    state.switch = true;
    await settled();

    if (DEBUG) {
      assert.dom(element).hasNoText('it does not rerender after error in development');
    } else {
      assert.dom(element).hasText('hello', 'it rerenders after error in production');
    }
  });

  test.skip('it can recover resets the transaction when an error is thrown during rerender', async function (assert) {
    let shouldThrow = false;
    let renderer = this.owner.lookup('renderer:-dom');
    let state = new State();

    class FooBar extends Component {
      constructor(owner, args) {
        super(owner, args);
        if (shouldThrow) {
          throw new Error('silly mistake in init!');
        }
      }

      <template>hello</template>
    }

    let errors = [];
    setupOnerror((error) => errors.push(error));

    await render(
      <template>
        {{#if state.switch}}
          {{#FooBar}}{{FooBar}}{{/FooBar}}
        {{/if}}
      </template>
    );

    assert.dom().hasText('hello');

    state.switch = false;
    await settled();

    shouldThrow = true;

    state.switch = true;
    await settled();

    assert.equal(errors.length, 1, 'one error was thrown');
    assert.true(/silly mistake in init/.test(errors[0].message), 'the error is the init error');

    assert.false(
      renderer._inRenderTransaction,
      'should not be in a transaction even though an error was thrown'
    );

    assert.dom().hasNoText();

    state.switch = false;
    await settled();

    shouldThrow = false;

    state.switch = true;
    await settled();

    if (DEBUG) {
      assert.dom().hasNoText('it does not rerender after error in development');
    } else {
      assert.dom().hasText('hello', 'it does rerender after error in production');
    }
  });

  test('it can recover resets the transaction when an error is thrown during modifier installation', async function (assert) {
    let shouldThrow = true;
    let renderer = this.owner.lookup('renderer:-dom');
    let state = new State();

    class FooBar extends Component {
      inserted = modifier(() => {
        if (shouldThrow) {
          throw new Error('silly mistake!');
        }
      });

      <template>
        <div {{this.inserted}}>hello</div>
      </template>
    }

    await assert.rejects(
      render(
        <template>
          {{#if state.switch}}
            {{#FooBar}}{{FooBar}}{{/FooBar}}
          {{/if}}
        </template>
      ),
      /silly mistake/
    );

    assert.false(
      renderer._inRenderTransaction,
      'should not be in a transaction even though an error was thrown'
    );

    assert.dom().hasText('hello');

    state.switch = false;
    await settled();

    assert.dom().hasNoText();
  });

  test('it can recover resets the transaction when an error is thrown during destroy', async function (assert) {
    let shouldThrow = true;
    let state = new State();

    class FooBar extends Component {
      willDestroy() {
        super.willDestroy(...arguments);
        if (shouldThrow) {
          throw new Error('silly mistake!');
        }
      }

      <template>hello</template>
    }

    let errors = [];
    setupOnerror((error) => errors.push(error));

    await render(
      <template>
        {{#if state.switch}}
          {{#FooBar}}{{FooBar}}{{/FooBar}}
        {{/if}}
      </template>
    );

    assert.dom().hasText('hello');

    state.switch = false;
    await settled();

    assert.true(errors.length > 0, 'an error was thrown');
    assert.true(/silly mistake/.test(errors[0].message), 'the error is the destroy error');

    assert.dom().hasNoText();

    shouldThrow = false;
    state.switch = true;
    await settled();

    assert.dom().hasText('hello');
  });
});
