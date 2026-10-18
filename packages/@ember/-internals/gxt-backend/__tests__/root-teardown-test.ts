/**
 * What a destroyed root leaves in the element it rendered into (compat,
 * GXT_MODE).
 *
 * Glimmer semantics: destroying the render result of a root clears its bounds,
 * so the nodes the root rendered leave the element it rendered into. The
 * element stays, and so do the nodes in it that the root did not render. An
 * application instance destroys its renderer, which destroys its roots; a
 * classic component appended with `appendTo` is a root that the renderer
 * destroys when the component is removed from it.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  moduleFor,
  ApplicationTestCase,
  RenderingTestCase,
  runAppend,
  runDestroy,
  runTask,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';
import ClassicComponent from '@ember/component';
import Controller from '@ember/controller';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';

function paragraph(text: string): HTMLElement {
  let element = document.createElement('p');
  element.textContent = text;
  return element;
}

moduleFor(
  'GXT a destroyed application instance removes what it rendered',
  class extends ApplicationTestCase {
    async ['@test the application leaves its root element, which keeps its other nodes'](
      assert: QUnit['assert']
    ) {
      let rootElement = this.element!;
      let before = rootElement.appendChild(paragraph('before'));
      this.add('template:application', precompileTemplate('<main>app:{{outlet}}</main>'));
      this.add('template:index', precompileTemplate('index'));

      await this.visit('/');
      let after = rootElement.appendChild(paragraph('after'));
      assert.strictEqual(rootElement.textContent, 'beforeapp:indexafter', 'rendered');

      runDestroy(this.applicationInstance);

      assert.strictEqual(rootElement.textContent, 'beforeafter', 'the application is gone');
      assert.strictEqual(rootElement.querySelector('main'), null, 'its elements are removed');
      assert.deepEqual(Array.from(rootElement.children), [before, after], 'the other nodes stay');
      assert.true(rootElement.isConnected, 'the root element stays');
    }

    async ['@test the application leaves its root element after a transition'](
      assert: QUnit['assert']
    ) {
      let rootElement = this.element!;
      this.add('template:application', precompileTemplate('<main>app:{{outlet}}</main>'));
      this.add('template:index', precompileTemplate('index'));
      this.add('template:other', precompileTemplate('other'));
      this.router.map(function (this: any) {
        this.route('other');
      });

      await this.visit('/');
      await this.visit('/other');
      assert.strictEqual(rootElement.textContent, 'app:other', 'rendered');

      runDestroy(this.applicationInstance);

      assert.strictEqual(rootElement.childNodes.length, 0, 'the application is gone');
      assert.true(rootElement.isConnected, 'the root element stays');
    }

    async ['@test the application leaves its root element with the nodes its updates rendered'](
      assert: QUnit['assert']
    ) {
      class ApplicationController extends Controller {
        banner = false;
      }
      let rootElement = this.element!;
      this.add('controller:application', ApplicationController);
      this.add(
        'template:application',
        precompileTemplate('{{#if this.banner}}<b>banner:</b>{{/if}}<main>app:{{outlet}}</main>')
      );
      this.add('template:index', precompileTemplate('index'));

      await this.visit('/');
      let controller = this.applicationInstance!.lookup(
        'controller:application'
      ) as ApplicationController;
      runTask(() => set(controller, 'banner', true));
      assert.strictEqual(rootElement.textContent, 'banner:app:index', 'rendered');

      runDestroy(this.applicationInstance);

      assert.strictEqual(rootElement.childNodes.length, 0, 'the application is gone');
    }
  }
);

moduleFor(
  'GXT a destroyed classic root component removes what it rendered',
  class extends RenderingTestCase {
    // Appends a classic component that renders `<i>root</i>` to the test's
    // element, between two nodes it did not render.
    appendRoot(attrs: Record<string, unknown>) {
      let element = this.element;
      let before = element.appendChild(paragraph('before'));
      this.owner.register('template:-top-level', precompileTemplate('<i>root</i>'));
      this.owner.register(
        'component:-top-level',
        ClassicComponent.extend({ layoutName: '-top-level' }, attrs)
      );
      this.component = this.owner.lookup('component:-top-level');
      runAppend(this.component);
      let after = element.appendChild(paragraph('after'));
      this.assert.strictEqual(element.textContent, 'beforerootafter', 'rendered');
      return [before, after];
    }

    // `renderer.remove(component)` is what the `destroy` of a rendered
    // component calls (views/lib/views/states.ts): it destroys the component's
    // root.
    ['@test a tagless root component removed from its renderer leaves the element it was appended to']() {
      expectClassicComponentDeprecation();
      let others = this.appendRoot({ tagName: '' });

      runTask(() => this.renderer.remove(this.component));

      this.assert.strictEqual(this.element.textContent, 'beforeafter', 'the component is gone');
      this.assert.deepEqual(Array.from(this.element.children), others, 'the other nodes stay');
    }

    ['@test the element of a root component removed from its renderer leaves the element it was appended to']() {
      expectClassicComponentDeprecation();
      let others = this.appendRoot({ tagName: 'section' });
      this.assert.strictEqual(this.element.querySelectorAll('section').length, 1, 'has an element');

      runTask(() => this.renderer.remove(this.component));

      this.assert.strictEqual(this.element.textContent, 'beforeafter', 'the component is gone');
      this.assert.deepEqual(Array.from(this.element.children), others, 'the other nodes stay');
    }

    ['@test a root component leaves with the owner that rendered it']() {
      expectClassicComponentDeprecation();
      let others = this.appendRoot({ tagName: 'section' });

      runDestroy(this.owner);

      this.assert.strictEqual(this.element.textContent, 'beforeafter', 'the component is gone');
      this.assert.deepEqual(Array.from(this.element.children), others, 'the other nodes stay');
    }
  }
);
