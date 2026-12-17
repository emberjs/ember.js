import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import { capabilities, setModifierManager } from '@ember/modifier';
import { schedule } from '@ember/runloop';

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

module('Run loop and lifecycle hooks', function (hooks) {
  setupRenderingTest(hooks);

  test('afterRender set', async function (assert) {
    class FooBar extends Component {
      @tracked width = '5';

      inserted = modifier(() => {
        schedule('afterRender', () => {
          this.width = '10';
        });
      });

      <template>
        <div {{this.inserted}}>{{this.width}}</div>
      </template>
    }

    await render(<template>{{FooBar}}</template>);

    assert.dom().hasText('10');

    await assert.stableRender();

    assert.dom().hasText('10');
  });

  test('afterRender set on parent', async function (assert) {
    class Parent {
      @tracked foo;
    }

    class FooBar extends Component {
      inserted = modifier(() => {
        schedule('afterRender', () => {
          this.args.parent.foo = 'wat';
        });
      });

      <template>
        <div {{this.inserted}}>{{@foo}}</div>
      </template>
    }

    let parent = new Parent();

    await render(<template>{{FooBar parent=parent foo=parent.foo}}</template>);

    assert.dom().hasText('wat');

    await assert.stableRender();

    assert.dom().hasText('wat');
  });

  test('lifecycle hooks are invoked in a predictable order', async function (assert) {
    let hooks = [];

    let componentClass = (name) =>
      class extends Component {
        constructor(owner, args) {
          super(owner, args);
          hooks.push(`${name}: constructor`);
        }

        modifier = modifier(() => {
          hooks.push(`${name}: modifier installed`);

          return () => hooks.push(`${name}: modifier destroyed`);
        });

        willDestroy() {
          super.willDestroy();
          hooks.push(`${name}: willDestroy`);
        }
      };

    class TheSibling extends componentClass('the-sibling') {
      <template>
        <div {{this.modifier}}></div>
      </template>
    }

    class TheBottom extends componentClass('the-bottom') {
      <template>
        <div {{this.modifier}}>{{@value}}</div>
      </template>
    }

    class TheMiddle extends componentClass('the-middle') {
      <template>
        <div {{this.modifier}}>{{TheBottom value=@value}}</div>
      </template>
    }

    class TheTop extends componentClass('the-top') {
      <template>
        <div {{this.modifier}}>{{TheMiddle value=@value}}{{TheSibling}}</div>
      </template>
    }

    class State {
      @tracked show = true;
      @tracked value = 1;
    }

    let state = new State();

    await render(
      <template>
        {{#if state.show}}
          {{TheTop value=state.value}}
        {{/if}}
      </template>
    );

    assert.dom().hasText('1');

    assert.deepEqual(
      hooks,
      [
        'the-top: constructor',
        'the-middle: constructor',
        'the-bottom: constructor',
        'the-sibling: constructor',
        'the-bottom: modifier installed',
        'the-middle: modifier installed',
        'the-sibling: modifier installed',
        'the-top: modifier installed',
      ],
      'initial render'
    );

    hooks = [];

    await assert.stableRender();

    assert.deepEqual(hooks, [], 'a rerender without changes runs no hook');

    state.value = 2;
    await settled();

    assert.dom().hasText('2');

    assert.deepEqual(hooks, [], 'an argument update runs no hook');

    state.show = false;
    await settled();

    assert.dom().hasNoText();

    assert.deepEqual(
      hooks,
      [
        'the-bottom: modifier destroyed',
        'the-middle: modifier destroyed',
        'the-sibling: modifier destroyed',
        'the-top: modifier destroyed',
        'the-top: willDestroy',
        'the-middle: willDestroy',
        'the-bottom: willDestroy',
        'the-sibling: willDestroy',
      ],
      'destroy'
    );
  });
});
