// gxt NATIVE layer: `renderer:-dom`.debugRenderTree.capture() → gxt
// captureRenderTree over the owner's render roots, with component names from
// the native `resolveComponentName` host hook (not gxt's internal `NativeComponent`
// factory / template wrapper names).
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { Input, setComponentTemplate } from '@ember/component';
import templateOnly from '@ember/component/template-only';
import { captureRenderTree } from '@ember/debug';
import { ENV } from '@ember/-internals/environment';
import { capabilities, on, setModifierManager } from '@ember/modifier';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

function names(nodes, out = []) {
  for (let node of nodes) {
    out.push(node.name);
    names(node.children, out);
  }
  return out;
}

// The node named `name` in `nodes` or below them.
function nodeNamed(nodes, name) {
  for (let node of nodes) {
    if (node.name === name) return node;
    let found = nodeNamed(node.children, name);
    if (found !== undefined) return found;
  }
  return undefined;
}

// `nodes` with what each lists inside it: `Name` or `Name(children)`, a
// modifier as `{name}`, an `{{#in-element}}` block (a `keyword` node) as
// `in-element` around what it renders.
function outline(nodes) {
  return nodes
    .map((node) => {
      let inner = outline(node.children);
      let name = node.type === 'modifier' ? `{${node.name}}` : node.name;
      return inner === '' ? name : `${name}(${inner})`;
    })
    .join(' ');
}

// A new element in the document, for an `{{#in-element}}` of the test `context`
// to render into; removed after the test.
function destination(context, html = '') {
  let element = document.createElement('div');
  element.innerHTML = html;
  document.body.appendChild(element);
  context.destinations.push(element);
  return element;
}

class BlockState {
  @tracked items = ['a', 'b'];
  @tracked rows = [
    { name: 'a', on: true },
    { name: 'b', on: false },
    { name: 'c', on: true },
  ];
  @tracked show = true;
  @tracked open = true;
}

module('gxt-native | debugRenderTree', function (hooks) {
  setupNativeRendering(hooks);
  hooks.beforeEach(function () {
    this.destinations = [];
  });
  hooks.afterEach(function () {
    for (let element of this.destinations) element.remove();
  });

  test('capture() names Ember components by their definition', function (assert) {
    let InnerTemplateOnly = <template><i>{{@v}}</i></template>;
    let Badge = setComponentTemplate(<template><b>badge</b></template>, templateOnly('my-app/badge', 'Badge'));
    class OuterCard extends Component {
      <template><section><InnerTemplateOnly @v="1" /><Badge /></section></template>
    }
    this.render(OuterCard);

    let renderer = this.owner.lookup('renderer:-dom');
    let tree = renderer.debugRenderTree.capture();
    let all = names(tree);

    assert.strictEqual(tree.length, 1, 'one root for this owner');
    assert.strictEqual(tree[0].name, '{ROOT}', 'the renderComponent root is {ROOT} (Glimmer parity)');
    assert.ok(all.includes('InnerTemplateOnly'), `template-only gxt component named by its binding (${all.join(', ')})`);
    assert.ok(all.includes('Badge'), 'templateOnly() definition named by its definition name');
    assert.notOk(all.includes('NativeComponent'), 'never the native factory name');
    assert.strictEqual(tree[0].type, 'component');
    assert.ok(tree[0].bounds?.firstNode, 'bounds captured');
  });

  test('capture() lists element modifiers under the component rendering the element', function (assert) {
    // Glimmer (`ComponentElementOperations#addModifier`): a `modifier` node per
    // element modifier — name, arguments, the manager's debug instance (null
    // for `on`), the element as bounds — under the component rendering it,
    // even from inside a block.
    let instances = [];
    function tagged() {}
    setModifierManager(
      () => ({
        capabilities: capabilities('3.22'),
        createModifier() {
          let instance = { tagged: true };
          instances.push(instance);
          return instance;
        },
        installModifier() {},
        updateModifier() {},
        destroyModifier() {},
      }),
      tagged
    );
    let Leaf = <template><u>leaf</u></template>;
    let card;
    class Card extends Component {
      @tracked show = true;
      go = () => {};
      constructor(owner, args) {
        super(owner, args);
        card = this;
      }
      <template>
        <section><button {{on "click" this.go}}>go</button>{{#if this.show}}<i {{tagged "x" tone="red"}}>i</i><Leaf />{{/if}}</section>
      </template>
    }
    this.render(Card);
    let renderer = this.owner.lookup('renderer:-dom');
    let sectionEl = this.element.querySelector('section');
    let capture = () => renderer.debugRenderTree.capture()[0];

    let [onNode, taggedNode, leafNode] = capture().children;
    assert.strictEqual(onNode.type, 'modifier');
    assert.strictEqual(onNode.name, 'on');
    assert.strictEqual(onNode.instance, null, '`on` has no debug instance');
    assert.deepEqual(onNode.args.named, {});
    assert.strictEqual(onNode.args.positional[0], 'click');
    assert.strictEqual(onNode.args.positional[1], card.go);
    assert.strictEqual(onNode.bounds.parentElement, sectionEl);
    assert.strictEqual(onNode.bounds.firstNode, sectionEl.querySelector('button'));
    assert.strictEqual(onNode.bounds.lastNode, sectionEl.querySelector('button'));
    assert.deepEqual(onNode.children, []);

    // a modifier on an element inside `{{#if}}` (beside one component)
    assert.strictEqual(taggedNode.type, 'modifier');
    assert.strictEqual(taggedNode.name, 'tagged', 'a custom manager: the definition name');
    assert.strictEqual(taggedNode.instance, instances[0], 'a custom manager: its modifier');
    assert.deepEqual(taggedNode.args, { positional: ['x'], named: { tone: 'red' } });
    assert.strictEqual(taggedNode.bounds.firstNode, sectionEl.querySelector('i'));
    assert.strictEqual(leafNode.type, 'component');
    assert.strictEqual(leafNode.name, 'Leaf');

    // a removed element's modifier leaves the tree
    run(() => (card.show = false));
    let children = capture().children;
    assert.deepEqual(
      children.map((node) => node.name),
      ['on'],
      'only the button modifier is left'
    );
  });

  test('capture(): a modifier replaced on the same element leaves the tree', function (assert) {
    let manager = () => ({
      capabilities: capabilities('3.22'),
      createModifier() {
        return {};
      },
      installModifier() {},
      updateModifier() {},
      destroyModifier() {},
    });
    function first() {}
    function second() {}
    setModifierManager(manager, first);
    setModifierManager(manager, second);
    let probe;
    class Probe extends Component {
      @tracked current = first;
      constructor(owner, args) {
        super(owner, args);
        probe = this;
      }
      <template><b {{this.current "v"}}>b</b></template>
    }
    this.render(Probe);
    let renderer = this.owner.lookup('renderer:-dom');
    let modifierNames = () =>
      renderer.debugRenderTree
        .capture()[0]
        .children.filter((node) => node.type === 'modifier')
        .map((node) => node.name);
    assert.deepEqual(modifierNames(), ['first']);
    // a new definition re-creates the modifier on the same element
    run(() => (probe.current = second));
    assert.deepEqual(modifierNames(), ['second'], 'the replaced modifier is gone');
  });

  test('capture() is scoped to the renderer owner and drops destroyed roots', function (assert) {
    let Leaf = <template>leaf</template>;
    this.render(Leaf);
    let renderer = this.owner.lookup('renderer:-dom');
    assert.strictEqual(renderer.debugRenderTree.capture().length, 1);
    this.result.destroy();
    this.result = null;
    assert.strictEqual(renderer.debugRenderTree.capture().length, 0);
  });

  test('capture(): a node has one id while it is rendered, and no later node gets it', function (assert) {
    // Ember Inspector keeps the row of a node (its parent, whether it is
    // expanded) by the node's id, from one capture to the next. gxt hands the
    // id of a destroyed component to the next one it creates.
    let First = <template><i>first</i></template>;
    let Second = <template><b>second</b></template>;
    let card;
    class Card extends Component {
      @tracked first = true;
      constructor(owner, args) {
        super(owner, args);
        card = this;
      }
      <template>{{#if this.first}}<First />{{else}}<Second />{{/if}}</template>
    }
    this.render(Card);
    let renderer = this.owner.lookup('renderer:-dom');
    let capture = () => {
      let [root] = renderer.debugRenderTree.capture();
      let [child] = root.children;
      return { root: root.id, name: child.name, id: child.id };
    };

    let captured = [capture()];
    for (let i = 0; i < 4; i++) {
      run(() => (card.first = !card.first));
      captured.push(capture());
    }
    let ids = captured.map(({ id }) => id);

    assert.deepEqual(
      captured.map(({ name }) => name),
      ['First', 'Second', 'First', 'Second', 'First']
    );
    assert.strictEqual(
      new Set(ids).size,
      ids.length,
      `each component that replaced another has an id of its own (${ids.join(', ')})`
    );
    assert.strictEqual(
      new Set(captured.map(({ root }) => root)).size,
      1,
      'the component that stays has the same id in every capture'
    );
    assert.notOk(ids.includes(captured[0].root), 'which none of the others got');
    assert.strictEqual(capture().id, ids[4], 'a second capture gives a node the same id');
  });

  test('capture() lists a modifier where its element is among the components', function (assert) {
    // Glimmer lists a modifier where it renders the element: after the
    // components before the element, before the ones in it and after it.
    let Before = <template><i>before</i></template>;
    let Inside = <template><b>inside</b></template>;
    let After = <template><u>after</u></template>;
    class Card extends Component {
      go = () => {};
      <template>
        <section><Before /><button {{on "click" this.go}}><Inside /></button><After /></section>
      </template>
    }
    this.render(Card);
    let [root] = this.owner.lookup('renderer:-dom').debugRenderTree.capture();

    assert.deepEqual(
      root.children.map((node) => node.name),
      ['Before', 'on', 'Inside', 'After']
    );
  });

  // What a block renders is listed in the component that yields the block,
  // wherever in the block it is written: directly, in an `{{#each}}` or in an
  // `{{#if}}`. The Glimmer VM gives the same outlines and arguments for these
  // templates.
  test('capture() lists the rows of an `{{#each}}` in a block in the component that yields', function (assert) {
    let state = new BlockState();
    let Row = <template><li>{{@item}}</li></template>;
    let Panel = <template><ul>{{yield}}</ul></template>;
    let Lab = <template>
      <Panel><Row @item="first" />{{#each state.items as |item|}}<Row @item={{item}} />{{/each}}<Row @item="last" /></Panel>
    </template>;
    this.render(<template><Lab /></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let lab = () => nodeNamed(renderer.debugRenderTree.capture(), 'Lab');
    let items = () => lab().children[0].children.map((row) => row.args.named.item);

    assert.strictEqual(outline([lab()]), 'Lab(Panel(Row Row Row Row))');
    assert.deepEqual(items(), ['first', 'a', 'b', 'last'], 'in the order of the block');

    // Glimmer lists a row that is added later after the nodes that were there
    // (`first, a, b, last, c`); this tree has it where the row is.
    run(() => (state.items = ['a', 'b', 'c']));
    assert.strictEqual(outline([lab()]), 'Lab(Panel(Row Row Row Row Row))', 'a row added later');
    assert.deepEqual(items(), ['first', 'a', 'b', 'c', 'last']);
  });

  test('capture() lists the branch of an `{{#if}}` in a block in the component that yields', function (assert) {
    let state = new BlockState();
    let Leaf = <template><i>leaf</i></template>;
    let Panel = <template><section>{{yield}}</section></template>;
    let Lab = <template>
      <Panel>{{#if state.show}}<Leaf />{{else}}<b>none</b>{{/if}}</Panel><Leaf />
    </template>;
    this.render(<template><Lab /></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let lab = () => outline([nodeNamed(renderer.debugRenderTree.capture(), 'Lab')]);

    assert.strictEqual(lab(), 'Lab(Panel(Leaf) Leaf)');
    run(() => (state.show = false));
    assert.strictEqual(lab(), 'Lab(Panel Leaf)', 'the other branch');
    run(() => (state.show = true));
    assert.strictEqual(lab(), 'Lab(Panel(Leaf) Leaf)', 'a branch rendered later');
  });

  test('capture() lists a block in a block, and a block passed on, in the component that renders it', function (assert) {
    let state = new BlockState();
    let Row = <template><li>{{@item}}</li></template>;
    let Outer = <template><article>{{yield}}</article></template>;
    let Inner = <template><section>{{yield}}</section></template>;
    let Passing = <template><Inner>{{yield}}</Inner></template>;
    let Lab = <template>
      <Outer><Inner>{{#each state.items as |item|}}<Row @item={{item}} />{{/each}}</Inner></Outer>
      <Passing>{{#if state.show}}<Row @item="shown" />{{/if}}</Passing>
    </template>;
    this.render(<template><Lab /></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let lab = () => outline([nodeNamed(renderer.debugRenderTree.capture(), 'Lab')]);

    assert.strictEqual(lab(), 'Lab(Outer(Inner(Row Row)) Passing(Inner(Row)))');
  });

  test('capture() lists a block yielded twice, or not at all, in the component that yields', function (assert) {
    let state = new BlockState();
    let destroyed = 0;
    class Row extends Component {
      willDestroy() {
        super.willDestroy();
        destroyed++;
      }
      <template><li>{{@item}}</li></template>
    }
    let Twice = <template><p>{{yield}}</p><q>{{yield}}</q></template>;
    let Maybe = <template>{{#if @open}}<section>{{yield}}</section>{{/if}}</template>;
    let Lab = <template>
      <Twice>{{#each state.items as |item|}}<Row @item={{item}} />{{/each}}</Twice>
      <Maybe @open={{state.open}}>{{#each state.items as |item|}}<Row @item={{item}} />{{/each}}</Maybe>
    </template>;
    this.render(<template><Lab /></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let lab = () => outline([nodeNamed(renderer.debugRenderTree.capture(), 'Lab')]);

    assert.strictEqual(lab(), 'Lab(Twice(Row Row Row Row) Maybe(Row Row))');

    run(() => (state.open = false));
    assert.strictEqual(lab(), 'Lab(Twice(Row Row Row Row) Maybe)', 'a component that stops yielding');
    assert.strictEqual(destroyed, 2, 'destroys what the block rendered');

    run(() => (state.items = ['a']));
    assert.strictEqual(lab(), 'Lab(Twice(Row Row) Maybe)');
    assert.strictEqual(destroyed, 4, 'a row of each rendering of the block');

    run(() => (state.open = true));
    assert.strictEqual(lab(), 'Lab(Twice(Row Row) Maybe(Row))', 'a block yielded later');
  });

  test('capture() lists a block with params in the component that yields', function (assert) {
    let state = new BlockState();
    let Row = <template><li>{{@item}}{{@index}}</li></template>;
    let Each = <template><ul>{{#each @items as |item index|}}<li>{{yield item index}}</li>{{/each}}</ul></template>;
    let With = <template>{{yield @value}}</template>;
    let Lab = <template>
      <Each @items={{state.rows}} as |row index|>{{#if row.on}}<Row @item={{row.name}} @index={{index}} />{{/if}}</Each>
      <With @value={{state.items}} as |items|>{{#each items as |item|}}<Row @item={{item}} />{{/each}}</With>
    </template>;
    this.render(<template><Lab /></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let lab = () => nodeNamed(renderer.debugRenderTree.capture(), 'Lab');
    let rows = () => lab().children[0].children.map(({ args }) => `${args.named.item}${args.named.index}`);

    assert.strictEqual(outline([lab()]), 'Lab(Each(Row Row) With(Row Row))');
    assert.deepEqual(rows(), ['a0', 'c2'], 'with the params of each rendering');

    run(() => (state.rows = state.rows.slice(0, 2)));
    assert.strictEqual(outline([lab()]), 'Lab(Each(Row) With(Row Row))', 'a row removed');
    assert.deepEqual(rows(), ['a0']);
  });

  test('capture() lists a modifier and an `{{#in-element}}` of a block in the component that yields', function (assert) {
    let state = new BlockState();
    let target = document.createElement('div');
    document.body.appendChild(target);
    let go = () => {};
    let Leaf = <template><i>leaf</i></template>;
    let Panel = <template><section>{{yield}}</section></template>;
    let Lab = <template>
      <Panel>
        {{#each state.items as |item|}}<button {{on "click" go}}>{{item}}</button>{{/each}}
        {{#if state.show}}{{#in-element target}}<Leaf />{{/in-element}}{{/if}}
      </Panel>
    </template>;
    this.render(<template><Lab /></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let lab = () => nodeNamed(renderer.debugRenderTree.capture(), 'Lab');

    assert.strictEqual(outline([lab()]), 'Lab(Panel({on} {on} in-element(Leaf)))');
    assert.strictEqual(
      nodeNamed([lab()], 'Leaf').bounds.parentElement,
      target,
      'what `{{#in-element}}` renders has its bounds in the destination'
    );

    run(() => (state.show = false));
    assert.strictEqual(outline([lab()]), 'Lab(Panel({on} {on}))');
    target.remove();
  });

  // An `{{#in-element}}` block has a node of its own, as in Glimmer's render
  // tree: a `keyword` node named `in-element`, in the component whose template
  // holds the block, with the destination as its argument, the nodes of the
  // block in the destination as its bounds and what the block renders inside
  // it. The Glimmer VM gives the same nodes for these templates, with two
  // differences. Glimmer leaves a comment where the block is written, which
  // is among the nodes of the component that holds the block (its bounds).
  // And Glimmer lists a row that an `{{#each}}` of the block adds later in
  // that component, after the block's node; this tree lists it inside the
  // node.
  test('capture() lists an `{{#in-element}}` block as a node around what it renders', function (assert) {
    let target = destination(this, '<u>replaced</u>');
    let Leaf = <template><i>leaf</i></template>;
    let Card = <template><section>card</section>{{#in-element target}}<Leaf /><b>plain</b>{{/in-element}}</template>;
    this.render(<template><Card /></template>);
    let card = nodeNamed(this.owner.lookup('renderer:-dom').debugRenderTree.capture(), 'Card');
    let [block] = card.children;

    assert.strictEqual(outline([card]), 'Card(in-element(Leaf))');
    assert.strictEqual(block.type, 'keyword');
    assert.strictEqual(block.name, 'in-element');
    assert.strictEqual(block.args.positional.length, 1);
    assert.strictEqual(block.args.positional[0], target, 'the destination is its positional argument');
    assert.deepEqual(block.args.named, {}, 'without `insertBefore` it has no named argument');
    assert.strictEqual(block.instance, null);
    assert.strictEqual(block.bounds.parentElement, target, 'its bounds are in the destination');
    assert.strictEqual(block.bounds.firstNode, target.querySelector('i'));
    assert.strictEqual(block.bounds.lastNode, target.querySelector('b'));
    assert.strictEqual(block.bounds.firstNode, target.firstChild, 'the first node of the block');
    assert.strictEqual(block.bounds.lastNode, target.lastChild, 'the last node of the block');
    assert.strictEqual(block.children[0].bounds.parentElement, target);
    assert.strictEqual(
      card.bounds.lastNode,
      this.element.querySelector('section'),
      'the bounds of the component are where it is rendered'
    );
  });

  test('capture(): an `{{#in-element}}` with `insertBefore=null` has the argument, and the nodes it added as bounds', function (assert) {
    let target = destination(this, '<u>kept</u>');
    let Leaf = <template><i>leaf</i></template>;
    let Card = <template>{{#in-element target insertBefore=null}}text<Leaf />{{/in-element}}</template>;
    this.render(<template><Card /></template>);
    let card = nodeNamed(this.owner.lookup('renderer:-dom').debugRenderTree.capture(), 'Card');
    let [block] = card.children;

    assert.strictEqual(target.textContent, 'kepttextleaf');
    assert.strictEqual(outline([card]), 'Card(in-element(Leaf))');
    assert.strictEqual(block.type, 'keyword');
    assert.strictEqual(block.args.positional[0], target);
    assert.deepEqual(block.args.named, { insertBefore: null });
    assert.strictEqual(block.bounds.parentElement, target);
    assert.strictEqual(block.bounds.firstNode, target.childNodes[1], 'the text the block starts with');
    assert.strictEqual(block.bounds.firstNode.nodeValue, 'text');
    assert.strictEqual(block.bounds.lastNode, target.querySelector('i'));
  });

  test('capture() lists the components, rows and branches of an `{{#in-element}}` block inside its node', function (assert) {
    let state = new BlockState();
    let target = destination(this);
    let Row = <template><li>{{@item}}</li></template>;
    let Inner = <template><i>inner</i></template>;
    let Outer = <template><article>{{yield}}</article></template>;
    let Card = <template>
      {{#in-element target}}<Outer><Inner /></Outer>{{#each state.items as |item|}}<Row @item={{item}} />{{/each}}{{#if state.show}}<Inner />{{/if}}{{/in-element}}
    </template>;
    this.render(<template><Card /></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let card = () => nodeNamed(renderer.debugRenderTree.capture(), 'Card');

    assert.strictEqual(outline([card()]), 'Card(in-element(Outer(Inner) Row Row Inner))');
    assert.strictEqual(card().children[0].bounds.firstNode, target.querySelector('article'));
    assert.strictEqual(card().children[0].bounds.lastNode, target.lastChild);

    run(() => {
      state.items = ['a', 'b', 'c'];
      state.show = false;
    });
    assert.strictEqual(outline([card()]), 'Card(in-element(Outer(Inner) Row Row Row))', 'what the block renders later');
    assert.strictEqual(card().children[0].bounds.firstNode, target.firstChild);
    assert.strictEqual(card().children[0].bounds.lastNode, target.lastChild);
  });

  test('capture() lists an `{{#in-element}}` of a block inside the component that yields', function (assert) {
    let target = destination(this);
    let Leaf = <template><i>leaf</i></template>;
    let Panel = <template><section>{{yield}}</section></template>;
    let Lab = <template><Panel>{{#in-element target}}<Leaf />{{/in-element}}</Panel><Leaf /></template>;
    this.render(<template><Lab /></template>);
    let lab = nodeNamed(this.owner.lookup('renderer:-dom').debugRenderTree.capture(), 'Lab');

    assert.strictEqual(outline([lab]), 'Lab(Panel(in-element(Leaf)) Leaf)');
  });

  test('capture(): an `{{#in-element}}` into an element of another component is listed where the block is written', function (assert) {
    let slot = () => document.querySelector('#qunit-fixture [data-slot]');
    let Leaf = <template><i>leaf</i></template>;
    let Other = <template><u>other</u></template>;
    let Host = <template><aside><Other /><div data-slot></div></aside></template>;
    let Writer = <template><p>writer</p>{{#in-element (slot)}}<Leaf />{{/in-element}}</template>;
    let Lab = <template><Host /><Writer /></template>;
    this.render(<template><Lab /></template>);
    let lab = nodeNamed(this.owner.lookup('renderer:-dom').debugRenderTree.capture(), 'Lab');
    let [host, writer] = lab.children;

    assert.strictEqual(this.element.querySelector('aside').textContent, 'otherleaf');
    assert.strictEqual(outline([lab]), 'Lab(Host(Other) Writer(in-element(Leaf)))');
    assert.strictEqual(writer.children[0].args.positional[0], slot());
    assert.strictEqual(writer.children[0].bounds.parentElement, slot());
    assert.strictEqual(nodeNamed([writer], 'Leaf').bounds.firstNode, slot().firstChild);
    assert.strictEqual(host.bounds.firstNode, this.element.querySelector('aside'));
  });

  test('capture(): the node of an `{{#in-element}}` leaves the tree with its block', function (assert) {
    let state = new BlockState();
    let target = destination(this);
    let destroyed = 0;
    class Leaf extends Component {
      willDestroy() {
        super.willDestroy();
        destroyed++;
      }
      <template><i>leaf</i></template>
    }
    let Card = <template>
      <p>card</p>{{#if state.show}}{{#in-element target}}<Leaf /><b>plain</b>{{/in-element}}{{/if}}
    </template>;
    this.render(<template><Card /></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let card = () => nodeNamed(renderer.debugRenderTree.capture(), 'Card');

    assert.strictEqual(outline([card()]), 'Card(in-element(Leaf))');
    let first = card().children[0].id;
    assert.strictEqual(card().children[0].id, first, 'a second capture gives the node the same id');

    run(() => (state.show = false));
    assert.strictEqual(outline([card()]), 'Card', 'the block is gone');
    assert.strictEqual(destroyed, 1, 'with the component it rendered');
    assert.strictEqual(target.childNodes.length, 0, 'and its nodes in the destination');

    run(() => (state.show = true));
    assert.strictEqual(outline([card()]), 'Card(in-element(Leaf))', 'a block rendered later');
    assert.notStrictEqual(card().children[0].id, first, 'has a node of its own');
    assert.strictEqual(card().children[0].bounds.firstNode, target.querySelector('i'));
    assert.strictEqual(card().children[0].bounds.lastNode, target.querySelector('b'));

    run(() => this.result.destroy());
    this.result = null;
    assert.strictEqual(destroyed, 2, 'the block goes with the component it is in');
    assert.strictEqual(target.childNodes.length, 0);
  });

  test('a component names what gxt keeps on it, for Ember Inspector to leave out', function (assert) {
    // Ember Inspector lists the own properties of an object, but the ones
    // that the object's `_debugInfo()` names under `skipProperties`.
    let card;
    let own;
    class Own extends Component {
      constructor(owner, args) {
        super(owner, args);
        own = this;
      }
      _debugInfo() {
        return 'its own';
      }
      <template>own</template>
    }
    class Card extends Component {
      title = 'card';
      constructor(owner, args) {
        super(owner, args);
        card = this;
      }
      <template><p>{{this.title}}</p><Own /><Input @value="typed" /></template>
    }
    this.render(Card);
    let [root] = this.owner.lookup('renderer:-dom').debugRenderTree.capture();
    let input = root.children.find((node) => node.name === 'Input').instance;
    // `_debugInfo` is a name that the Inspector never lists.
    let listed = (object) => {
      let { skipProperties } = object._debugInfo().propertyInfo;
      return Object.getOwnPropertyNames(object).filter(
        (name) => name !== '_debugInfo' && !skipProperties.includes(name)
      );
    };

    assert.ok(Object.hasOwn(card, 'template'), 'the template of the component is on it');
    assert.deepEqual(listed(card).sort(), ['args', 'title'], 'a Glimmer component');
    assert.notOk(Object.keys(card).includes('_debugInfo'), 'which does not enumerate the method');
    assert.ok(Object.hasOwn(input, '_debug_args'), 'the arguments of an internal component are on it');
    assert.notOk(listed(input).includes('template'), 'an internal component: its template');
    assert.notOk(listed(input).includes('_debug_args'), 'an internal component: its arguments');
    assert.strictEqual(own._debugInfo(), 'its own', 'a `_debugInfo` of the class is kept');
  });

  test('with the debug render tree off, reading it throws the error of the Glimmer renderer', function (assert) {
    // A production build has the tree only when `EmberENV._DEBUG_RENDER_TREE`
    // was set before Ember loaded (a development build always has it).
    // Glimmer's renderer asserts on the read; here it is an error in every
    // build, from the renderer and from `captureRenderTree` of `@ember/debug`.
    this.render(<template><p>content</p></template>);
    let renderer = this.owner.lookup('renderer:-dom');
    let message = /Attempted to access the DebugRenderTree, but it did not exist/;
    let original = ENV._DEBUG_RENDER_TREE;
    ENV._DEBUG_RENDER_TREE = false;
    try {
      assert.throws(() => renderer.debugRenderTree, message, 'the renderer');
      assert.throws(() => captureRenderTree(this.owner), message, '`captureRenderTree`');
    } finally {
      ENV._DEBUG_RENDER_TREE = original;
    }
    assert.strictEqual(renderer.debugRenderTree.capture().length, 1, 'and with it on, the tree');
  });
});
