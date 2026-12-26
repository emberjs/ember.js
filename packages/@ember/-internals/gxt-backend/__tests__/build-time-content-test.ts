/**
 * A template-only component as the value of a content mustache (compat,
 * GXT_MODE), where the component is a `<template>` compiled at build time: a
 * template of an app's `.gjs` / `.gts`, which the gxt compiler plugin
 * compiles, not the compat runtime compile.
 *
 * Glimmer renders a `{{value}}` whose value is a component definition as that
 * component. gxt compiles a template-only `<template>` to a function with no
 * component manager, which nothing but its brand (gxt's EMBER_TEMPLATE_BRAND
 * compile flag) tells from a function that is a helper. With the brand a
 * content mustache renders it as a component wherever it is: in a template
 * compiled at build time (the top level and a block, which gxt renders; an
 * element, whose content the compat backend renders) and in one compiled at
 * runtime. A gxt without the flag leaves the function unbranded, and the
 * mustache calls it as a helper, so the tests are skipped there.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { AbstractStrictTestCase, buildOwner, moduleFor } from 'internal-test-helpers';
import templateOnly from '@ember/component/template-only';
import type Owner from '@ember/owner';
import { trackedObject } from '@ember/reactive/collections';
import { renderComponent, renderSettled } from '@ember/renderer';
import { run } from '@ember/runloop';
import { precompileTemplate } from '@ember/template-compilation';
import { associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import { setComponentTemplate } from '@glimmer/manager';
import { isTemplateFn } from '@lifeart/gxt';
import {
  Bye,
  ContentOfScope,
  ContentOfThis,
  Hello,
  PassesComponent,
  RendersYielded,
  contentAtTopLevel,
  contentInBlock,
  contentInElement,
  withBlock,
  // @ts-expect-error -- a `.gts` module has no type declarations; its exports are gxt template functions
} from './build-time-content-templates.gts';

// Whether the gxt that compiled the templates brands a template-only one.
const BRANDED = isTemplateFn(Hello);
const branded = BRANDED ? '@test' : '@skip';

// The HTML of `element` without its comments: gxt marks empty content and the
// bounds of blocks with comments.
function htmlOf(element: Element): string {
  return element.innerHTML.replace(/<!--[\s\S]*?-->/g, '');
}

moduleFor(
  'GXT compat: a <template> compiled at build time as the value of a content mustache',
  class extends AbstractStrictTestCase {
    owner: Owner;

    constructor(assert: QUnit['assert']) {
      super(assert);
      this.owner = buildOwner({});
      associateDestroyableChild(this, this.owner);
    }

    // Renders `component` into a new element of the fixture.
    render(component: object): HTMLElement {
      let element = document.createElement('div');
      document.querySelector('#qunit-fixture')!.append(element);
      let result = renderComponent(component, { owner: this.owner, into: element });
      registerDestructor(this, () => result.destroy());
      return element;
    }

    // A template-only component whose template, compiled at runtime, reads
    // `scope`.
    runtimeTemplate(source: string, scope: Record<string, unknown>): object {
      return setComponentTemplate(
        precompileTemplate(source, { strictMode: true, scope: () => scope }),
        templateOnly()
      );
    }

    async change(update: () => void): Promise<void> {
      run(update);
      await renderSettled();
    }

    async [`${branded} at the top level of a template it renders, and follows its value`](
      assert: QUnit['assert']
    ) {
      let state = trackedObject<{ value: unknown }>({ value: Hello });
      let element = this.render(contentAtTopLevel(state));
      assert.strictEqual(htmlOf(element), 'Hello, world!', 'the component');

      await this.change(() => (state.value = Bye));
      assert.strictEqual(htmlOf(element), '<b>Goodbye!</b>', 'another component');

      await this.change(() => (state.value = 'text'));
      assert.strictEqual(htmlOf(element), 'text', 'text');

      await this.change(() => (state.value = Hello));
      assert.strictEqual(htmlOf(element), 'Hello, world!', 'the component again');
    }

    async [`${branded} in an element it renders, and follows its value`](assert: QUnit['assert']) {
      let state = trackedObject<{ value: unknown }>({ value: Hello });
      let element = this.render(contentInElement(state));
      assert.strictEqual(htmlOf(element), '<p>Hello, world!</p>', 'the component');

      await this.change(() => (state.value = Bye));
      assert.strictEqual(htmlOf(element), '<p><b>Goodbye!</b></p>', 'another component');

      await this.change(() => (state.value = 'text'));
      assert.strictEqual(htmlOf(element), '<p>text</p>', 'text');

      await this.change(() => (state.value = Hello));
      assert.strictEqual(htmlOf(element), '<p>Hello, world!</p>', 'the component again');
    }

    async [`${branded} in an element, its own block updates`](assert: QUnit['assert']) {
      let inner = trackedObject<{ on: boolean }>({ on: true });
      let element = this.render(contentInElement({ value: withBlock(inner) }));
      assert.strictEqual(htmlOf(element), '<p><i>on</i><b>Goodbye!</b></p>');

      await this.change(() => (inner.on = false));
      assert.strictEqual(htmlOf(element), '<p>off<b>Goodbye!</b></p>');

      await this.change(() => (inner.on = true));
      assert.strictEqual(htmlOf(element), '<p><i>on</i><b>Goodbye!</b></p>');
    }

    async [`${branded} in a block it renders each time the block does`](assert: QUnit['assert']) {
      let state = trackedObject<{ value: unknown; shown: boolean }>({ value: Hello, shown: true });
      let element = this.render(contentInBlock(state));
      assert.strictEqual(htmlOf(element), '[Hello, world!]');

      await this.change(() => (state.shown = false));
      assert.strictEqual(htmlOf(element), '');

      await this.change(() => (state.shown = true));
      assert.strictEqual(htmlOf(element), '[Hello, world!]');
    }

    [`${branded} read from this`](assert: QUnit['assert']) {
      assert.strictEqual(htmlOf(this.render(ContentOfThis)), 'Hello, world!|<p>Hello, world!</p>');
    }

    [`${branded} read from an argument`](assert: QUnit['assert']) {
      assert.strictEqual(
        htmlOf(this.render(PassesComponent)),
        'Hello, world!|<p>Hello, world!</p>'
      );
    }

    [`${branded} read from the scope of the template`](assert: QUnit['assert']) {
      assert.strictEqual(htmlOf(this.render(ContentOfScope)), 'Hello, world!|<p>Hello, world!</p>');
    }

    [`${branded} yielded to a block`](assert: QUnit['assert']) {
      assert.strictEqual(htmlOf(this.render(RendersYielded)), 'Hello, world!|<p>Hello, world!</p>');
    }

    [`${branded} in a component a template compiled at runtime invokes`](assert: QUnit['assert']) {
      let element = this.render(this.runtimeTemplate('<Invoked />', { Invoked: ContentOfThis }));
      assert.strictEqual(htmlOf(element), 'Hello, world!|<p>Hello, world!</p>');
    }

    async [`${branded} as the content of a template compiled at runtime`](assert: QUnit['assert']) {
      let state = trackedObject<{ value: unknown }>({ value: Hello });
      let element = this.render(
        this.runtimeTemplate('{{state.value}}|<p>{{state.value}}</p>', { state })
      );
      assert.strictEqual(htmlOf(element), 'Hello, world!|<p>Hello, world!</p>');

      await this.change(() => (state.value = Bye));
      assert.strictEqual(htmlOf(element), '<b>Goodbye!</b>|<p><b>Goodbye!</b></p>');
    }
  }
);
