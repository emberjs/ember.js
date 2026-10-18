/* global fn -- a keyword these templates use without an import, as `mut`, `readonly` and `unbound` are */
// gxt NATIVE layer: the keywords `mut`, `readonly` and `unbound`
// (native/keywords.ts) in a row of `{{#each … as |item index|}}`. A row that
// reads its index reads an index cell, which follows the row when the list
// changes: the keywords read the item and the index as any other expression
// of the row does.
import { tracked } from '@glimmer/tracking';
import { DEBUG } from '@glimmer/env';
import { on } from '@ember/modifier';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

class Todo {
  @tracked done = false;
  @tracked name;
  constructor(name) {
    this.name = name;
  }
}

class State {
  @tracked todos;
  constructor(todos) {
    this.todos = todos;
  }
}

module('gxt-native | keywords in an each row', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    this.find = (selector) => this.element.querySelector(selector);
    this.click = (selector) => run(() => this.find(selector).click());
    this.texts = (selector) =>
      [...this.element.querySelectorAll(selector)].map((element) => element.textContent.trim());
  });

  test('a row that reads its index sets its item, and readonly and unbound read the index', function (assert) {
    let state = new State([new Todo('a'), new Todo('b'), new Todo('c')]);
    let Show = <template><b>{{@value}}</b></template>;
    this.render(
      <template>
        {{#each @state.todos as |todo index|}}
          <p id="row-{{todo.name}}">
            <button type="button" {{on "click" (fn (mut todo.done) true)}}>{{index}}</button>
            <i>{{unbound index}}</i>
            <u>{{readonly index}}</u>
            <Show @value={{readonly index}} />
            <s>{{if todo.done "done" "open"}}</s>
          </p>
        {{/each}}
      </template>,
      { state }
    );
    let rows = () => [
      this.texts('p').map((text) => text.replace(/\s+/g, ' ')),
      state.todos.map((todo) => todo.done),
    ];
    assert.deepEqual(rows(), [
      ['0 0 0 0 open', '1 1 1 1 open', '2 2 2 2 open'],
      [false, false, false],
    ]);

    this.click('#row-b button');
    assert.deepEqual(rows(), [
      ['0 0 0 0 open', '1 1 1 1 done', '2 2 2 2 open'],
      [false, true, false],
    ]);

    let second = this.find('#row-b');
    run(() => (state.todos = state.todos.slice(1)));
    assert.strictEqual(this.find('#row-b'), second, 'the row is the same element');
    assert.deepEqual(
      rows(),
      [
        ['0 1 0 0 done', '1 2 1 1 open'],
        [true, false],
      ],
      'the index follows the row; the unbound index is the one the row was created with'
    );

    this.click('#row-c button');
    assert.deepEqual(
      state.todos.map((todo) => [todo.name, todo.done]),
      [
        ['b', true],
        ['c', true],
      ],
      'the function of a row sets the item of that row'
    );
  });

  test('a key of the path that has the name of the index is a key', function (assert) {
    let rows = [{ index: 'x' }, { index: 'y' }];
    let self = { index: 'own' };
    this.render(
      <template>
        {{#each @rows as |row index|}}
          <button id="row-{{index}}" type="button" {{on "click" (fn (mut row.index) index)}}>
            {{row.index}}
          </button>
          <button id="self-{{index}}" type="button" {{on "click" (fn (mut @self.index) index)}}>
            {{@self.index}}
          </button>
        {{/each}}
      </template>,
      { rows, self }
    );
    assert.deepEqual(this.texts('button'), ['x', 'own', 'y', 'own']);

    this.click('#row-1');
    assert.deepEqual(rows, [{ index: 'x' }, { index: 1 }], 'the index of the row is the value');
    this.click('#self-1');
    assert.strictEqual(self.index, 1);
    assert.deepEqual(this.texts('button'), ['x', '1', '1', '1']);
  });

  test('a list keyed by position: the function sets the item now at the row', function (assert) {
    let state = new State([new Todo('a'), new Todo('b')]);
    this.render(
      <template>
        {{#each @state.todos key="@index" as |todo index|}}
          <button id="todo-{{index}}" type="button" {{on "click" (fn (mut todo.done) true)}}>
            {{todo.name}}
            {{unbound todo.name}}
            {{readonly todo.name}}
          </button>
        {{/each}}
      </template>,
      { state }
    );
    let texts = () => this.texts('button').map((text) => text.replace(/\s+/g, ' '));
    assert.deepEqual(texts(), ['a a a', 'b b b']);

    let first = this.find('#todo-0');
    let next = [new Todo('c'), new Todo('d')];
    run(() => (state.todos = next));
    assert.strictEqual(this.find('#todo-0'), first, 'the row is the same element');
    assert.deepEqual(texts(), ['c a c', 'd b d'], 'the unbound name is the one first read');

    this.click('#todo-1');
    assert.deepEqual(
      next.map((todo) => todo.done),
      [false, true]
    );
  });

  test('a row yields (mut path), the index and its readonly and unbound reads', function (assert) {
    let state = new State([new Todo('a'), new Todo('b'), new Todo('c')]);
    let List = <template>
      {{#each @todos as |todo index|}}
        {{yield (mut todo.name) index (readonly index) (unbound index)}}
      {{/each}}
    </template>;
    this.render(
      <template>
        <List @todos={{@state.todos}} as |name index readonlyIndex unboundIndex|>
          <p>{{name}}:{{index}}:{{readonlyIndex}}:{{unboundIndex}}</p>
        </List>
      </template>,
      { state }
    );
    assert.deepEqual(this.texts('p'), ['a:0:0:0', 'b:1:1:1', 'c:2:2:2'], 'the value of the path');

    run(() => (state.todos[1].name = 'B'));
    assert.deepEqual(this.texts('p'), ['a:0:0:0', 'B:1:1:1', 'c:2:2:2']);

    run(() => (state.todos = state.todos.slice(1)));
    assert.deepEqual(this.texts('p'), ['B:0:0:1', 'c:1:1:2']);
  });

  test('a block sets the path of a row with the function the row yields, or with (mut name) when (mut path) is all the row yields', function (assert) {
    let first = new State([new Todo('a'), new Todo('b')]);
    let second = new State([new Todo('c'), new Todo('d')]);
    let WithFunction = <template>
      {{#each @todos as |todo index|}}
        {{yield todo.name (fn (mut todo.name)) index}}
      {{/each}}
    </template>;
    let Alone = <template>
      {{#each @todos as |todo|}}
        {{yield (mut todo.name)}}
      {{/each}}
    </template>;
    this.render(
      <template>
        <WithFunction @todos={{@first.todos}} as |name setName index|>
          <button id="function-{{index}}" type="button" {{on "click" (fn setName "set")}}>
            {{name}}
          </button>
        </WithFunction>
        <Alone @todos={{@second.todos}} as |name|>
          <button id="alone-{{name}}" type="button" {{on "click" (fn (mut name) "set")}}>
            {{name}}
          </button>
        </Alone>
      </template>,
      { first, second }
    );
    assert.deepEqual(this.texts('button'), ['a', 'b', 'c', 'd']);

    this.click('#function-1');
    assert.deepEqual(
      first.todos.map((todo) => todo.name),
      ['a', 'set']
    );
    this.click('#alone-c');
    assert.deepEqual(
      second.todos.map((todo) => todo.name),
      ['set', 'd']
    );
    assert.deepEqual(this.texts('button'), ['a', 'set', 'set', 'd']);
  });

  if (DEBUG) {
    test('(mut name) of a block parameter that was yielded with others is refused, and nothing is set', function (assert) {
      let state = new State([new Todo('a')]);
      let List = <template>
        {{#each @todos as |todo index|}}
          {{yield (mut todo.name) (readonly index)}}
        {{/each}}
      </template>;
      assert.throws(
        () =>
          this.render(
            <template>
              <List @todos={{@state.todos}} as |name|>
                <button type="button" {{on "click" (fn (mut name) "set")}}>{{name}}</button>
              </List>
            </template>,
            { state }
          ),
        /You can only pass a path to mut/
      );
      assert.strictEqual(state.todos[0].name, 'a');
    });
  }
});
