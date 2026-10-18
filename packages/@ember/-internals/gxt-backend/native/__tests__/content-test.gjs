// gxt NATIVE layer: Glimmer template semantics the native build gets from gxt
// — dynamic content (a `{{value}}` renders text / trusted HTML / a DOM node /
// a component by what the value IS, switching on change; an array is its
// text, whatever it holds), kept whitespace,
// `{{#each}}` primitive rows keyed by value, `{{#each-in}}`, `{{#let}}`
// shadowing its own initializer, `{{#in-element}}` at mount, a component
// value invoked with arguments (`{{Foo 1 2}}`).
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { setComponentTemplate } from '@ember/component';
import templateOnly from '@ember/component/template-only';
import { htmlSafe } from '@ember/template';
import { hash } from '@ember/helper';
import { set } from '@ember/object';
import { run } from '@ember/runloop';
import { PositionalComponent } from '../../../glimmer/tests/utils/positional-component';
import { setupNativeRendering, htmlOf } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | content', function (hooks) {
  setupNativeRendering(hooks);

  test('a {{value}} follows its kind: text → SafeString → node → component → text', function (assert) {
    let Badge = <template><b>badge</b></template>;
    let node = document.createElement('em');
    node.textContent = 'node';
    let root;
    class Root extends Component {
      @tracked value = 'plain <i>text</i>';
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template><p>{{this.value}}</p></template>
    }
    this.render(Root);
    let para = () => this.element.querySelector('p');
    assert.strictEqual(para().textContent, 'plain <i>text</i>', 'a string is text (escaped)');
    run(() => (root.value = htmlSafe('<i>trusted</i>')));
    assert.strictEqual(htmlOf(para()), '<i>trusted</i>', 'a SafeString is trusted HTML');
    run(() => (root.value = node));
    assert.strictEqual(para().firstElementChild, node, 'a DOM node is inserted as-is');
    run(() => (root.value = Badge));
    assert.strictEqual(htmlOf(para()), '<b>badge</b>', 'a component value renders the component');
    run(() => (root.value = 42));
    assert.strictEqual(htmlOf(para()), '42', 'back to text');
    assert.false(node.isConnected, 'the node left with its value');
  });

  test('an array with a function is its text, and the text follows the value', function (assert) {
    let noop = () => undefined;
    let reads = 0;
    let root;
    class Root extends Component {
      @tracked first = 'foo';
      @tracked other = null;
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      get value() {
        reads++;
        return this.other ?? [this.first, 'bar'].concat(noop);
      }
      <template><p>{{this.value}}</p></template>
    }
    this.render(Root);
    let para = () => this.element.querySelector('p');
    assert.strictEqual(para().textContent, String(['foo', 'bar', noop]), 'the text of the array');
    assert.strictEqual(reads, 1);
    run(() => (root.first = 'baz'));
    assert.strictEqual(para().textContent, String(['baz', 'bar', noop]), 'after a change');
    assert.strictEqual(reads, 2, 'the value is read again');
    run(() => (root.other = [{ name: 'object' }, 'x']));
    assert.strictEqual(para().textContent, '[object Object],x', 'an array with an object');
    run(() => (root.other = 'text'));
    assert.strictEqual(para().textContent, 'text', 'a string again');
  });

  test('an array that starts with an object is its text, and the text follows the value', function (assert) {
    let root;
    class Root extends Component {
      @tracked value = [{ name: 'object' }, 1];
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template><p>{{this.value}}</p></template>
    }
    this.render(Root);
    let para = () => this.element.querySelector('p');
    assert.strictEqual(para().textContent, '[object Object],1');
    run(() => (root.value = ['a', () => undefined].slice(0, 1)));
    assert.strictEqual(para().textContent, 'a');
  });

  test('newline whitespace between mustaches renders (Glimmer text nodes)', function (assert) {
    let a = 'a';
    let b = 'b';
    this.render(<template><p>{{a}}
  {{b}}</p></template>);
    assert.strictEqual(this.element.querySelector('p').textContent, 'a\n  b');
  });

  test('{{#each}} keeps a moved primitive row (@identity is the value)', function (assert) {
    let root;
    class Root extends Component {
      @tracked items = [1, 2, 3];
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template>{{#each this.items as |n i|}}<li>{{i}}:{{n}}</li>{{/each}}</template>
    }
    this.render(Root);
    let third = this.element.querySelectorAll('li')[2];
    run(() => (root.items = [1, 3]));
    let rows = this.element.querySelectorAll('li');
    assert.deepEqual(Array.from(rows, (r) => r.textContent), ['0:1', '1:3']);
    assert.strictEqual(rows[1], third, 'the `3` row moved, it was not re-created');
  });

  test('{{#each-in}}: keys and values, value updates, added keys (set), else', function (assert) {
    let obj = { a: 1, b: 2 };
    let root;
    class Root extends Component {
      @tracked source = obj;
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template>{{#each-in this.source as |k v|}}[{{k}}={{v}}]{{else}}empty{{/each-in}}</template>
    }
    this.render(Root);
    assert.strictEqual(this.element.textContent, '[a=1][b=2]');
    run(() => set(obj, 'b', 3));
    assert.strictEqual(this.element.textContent, '[a=1][b=3]');
    run(() => set(obj, 'c', 4));
    assert.strictEqual(this.element.textContent, '[a=1][b=3][c=4]');
    run(() => (root.source = new Map([['m', 'M']])));
    assert.strictEqual(this.element.textContent, '[m=M]');
    run(() => (root.source = {}));
    assert.strictEqual(this.element.textContent, 'empty');
  });

  test('{{#let (hash …) as |hash|}} reads the OUTER hash', function (assert) {
    this.render(<template>{{#let (hash value="ok") as |hash|}}{{hash.value}}{{/let}}</template>);
    assert.strictEqual(this.element.textContent, 'ok');
  });

  test('{{#in-element}} finds a destination rendered earlier in the same render', function (assert) {
    let byId = (id) => document.getElementById(id);
    this.render(<template>[<div id="native-ie-target"></div>][{{#in-element (byId "native-ie-target")}}in{{/in-element}}after]</template>);
    assert.strictEqual(document.getElementById('native-ie-target').textContent, 'in');
    assert.strictEqual(this.element.textContent, '[in][after]');
  });

  // Glimmer's append decides by the value: a component definition renders as
  // that component with the arguments, a plain function is called as a helper.
  test('a component invoked with arguments in content position renders with them', function (assert) {
    let made = 0;
    class Show extends PositionalComponent {
      constructor(args) {
        super(args);
        made++;
      }
      get named() {
        return Object.keys(this.args.named).join(',');
      }
    }
    setComponentTemplate(
      <template>{{#each this.positional as |p|}}[{{p}}]{{/each}}({{this.named}})</template>,
      Show
    );
    let Hello = <template>Hello, {{@value}}!</template>;
    let Bare = setComponentTemplate(<template>bare {{@value}}</template>, templateOnly());
    let join = (...args) => args.join('+');
    let root;
    class Root extends Component {
      @tracked first = 'one';
      Show = Show;
      Bare = Bare;
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template>
        <p id="class">{{Show this.first "last" b=2}}</p>
        <p id="dynamic">{{this.Show this.first}}</p>
        <p id="template">{{Hello value=this.first}}</p>
        <p id="template-only">{{this.Bare value=this.first}}</p>
        <p id="function">{{join this.first "last"}}</p>
      </template>
    }
    this.render(Root);
    let text = (id) => this.element.querySelector(`#${id}`).textContent;
    assert.strictEqual(text('class'), '[one][last](b)', 'a component class in scope');
    assert.strictEqual(text('dynamic'), '[one]()', 'a component class read from a property');
    assert.strictEqual(text('template'), 'Hello, one!', 'a <template>');
    assert.strictEqual(text('template-only'), 'bare one', 'a templateOnly() definition');
    assert.strictEqual(text('function'), 'one+last', 'a plain function is a helper');
    run(() => (root.first = 'two'));
    assert.strictEqual(text('class'), '[two][last](b)');
    assert.strictEqual(text('dynamic'), '[two]()');
    assert.strictEqual(text('template'), 'Hello, two!');
    assert.strictEqual(text('template-only'), 'bare two');
    assert.strictEqual(text('function'), 'two+last');
    assert.strictEqual(made, 2, 'an argument change updates the components in place');
  });

  test('a call site with arguments follows its value from a component to another one and to a function', function (assert) {
    let Hello = <template>Hello, {{@value}}!</template>;
    let Bye = <template>Goodbye, {{@value}}!</template>;
    let shout = (named) => `${named.value}!!`;
    let root;
    class Root extends Component {
      @tracked thing = Hello;
      @tracked value = 'world';
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template>{{this.thing value=this.value}}</template>
    }
    this.render(Root);
    assert.strictEqual(this.element.textContent, 'Hello, world!');
    run(() => (root.thing = Bye));
    assert.strictEqual(this.element.textContent, 'Goodbye, world!', 'another component');
    run(() => (root.thing = shout));
    assert.strictEqual(this.element.textContent, 'world!!', 'a plain function, called as a helper');
    run(() => (root.value = 'moon'));
    assert.strictEqual(this.element.textContent, 'moon!!');
    run(() => (root.thing = Hello));
    assert.strictEqual(this.element.textContent, 'Hello, moon!', 'a component again');
    run(() => (root.thing = undefined));
    assert.strictEqual(this.element.textContent, '', 'no value renders nothing');
  });
});
