/* global EventTarget */
// gxt NATIVE layer: `(mut path)` as the first argument of the `fn` that a
// module imports from `@ember/helper` (keywords-test.gjs has the keyword
// `fn`): the function that sets the path (native/keywords.ts).
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { fn } from '@ember/helper';
import { on } from '@ember/modifier';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | keywords: mut and the fn of @ember/helper', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    this.click = (selector) => run(() => this.element.querySelector(selector).click());
  });

  test('(fn (mut path) value) sets the property, for the paths the keyword fn sets', function (assert) {
    class State {
      @tracked name = 'Zoey';
    }
    let state = new State();
    let items = [{ done: false }, { done: false }];
    let counter;
    class Counter extends Component {
      @tracked count = 0;
      constructor(owner, args) {
        super(owner, args);
        counter = this;
      }
      <template>
        <button id="count" type="button" {{on "click" (fn (mut this.count) 5)}}>five</button>
        <button id="name" type="button" {{on "click" (fn (mut state.name) "Tomster")}}>name</button>
        <button id="label" type="button" {{on "click" (fn (mut @labels.first) "one")}}>label</button>
        {{#each @items as |item index|}}
          <button id="item-{{index}}" type="button" {{on "click" (fn (mut item.done) true)}}>
            done
          </button>
        {{/each}}
        <p>{{this.count}}/{{state.name}}</p>
      </template>
    }
    let labels = { first: '1' };
    this.render(<template><Counter @items={{@items}} @labels={{@labels}} /></template>, {
      items,
      labels,
    });

    this.click('#count');
    assert.strictEqual(counter.count, 5);
    this.click('#name');
    assert.strictEqual(state.name, 'Tomster');
    this.click('#label');
    assert.strictEqual(labels.first, 'one');
    this.click('#item-1');
    assert.deepEqual(
      items.map((item) => item.done),
      [false, true]
    );
    assert.strictEqual(this.element.querySelector('p').textContent, '5/Tomster');
  });

  test('the function is the same for every render: one listener', function (assert) {
    let counter;
    class Counter extends Component {
      @tracked count = 0;
      @tracked label = 'a';
      constructor(owner, args) {
        super(owner, args);
        counter = this;
      }
      <template>
        <button id="imported" type="button" {{on "click" (fn (mut this.count) 2)}}>
          {{this.label}}
        </button>
      </template>
    }
    let calls = { added: [], removed: [] };
    let { addEventListener, removeEventListener } = EventTarget.prototype;
    EventTarget.prototype.addEventListener = function (name, ...rest) {
      if (name === 'click' && this.id) calls.added.push(this.id);
      return addEventListener.call(this, name, ...rest);
    };
    EventTarget.prototype.removeEventListener = function (name, ...rest) {
      if (name === 'click' && this.id) calls.removed.push(this.id);
      return removeEventListener.call(this, name, ...rest);
    };
    try {
      this.render(Counter);
      this.click('#imported');
      run(() => (counter.label = 'b'));
      run(() => (counter.count = 7));
      this.click('#imported');
    } finally {
      EventTarget.prototype.addEventListener = addEventListener;
      EventTarget.prototype.removeEventListener = removeEventListener;
    }
    assert.deepEqual(calls, { added: ['imported'], removed: [] });
    assert.strictEqual(counter.count, 2);
  });
});
