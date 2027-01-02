// gxt NATIVE layer: an element with a `shadowrootmode` attribute. gxt can
// attach a shadow root to such an element and render its children into it
// (its `SUPPORT_SHADOW_DOM` flag); the native build turns that off
// (NATIVE_FLAGS), because Glimmer does not do it: in a template the attribute
// is an attribute, and only an HTML parser makes a shadow root of a
// `<template shadowrootmode>`.
import { template } from '@ember/template-compiler/runtime';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | shadowrootmode', function (hooks) {
  setupNativeRendering(hooks);

  test('an element with `shadowrootmode` keeps its children and gets no shadow root', function (assert) {
    this.render(template('<div data-host shadowrootmode="open"><p>inside</p></div>'));
    let host = this.element.querySelector('[data-host]');

    assert.strictEqual(host.shadowRoot, null, 'no shadow root');
    assert.strictEqual(host.getAttribute('shadowrootmode'), 'open', 'the attribute is set');
    assert.strictEqual(host.querySelector('p')?.textContent, 'inside', 'the child is a child');
  });

  test('a `<template shadowrootmode>` element stays an element', function (assert) {
    this.render(
      template(
        '<section data-host><template shadowrootmode="open"><p>inside</p></template></section>'
      )
    );
    let host = this.element.querySelector('[data-host]');
    let element = host.querySelector('template');

    assert.strictEqual(host.shadowRoot, null, 'its parent gets no shadow root');
    assert.strictEqual(element?.tagName, 'TEMPLATE', 'the template element is in the document');
    assert.strictEqual(element.getAttribute('shadowrootmode'), 'open', 'with its attribute');
  });
});
