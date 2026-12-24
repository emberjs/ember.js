import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

module('Syntax test: {{#if}}', function (hooks) {
  setupRenderingTest(hooks);

  test('using `if` with an `{{each}}` destroys components when transitioning to and from inverse (GH #12267)', async function (assert) {
    let destroyedChildrenCount = 0;

    class State {
      @tracked cond = true;
      numbers = [1, 2, 3];
    }

    let state = new State();

    class FooBar extends Component {
      willDestroy() {
        super.willDestroy();
        destroyedChildrenCount++;
      }

      <template>{{@number}}</template>
    }

    await render(
      <template>
        {{#if state.cond}}
          {{#each state.numbers as |number|}}<FooBar @number={{number}} />{{/each}}
        {{else}}
          Nothing Here!
        {{/if}}
      </template>
    );

    assert.dom().hasText('123');

    await assert.stableRender();

    assert.dom().hasText('123');

    state.cond = false;
    await settled();

    assert.dom().hasText('Nothing Here!');
    assert.equal(destroyedChildrenCount, 3, 'the children were properly destroyed');

    state.cond = true;
    await settled();

    assert.dom().hasText('123');
  });

  test('looking up `undefined` property defaults to false', async function (assert) {
    class State {
      @tracked foo = {};
    }

    let state = new State();

    await render(
      <template>
        {{#if state.foo.bar.baz}}
          Here!
        {{else}}
          Nothing Here!
        {{/if}}
      </template>
    );

    assert.dom().hasText('Nothing Here!');

    await assert.stableRender();

    assert.dom().hasText('Nothing Here!');

    state.foo = { bar: { baz: true } };
    await settled();

    assert.dom().hasText('Here!');

    state.foo = {};
    await settled();

    assert.dom().hasText('Nothing Here!');
  });
});
