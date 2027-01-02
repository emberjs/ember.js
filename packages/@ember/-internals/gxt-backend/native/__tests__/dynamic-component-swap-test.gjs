// gxt NATIVE layer: what a dynamic component leaves behind when its
// definition changes. Glimmer destroys everything the old invocation
// rendered: the old component, the components of the block passed to it, the
// branch of an `{{#if}}` and the rows of an `{{#each}}` written at the top of
// that block, and the modifiers. Nothing of it follows a value it read: a
// later change of such a value updates the new render only.
//
// The swap of a definition without a block, and to and from `null`, is in
// curried-test.gjs ("a dynamic component swaps definitions…"); Ember's
// "Components test: dynamic components" covers the hooks of the swapped
// component itself ("component helper destroys underlying component when it
// is swapped out").
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { hash } from '@ember/helper';
import { on } from '@ember/modifier';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | dynamic component swap', function (hooks) {
  setupNativeRendering(hooks);

  // The text of an element, without the white space of the templates.
  function textOf(element) {
    return element.textContent.replace(/\s+/g, '');
  }

  function sorted(labels) {
    return [...labels].sort();
  }

  // The components of a test record their label in `log.made` when they are
  // created and in `log.destroyed` when they are destroyed. `Item` renders
  // its name; `First` and `Second` render their block in an element of
  // their own, with the attributes and the modifiers of the invocation.
  function components(log) {
    class Item extends Component {
      label = this.args.name;
      constructor(owner, args) {
        super(owner, args);
        log.made.push(this.label);
      }
      willDestroy() {
        log.destroyed.push(this.label);
      }
      <template>
        <i>{{@name}}</i>
      </template>
    }
    class First extends Component {
      constructor(owner, args) {
        super(owner, args);
        log.made.push('First');
      }
      willDestroy() {
        log.destroyed.push('First');
      }
      <template>
        <section class='shell' ...attributes>{{yield}}</section>
      </template>
    }
    class Second extends Component {
      constructor(owner, args) {
        super(owner, args);
        log.made.push('Second');
      }
      willDestroy() {
        log.destroyed.push('Second');
      }
      <template>
        <article class='shell' ...attributes>{{yield}}</article>
      </template>
    }
    return { Item, First, Second };
  }

  // The state the invocation and its block read.
  class State {
    @tracked current;
    @tracked shown = true;
    @tracked items = ['x', 'y'];
    clicks = 0;
    click = () => {
      this.clicks++;
    };
  }

  // `render(state, parts)` renders a dynamic invocation of `state.current`
  // whose block is
  //   {{#if state.shown}}<Item @name='b' />{{/if}}
  //   {{#each state.items as |item|}}<Item @name={{item}} />{{/each}}
  //   <Item @name='a' /><button {{on 'click' state.click}}>k</button>
  // `invocationModifier`: the invocation has `{{on 'click' state.click}}` too.
  function assertSwap(assert, testCase, render, { invocationModifier }) {
    let log = { made: [], destroyed: [] };
    let parts = components(log);
    let state = new State();
    state.current = parts.First;
    let root = testCase.element;

    render(state, parts);

    let section = root.querySelector('section.shell');
    assert.strictEqual(textOf(section), 'bxyak', 'the block is rendered in the first component');
    assert.deepEqual(sorted(log.made), ['First', 'a', 'b', 'x', 'y']);
    assert.deepEqual(log.destroyed, []);
    let oldButton = section.querySelector('button');
    run(() => oldButton.click());
    assert.strictEqual(state.clicks, invocationModifier ? 2 : 1, 'the modifiers are installed');

    run(() => (state.current = parts.Second));

    let article = root.querySelector('article.shell');
    assert.strictEqual(root.querySelector('section'), null, 'the old element is removed');
    assert.strictEqual(textOf(root), 'bxyak', 'the block is rendered in the second component');
    assert.strictEqual(textOf(article), 'bxyak');
    assert.strictEqual(root.querySelectorAll('i').length, 4);
    assert.deepEqual(
      sorted(log.made),
      ['First', 'Second', 'a', 'a', 'b', 'b', 'x', 'x', 'y', 'y'],
      'with new components'
    );
    assert.deepEqual(
      sorted(log.destroyed),
      ['First', 'a', 'b', 'x', 'y'],
      'the old component and the components of its block are destroyed'
    );

    let clicks = state.clicks;
    run(() => oldButton.click());
    run(() => section.click());
    assert.strictEqual(state.clicks, clicks, 'the modifiers of the old render are torn down');
    run(() => article.querySelector('button').click());
    assert.strictEqual(
      state.clicks,
      clicks + (invocationModifier ? 2 : 1),
      'the modifiers of the new render are installed'
    );

    // Nothing of the old render is left to follow a value it read.
    run(() => (state.shown = false));
    assert.strictEqual(textOf(root), 'xyak');
    assert.strictEqual(log.destroyed.length, 6, 'one branch is removed');
    assert.strictEqual(log.made.length, 10);
    run(() => (state.shown = true));
    assert.strictEqual(textOf(root), 'bxyak');
    assert.strictEqual(log.made.length, 11, 'one branch is rendered');
    run(() => (state.items = ['x', 'y', 'z']));
    assert.strictEqual(textOf(root), 'bxyzak');
    assert.strictEqual(log.made.length, 12, 'one row is rendered');
    assert.strictEqual(log.destroyed.length, 6);
    run(() => (state.items = ['z']));
    assert.strictEqual(textOf(root), 'bzak');
    assert.strictEqual(log.destroyed.length, 8, 'two rows are removed');
    assert.strictEqual(root.querySelectorAll('i').length, 3);

    // No definition: nothing is rendered, and nothing follows the values.
    run(() => (state.current = null));
    assert.strictEqual(textOf(root), '');
    assert.strictEqual(root.querySelector('.shell'), null);
    assert.strictEqual(log.destroyed.length, 12, 'everything rendered is destroyed');
    assert.deepEqual(sorted(log.destroyed), sorted(log.made));
    run(() => (state.shown = false));
    run(() => (state.items = ['p', 'q']));
    run(() => (state.shown = true));
    assert.strictEqual(textOf(root), '');
    assert.strictEqual(log.made.length, 12, 'nothing is rendered without a definition');

    run(() => (state.current = parts.First));
    assert.strictEqual(textOf(root.querySelector('section.shell')), 'bpqak');
    assert.strictEqual(log.made.length, 17);
    assert.strictEqual(log.destroyed.length, 12);

    run(() => testCase.result.destroy());
    testCase.result = null;

    assert.strictEqual(log.destroyed.length, 17, 'every component is destroyed once');
    assert.deepEqual(sorted(log.destroyed), sorted(log.made));
    assert.strictEqual(textOf(root), '');
  }

  test('<this.Current> with a block: the old render is destroyed with the swap', function (assert) {
    assertSwap(
      assert,
      this,
      (state, { Item }) => {
        this.render(
          <template>
            <state.current {{on 'click' state.click}}>{{#if state.shown}}<Item
                  @name='b'
                />{{/if}}{{#each state.items as |item|}}<Item @name={{item}} />{{/each}}<Item
                @name='a'
              /><button type='button' {{on 'click' state.click}}>k</button></state.current>
          </template>
        );
      },
      { invocationModifier: true }
    );
  });

  test('{{#component}} with a block: the old render is destroyed with the swap', function (assert) {
    assertSwap(
      assert,
      this,
      (state, { Item }) => {
        this.render(
          <template>
            {{#component state.current}}{{#if state.shown}}<Item @name='b' />{{/if}}{{#each
                state.items
                as |item|
              }}<Item @name={{item}} />{{/each}}<Item @name='a' /><button
                type='button'
                {{on 'click' state.click}}
              >k</button>{{/component}}
          </template>
        );
      },
      { invocationModifier: false }
    );
  });

  test('{{#let (component …) as |C|}}<C>: the old render is destroyed with the swap', function (assert) {
    assertSwap(
      assert,
      this,
      (state, { Item }) => {
        this.render(
          <template>
            {{#let (component state.current) as |Current|}}<Current {{on 'click' state.click}}>{{#if
                  state.shown
                }}<Item @name='b' />{{/if}}{{#each state.items as |item|}}<Item
                    @name={{item}}
                  />{{/each}}<Item @name='a' /><button
                  type='button'
                  {{on 'click' state.click}}
                >k</button></Current>{{/let}}
          </template>
        );
      },
      { invocationModifier: true }
    );
  });

  test('a curried component of a yielded hash: the old render is destroyed with the swap', function (assert) {
    let Provider = <template>{{yield (hash shell=(component @current))}}</template>;
    assertSwap(
      assert,
      this,
      (state, { Item }) => {
        this.render(
          <template>
            <Provider @current={{state.current}} as |api|><api.shell
                {{on 'click' state.click}}
              >{{#if state.shown}}<Item @name='b' />{{/if}}{{#each state.items as |item|}}<Item
                    @name={{item}}
                  />{{/each}}<Item @name='a' /><button
                  type='button'
                  {{on 'click' state.click}}
                >k</button></api.shell></Provider>
          </template>
        );
      },
      { invocationModifier: true }
    );
  });
});
