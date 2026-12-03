import {
  AbstractStrictTestCase,
  assertClassicComponentElement,
  assertHTML,
  buildOwner,
  moduleFor,
  type ClassicComponentShape,
} from 'internal-test-helpers';

import { precompileTemplate } from '@ember/template-compilation';
import { template } from '@ember/template-compiler/runtime';
import { setComponentTemplate } from '@glimmer/manager';
import templateOnly from '@ember/component/template-only';
import type GlimmerComponent from '@glimmer/component';

import { destroy, associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import {
  renderComponent,
  renderSettled,
  type RenderResult,
} from '../../../../../../../../@ember/-internals/glimmer/lib/renderer';
import type Owner from '@ember/owner';

class RenderComponentTestCase extends AbstractStrictTestCase {
  declare component: (RenderResult & { rerender: () => void }) | undefined;
  owner: Owner;

  constructor(assert: QUnit['assert']) {
    super(assert);

    this.owner = buildOwner({});
    associateDestroyableChild(this, this.owner);
  }

  get element() {
    return document.querySelector('#qunit-fixture')!;
  }

  async assertChange({ change, expect }: { change: () => void; expect: string }) {
    change();
    await renderSettled();

    assertHTML(expect);

    await this.assertStableRerender();
  }

  async renderComponent(
    component: object,
    options: { args?: Record<string, unknown>; expect: string } | { classic: ClassicComponentShape }
  ) {
    let { owner } = this;

    const result = renderComponent(component, {
      owner,
      args: 'args' in options ? options.args : {},
      env: { document: document, isInteractive: true, hasDOM: true },
      into: this.element,
    });
    this.component = {
      ...result,
      rerender() {
        // unused, but asserted against
      },
    };
    registerDestructor(this, () => result.destroy());

    if ('expect' in options) {
      assertHTML(options.expect);
    } else {
      assertClassicComponentElement(options.classic);
    }

    await this.assertStableRerender();
  }
}

moduleFor(
  'non-strict-mode-templates: Strict Mode <-> Loose Mode - renderComponent',
  class extends RenderComponentTestCase {
    async '@test incidentally invoked loose-mode components can still resolve helpers'() {
      this.owner.register('helper:a-helper', (str: string) => str.toUpperCase());
      let Loose = setComponentTemplate(
        precompileTemplate(`Hi: {{a-helper "there"}}`),
        templateOnly()
      );
      let Root = setComponentTemplate(
        precompileTemplate('<Loose />', { strictMode: true, scope: () => ({ Loose }) }),
        templateOnly()
      );

      await this.renderComponent(Root, { expect: 'Hi: THERE' });

      destroy(this);
      await renderSettled();

      assertHTML('');
    }

    '@test strict-mode components cannot lookup things in the registry'(assert: Assert) {
      this.owner.register('helper:a-helper', (str: string) => str.toUpperCase());
      assert.throws(() => {
        /**
         * We need to pass a scope so that we get a strict-mode component.
         */
        let Root = template('{{a-helper "hi"}}');
        this.renderComponent(Root, { expect: '' });
      }, /but that value was not in scope: a-helper/);
    }

    async '@test rendering multiple times to adjacent elements'() {
      this.owner.register('helper:a-helper', (str: string) => str.toUpperCase());
      let Loose = setComponentTemplate(
        precompileTemplate(`Hi: {{a-helper "there"}}`),
        templateOnly()
      );
      let get = (id: string) => this.element.querySelector(id);
      function render(Comp: GlimmerComponent, id: string, owner: Owner) {
        renderComponent(Comp, {
          into: get(`#${id}`)!,
          owner,
        });
      }
      let A = setComponentTemplate(
        precompileTemplate('a:<Loose />', { strictMode: true, scope: () => ({ Loose }) }),
        templateOnly()
      );
      let B = setComponentTemplate(
        precompileTemplate('b:<Loose />', { strictMode: true, scope: () => ({ Loose }) }),
        templateOnly()
      );
      let owner = this.owner;
      let Root = setComponentTemplate(
        precompileTemplate(
          `<div id="a"></div><br>\n<div id="b"></div>\n{{render A 'a' owner}}\n{{render B 'b' owner}}`,
          { strictMode: true, scope: () => ({ render, A, B, owner }) }
        ),
        templateOnly()
      );

      await this.renderComponent(Root, {
        expect: [`<div id="a">a:Hi: THERE</div><br>`, `<div id="b">b:Hi: THERE</div>`, ``, ``].join(
          '\n'
        ),
      });

      destroy(this);
      await renderSettled();

      assertHTML('');
    }
  }
);
