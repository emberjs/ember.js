import Component from '@glimmer/component';
import { DEBUG } from '@glimmer/env';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

class State {
  @tracked thing;

  constructor(thing) {
    this.thing = thing;
  }
}

class Thing {
  @tracked prop;

  constructor(prop) {
    this.prop = prop;
  }
}

module('Helpers test: {{readonly}}', function (hooks) {
  setupRenderingTest(hooks);

  test('updating a {{readonly}} property from above works', async function (assert) {
    let state = new State('initial');

    let FooBar = <template>{{@value}}</template>;

    await render(<template><FooBar @value={{readonly state.thing}} /></template>);

    assert.dom().hasText('initial');

    await assert.stableRender();

    state.thing = 'updated!';
    await settled();

    assert.dom().hasText('updated!');

    state.thing = 'initial';
    await settled();

    assert.dom().hasText('initial');
  });

  test('updating a nested path of a {{readonly}}', async function (assert) {
    let component;
    let thing = new Thing('initial');

    class FooBar extends Component {
      constructor(owner, args) {
        super(owner, args);
        component = this;
      }

      <template>{{@value.prop}}</template>
    }

    await render(<template><FooBar @value={{readonly thing}} /></template>);

    assert.dom().hasText('initial');

    await assert.stableRender();

    component.args.value.prop = 'updated!';
    await settled();

    assert.dom().hasText('updated!', 'nested path is updated');
    assert.strictEqual(thing.prop, 'updated!');

    component.args.value.prop = 'initial';
    await settled();

    assert.dom().hasText('initial');
  });

  test('{{readonly}} of a string renders correctly', async function (assert) {
    let FooBar = <template>{{@value}}</template>;

    await render(<template><FooBar @value={{readonly '12'}} /></template>);

    assert.dom().hasText('12');

    await assert.stableRender();
  });

  test('{{mut}} of a {{readonly}} argument is not allowed', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let state = new State(12);

    let XBottom = <template>{{@bar}}</template>;

    let XMiddle = <template>
      {{@foo}}
      <XBottom @bar={{mut @foo}} />
    </template>;

    await assert.rejects(
      render(<template><XMiddle @foo={{readonly state.thing}} /></template>),
      /You can only pass a path to mut/
    );
  });
});
