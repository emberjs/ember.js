import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import { fn } from '@ember/helper';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  class State {
    @tracked arg1;
    @tracked arg2;

    constructor({ arg1, arg2 }) {
      this.arg1 = arg1;
      this.arg2 = arg2;
    }
  }

  let stashedFn;

  class Stash extends Component {
    constructor(owner, args) {
      super(owner, args);
      stashedFn = this.args.stashedFn;
    }

    <template></template>
  }

  module('without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{fn}}', function (hooks) {
    setupRenderingTest(hooks);

    hooks.beforeEach(function () {
      stashedFn = undefined;
    });

    test('can be used on the result of `mut`', async function (assert) {
      let state = new State({ arg1: 'foo', arg2: 'bar' });

      await render(
        <template>{{state.arg1}}<Stash @stashedFn={{fn (mut state.arg1) state.arg2}} /></template>
      );

      assert.dom().hasText('foo');

      stashedFn();
      await settled();

      assert.dom().hasText('bar');
    });

    test('can be used on the result of `mut` with a falsy value', async function (assert) {
      let state = new State({ arg1: 'foo', arg2: false });

      await render(
        <template>{{state.arg1}}<Stash @stashedFn={{fn (mut state.arg1) state.arg2}} /></template>
      );

      assert.dom().hasText('foo');

      stashedFn();
      await settled();

      assert.dom().hasText('false');
    });
  });
}
