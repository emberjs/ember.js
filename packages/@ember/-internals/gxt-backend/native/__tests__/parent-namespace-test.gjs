// gxt NATIVE layer: the namespace of an element whose parent element is
// outside its template. The parent decides it, as the HTML parser does: SVG in
// an `<svg>`, MathML in a `<math>`, HTML again in a `<foreignObject>`. That
// parent is an element of the template that invokes the component, the target
// of the render (`renderComponent({ into })`) or the destination of an
// `{{#in-element}}`.
import Component from '@glimmer/component';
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
  @tracked show = false;
  @tracked label = 'one';
  @tracked destination = null;
}

// `localName namespace` of every element in `root`, in document order.
function namespaces(root) {
  return [...root.querySelectorAll('*')].map(
    (element) => `${element.localName} ${NAMES[element.namespaceURI]}`
  );
}

module('gxt-native | the namespace an element takes from its parent', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    this.results = [];
    // A new element in the fixture.
    this.target = (namespace, name) =>
      this.element.appendChild(document.createElementNS(namespace, name));
    this.renderInto = (into, component) => {
      run(() => {
        this.results.push(renderComponent(component, { owner: this.owner, into }));
      });
    };
  });

  hooks.afterEach(function () {
    run(() => this.results.forEach((result) => result.destroy()));
  });

  test('a root in an <svg> creates SVG elements, also after an update', function (assert) {
    let state = new State();
    let svg = this.target(SVG, 'svg');
    this.renderInto(
      svg,
      <template>
        <g><circle class={{state.label}} /></g>
        {{#if state.show}}<rect />{{/if}}
        <text>{{state.label}}</text>
      </template>
    );
    assert.deepEqual(namespaces(svg), ['g svg', 'circle svg', 'text svg']);
    assert.strictEqual(svg.querySelector('circle').getAttribute('class'), 'one');

    run(() => {
      state.show = true;
      state.label = 'two';
    });
    assert.deepEqual(namespaces(svg), ['g svg', 'circle svg', 'rect svg', 'text svg']);
    assert.strictEqual(svg.querySelector('circle').getAttribute('class'), 'two');
    assert.strictEqual(svg.querySelector('text').textContent, 'two');
  });

  test('a <foreignObject> at the top of a root in an <svg> is SVG and its content HTML', function (assert) {
    let state = new State();
    let svg = this.target(SVG, 'svg');
    this.renderInto(
      svg,
      <template>
        <foreignObject><div>{{#if state.show}}<p></p>{{/if}}</div></foreignObject>
      </template>
    );
    assert.deepEqual(namespaces(svg), ['foreignObject svg', 'div html']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(svg), ['foreignObject svg', 'div html', 'p html']);
  });

  test('a <desc> at the top of a root in an <svg> is SVG and its content HTML', function (assert) {
    let svg = this.target(SVG, 'svg');
    this.renderInto(
      svg,
      <template>
        <desc><b></b></desc>
      </template>
    );
    assert.deepEqual(namespaces(svg), ['desc svg', 'b html']);
  });

  test('a root in a <foreignObject> creates HTML elements', function (assert) {
    let state = new State();
    let foreignObject = this.target(SVG, 'svg').appendChild(
      document.createElementNS(SVG, 'foreignObject')
    );
    this.renderInto(
      foreignObject,
      <template>
        <div></div>{{#if state.show}}<p></p>{{/if}}
      </template>
    );
    assert.deepEqual(namespaces(foreignObject), ['div html']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(foreignObject), ['div html', 'p html']);
  });

  test('a root in a <math> creates MathML elements, also after an update', function (assert) {
    let state = new State();
    let math = this.target(MATHML, 'math');
    this.renderInto(
      math,
      <template>
        <mrow><mi>x</mi></mrow>{{#if state.show}}<mn>2</mn>{{/if}}
      </template>
    );
    assert.deepEqual(namespaces(math), ['mrow mathml', 'mi mathml']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(math), ['mrow mathml', 'mi mathml', 'mn mathml']);
  });

  test('a root in an <svg> keeps its namespace when another root is rendered after it', function (assert) {
    let state = new State();
    let svg = this.target(SVG, 'svg');
    let div = this.target(HTML, 'div');
    this.renderInto(
      svg,
      <template>
        <g></g>{{#if state.show}}<rect />{{/if}}
      </template>
    );
    this.renderInto(
      div,
      <template>
        <p></p>{{#if state.show}}<i></i>{{/if}}
      </template>
    );
    assert.deepEqual(namespaces(svg), ['g svg']);
    assert.deepEqual(namespaces(div), ['p html']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(svg), ['g svg', 'rect svg']);
    assert.deepEqual(namespaces(div), ['p html', 'i html']);
  });

  test('a root in an HTML element keeps its namespace when a root in an <svg> is rendered after it', function (assert) {
    let state = new State();
    let div = this.target(HTML, 'div');
    let svg = this.target(SVG, 'svg');
    this.renderInto(
      div,
      <template>
        <p></p>{{#if state.show}}<i></i>{{/if}}
      </template>
    );
    this.renderInto(
      svg,
      <template>
        <g></g>{{#if state.show}}<rect />{{/if}}
      </template>
    );
    assert.deepEqual(namespaces(div), ['p html']);
    assert.deepEqual(namespaces(svg), ['g svg']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(div), ['p html', 'i html']);
    assert.deepEqual(namespaces(svg), ['g svg', 'rect svg']);
  });

  test('{{#in-element}} into an SVG element creates SVG elements, also after an update', function (assert) {
    let state = new State();
    let div = this.target(HTML, 'div');
    let svg = this.target(SVG, 'svg');
    this.renderInto(
      div,
      <template>
        <p></p>
        {{#in-element svg}}
          <g><circle class={{state.label}} /></g>
          {{#if state.show}}<rect />{{/if}}
        {{/in-element}}
        {{#if state.show}}<i></i>{{/if}}
      </template>
    );
    assert.deepEqual(namespaces(svg), ['g svg', 'circle svg']);
    assert.deepEqual(namespaces(div), ['p html']);

    run(() => {
      state.show = true;
      state.label = 'two';
    });
    assert.deepEqual(namespaces(svg), ['g svg', 'circle svg', 'rect svg']);
    assert.strictEqual(svg.querySelector('circle').getAttribute('class'), 'two');
    assert.deepEqual(namespaces(div), ['p html', 'i html']);
  });

  test('{{#in-element}} into a MathML element creates MathML elements, also after an update', function (assert) {
    let state = new State();
    let div = this.target(HTML, 'div');
    let math = this.target(MATHML, 'math');
    this.renderInto(
      div,
      <template>
        {{#in-element math}}
          <mrow><mi>x</mi></mrow>{{#if state.show}}<mn>2</mn>{{/if}}
        {{/in-element}}
      </template>
    );
    assert.deepEqual(namespaces(math), ['mrow mathml', 'mi mathml']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(math), ['mrow mathml', 'mi mathml', 'mn mathml']);
  });

  test('{{#in-element}} into a <foreignObject> creates HTML elements', function (assert) {
    let state = new State();
    let host = this.target(HTML, 'div');
    let foreignObject = this.target(SVG, 'svg').appendChild(
      document.createElementNS(SVG, 'foreignObject')
    );
    this.renderInto(
      host,
      <template>
        {{#in-element foreignObject}}
          <div></div>{{#if state.show}}<p></p>{{/if}}
        {{/in-element}}
      </template>
    );
    assert.deepEqual(namespaces(foreignObject), ['div html']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(foreignObject), ['div html', 'p html']);
  });

  test('{{#in-element}} inside an <svg> into an HTML element creates HTML elements', function (assert) {
    let state = new State();
    let host = this.target(HTML, 'div');
    let div = this.target(HTML, 'div');
    this.renderInto(
      host,
      <template>
        <svg>
          <g></g>
          {{#in-element div}}
            <a></a><p></p>{{#if state.show}}<section></section>{{/if}}
          {{/in-element}}
          {{#if state.show}}<rect />{{/if}}
        </svg>
      </template>
    );
    assert.deepEqual(namespaces(div), ['a html', 'p html']);
    assert.deepEqual(namespaces(host), ['svg svg', 'g svg']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(div), ['a html', 'p html', 'section html']);
    assert.deepEqual(namespaces(host), ['svg svg', 'g svg', 'rect svg']);
  });

  test('{{#in-element}} takes the namespace of the destination it moves to', function (assert) {
    let state = new State();
    let host = this.target(HTML, 'div');
    let svg = this.target(SVG, 'svg');
    let div = this.target(HTML, 'div');
    state.destination = svg;
    this.renderInto(
      host,
      <template>
        {{#in-element state.destination}}<a></a>{{/in-element}}
      </template>
    );
    assert.deepEqual(namespaces(svg), ['a svg']);

    run(() => (state.destination = div));
    assert.deepEqual(namespaces(svg), []);
    assert.deepEqual(namespaces(div), ['a html']);

    run(() => (state.destination = svg));
    assert.deepEqual(namespaces(div), []);
    assert.deepEqual(namespaces(svg), ['a svg']);
  });

  test('a component inside an <svg> of the template that invokes it creates SVG elements', function (assert) {
    let state = new State();
    let host = this.target(HTML, 'div');
    class Shape extends Component {
      <template><ellipse class={{state.label}} />{{#if state.show}}<line />{{/if}}</template>
    }
    let Dot = <template><circle />{{#if state.show}}<rect />{{/if}}</template>;
    let Group = <template>
      <g><Dot /></g>{{yield}}
    </template>;
    this.renderInto(
      host,
      <template>
        <svg><Group><Shape /></Group></svg>
      </template>
    );
    assert.deepEqual(namespaces(host), ['svg svg', 'g svg', 'circle svg', 'ellipse svg']);

    run(() => {
      state.show = true;
      state.label = 'two';
    });
    assert.deepEqual(namespaces(host), [
      'svg svg',
      'g svg',
      'circle svg',
      'rect svg',
      'ellipse svg',
      'line svg',
    ]);
    assert.strictEqual(host.querySelector('ellipse').getAttribute('class'), 'two');
  });

  test('a component inside a <foreignObject> of the template that invokes it creates HTML elements', function (assert) {
    let state = new State();
    let host = this.target(HTML, 'div');
    let Label = <template>
      <span></span>{{#if state.show}}<a></a>{{/if}}
    </template>;
    this.renderInto(
      host,
      <template>
        <svg><foreignObject><Label /></foreignObject></svg>
      </template>
    );
    assert.deepEqual(namespaces(host), ['svg svg', 'foreignObject svg', 'span html']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(host), ['svg svg', 'foreignObject svg', 'span html', 'a html']);
  });

  test('an <svg> of one root keeps its namespace when another root is rendered after it', function (assert) {
    let state = new State();
    let first = this.target(HTML, 'div');
    let second = this.target(HTML, 'div');
    let Dot = <template>{{#if state.show}}<circle />{{/if}}</template>;
    this.renderInto(
      first,
      <template>
        <svg>{{#if state.show}}<rect />{{/if}}<Dot /></svg>
      </template>
    );
    this.renderInto(
      second,
      <template>
        <p></p>
      </template>
    );
    assert.deepEqual(namespaces(first), ['svg svg']);

    run(() => (state.show = true));
    assert.deepEqual(namespaces(first), ['svg svg', 'rect svg', 'circle svg']);
  });
});
