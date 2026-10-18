// gxt NATIVE layer: the namespace of the rows of an `{{#each}}`. A list under
// an `<svg>` creates SVG rows, under a `<math>` MathML rows, under a
// `<foreignObject>` HTML rows again; so do the rows it adds later, its
// `{{else}}` block, the lists in its rows and the components its rows invoke.
import { tracked } from '@glimmer/tracking';
import { renderComponent } from '@ember/renderer';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;
const HTML = 'http://www.w3.org/1999/xhtml';
const SVG = 'http://www.w3.org/2000/svg';
const MATHML = 'http://www.w3.org/1998/Math/MathML';
const NAMES = { [HTML]: 'html', [SVG]: 'svg', [MATHML]: 'mathml' };

class State {
  @tracked items = [1, 2];
  @tracked groups = [];
}

// `localName namespace` of every element in `root`, in document order.
function namespaces(root) {
  return [...root.querySelectorAll('*')].map(
    (element) => `${element.localName} ${NAMES[element.namespaceURI]}`
  );
}

module('gxt-native | the namespace of the rows of an {{#each}}', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    this.rendered = () => namespaces(this.element);
  });

  test('a list under an <svg>: the first rows and the rows added later are SVG elements', function (assert) {
    let state = new State();
    this.render(
      <template>
        <svg>{{#each state.items}}<circle />{{/each}}</svg><p></p>
      </template>
    );
    assert.deepEqual(this.rendered(), ['svg svg', 'circle svg', 'circle svg', 'p html']);

    run(() => (state.items = [1, 2, 3]));
    assert.deepEqual(this.rendered(), [
      'svg svg',
      'circle svg',
      'circle svg',
      'circle svg',
      'p html',
    ]);

    run(() => (state.items = []));
    run(() => (state.items = [4]));
    assert.deepEqual(this.rendered(), ['svg svg', 'circle svg', 'p html']);
  });

  test('a list keyed by position under an <svg> creates SVG rows', function (assert) {
    let state = new State();
    this.render(
      <template>
        <svg>{{#each state.items key='@index'}}<rect />{{/each}}</svg>
      </template>
    );
    assert.deepEqual(this.rendered(), ['svg svg', 'rect svg', 'rect svg']);

    run(() => (state.items = [1, 2, 3]));
    assert.deepEqual(this.rendered(), ['svg svg', 'rect svg', 'rect svg', 'rect svg']);
  });

  test('a list keyed by a property, with rows that read their item, creates SVG rows', function (assert) {
    let state = new State();
    state.items = [{ id: 'a', d: 'M0 0' }];
    this.render(
      <template>
        <svg>{{#each state.items key='id' as |item|}}<path d={{item.d}} />{{/each}}</svg>
      </template>
    );
    assert.deepEqual(this.rendered(), ['svg svg', 'path svg']);
    assert.strictEqual(this.element.querySelector('path').getAttribute('d'), 'M0 0');

    run(() => (state.items = [...state.items, { id: 'b', d: 'M1 1' }]));
    assert.deepEqual(this.rendered(), ['svg svg', 'path svg', 'path svg']);
    assert.strictEqual(this.element.querySelectorAll('path')[1].getAttribute('d'), 'M1 1');
  });

  test('the {{else}} block of a list under an <svg> is SVG, and the rows that replace it', function (assert) {
    let state = new State();
    state.items = [];
    this.render(
      <template>
        <svg>{{#each state.items}}<circle />{{else}}<rect />{{/each}}</svg>
      </template>
    );
    assert.deepEqual(this.rendered(), ['svg svg', 'rect svg']);

    run(() => (state.items = [1]));
    assert.deepEqual(this.rendered(), ['svg svg', 'circle svg']);

    run(() => (state.items = []));
    assert.deepEqual(this.rendered(), ['svg svg', 'rect svg']);
  });

  test('a list under a <math> creates MathML rows', function (assert) {
    let state = new State();
    this.render(
      <template>
        <math>{{#each state.items as |item|}}<mrow><mi>{{item}}</mi></mrow>{{/each}}</math>
      </template>
    );
    assert.deepEqual(this.rendered(), [
      'math mathml',
      'mrow mathml',
      'mi mathml',
      'mrow mathml',
      'mi mathml',
    ]);

    run(() => (state.items = [1]));
    run(() => (state.items = [1, 3]));
    assert.deepEqual(this.rendered(), [
      'math mathml',
      'mrow mathml',
      'mi mathml',
      'mrow mathml',
      'mi mathml',
    ]);
  });

  test('a list under a <foreignObject> creates HTML rows', function (assert) {
    let state = new State();
    state.items = [1];
    this.render(
      <template>
        <svg><foreignObject>{{#each state.items}}<p><b></b></p>{{/each}}</foreignObject></svg>
      </template>
    );
    assert.deepEqual(this.rendered(), ['svg svg', 'foreignObject svg', 'p html', 'b html']);

    run(() => (state.items = [1, 2]));
    assert.deepEqual(this.rendered(), [
      'svg svg',
      'foreignObject svg',
      'p html',
      'b html',
      'p html',
      'b html',
    ]);
  });

  test('a list in the rows of a list under an <svg> creates SVG rows', function (assert) {
    class Group {
      @tracked dots = [1];
    }
    let first = new Group();
    let state = new State();
    state.groups = [first];
    this.render(
      <template>
        <svg>{{#each state.groups as |group|}}<g>{{#each group.dots}}<circle
                />{{/each}}</g>{{/each}}</svg>
      </template>
    );
    assert.deepEqual(this.rendered(), ['svg svg', 'g svg', 'circle svg']);

    run(() => (first.dots = [1, 2]));
    assert.deepEqual(this.rendered(), ['svg svg', 'g svg', 'circle svg', 'circle svg']);

    run(() => (state.groups = [first, new Group()]));
    assert.deepEqual(this.rendered(), [
      'svg svg',
      'g svg',
      'circle svg',
      'circle svg',
      'g svg',
      'circle svg',
    ]);
  });

  test('a row that is a component whose template starts with an SVG element', function (assert) {
    let state = new State();
    state.items = [1];
    let Dot = <template><circle /><line /></template>;
    this.render(
      <template>
        <svg>{{#each state.items}}<Dot />{{/each}}</svg>
      </template>
    );
    assert.deepEqual(this.rendered(), ['svg svg', 'circle svg', 'line svg']);

    run(() => (state.items = [1, 2]));
    assert.deepEqual(this.rendered(), [
      'svg svg',
      'circle svg',
      'line svg',
      'circle svg',
      'line svg',
    ]);
  });

  test('a list in an {{#in-element}} into an <svg> creates SVG rows', function (assert) {
    let state = new State();
    state.items = [1];
    let host = this.element.appendChild(document.createElement('div'));
    let destination = this.element.appendChild(document.createElementNS(SVG, 'svg'));
    let result;
    run(() => {
      result = renderComponent(
        <template>
          <p></p>{{#in-element destination}}{{#each state.items}}<circle />{{/each}}{{/in-element}}
        </template>,
        { owner: this.owner, into: host }
      );
    });
    assert.deepEqual(namespaces(destination), ['circle svg']);

    run(() => (state.items = [1, 2]));
    assert.deepEqual(namespaces(destination), ['circle svg', 'circle svg']);
    assert.deepEqual(namespaces(host), ['p html']);
    run(() => result.destroy());
  });

  test('a list of HTML rows is as before', function (assert) {
    let state = new State();
    this.render(
      <template>
        <ul>{{#each state.items}}<li><b></b></li>{{/each}}</ul>
      </template>
    );
    assert.deepEqual(this.rendered(), ['ul html', 'li html', 'b html', 'li html', 'b html']);

    run(() => (state.items = [1]));
    assert.deepEqual(this.rendered(), ['ul html', 'li html', 'b html']);
  });
});
