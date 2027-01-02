import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { hash } from '@ember/helper';
import { trackedArray } from '@ember/reactive/collections';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

// The index of an `{{#each}}` row is the position of the row in the list as it
// is now. When an earlier row is removed, a row is inserted before it or the
// rows are reordered, what read the index updates and the row is kept — also
// when the index is read outside the row's own template: in the block it is
// yielded to, through a `{{#let}}`, in a component it is passed to.

class State {
  @tracked items;

  constructor(items) {
    this.items = items;
  }
}

// One object per id, so that a list made of the same ids holds the same items.
function itemsById() {
  let items = {};
  return (id) => (items[id] ??= { id });
}

function textOf(element) {
  return element.textContent.replace(/\s+/g, '');
}

const STEPS = [
  [['b', 'c'], 'b0,c1,', 'an earlier row is removed'],
  [['x', 'b', 'c'], 'x0,b1,c2,', 'a row is inserted before'],
  [['c', 'b', 'x'], 'c0,b1,x2,', 'the rows are reordered'],
  [['b', 'x', 'c'], 'b0,x1,c2,', 'the rows are reordered again'],
  [['b', 'x'], 'b0,x1,', 'the last row is removed'],
];

// `state.items` starts as a, b, c, rendered as `a0,b1,c2,`; `make` makes the
// item of an id.
async function assertIndexFollows(assert, element, state, make) {
  assert.strictEqual(textOf(element), 'a0,b1,c2,', 'the first render');
  for (let [ids, expected, label] of STEPS) {
    state.items = ids.map(make);
    await settled();
    assert.strictEqual(textOf(element), expected, label);
  }
}

const LISTS = {
  'no key': <template>{{#each @items as |item index|}}{{yield item index}}{{/each}}</template>,
  'key="id"': <template>
    {{#each @items key='id' as |item index|}}{{yield item index}}{{/each}}
  </template>,
  'key="@identity"': <template>
    {{#each @items key='@identity' as |item index|}}{{yield item index}}{{/each}}
  </template>,
  'key="@index"': <template>
    {{#each @items key='@index' as |item index|}}{{yield item index}}{{/each}}
  </template>,
};

const List = LISTS['no key'];

module('Syntax test: the index of an {{#each}} row', function (hooks) {
  setupRenderingTest(hooks);

  test('an index read in the row follows the row', async function (assert) {
    let make = itemsById();
    let state = new State(['a', 'b', 'c'].map(make));

    await render(
      <template>{{#each state.items as |item index|}}{{item.id}}{{index}},{{/each}}</template>
    );

    await assertIndexFollows(assert, this.element, state, make);
  });

  for (let [key, Keyed] of Object.entries(LISTS)) {
    test(`a yielded index follows the row (${key})`, async function (assert) {
      let make = itemsById();
      let state = new State(['a', 'b', 'c'].map(make));

      await render(
        <template>
          <Keyed @items={{state.items}} as |item index|>{{item.id}}{{index}},</Keyed>
        </template>
      );

      await assertIndexFollows(assert, this.element, state, make);
    });
  }

  test('a yielded index follows the row of a string', async function (assert) {
    let state = new State(['a', 'b', 'c']);

    await render(
      <template>
        <List @items={{state.items}} as |item index|>{{item}}{{index}},</List>
      </template>
    );

    await assertIndexFollows(assert, this.element, state, (id) => id);
  });

  test('a yielded index follows the rows of a list that changes in place', async function (assert) {
    let items = trackedArray(['a', 'b', 'c']);

    await render(
      <template>
        <List @items={{items}} as |item index|>{{item}}{{index}},</List>
      </template>
    );
    assert.strictEqual(textOf(this.element), 'a0,b1,c2,', 'the first render');

    items.shift();
    await settled();
    assert.strictEqual(textOf(this.element), 'b0,c1,', 'shift');

    items.unshift('x');
    await settled();
    assert.strictEqual(textOf(this.element), 'x0,b1,c2,', 'unshift');

    items.reverse();
    await settled();
    assert.strictEqual(textOf(this.element), 'c0,b1,x2,', 'reverse');

    items.splice(1, 1);
    await settled();
    assert.strictEqual(textOf(this.element), 'c0,x1,', 'splice');
  });

  test('the block of a kept row is kept when its index changes', async function (assert) {
    let created = 0;
    class Row extends Component {
      constructor(owner, args) {
        super(owner, args);
        created++;
      }

      <template>
        <span>{{@id}}</span>
      </template>
    }
    let make = itemsById();
    let state = new State(['a', 'b', 'c'].map(make));

    await render(
      <template>
        <List @items={{state.items}} as |item index|><Row @id={{item.id}} />{{index}},</List>
      </template>
    );
    assert.strictEqual(textOf(this.element), 'a0,b1,c2,');
    assert.strictEqual(created, 3);
    let kept = [...this.element.querySelectorAll('span')].slice(1);

    state.items = ['b', 'c'].map(make);
    await settled();
    assert.strictEqual(textOf(this.element), 'b0,c1,', 'an earlier row is removed');
    assert.strictEqual(created, 3, 'no component of a kept row is created again');
    let after = [...this.element.querySelectorAll('span')];
    assert.strictEqual(after.length, 2);
    assert.true(
      after.every((element, i) => element === kept[i]),
      'their elements are kept'
    );

    state.items = ['c', 'b'].map(make);
    await settled();
    assert.strictEqual(textOf(this.element), 'c0,b1,', 'the rows are swapped');
    assert.strictEqual(created, 3);

    state.items = ['x', 'c', 'b'].map(make);
    await settled();
    assert.strictEqual(textOf(this.element), 'x0,c1,b2,', 'a row is inserted before');
    assert.strictEqual(created, 4, 'the new row creates its component');
  });

  test('an index yielded to a named block from an {{#if}} of the row', async function (assert) {
    let Rows = <template>
      {{#each @items as |item index|}}
        {{#if @shown}}{{yield item index to='row'}}{{/if}}
      {{/each}}
    </template>;
    let make = itemsById();
    let state = new State(['a', 'b', 'c'].map(make));

    await render(
      <template>
        <Rows @items={{state.items}} @shown={{true}}>
          <:row as |item index|>{{item.id}}{{index}},</:row>
        </Rows>
      </template>
    );

    await assertIndexFollows(assert, this.element, state, make);
  });

  test('a yielded index that the block yields on', async function (assert) {
    let Outer = <template>
      <List @items={{@items}} as |item index|>{{yield item index}}</List>
    </template>;
    let make = itemsById();
    let state = new State(['a', 'b', 'c'].map(make));

    await render(
      <template>
        <Outer @items={{state.items}} as |item index|>{{item.id}}{{index}},</Outer>
      </template>
    );

    await assertIndexFollows(assert, this.element, state, make);
  });

  test('an index in a yielded hash', async function (assert) {
    let Rows = <template>
      {{#each @items as |item index|}}{{yield (hash item=item index=index)}}{{/each}}
    </template>;
    let make = itemsById();
    let state = new State(['a', 'b', 'c'].map(make));

    await render(
      <template>
        <Rows @items={{state.items}} as |row|>{{row.item.id}}{{row.index}},</Rows>
      </template>
    );

    await assertIndexFollows(assert, this.element, state, make);
  });

  test('a yielded index passed to a component', async function (assert) {
    let Position = <template>{{@at}}</template>;
    let make = itemsById();
    let state = new State(['a', 'b', 'c'].map(make));

    await render(
      <template>
        <List @items={{state.items}} as |item index|>{{item.id}}<Position @at={{index}} />,</List>
      </template>
    );

    await assertIndexFollows(assert, this.element, state, make);
  });

  test('an index bound by {{#let}}', async function (assert) {
    let make = itemsById();
    let state = new State(['a', 'b', 'c'].map(make));

    await render(
      <template>
        {{#each state.items as |item index|}}
          {{#let index as |position|}}{{item.id}}{{position}},{{/let}}
        {{/each}}
      </template>
    );

    await assertIndexFollows(assert, this.element, state, make);
  });

  test('the index of a nested {{#each}} of the same name belongs to the inner row', async function (assert) {
    let first = { id: 'a', cells: ['p', 'q'] };
    let second = { id: 'b', cells: ['r'] };
    let state = new State([first, second]);

    await render(
      <template>
        {{#each state.items as |row index|}}
          {{row.id}}{{index}}:{{#each row.cells as |cell index|}}{{cell}}{{index}}{{/each}};
        {{/each}}
      </template>
    );
    assert.strictEqual(textOf(this.element), 'a0:p0q1;b1:r0;');

    state.items = [second];
    await settled();
    assert.strictEqual(textOf(this.element), 'b0:r0;');
  });

  test('a {{#let}} binding of the same name is not the index', async function (assert) {
    let make = itemsById();
    let state = new State(['a', 'b', 'c'].map(make));

    await render(
      <template>
        {{#each state.items as |item index|}}
          {{index}}:{{#let item.id as |index|}}{{index}},{{/let}}
        {{/each}}
      </template>
    );
    assert.strictEqual(textOf(this.element), '0:a,1:b,2:c,');

    state.items = ['b', 'c'].map(make);
    await settled();
    assert.strictEqual(textOf(this.element), '0:b,1:c,');
  });
});
