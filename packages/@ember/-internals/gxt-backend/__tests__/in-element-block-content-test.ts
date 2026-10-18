/**
 * What the block of an `{{#in-element}}` renders at its top (compat, GXT_MODE).
 *
 * Glimmer semantics: the block of an `{{#in-element}}` is a block like any
 * other, rendered in the destination. Whatever a template may hold at its top
 * the block may: a conditional, a list, a component, a yield, a value, another
 * `{{#in-element}}`, alone or mixed with elements and text. What those render
 * later (a branch that opens, a row that is added) goes into the destination,
 * in the place the block gives it, and follows the block when its destination
 * changes. When the block is destroyed (the `{{#if}}` around it closes),
 * everything it rendered leaves the destination and is destroyed: components,
 * modifiers and their listeners.
 *
 * The destination's content is compared without comment nodes, which each
 * renderer keeps as its own markers.
 *
 * The compat backend has two `{{#in-element}}` paths: a template compiled at
 * runtime (a `precompileTemplate` string here) and a `<template>` compiled at
 * build time (in-element-block-content-templates.gts). The last module runs
 * the second.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { AbstractStrictTestCase, buildOwner, moduleFor } from 'internal-test-helpers';
import type Owner from '@ember/owner';
import { on } from '@ember/modifier';
import { trackedObject } from '@ember/reactive/collections';
import { renderComponent, renderSettled } from '@ember/renderer';
import { run } from '@ember/runloop';
import { htmlSafe } from '@ember/template';
import { precompileTemplate } from '@ember/template-compilation';
import templateOnly from '@ember/component/template-only';
import GlimmerComponent from '@glimmer/component';
import { associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import { setComponentTemplate } from '@glimmer/manager';
// @ts-expect-error -- a `.gts` module has no type declarations; its exports are template functions
import * as templates from './in-element-block-content-templates.gts';

const SVG = 'http://www.w3.org/2000/svg';

// `__GXT_MODE__` is inlined per build: true in the compat build only.
declare const __GXT_MODE__: boolean;
// On the compat backend the block of a template compiled at build time does
// not follow a destination that changes: gxt leaves the move of a block to
// its Ember host there (the block would render again outside of a render
// pass), and the compat layer moves the blocks of the templates it compiles
// at runtime only.
const followsDestination = __GXT_MODE__ ? '@skip' : '@test';

// What `parent` holds, without comment nodes.
function content(parent: Element): string {
  return parent.innerHTML.replace(/<!--[\s\S]*?-->/g, '');
}

class BlockContentTestCase extends AbstractStrictTestCase {
  owner: Owner;
  log: string[] = [];

  constructor(assert: QUnit['assert']) {
    super(assert);
    this.owner = buildOwner({});
    associateDestroyableChild(this, this.owner);
  }

  get fixture(): Element {
    return document.querySelector('#qunit-fixture')!;
  }

  // An element in the document, outside what the test renders.
  destination(): HTMLElement {
    let element = document.createElement('div');
    this.fixture.append(element);
    return element;
  }

  // A component that renders `<b>{{@text}}</b>` and logs its life.
  contentComponent(name = 'content'): object {
    let log = this.log;
    class Content extends GlimmerComponent {
      constructor(owner: Owner, args: object) {
        super(owner, args);
        log.push(`${name} created`);
      }
      willDestroy(): void {
        super.willDestroy();
        log.push(`${name} destroyed`);
      }
    }
    return setComponentTemplate(precompileTemplate('<b>{{@text}}</b>'), Content);
  }

  render(component: object, into: Element = this.destination()): Element {
    let result = renderComponent(component, { owner: this.owner, into });
    registerDestructor(this, () => result.destroy());
    return into;
  }

  async change(change: () => void): Promise<void> {
    run(change);
    await renderSettled();
  }
}

moduleFor(
  'GXT {{#in-element}}: what the block renders at its top',
  class extends BlockContentTestCase {
    async ['@test an {{#if}} with an element, open at first'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ show: true });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}{{#if state.show}}<i>shown</i>{{/if}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      let element = this.render(Root);
      assert.strictEqual(content(destination), '<i>shown</i>', 'open');
      assert.strictEqual(content(element), '', 'nothing where the block is written');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<i>shown</i>', 'open again');
      assert.strictEqual(content(element), '', 'nothing where the block is written');
    }

    async ['@test an {{#if}} with an element, closed at first'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ show: false });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}{{#if state.show}}<i>shown</i>{{/if}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      let element = this.render(Root);
      assert.strictEqual(content(destination), '', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<i>shown</i>', 'open');
      assert.strictEqual(content(element), '', 'nothing where the block is written');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '', 'closed again');
    }

    async ['@test an {{#if}} with an {{else}}'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ show: true });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}{{#if state.show}}<i>yes</i>{{else}}<b>no</b>{{/if}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<i>yes</i>');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '<b>no</b>');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<i>yes</i>');
    }

    async ['@test an {{#each}} whose rows are added, removed and reordered'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let a = { id: 'a' };
      let b = { id: 'b' };
      let c = { id: 'c' };
      let state = trackedObject({ items: [a, b] });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}{{#each state.items key="id" as |item|}}<b>{{item.id}}</b>{{/each}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      let element = this.render(Root);
      assert.strictEqual(content(destination), '<b>a</b><b>b</b>', 'the first rows');
      let rowOfA = destination.querySelector('b');

      await this.change(() => (state.items = [a, b, c]));
      assert.strictEqual(content(destination), '<b>a</b><b>b</b><b>c</b>', 'a row added');

      await this.change(() => (state.items = [c, a]));
      assert.strictEqual(content(destination), '<b>c</b><b>a</b>', 'one removed, two reordered');
      assert.strictEqual(destination.querySelectorAll('b')[1], rowOfA, 'a kept row keeps its node');

      await this.change(() => (state.items = []));
      assert.strictEqual(content(destination), '', 'all removed');

      await this.change(() => (state.items = [b]));
      assert.strictEqual(content(destination), '<b>b</b>', 'a row again');
      assert.strictEqual(content(element), '', 'nothing where the block is written');
    }

    async ['@test an {{#each}} with an {{else}}'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ items: [] as Array<{ id: string }> });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}{{#each state.items key="id" as |item|}}<b>{{item.id}}</b>{{else}}<i>none</i>{{/each}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<i>none</i>', 'empty');

      await this.change(() => (state.items = [{ id: 'a' }, { id: 'b' }]));
      assert.strictEqual(content(destination), '<b>a</b><b>b</b>', 'rows');

      await this.change(() => (state.items = []));
      assert.strictEqual(content(destination), '<i>none</i>', 'empty again');
    }

    async ['@test {{#unless}}, {{#let}} and {{#each-in}}'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ hide: false, text: 'one', map: { a: '1' } as object });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}{{#unless state.hide}}<i>shown</i>{{/unless}}{{#let state.text as |text|}}<u>{{text}}</u>{{/let}}{{#each-in state.map as |key value|}}<b>{{key}}={{value}}</b>{{/each-in}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<i>shown</i><u>one</u><b>a=1</b>');

      await this.change(() => {
        state.hide = true;
        state.text = 'two';
        state.map = { a: '1', b: '2' };
      });
      assert.strictEqual(content(destination), '<u>two</u><b>a=1</b><b>b=2</b>');

      await this.change(() => {
        state.hide = false;
        state.map = {};
      });
      assert.strictEqual(content(destination), '<i>shown</i><u>two</u>');
    }

    async ['@test a component alone'](assert: QUnit['assert']) {
      let destination = this.destination();
      let Content = this.contentComponent();
      let state = trackedObject({ text: 'one' });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}<Content @text={{state.text}} />{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state, Content }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<b>one</b>');

      await this.change(() => (state.text = 'two'));
      assert.strictEqual(content(destination), '<b>two</b>');
      assert.deepEqual(this.log, ['content created'], 'created once');
    }

    async ['@test text, an {{#if}} and an element keep their order'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ show: false, text: 'one' });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination}}before{{#if state.show}}<i>shown</i>{{/if}}<b>after</b>{{state.text}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), 'before<b>after</b>one', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), 'before<i>shown</i><b>after</b>one', 'open');

      await this.change(() => {
        state.show = false;
        state.text = 'two';
      });
      assert.strictEqual(content(destination), 'before<b>after</b>two', 'closed again');
    }

    async ['@test another {{#in-element}} alone'](assert: QUnit['assert']) {
      let outer = this.destination();
      let inner = this.destination();
      let state = trackedObject({ show: true });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element outer}}{{#in-element inner}}{{#if state.show}}<i>inner</i>{{/if}}{{/in-element}}{{/in-element}}',
          { strictMode: true, scope: () => ({ outer, inner, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(outer), '', 'the outer destination');
      assert.strictEqual(content(inner), '<i>inner</i>', 'the inner destination');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(inner), '', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(inner), '<i>inner</i>', 'open again');
      assert.strictEqual(content(outer), '', 'the outer destination');
    }

    async ['@test an {{#if}} that holds another {{#in-element}}'](assert: QUnit['assert']) {
      let outer = this.destination();
      let inner = this.destination();
      let state = trackedObject({ open: false });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element outer}}<u>outer</u>{{#if state.open}}{{#in-element inner}}<i>inner</i>{{/in-element}}{{/if}}{{/in-element}}',
          { strictMode: true, scope: () => ({ outer, inner, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(outer), '<u>outer</u>');
      assert.strictEqual(content(inner), '', 'closed');

      await this.change(() => (state.open = true));
      assert.strictEqual(content(inner), '<i>inner</i>', 'open');
      assert.strictEqual(content(outer), '<u>outer</u>');

      await this.change(() => (state.open = false));
      assert.strictEqual(content(inner), '', 'closed again');
      assert.strictEqual(content(outer), '<u>outer</u>');
    }

    async ['@test a {{yield}} alone: the block of a component that renders it elsewhere'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let state = trackedObject({ show: false, items: ['a'] });
      let Modal = setComponentTemplate(
        precompileTemplate('{{#in-element @to}}{{yield}}{{/in-element}}', { strictMode: true }),
        templateOnly()
      );
      let Root = setComponentTemplate(
        precompileTemplate(
          '<Modal @to={{destination}}>{{#if state.show}}<i>shown</i>{{/if}}{{#each state.items as |item|}}<b>{{item}}</b>{{/each}}</Modal>',
          { strictMode: true, scope: () => ({ destination, state, Modal }) }
        ),
        templateOnly()
      );

      let element = this.render(Root);
      assert.strictEqual(content(destination), '<b>a</b>', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<i>shown</i><b>a</b>', 'open');

      await this.change(() => (state.items = ['a', 'b']));
      assert.strictEqual(content(destination), '<i>shown</i><b>a</b><b>b</b>', 'a row added');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '<b>a</b><b>b</b>', 'closed again');
      assert.strictEqual(content(element), '', 'nothing where the component is invoked');
    }

    async ['@test a value alone'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ text: 'one' });
      let Root = setComponentTemplate(
        precompileTemplate('{{#in-element destination}}{{state.text}}{{/in-element}}', {
          strictMode: true,
          scope: () => ({ destination, state }),
        }),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), 'one');

      await this.change(() => (state.text = 'two'));
      assert.strictEqual(content(destination), 'two');
    }

    async ['@test a helper alone'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ text: 'one' });
      let shout = (text: string) => text.toUpperCase();
      let Root = setComponentTemplate(
        precompileTemplate('{{#in-element destination}}{{shout state.text}}{{/in-element}}', {
          strictMode: true,
          scope: () => ({ destination, state, shout }),
        }),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), 'ONE');

      await this.change(() => (state.text = 'two'));
      assert.strictEqual(content(destination), 'TWO');
    }

    async ['@test a value that is trusted HTML renders as HTML'](assert: QUnit['assert']) {
      let safe = this.destination();
      let raw = this.destination();
      let state = trackedObject({ safe: htmlSafe('<em>one</em>'), raw: '<em>one</em>' });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element safe}}{{state.safe}}{{/in-element}}{{#in-element raw}}{{{state.raw}}}{{/in-element}}',
          { strictMode: true, scope: () => ({ safe, raw, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(safe), '<em>one</em>', 'a trusted string');
      assert.strictEqual(content(raw), '<em>one</em>', 'triple curlies');

      await this.change(() => {
        state.safe = htmlSafe('<em>two</em>');
        state.raw = '<em>two</em>';
      });
      assert.strictEqual(content(safe), '<em>two</em>', 'a trusted string');
      assert.strictEqual(content(raw), '<em>two</em>', 'triple curlies');
    }

    async ['@test with insertBefore=null an {{#if}} renders after what the destination holds'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      destination.innerHTML = '<p>held</p>';
      let state = trackedObject({ show: false });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination insertBefore=null}}{{#if state.show}}<i>shown</i>{{/if}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<p>held</p>', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<p>held</p><i>shown</i>', 'open');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '<p>held</p>', 'closed again');
    }

    async ['@test with insertBefore=null a block renders in an empty destination'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let state = trackedObject({ text: 'one' });
      let Root = setComponentTemplate(
        precompileTemplate(
          '<p>before</p>{{#in-element destination insertBefore=null}}<i>{{state.text}}</i>{{/in-element}}<p>after</p>',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      let element = this.render(Root);
      assert.strictEqual(content(destination), '<i>one</i>', 'the block');
      assert.strictEqual(content(element), '<p>before</p><p>after</p>', 'the template');

      await this.change(() => (state.text = 'two'));
      assert.strictEqual(content(destination), '<i>two</i>', 'the block');
    }

    async ['@test with insertBefore=null a block renders in the element its template renders into'](
      assert: QUnit['assert']
    ) {
      let into = this.destination();
      let state = trackedObject({ show: true });
      let Root = setComponentTemplate(
        precompileTemplate(
          '<p>before</p>{{#in-element into insertBefore=null}}{{#if state.show}}<i>shown</i>{{/if}}{{/in-element}}<p>after</p>',
          { strictMode: true, scope: () => ({ into, state }) }
        ),
        templateOnly()
      );

      this.render(Root, into);
      assert.strictEqual(
        content(into),
        '<p>before</p><i>shown</i><p>after</p>',
        'where it is written'
      );

      await this.change(() => (state.show = false));
      assert.strictEqual(content(into), '<p>before</p><p>after</p>', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(into), '<p>before</p><i>shown</i><p>after</p>', 'open again');
    }

    async ['@test two blocks with insertBefore=null in one destination'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ first: true, show: true });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#if state.first}}{{#in-element destination insertBefore=null}}<i>first</i>{{/in-element}}{{/if}}{{#in-element destination insertBefore=null}}{{#if state.show}}<b>second</b>{{/if}}{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<i>first</i><b>second</b>', 'both');

      await this.change(() => (state.first = false));
      assert.strictEqual(content(destination), '<b>second</b>', 'the first block left');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '', 'the second closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<b>second</b>', 'the second open again');
    }

    async ['@test two blocks at the top of one template with insertBefore=null in one destination'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let state = trackedObject({ text: 'one' });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element destination insertBefore=null}}<i>{{state.text}}</i>{{/in-element}}{{#in-element destination insertBefore=null}}<b>{{state.text}}</b>{{/in-element}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<i>one</i><b>one</b>');

      await this.change(() => (state.text = 'two'));
      assert.strictEqual(content(destination), '<i>two</i><b>two</b>');
    }

    async ['@test two components that render their blocks in one destination'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let state = trackedObject({ first: true });
      let Modal = setComponentTemplate(
        precompileTemplate('{{#in-element @to insertBefore=null}}{{yield}}{{/in-element}}', {
          strictMode: true,
        }),
        templateOnly()
      );
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#if state.first}}<Modal @to={{destination}}><i>first</i></Modal>{{/if}}<Modal @to={{destination}}><b>second</b></Modal>',
          { strictMode: true, scope: () => ({ destination, state, Modal }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<i>first</i><b>second</b>', 'both');

      await this.change(() => (state.first = false));
      assert.strictEqual(content(destination), '<b>second</b>', 'the first left');

      await this.change(() => (state.first = true));
      assert.strictEqual(content(destination), '<b>second</b><i>first</i>', 'the first again');
    }

    ['@test a destination that has a `value` property'](assert: QUnit['assert']) {
      let list = document.createElement('ul');
      let destination = document.createElement('li');
      list.append(destination);
      this.fixture.append(list);
      let Root = setComponentTemplate(
        precompileTemplate('{{#in-element destination}}<b>x</b>{{/in-element}}', {
          strictMode: true,
          scope: () => ({ destination }),
        }),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<b>x</b>');
    }

    async ['@test an open {{#if}} follows the block to a new destination'](
      assert: QUnit['assert']
    ) {
      let first = this.destination();
      let second = this.destination();
      let state = trackedObject({ destination: first, show: true });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element state.destination}}{{#if state.show}}<i>shown</i>{{/if}}{{/in-element}}',
          { strictMode: true, scope: () => ({ state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(first), '<i>shown</i>', 'in the first');

      await this.change(() => (state.destination = second));
      assert.strictEqual(content(first), '', 'the first is empty');
      assert.strictEqual(content(second), '<i>shown</i>', 'in the second');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(second), '', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(second), '<i>shown</i>', 'open again, in the second');
      assert.strictEqual(content(first), '', 'the first is empty');

      await this.change(() => {
        state.show = false;
        state.destination = first;
      });
      assert.strictEqual(content(first), '', 'closed and moved back');
      assert.strictEqual(content(second), '', 'the second is empty');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(first), '<i>shown</i>', 'open, in the first');
      assert.strictEqual(content(second), '', 'the second is empty');
    }

    async ['@test a block that moves to a new destination is destroyed and rendered again'](
      assert: QUnit['assert']
    ) {
      let first = this.destination();
      let second = this.destination();
      let Content = this.contentComponent();
      let log = this.log;
      let state = trackedObject({ destination: first });
      let click = () => log.push('clicked');
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#in-element state.destination}}<Content @text="shown" /><button type="button" {{on "click" click}}>go</button>{{/in-element}}',
          { strictMode: true, scope: () => ({ state, Content, on, click }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(first), '<b>shown</b><button type="button">go</button>');
      let button = first.querySelector('button')!;
      button.click();
      assert.deepEqual(log, ['content created', 'clicked']);

      await this.change(() => (state.destination = second));
      assert.strictEqual(content(first), '', 'the first is empty');
      assert.strictEqual(content(second), '<b>shown</b><button type="button">go</button>');
      assert.deepEqual(
        log.slice().sort(),
        ['clicked', 'content created', 'content created', 'content destroyed'],
        'its component is destroyed, and created again'
      );
      button.click();
      assert.strictEqual(log.filter((entry) => entry === 'clicked').length, 1, 'no listener');
      second.querySelector('button')!.click();
      assert.strictEqual(log.filter((entry) => entry === 'clicked').length, 2, 'a new listener');
    }

    async ['@test in a destination that is not in the document'](assert: QUnit['assert']) {
      let destination = document.createElement('div');
      let state = trackedObject({ open: true, show: true, items: ['a'], text: 'one' });
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#if state.open}}{{#in-element destination}}<p>text</p>{{#if state.show}}<i>shown</i>{{/if}}{{#each state.items as |item|}}<b>{{item}}</b>{{/each}}{{state.text}}{{/in-element}}{{/if}}',
          { strictMode: true, scope: () => ({ destination, state }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '<p>text</p><i>shown</i><b>a</b>one');

      await this.change(() => {
        state.show = false;
        state.items = ['a', 'b'];
        state.text = 'two';
      });
      assert.strictEqual(content(destination), '<p>text</p><b>a</b><b>b</b>two');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<p>text</p><i>shown</i><b>a</b><b>b</b>two');

      await this.change(() => (state.open = false));
      assert.strictEqual(content(destination), '', 'the destination is empty');
    }
  }
);

moduleFor(
  'GXT {{#in-element}}: the block leaves its destination when it is destroyed',
  class extends BlockContentTestCase {
    async ['@test what the block rendered at first is removed and destroyed'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let Content = this.contentComponent();
      let log = this.log;
      let state = trackedObject({ open: true, show: true, items: ['a', 'b'] });
      let click = () => log.push('clicked');
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#if state.open}}{{#in-element destination}}{{#if state.show}}<Content @text="shown" />{{/if}}{{#each state.items as |item|}}<u>{{item}}</u>{{/each}}<button type="button" {{on "click" click}}>go</button>{{/in-element}}{{/if}}',
          { strictMode: true, scope: () => ({ destination, state, Content, on, click }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(
        content(destination),
        '<b>shown</b><u>a</u><u>b</u><button type="button">go</button>'
      );
      let button = destination.querySelector('button')!;
      button.click();
      assert.deepEqual(log, ['content created', 'clicked'], 'the listener is there');

      await this.change(() => (state.open = false));
      assert.strictEqual(content(destination), '', 'the destination is empty');
      assert.deepEqual(log, ['content created', 'clicked', 'content destroyed'], 'destroyed');
      button.click();
      assert.deepEqual(
        log,
        ['content created', 'clicked', 'content destroyed'],
        'the listener is gone'
      );

      await this.change(() => (state.open = true));
      assert.strictEqual(
        content(destination),
        '<b>shown</b><u>a</u><u>b</u><button type="button">go</button>',
        'rendered again'
      );
      assert.deepEqual(
        log,
        ['content created', 'clicked', 'content destroyed', 'content created'],
        'created again'
      );
    }

    async ['@test what the block rendered later is removed and destroyed'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let Content = this.contentComponent();
      let log = this.log;
      let state = trackedObject({ open: true, show: false, items: [] as string[] });
      let click = () => log.push('clicked');
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#if state.open}}{{#in-element destination}}{{#if state.show}}<Content @text="shown" /><button type="button" {{on "click" click}}>go</button>{{/if}}{{#each state.items as |item|}}<u>{{item}}</u>{{/each}}{{/in-element}}{{/if}}',
          { strictMode: true, scope: () => ({ destination, state, Content, on, click }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '', 'nothing at first');

      await this.change(() => {
        state.show = true;
        state.items = ['a', 'b'];
      });
      assert.strictEqual(
        content(destination),
        '<b>shown</b><button type="button">go</button><u>a</u><u>b</u>',
        'rendered later'
      );
      let button = destination.querySelector('button')!;
      button.click();
      assert.deepEqual(log, ['content created', 'clicked'], 'the listener is there');

      await this.change(() => (state.open = false));
      assert.strictEqual(content(destination), '', 'the destination is empty');
      assert.deepEqual(log, ['content created', 'clicked', 'content destroyed'], 'destroyed');
      button.click();
      assert.deepEqual(
        log,
        ['content created', 'clicked', 'content destroyed'],
        'the listener is gone'
      );

      await this.change(() => {
        state.items = ['a', 'b', 'c'];
        state.show = false;
      });
      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '', 'a destroyed block renders no more');
      assert.deepEqual(
        log,
        ['content created', 'clicked', 'content destroyed'],
        'and creates no component'
      );
    }

    async ['@test the block of a component that renders it elsewhere leaves with the component'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let Content = this.contentComponent();
      let state = trackedObject({ open: true, show: false });
      let Modal = setComponentTemplate(
        precompileTemplate('{{#in-element @to}}{{yield}}{{/in-element}}', { strictMode: true }),
        templateOnly()
      );
      let Root = setComponentTemplate(
        precompileTemplate(
          '{{#if state.open}}<Modal @to={{destination}}>{{#if state.show}}<Content @text="shown" />{{/if}}</Modal>{{/if}}',
          { strictMode: true, scope: () => ({ destination, state, Modal, Content }) }
        ),
        templateOnly()
      );

      this.render(Root);
      assert.strictEqual(content(destination), '', 'nothing at first');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<b>shown</b>', 'open');

      await this.change(() => (state.open = false));
      assert.strictEqual(content(destination), '', 'the destination is empty');
      assert.deepEqual(this.log, ['content created', 'content destroyed'], 'destroyed');
    }
  }
);

moduleFor(
  'GXT {{#in-element}}: the block of a <template> compiled at build time',
  class extends BlockContentTestCase {
    async ['@test an {{#if}} with an element'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ show: true });

      let element = this.render(templates.conditional(destination, state));
      assert.strictEqual(content(destination), '<i>shown</i>', 'open');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<i>shown</i>', 'open again');
      assert.strictEqual(content(element), '', 'nothing where the block is written');
    }

    async ['@test an {{#each}} with an {{else}}'](assert: QUnit['assert']) {
      let destination = this.destination();
      let a = { id: 'a' };
      let b = { id: 'b' };
      let c = { id: 'c' };
      let state = trackedObject({ items: [] as Array<{ id: string }> });

      this.render(templates.list(destination, state));
      assert.strictEqual(content(destination), '<i>none</i>', 'empty');

      await this.change(() => (state.items = [a, b]));
      assert.strictEqual(content(destination), '<b>a</b><b>b</b>', 'rows');
      let rowOfA = destination.querySelector('b');

      await this.change(() => (state.items = [c, a]));
      assert.strictEqual(content(destination), '<b>c</b><b>a</b>', 'one removed, two reordered');
      assert.strictEqual(destination.querySelectorAll('b')[1], rowOfA, 'a kept row keeps its node');

      await this.change(() => (state.items = []));
      assert.strictEqual(content(destination), '<i>none</i>', 'empty again');
    }

    async ['@test a {{yield}} alone: the block of a component that renders it elsewhere'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let state = trackedObject({ show: false, items: ['a'] });

      let element = this.render(templates.modal(destination, state));
      assert.strictEqual(content(destination), '<b>a</b>', 'closed');

      await this.change(() => {
        state.show = true;
        state.items = ['a', 'b'];
      });
      assert.strictEqual(content(destination), '<i>shown</i><b>a</b><b>b</b>', 'open, a row added');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '<b>a</b><b>b</b>', 'closed again');
      assert.strictEqual(content(element), '', 'nothing where the component is invoked');
    }

    async ['@test a value that is trusted HTML, and one that is a component'](
      assert: QUnit['assert']
    ) {
      let safe = this.destination();
      let component = this.destination();
      let state = trackedObject({ safe: htmlSafe('<em>one</em>'), shown: templates.One });

      this.render(templates.values(safe, component, state));
      assert.strictEqual(content(safe), '<em>one</em>', 'a trusted string');
      assert.strictEqual(content(component), '<i>one</i>', 'a component');

      await this.change(() => {
        state.safe = htmlSafe('<em>two</em>');
        state.shown = templates.Two;
      });
      assert.strictEqual(content(safe), '<em>two</em>', 'a trusted string');
      assert.strictEqual(content(component), '<b>two</b>', 'a component');
    }

    async ['@test what the block rendered later is removed and destroyed'](
      assert: QUnit['assert']
    ) {
      let destination = this.destination();
      let Content = this.contentComponent();
      let log = this.log;
      let state = trackedObject({ open: true, show: false, items: [] as string[] });
      let click = () => log.push('clicked');

      this.render(templates.closing(destination, state, Content, click));
      assert.strictEqual(content(destination), '', 'nothing at first');

      await this.change(() => {
        state.show = true;
        state.items = ['a', 'b'];
      });
      assert.strictEqual(
        content(destination),
        '<b>shown</b><button type="button">go</button><u>a</u><u>b</u>',
        'rendered later'
      );
      let button = destination.querySelector('button')!;
      button.click();
      assert.deepEqual(log, ['content created', 'clicked'], 'the listener is there');

      await this.change(() => (state.open = false));
      assert.strictEqual(content(destination), '', 'the destination is empty');
      assert.deepEqual(log, ['content created', 'clicked', 'content destroyed'], 'destroyed');
      button.click();
      assert.deepEqual(
        log,
        ['content created', 'clicked', 'content destroyed'],
        'the listener is gone'
      );
    }

    async ['@test two blocks with insertBefore=null in one destination'](assert: QUnit['assert']) {
      let destination = this.destination();
      let state = trackedObject({ first: true, show: true });

      this.render(templates.appended(destination, state));
      assert.strictEqual(content(destination), '<i>first</i><b>second</b>', 'both');

      await this.change(() => (state.first = false));
      assert.strictEqual(content(destination), '<b>second</b>', 'the first block left');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(destination), '', 'the second closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(destination), '<b>second</b>', 'the second open again');
    }

    async [`${followsDestination} an open {{#if}} follows the block to a new destination`](
      assert: QUnit['assert']
    ) {
      let first = this.destination();
      let second = this.destination();
      let state = trackedObject({ destination: first, show: true });

      this.render(templates.moving(state));
      assert.strictEqual(content(first), '<i>shown</i>', 'in the first');

      await this.change(() => (state.destination = second));
      assert.strictEqual(content(first), '', 'the first is empty');
      assert.strictEqual(content(second), '<i>shown</i>', 'in the second');

      await this.change(() => (state.show = false));
      assert.strictEqual(content(second), '', 'closed');

      await this.change(() => (state.show = true));
      assert.strictEqual(content(second), '<i>shown</i>', 'open again, in the second');
      assert.strictEqual(content(first), '', 'the first is empty');
    }

    ['@test the elements of a block in an <svg> are SVG elements'](assert: QUnit['assert']) {
      let destination = document.createElementNS(SVG, 'svg');
      this.fixture.append(destination);

      this.render(templates.svg(destination));
      assert.deepEqual(
        Array.from(destination.querySelectorAll('*'), (element) => [
          element.localName,
          element.namespaceURI,
        ]),
        [
          ['g', SVG],
          ['a', SVG],
        ]
      );
    }
  }
);
