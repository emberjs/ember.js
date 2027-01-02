/**
 * The destination of an `{{#in-element}}` that the same render creates
 * (compat, GXT_MODE).
 *
 * Glimmer resolves the destination when it executes the block, with the DOM
 * above the block already attached: a getter that finds an element the render
 * created before the block (`document.getElementById`) returns it. The compat
 * backend builds the nodes of a render pass before they are in the document,
 * so the block reads its destination again when the pass ends and renders
 * into it then. A destination that is still missing is Glimmer's assertion.
 *
 * The last assertion of the first test is a compat detail: destroying the
 * render empties the destination. The Glimmer VM removes the destination with
 * the render and leaves the block's nodes in it (checked on the classic test
 * page).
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
import GlimmerComponent from '@glimmer/component';
import { associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import { setComponentTemplate } from '@glimmer/manager';

declare const expectAssertion: (fn: () => unknown, expected?: RegExp | string) => void;

class Portal extends GlimmerComponent<{ Args: { to: string } }> {
  get destination(): Element | null {
    return document.getElementById(this.args.to);
  }
}

moduleFor(
  'GXT {{#in-element}} destination of the same render',
  class extends AbstractStrictTestCase {
    owner: Owner;
    inserted: string[] = [];

    constructor(assert: QUnit['assert']) {
      super(assert);
      this.owner = buildOwner({});
      associateDestroyableChild(this, this.owner);
    }

    get element(): Element {
      return document.querySelector('#qunit-fixture')!;
    }

    // A component that renders its block into the element with the id `@to`,
    // which it looks up in the document.
    portal(): object {
      let inserted = this.inserted;
      class Content extends GlimmerComponent {
        constructor(owner: Owner, args: object) {
          super(owner, args);
          inserted.push('content created');
        }
      }
      setComponentTemplate(precompileTemplate('<b>content</b>'), Content);
      class ThePortal extends Portal {}
      return setComponentTemplate(
        precompileTemplate('{{#in-element this.destination}}<Content />{{@text}}{{/in-element}}', {
          strictMode: true,
          scope: () => ({ Content }),
        }),
        ThePortal
      );
    }

    renderInto(component: object): { element: HTMLElement; destroy: () => void } {
      let element = document.createElement('div');
      this.element.append(element);
      let result = renderComponent(component, { owner: this.owner, into: element });
      let destroyed = false;
      let destroy = () => {
        if (destroyed) return;
        destroyed = true;
        result.destroy();
      };
      registerDestructor(this, destroy);
      return { element, destroy };
    }

    async ['@test a block renders into a destination that the same render created before it'](
      assert: QUnit['assert']
    ) {
      let ThePortal = this.portal();
      let state = trackedObject({ text: 'one' });
      let Root = setComponentTemplate(
        precompileTemplate(
          '<p id="gxt-in-element-destination"></p><ThePortal @to="gxt-in-element-destination" @text={{state.text}} /><i>after</i>',
          { strictMode: true, scope: () => ({ ThePortal, state }) }
        ),
        templateOnly()
      );

      let { element, destroy } = this.renderInto(Root);
      let destination = element.querySelector('p')!;

      assert.strictEqual(destination.textContent, 'contentone', 'the block is in it');
      assert.strictEqual(element.querySelectorAll('b').length, 1, 'once');
      assert.strictEqual(element.querySelector('i')!.textContent, 'after', 'what follows rendered');
      assert.deepEqual(this.inserted, ['content created'], 'its component was created once');

      run(() => (state.text = 'two'));
      await renderSettled();
      assert.strictEqual(destination.textContent, 'contenttwo', 'the block updates');

      destroy();
      assert.strictEqual(destination.textContent, '', 'the block leaves with its render');
    }

    ['@test a destination that is still missing when the render ends is the assertion'](
      assert: QUnit['assert']
    ) {
      let ThePortal = this.portal();
      let Root = setComponentTemplate(
        precompileTemplate('<p></p><ThePortal @to="gxt-in-element-no-such-element" />', {
          strictMode: true,
          scope: () => ({ ThePortal }),
        }),
        templateOnly()
      );

      expectAssertion(() => {
        this.renderInto(Root);
      }, /You cannot pass a null or undefined destination element to in-element/);
      assert.deepEqual(this.inserted, [], 'the block did not render');
    }
  }
);
