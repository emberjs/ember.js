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

// An update that renders a component (a content mustache whose value is
// another component now) is one update of the template: what the template
// reads after that mustache follows its values in this update and in every
// later one.

// What `parent` holds, without comment nodes, which each renderer keeps as
// its own markers.
function content(parent: Element): string {
  return parent.innerHTML.replace(/<!--[\s\S]*?-->/g, '');
}

moduleFor(
  'Content: what a template reads after a component that is replaced',
  class extends AbstractStrictTestCase {
    owner: Owner;

    constructor(assert: QUnit['assert']) {
      super(assert);
      this.owner = buildOwner({});
      associateDestroyableChild(this, this.owner);
    }

    components(): { Hello: object; Other: object } {
      class Hello extends GlimmerComponent {}
      setComponentTemplate(precompileTemplate('<b>hello</b>'), Hello);
      let Other = setComponentTemplate(precompileTemplate('<i>other</i>'), templateOnly());
      return { Hello, Other };
    }

    render(component: object): Element {
      let into = document.createElement('div');
      document.querySelector('#qunit-fixture')!.append(into);
      let result = renderComponent(component, { owner: this.owner, into });
      registerDestructor(this, () => result.destroy());
      return into;
    }

    async change(change: () => void): Promise<void> {
      run(change);
      await renderSettled();
    }

    async ['@test a text of another value and a text of the same value keep following']() {
      let { Hello, Other } = this.components();
      let describe = (value: unknown) => (value === Hello ? 'hello' : 'other');
      let state = trackedObject({ value: Hello as unknown, label: 'a' });
      let Root = setComponentTemplate(
        precompileTemplate('{{state.value}}|{{state.label}}|{{describe state.value}}', {
          strictMode: true,
          scope: () => ({ state, describe }),
        }),
        templateOnly()
      );

      let element = this.render(Root);
      this.assert.strictEqual(content(element), '<b>hello</b>|a|hello');

      await this.change(() => {
        state.value = Other;
        state.label = 'b';
      });
      this.assert.strictEqual(content(element), '<i>other</i>|b|other', 'once');

      await this.change(() => {
        state.value = Hello;
        state.label = 'c';
      });
      this.assert.strictEqual(content(element), '<b>hello</b>|c|hello', 'twice');

      await this.change(() => {
        state.value = Other;
        state.label = 'd';
      });
      this.assert.strictEqual(content(element), '<i>other</i>|d|other', 'again');
    }

    async ['@test another mustache of the same component keeps following']() {
      let { Hello, Other } = this.components();
      let state = trackedObject({ value: Hello as unknown });
      let Root = setComponentTemplate(
        precompileTemplate('{{state.value}}|{{state.value}}', {
          strictMode: true,
          scope: () => ({ state }),
        }),
        templateOnly()
      );

      let element = this.render(Root);
      this.assert.strictEqual(content(element), '<b>hello</b>|<b>hello</b>');

      await this.change(() => (state.value = Other));
      this.assert.strictEqual(content(element), '<i>other</i>|<i>other</i>', 'once');

      await this.change(() => (state.value = Hello));
      this.assert.strictEqual(content(element), '<b>hello</b>|<b>hello</b>', 'twice');

      await this.change(() => (state.value = null));
      this.assert.strictEqual(content(element), '|', 'nothing');
    }
  }
);
