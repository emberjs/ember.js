/**
 * Triple curlies in a `<template>` compiled at build time (compat, GXT_MODE):
 * a template of an app's `.gjs` / `.gts`, which the gxt compiler plugin
 * compiles with the app flags.
 *
 * `{{{value}}}` renders the value as HTML, and the HTML of the value it has
 * after a change. The compat runtime compile rewrites triple curlies itself;
 * the plugin renders them with gxt's own trusted HTML (its EMBER_TRUSTED_HTML
 * compile flag, one of the app flags), where without the flag gxt reads them
 * as double curlies and renders the markup as text.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { AbstractStrictTestCase, buildOwner, moduleFor } from 'internal-test-helpers';
import templateOnly from '@ember/component/template-only';
import type Owner from '@ember/owner';
import { trackedObject } from '@ember/reactive/collections';
import { renderComponent, renderSettled } from '@ember/renderer';
import { run } from '@ember/runloop';
import { htmlSafe } from '@ember/template';
import { precompileTemplate } from '@ember/template-compilation';
import { associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import { setComponentTemplate } from '@glimmer/manager';
import {
  TripleCurliesOfArgument,
  tripleCurlies,
  // @ts-expect-error -- a `.gts` module has no type declarations; its exports are gxt template functions
} from './build-time-triple-curlies-templates.gts';

// The HTML of `element` without its comments: gxt marks empty content and the
// bounds of blocks with comments.
function htmlOf(element: Element): string {
  return element.innerHTML.replace(/<!--[\s\S]*?-->/g, '');
}

moduleFor(
  'GXT compat: triple curlies in a <template> compiled at build time',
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

    async ['@test they render the HTML of a string and of a SafeString, and follow the value'](
      assert: QUnit['assert']
    ) {
      let state = trackedObject<{ value: unknown }>({ value: '<i>one</i>' });
      let element = this.render(tripleCurlies(state));
      assert.strictEqual(htmlOf(element), '<i>one</i>|<p><i>one</i></p>');

      await this.change(() => (state.value = htmlSafe('<u>two</u>')));
      assert.strictEqual(htmlOf(element), '<u>two</u>|<p><u>two</u></p>');

      await this.change(() => (state.value = 'plain'));
      assert.strictEqual(htmlOf(element), 'plain|<p>plain</p>');

      await this.change(() => (state.value = undefined));
      assert.strictEqual(htmlOf(element), '|<p></p>');

      await this.change(() => (state.value = '<b>three</b>'));
      assert.strictEqual(htmlOf(element), '<b>three</b>|<p><b>three</b></p>');
    }

    async ['@test in a component a template compiled at runtime invokes'](assert: QUnit['assert']) {
      let state = trackedObject<{ value: unknown }>({ value: '<i>one</i>' });
      let element = this.render(
        this.runtimeTemplate('<Triple @value={{state.value}} />', {
          Triple: TripleCurliesOfArgument,
          state,
        })
      );
      assert.strictEqual(htmlOf(element), '<i>one</i>|<p><i>one</i></p>');

      await this.change(() => (state.value = ''));
      assert.strictEqual(htmlOf(element), '|<p></p>');

      await this.change(() => (state.value = '<b>two</b>'));
      assert.strictEqual(htmlOf(element), '<b>two</b>|<p><b>two</b></p>');
    }

    ['@test in a component invoked by its name'](assert: QUnit['assert']) {
      this.owner.register('component:triple-curlies', tripleCurlies({ value: '<i>one</i>' }));
      let element = this.render(
        setComponentTemplate(precompileTemplate('<TripleCurlies />'), templateOnly())
      );
      assert.strictEqual(htmlOf(element), '<i>one</i>|<p><i>one</i></p>');
    }
  }
);
