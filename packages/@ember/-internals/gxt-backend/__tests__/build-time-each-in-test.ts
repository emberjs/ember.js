/**
 * `{{#each-in}}` in a `<template>` compiled at build time (compat, GXT_MODE):
 * a template of an app's `.gjs` / `.gts`, which the gxt compiler plugin
 * compiles, not the compat runtime compile.
 *
 * The block renders the entries of an object, a Map or a tracked object, its
 * `{{else}}` block when there are none, and keys its rows as Glimmer keys an
 * each-in. It is gxt's EMBER_EACH_IN compile flag: the rows iterate gxt's
 * `$__eachIn`, whose entries are the compat backend's (the `eachInEntries`
 * host hook). A gxt without the flag reads the block as a component named
 * `EachIn`, so the tests are skipped there.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { AbstractStrictTestCase, buildOwner, moduleFor } from 'internal-test-helpers';
import templateOnly from '@ember/component/template-only';
import { set } from '@ember/object';
import type Owner from '@ember/owner';
import { trackedObject } from '@ember/reactive/collections';
import { renderComponent, renderSettled } from '@ember/renderer';
import { run } from '@ember/runloop';
import { precompileTemplate } from '@ember/template-compilation';
import { associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import { setComponentTemplate } from '@glimmer/manager';
// @ts-expect-error -- a `.gts` module has no type declarations; its exports make gxt template functions
import { eachIn, eachInKeyed, eachInNested } from './build-time-each-in-templates.gts';

// Whether the gxt that compiled the templates knows the keyword: the template
// then calls `$__eachIn`.
const EACH_IN = /\$__eachIn\b/.test(String(eachIn({})));
const keyword = EACH_IN ? '@test' : '@skip';

// The HTML of `element` without its comments: gxt marks empty content and the
// bounds of blocks with comments.
function htmlOf(element: Element): string {
  return element.innerHTML.replace(/<!--[\s\S]*?-->/g, '');
}

moduleFor(
  'GXT compat: {{#each-in}} in a <template> compiled at build time',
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

    async change(update: () => void): Promise<void> {
      run(update);
      await renderSettled();
    }

    async [`${keyword} it renders the entries of an object, and its else block when there are none`](
      assert: QUnit['assert']
    ) {
      let state = trackedObject<{ value: unknown }>({ value: { foo: 'FOO', bar: 'BAR' } });
      let element = this.render(eachIn(state));
      assert.strictEqual(htmlOf(element), '[foo:FOO][bar:BAR]');

      await this.change(() => (state.value = { bar: 'BAR', baz: 'BAZ' }));
      assert.strictEqual(htmlOf(element), '[bar:BAR][baz:BAZ]', 'another object');

      await this.change(() => (state.value = {}));
      assert.strictEqual(htmlOf(element), 'empty', 'an object without entries');

      await this.change(() => (state.value = new Map([['one', 1]])));
      assert.strictEqual(htmlOf(element), '[one:1]', 'a Map');

      await this.change(() => (state.value = undefined));
      assert.strictEqual(htmlOf(element), 'empty', 'no object');
    }

    async [`${keyword} it renders an entry added to a tracked object, and a changed value`](
      assert: QUnit['assert']
    ) {
      let entries = trackedObject<Record<string, string>>({ foo: 'FOO' });
      let element = this.render(eachIn({ value: entries }));
      assert.strictEqual(htmlOf(element), '[foo:FOO]');

      await this.change(() => (entries['bar'] = 'BAR'));
      assert.strictEqual(htmlOf(element), '[foo:FOO][bar:BAR]', 'an added entry');

      await this.change(() => (entries['foo'] = 'foo'));
      assert.strictEqual(htmlOf(element), '[foo:foo][bar:BAR]', 'a changed value');
    }

    async [`${keyword} it renders a property set on an object, and one added to it`](
      assert: QUnit['assert']
    ) {
      let entries: Record<string, string> = { foo: 'FOO' };
      let element = this.render(eachIn({ value: entries }));
      assert.strictEqual(htmlOf(element), '[foo:FOO]');

      await this.change(() => set(entries, 'foo', 'foo'));
      assert.strictEqual(htmlOf(element), '[foo:foo]', 'a changed value');

      await this.change(() => set(entries, 'bar', 'BAR'));
      assert.strictEqual(htmlOf(element), '[foo:foo][bar:BAR]', 'an added property');
    }

    async [`${keyword} keyed by @key, the row of a key keeps its element`](
      assert: QUnit['assert']
    ) {
      let state = trackedObject<{ value: unknown }>({ value: { a: 1, b: 2 } });
      let element = this.render(eachInKeyed(state));
      let items = () => Array.from(element.querySelectorAll('li'));
      assert.deepEqual(
        items().map((item) => item.textContent),
        ['a=1', 'b=2']
      );
      let first = items()[0];

      await this.change(() => (state.value = { a: 3, c: 4 }));
      assert.deepEqual(
        items().map((item) => item.textContent),
        ['a=3', 'c=4']
      );
      assert.strictEqual(items()[0], first, 'the element of the kept key is the same');
    }

    [`${keyword} an each-in in the row of an each-in`](assert: QUnit['assert']) {
      let element = this.render(eachInNested({ value: { a: { x: 1 }, b: { y: 2 } } }));
      assert.strictEqual(htmlOf(element), 'a(x1)b(y2)');
    }

    [`${keyword} in a component a template compiled at runtime invokes`](assert: QUnit['assert']) {
      let element = this.render(
        setComponentTemplate(
          precompileTemplate('<Entries />', {
            strictMode: true,
            scope: () => ({ Entries: eachIn({ value: { foo: 'FOO' } }) }),
          }),
          templateOnly()
        )
      );
      assert.strictEqual(htmlOf(element), '[foo:FOO]');
    }
  }
);
