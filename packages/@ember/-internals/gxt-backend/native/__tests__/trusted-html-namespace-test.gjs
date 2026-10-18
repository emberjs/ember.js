// gxt NATIVE layer: the namespace of what `{{{value}}}` renders. Trusted HTML
// is parsed in the context of its parent: inside an `<svg>` it gives SVG
// elements (and the content of a `<foreignObject>` is HTML again), beside an
// `<svg>` it gives HTML elements.
import { tracked } from '@glimmer/tracking';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;
const SVG = 'http://www.w3.org/2000/svg';
const HTML = 'http://www.w3.org/1999/xhtml';

class State {
  @tracked html;
  constructor(html) {
    this.html = html;
  }
}

module('gxt-native | the namespace of trusted HTML', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    this.namespaces = () =>
      [...this.element.querySelectorAll('*')].map(
        (element) => `${element.localName} ${element.namespaceURI === SVG ? 'svg' : 'html'}`
      );
  });

  test('inside an <svg> it is SVG, also after an update', function (assert) {
    let state = new State('<path></path>');
    this.render(
      <template>
        <svg>{{{@state.html}}}</svg><div></div>
      </template>,
      { state }
    );
    assert.deepEqual(this.namespaces(), ['svg svg', 'path svg', 'div html']);

    run(() => (state.html = '<foreignObject><span></span></foreignObject>'));
    assert.deepEqual(this.namespaces(), ['svg svg', 'foreignObject svg', 'span html', 'div html']);
    assert.strictEqual(this.element.querySelector('span').namespaceURI, HTML);

    run(() => (state.html = '<circle></circle><rect></rect>'));
    assert.deepEqual(this.namespaces(), ['svg svg', 'circle svg', 'rect svg', 'div html']);
  });

  test('beside an <svg> it is HTML', function (assert) {
    let state = new State('<i>Biff</i>');
    this.render(
      <template>
        <svg></svg>{{{@state.html}}}
      </template>,
      { state }
    );
    assert.deepEqual(this.namespaces(), ['svg svg', 'i html']);

    run(() => (state.html = 'ef4'));
    assert.deepEqual(this.namespaces(), ['svg svg']);

    run(() => (state.html = '<b>Biff</b>'));
    assert.deepEqual(this.namespaces(), ['svg svg', 'b html']);
  });
});
