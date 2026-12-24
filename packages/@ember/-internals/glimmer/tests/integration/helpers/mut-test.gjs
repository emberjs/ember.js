import Component from '@glimmer/component';
import { DEBUG } from '@glimmer/env';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, render, settled } from '@ember/test-helpers';
import { concat, fn } from '@ember/helper';
import { on } from '@ember/modifier';

class State {
  @tracked val;
  @tracked model;

  constructor({ val, model }) {
    this.val = val;
    this.model = model;
  }
}

class Model {
  @tracked name;

  constructor(name) {
    this.name = name;
  }
}

module('Helpers test: {{mut}}', function (hooks) {
  setupRenderingTest(hooks);

  test('a simple mutable binding using `mut` propagates properly', async function (assert) {
    let state = new State({ val: 12 });

    let BottomMut = <template>
      {{@setMe}}<button {{on 'click' (fn (mut @setMe) 13)}}></button>
    </template>;

    let MiddleMut = <template><BottomMut @setMe={{@value}} /></template>;

    await render(<template><MiddleMut @value={{mut state.val}} /></template>);

    assert.dom().hasText('12', 'the data propagated downwards');

    await assert.stableRender();

    await click('button');

    assert.dom().hasText('13', 'the set took effect');
    assert.strictEqual(state.val, 13, 'the set propagated back up');

    state.val = 12;
    await settled();

    assert.dom().hasText('12');
  });

  test('a simple mutable binding using `mut` inserts into the DOM', async function (assert) {
    let state = new State({ val: 12 });

    let BottomMut = <template>
      {{@setMe}}<button {{on 'click' (fn (mut @setMe) 13)}}></button>
    </template>;

    let MiddleMut = <template>[{{@value}}]<BottomMut @setMe={{mut @value}} /></template>;

    await render(<template><MiddleMut @value={{mut state.val}} /></template>);

    assert.dom().hasText('[12]12', 'the data propagated downwards');

    await assert.stableRender();

    await click('button');

    assert.dom().hasText('[13]13', 'the set took effect in the middle and the bottom');
    assert.strictEqual(state.val, 13, 'the set propagated back up');

    state.val = 12;
    await settled();

    assert.dom().hasText('[12]12');
  });

  test('passing a literal results in a assertion', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let BottomMut = <template>{{@setMe}}</template>;

    await assert.rejects(
      render(<template><BottomMut @setMe={{mut 'foo bar'}} /></template>),
      /You can only pass a path to mut/
    );
  });

  test('passing the result of a helper invocation results in an assertion', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    let BottomMut = <template>{{@setMe}}</template>;

    await assert.rejects(
      render(<template><BottomMut @setMe={{mut (concat 'foo' ' ' 'bar')}} /></template>),
      /You can only pass a path to mut/
    );
  });

  test('mutable bindings work inside of yielded content', async function (assert) {
    let state = new State({ model: new Model('Matthew Beale') });

    let BottomMut = <template>{{yield}}</template>;

    let MiddleMut = <template>
      <BottomMut>{{@model.name}}</BottomMut>
    </template>;

    await render(<template><MiddleMut @model={{mut state.model}} /></template>);

    assert.dom().hasText('Matthew Beale');

    await assert.stableRender();

    state.model.name = 'Joel Kang';
    await settled();

    assert.dom().hasText('Joel Kang');

    state.model = new Model('Matthew Beale');
    await settled();

    assert.dom().hasText('Matthew Beale');
  });

  test('a mutable binding with a backing getter is updated when the upstream property invalidates #11023', async function (assert) {
    let middle;

    let BottomMut = <template>{{@thingy}}</template>;

    class MiddleMut extends Component {
      @tracked baseValue = 12;

      get val() {
        return this.baseValue;
      }

      set val(value) {
        this.baseValue = value;
      }

      constructor(owner, args) {
        super(owner, args);
        middle = this;
      }

      <template><BottomMut @thingy={{mut this.val}} /></template>
    }

    await render(<template><MiddleMut /></template>);

    assert.dom().hasText('12');

    await assert.stableRender();

    middle.baseValue = 13;
    await settled();

    assert.dom().hasText('13');

    middle.baseValue = 12;
    await settled();

    assert.dom().hasText('12');
  });
});
