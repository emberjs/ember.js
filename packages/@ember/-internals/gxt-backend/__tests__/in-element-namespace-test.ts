/**
 * The namespace of the elements a render creates in an element outside its
 * template (compat, GXT_MODE).
 *
 * Glimmer semantics (`DOMOperations#createElement`): an element takes the
 * namespace the HTML parser would give it as a child of the element it is
 * appended to. The first elements of the block of an `{{#in-element}}` are
 * children of its destination, and the first elements of a root are children
 * of the element it renders into: SVG elements in an `<svg>`, MathML elements
 * in a `<math>`, HTML elements in an HTML element and in an HTML integration
 * point (`<foreignObject>`), whatever the template they are written in holds
 * around them. A component's first elements are children of the element its
 * invocation is in.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { AbstractStrictTestCase, buildOwner, moduleFor } from 'internal-test-helpers';
import type Owner from '@ember/owner';
import { trackedObject } from '@ember/reactive/collections';
import { renderComponent, renderSettled } from '@ember/renderer';
import { run } from '@ember/runloop';
import { precompileTemplate } from '@ember/template-compilation';
import templateOnly from '@ember/component/template-only';
import { associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import { setComponentTemplate } from '@glimmer/manager';

const SVG = 'http://www.w3.org/2000/svg';
const MATHML = 'http://www.w3.org/1998/Math/MathML';
const HTML = 'http://www.w3.org/1999/xhtml';

// `tag:namespace` of each element under `parent`, in document order.
function elements(parent: Element): string[] {
  return Array.from(parent.querySelectorAll('*'), (element) => {
    let namespace =
      element.namespaceURI === SVG
        ? 'svg'
        : element.namespaceURI === MATHML
          ? 'mathml'
          : element.namespaceURI === HTML
            ? 'html'
            : String(element.namespaceURI);
    return `${element.localName}:${namespace}`;
  });
}

class NamespaceTestCase extends AbstractStrictTestCase {
  owner: Owner;

  constructor(assert: QUnit['assert']) {
    super(assert);
    this.owner = buildOwner({});
    associateDestroyableChild(this, this.owner);
  }

  get fixture(): Element {
    return document.querySelector('#qunit-fixture')!;
  }

  // An element of `namespace` in the document, under an `<svg>` or a `<math>`
  // when it is not one itself.
  foreign(namespace: string, tag: string): Element {
    let root = document.createElementNS(namespace, namespace === SVG ? 'svg' : 'math');
    this.fixture.append(root);
    if (tag === root.localName) return root;
    let element = document.createElementNS(namespace, tag);
    root.append(element);
    return element;
  }

  html(tag = 'div'): HTMLElement {
    let element = document.createElement(tag);
    this.fixture.append(element);
    return element;
  }

  renderInto(component: object, into: Element): void {
    let result = renderComponent(component, { owner: this.owner, into });
    registerDestructor(this, () => result.destroy());
  }
}

moduleFor(
  'GXT {{#in-element}}: the namespace of the destination',
  class extends NamespaceTestCase {
    ['@test the elements of a block in an <svg> are SVG elements'](assert: QUnit['assert']) {
      let state = { destination: this.foreign(SVG, 'svg') };
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element state.destination}}<rect width="1" /><g><path /></g>{{/in-element}}',
          { strictMode: true, scope: () => ({ state }) }
        ),
        templateOnly()
      );

      this.renderInto(Root, this.html());

      assert.deepEqual(elements(state.destination), ['rect:svg', 'g:svg', 'path:svg']);
      assert.strictEqual(state.destination.querySelector('rect')!.getAttribute('width'), '1');
    }

    ['@test the elements of a block in a <foreignObject> are HTML elements'](
      assert: QUnit['assert']
    ) {
      let state = { destination: this.foreign(SVG, 'foreignObject') };
      let Root = setComponentTemplate(
        precompileTemplate('{{#in-element state.destination}}<p><b>x</b></p>{{/in-element}}', {
          strictMode: true,
          scope: () => ({ state }),
        }),
        templateOnly()
      );

      this.renderInto(Root, this.html());

      assert.deepEqual(elements(state.destination), ['p:html', 'b:html']);
    }

    ['@test the elements of a block in a <math> are MathML elements'](assert: QUnit['assert']) {
      let state = { destination: this.foreign(MATHML, 'math') };
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element state.destination}}<mrow><mi>x</mi></mrow>{{/in-element}}',
          { strictMode: true, scope: () => ({ state }) }
        ),
        templateOnly()
      );

      this.renderInto(Root, this.html());

      assert.deepEqual(elements(state.destination), ['mrow:mathml', 'mi:mathml']);
    }

    ['@test the first elements of a component invoked in a block in an <svg> are SVG elements'](
      assert: QUnit['assert']
    ) {
      let state = { destination: this.foreign(SVG, 'svg') };
      let Circle = setComponentTemplate(precompileTemplate('<circle r="1" />'), templateOnly());
      let Root = setComponentTemplate(
        precompileTemplate('{{#in-element state.destination}}<Circle />{{/in-element}}', {
          strictMode: true,
          scope: () => ({ state, Circle }),
        }),
        templateOnly()
      );

      this.renderInto(Root, this.html());

      assert.deepEqual(elements(state.destination), ['circle:svg']);
    }

    async ['@test a block that moves from an HTML element to an <svg> renders SVG elements there'](
      assert: QUnit['assert']
    ) {
      let first = this.html();
      let second = this.foreign(SVG, 'svg');
      let state = trackedObject({ destination: first as Element });
      let Root = setComponentTemplate(
        precompileTemplate('{{#in-element state.destination}}<g><a /></g>{{/in-element}}', {
          strictMode: true,
          scope: () => ({ state }),
        }),
        templateOnly()
      );

      this.renderInto(Root, this.html());
      assert.deepEqual(elements(first), ['g:html', 'a:html'], 'in the HTML element');

      run(() => (state.destination = second));
      await renderSettled();
      assert.deepEqual(elements(first), [], 'the block left the HTML element');
      assert.deepEqual(elements(second), ['g:svg', 'a:svg'], 'in the <svg>');

      run(() => (state.destination = first));
      await renderSettled();
      assert.deepEqual(elements(second), [], 'the block left the <svg>');
      assert.deepEqual(elements(first), ['g:html', 'a:html'], 'in the HTML element again');
    }

    async ['@test what a block in an <svg> renders later is SVG too'](assert: QUnit['assert']) {
      let destination = this.foreign(SVG, 'svg');
      let state = trackedObject({ show: false, items: [1] });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}<g>{{#if state.show}}<rect />{{/if}}{{#each state.items key="@index"}}<circle />{{/each}}</g>{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.renderInto(Root, this.html());
      assert.deepEqual(elements(destination), ['g:svg', 'circle:svg']);

      run(() => {
        state.show = true;
        state.items = [1, 2];
      });
      await renderSettled();
      assert.deepEqual(elements(destination), ['g:svg', 'rect:svg', 'circle:svg', 'circle:svg']);
    }

    ['@test the elements of a block written in an <svg> are HTML elements in an HTML destination'](
      assert: QUnit['assert']
    ) {
      let destination = this.html();
      let Root = setComponentTemplate(
        precompileTemplate(
          '<svg><g>{{#in-element destination}}<p><a /></p>{{/in-element}}</g></svg>',
          { strictMode: true, scope: () => ({ destination }) }
        ),
        templateOnly()
      );

      this.renderInto(Root, this.html());

      assert.deepEqual(elements(destination), ['p:html', 'a:html']);
    }

    // Glimmer refuses an element that ends foreign content in the HTML parser
    // ("Cannot create a div inside an SVG context"). What is stated here is
    // the least of it: no HTML `<div>` becomes a child of the `<svg>`.
    async ['@test the elements of a block in an <svg> that the same render creates are SVG elements'](
      assert: QUnit['assert']
    ) {
      let getElement = (id: string) => document.getElementById(id);
      let state = trackedObject({ open: true });
      let Portal = setComponentTemplate(
        precompileTemplate(
          '{{#in-element (getElement "gxt-in-element-namespace-svg")}}<g><a /></g>{{/in-element}}',
          { strictMode: true, scope: () => ({ getElement }) }
        ),
        templateOnly()
      );
      let Root = setComponentTemplate(
        precompileTemplate(
          '<svg id="gxt-in-element-namespace-svg"></svg>{{#if state.open}}<Portal />{{/if}}',
          { strictMode: true, scope: () => ({ Portal, state }) }
        ),
        templateOnly()
      );
      let into = this.html();

      this.renderInto(Root, into);
      let destination = into.querySelector('svg')!;

      assert.deepEqual(elements(destination), ['g:svg', 'a:svg']);

      run(() => (state.open = false));
      await renderSettled();

      assert.deepEqual(elements(destination), [], 'the block leaves with its component');
    }

    ['@test a <div> in a block in an <svg> is no HTML element there'](assert: QUnit['assert']) {
      let state = { destination: this.foreign(SVG, 'svg') };
      let Root = setComponentTemplate(
        precompileTemplate('{{#in-element state.destination}}<div></div>{{/in-element}}', {
          strictMode: true,
          scope: () => ({ state }),
        }),
        templateOnly()
      );
      let outcome: string;
      try {
        this.renderInto(Root, this.html());
        outcome = `rendered ${elements(state.destination).join(',')}`;
      } catch (error) {
        outcome = `threw ${String((error as Error).message).slice(0, 80)}`;
      }

      assert.notStrictEqual(outcome, 'rendered div:html', outcome);
    }
  }
);

moduleFor(
  'GXT roots and components: the namespace of the parent element',
  class extends NamespaceTestCase {
    ['@test the first elements of a root rendered into an <svg> are SVG elements'](
      assert: QUnit['assert']
    ) {
      let target = this.foreign(SVG, 'svg');
      let Root = setComponentTemplate(
        precompileTemplate('<circle r="1" /><g><path /></g>'),
        templateOnly()
      );

      this.renderInto(Root, target);

      assert.deepEqual(elements(target), ['circle:svg', 'g:svg', 'path:svg']);
    }

    ['@test the first elements of a root rendered into a <math> are MathML elements'](
      assert: QUnit['assert']
    ) {
      let target = this.foreign(MATHML, 'math');
      let Root = setComponentTemplate(
        precompileTemplate('<mrow><mi>x</mi></mrow>'),
        templateOnly()
      );

      this.renderInto(Root, target);

      assert.deepEqual(elements(target), ['mrow:mathml', 'mi:mathml']);
    }

    ['@test the first elements of a root rendered into a <foreignObject> are HTML elements'](
      assert: QUnit['assert']
    ) {
      let target = this.foreign(SVG, 'foreignObject');
      let Root = setComponentTemplate(precompileTemplate('<p><b>x</b></p>'), templateOnly());

      this.renderInto(Root, target);

      assert.deepEqual(elements(target), ['p:html', 'b:html']);
    }

    ['@test the first elements of a component invoked in an <svg> are SVG elements'](
      assert: QUnit['assert']
    ) {
      let Circle = setComponentTemplate(precompileTemplate('<circle r="1" />'), templateOnly());
      let Row = setComponentTemplate(precompileTemplate('<mrow></mrow>'), templateOnly());
      let Root = setComponentTemplate(
        precompileTemplate('<svg><Circle /><g><Circle /></g></svg><math><Row /></math>', {
          strictMode: true,
          scope: () => ({ Circle, Row }),
        }),
        templateOnly()
      );
      let target = this.html();

      this.renderInto(Root, target);

      assert.deepEqual(elements(target), [
        'svg:svg',
        'circle:svg',
        'g:svg',
        'circle:svg',
        'math:mathml',
        'mrow:mathml',
      ]);
    }

    async ['@test what a template renders later in its <svg> is SVG too'](assert: QUnit['assert']) {
      let state = trackedObject({ show: false, items: [1] });
      let Circle = setComponentTemplate(precompileTemplate('<circle r="1" />'), templateOnly());
      let Root = setComponentTemplate(
        precompileTemplate(
          '<svg>{{#if state.show}}<rect /><Circle />{{/if}}{{#each state.items key="@index"}}<path />{{/each}}</svg>',
          { strictMode: true, scope: () => ({ state, Circle }) }
        ),
        templateOnly()
      );
      let target = this.html();

      this.renderInto(Root, target);
      assert.deepEqual(elements(target), ['svg:svg', 'path:svg']);

      run(() => {
        state.show = true;
        state.items = [1, 2];
      });
      await renderSettled();
      assert.deepEqual(elements(target), [
        'svg:svg',
        'rect:svg',
        'circle:svg',
        'path:svg',
        'path:svg',
      ]);
    }
  }
);
