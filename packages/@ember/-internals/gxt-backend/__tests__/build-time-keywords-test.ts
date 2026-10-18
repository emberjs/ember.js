/**
 * The keywords of a `<template>` compiled at build time (compat, GXT_MODE): a
 * template of an app's `.gjs` / `.gts`, which the gxt compiler plugin
 * compiles. The compat runtime compile gives a template several of Ember's
 * keywords by rewriting its AST, which the plugin does not take: these are
 * the ones the plugin's own output renders.
 *
 * `(unique-id)` in such a template is a compat extension: a `<template>` is a
 * strict-mode template, where Ember has no `unique-id` keyword (its helper is
 * `uniqueId` of `@ember/helper`), and the classic build rejects the template
 * with "Attempted to resolve a helper in a strict mode template, but that
 * value was not in scope: unique-id".
 *
 * Two of them need a gxt that has them, and are skipped without it:
 * `(has-block-params)` of an invocation without the block (gxt's
 * `$_hasBlockParams` is a boolean then), and the block form of a component an
 * argument holds (`{{#@value}}`, which gxt compiles to a dynamic component).
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { AbstractStrictTestCase, buildOwner, moduleFor } from 'internal-test-helpers';
import type Owner from '@ember/owner';
import { trackedObject } from '@ember/reactive/collections';
import { renderComponent, renderSettled } from '@ember/renderer';
import { run } from '@ember/runloop';
import { associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import { resetDebuggerCallback, setDebuggerCallback } from '@glimmer/runtime';
import { $_hasBlockParams } from '@lifeart/gxt';
// @ts-expect-error -- a `.gts` module has no type declarations; its exports are gxt template functions
import * as templates from './build-time-keywords-templates.gts';

// Whether `(has-block-params)` is false, not undefined, without the block.
const withoutBlock = $_hasBlockParams({}) === false ? '@test' : '@skip';
// Whether the gxt that compiled the templates knows the block form of an
// argument's component: the template then invokes a dynamic component.
const blockOfArgument = /\$_dc\b/.test(String(templates.BlockOfArgument)) ? '@test' : '@skip';

// The HTML of `element` without its comments: gxt marks empty content and the
// bounds of blocks with comments.
function htmlOf(element: Element): string {
  return element.innerHTML.replace(/<!--[\s\S]*?-->/g, '');
}

moduleFor(
  'GXT compat: the keywords of a <template> compiled at build time',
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

    async ['@test in-element renders its block in place of the content of its destination'](
      assert: QUnit['assert']
    ) {
      let destination = document.createElement('div');
      destination.innerHTML = '<u>was</u>';
      let state = trackedObject<{ destination: Element; value: string }>({
        destination,
        value: 'one',
      });
      let element = this.render(templates.inElement(state));
      assert.strictEqual(htmlOf(element), '<i>after</i>');
      assert.strictEqual(htmlOf(destination), '<b>one</b>');

      await this.change(() => (state.value = 'two'));
      assert.strictEqual(htmlOf(destination), '<b>two</b>');
    }

    ['@test in-element with insertBefore=null renders its block after the content of its destination'](
      assert: QUnit['assert']
    ) {
      let destination = document.createElement('div');
      destination.innerHTML = '<u>was</u>';
      let element = this.render(templates.inElementAppended({ destination, value: 'one' }));
      assert.strictEqual(htmlOf(element), '<i>after</i>');
      assert.strictEqual(htmlOf(destination), '<u>was</u><b>one</b>');
    }

    ['@test has-block, has-block-params and yield of an invocation with a block'](
      assert: QUnit['assert']
    ) {
      assert.strictEqual(
        htmlOf(this.render(templates.WithParams)),
        '[default:ab][params]',
        'a block with params'
      );
      assert.strictEqual(
        htmlOf(this.render(templates.WithoutParams)),
        '[default:plain]',
        'a block without params'
      );
    }

    [`${withoutBlock} has-block and has-block-params of an invocation without a block`](
      assert: QUnit['assert']
    ) {
      assert.strictEqual(htmlOf(this.render(templates.WithoutBlock)), '[]');
    }

    ['@test a curly block with an else block has the inverse block'](assert: QUnit['assert']) {
      assert.strictEqual(
        htmlOf(this.render(templates.WithInverse)),
        '[default:main][inverse:other]'
      );
    }

    ['@test named blocks'](assert: QUnit['assert']) {
      assert.strictEqual(
        htmlOf(this.render(templates.WithNamedBlocks)),
        '<header>H</header><footer>f!</footer>'
      );
      assert.strictEqual(htmlOf(this.render(templates.WithOneNamedBlock)), '<header>H</header>');
    }

    [`${blockOfArgument} the component an argument holds, invoked as a block`](
      assert: QUnit['assert']
    ) {
      assert.strictEqual(htmlOf(this.render(templates.PassesBlocks)), '[default:<i>a</i>][params]');
    }

    async ['@test let'](assert: QUnit['assert']) {
      let state = trackedObject<{ value: string }>({ value: 'a' });
      let element = this.render(templates.letBlock(state));
      assert.strictEqual(htmlOf(element), 'a-a!');

      await this.change(() => (state.value = 'b'));
      assert.strictEqual(htmlOf(element), 'b-b!');
    }

    async ['@test a quoted attribute with a helper call'](assert: QUnit['assert']) {
      let state = trackedObject<{ value: string }>({ value: 'a' });
      let element = this.render(templates.quotedAttribute(state));
      assert.strictEqual(element.querySelector('p')?.getAttribute('title'), 'a! a');

      await this.change(() => (state.value = 'b'));
      assert.strictEqual(element.querySelector('p')?.getAttribute('title'), 'b! b');
    }

    ['@test debugger calls the debugger callback with the block params'](assert: QUnit['assert']) {
      let seen: unknown[] = [];
      setDebuggerCallback((_context, get) => {
        seen.push([get('item'), get('i')]);
      });
      try {
        let element = this.render(templates.debuggerInRow({ value: ['a', 'b'] }));
        assert.strictEqual(htmlOf(element), '0a1b');
        assert.deepEqual(seen, [
          ['a', 0],
          ['b', 1],
        ]);
      } finally {
        resetDebuggerCallback();
      }
    }

    ['@test log and unique-id'](assert: QUnit['assert']) {
      /* eslint-disable no-console */
      let logged: unknown[][] = [];
      let log = console.log;
      console.log = (...args: unknown[]) => logged.push(args);
      let element: Element;
      try {
        element = this.render(templates.uniqueIdAndLog({ value: 'name' }));
      } finally {
        console.log = log;
      }
      /* eslint-enable no-console */
      let id = element.querySelector('input')?.id;
      assert.ok(id, 'the input has an id');
      assert.strictEqual(element.querySelector('label')?.getAttribute('for'), id);
      assert.deepEqual(logged, [['build-time', 'name']]);
    }

    ['@test the component keyword with a template-only component'](assert: QUnit['assert']) {
      assert.strictEqual(
        htmlOf(this.render(templates.ComponentKeyword)),
        'Hello, world!|Hello, world!'
      );
      assert.strictEqual(
        htmlOf(this.render(templates.ComponentKeywordOfThis)),
        'Hello, world!|Hello, world!'
      );
    }
  }
);
