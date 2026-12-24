import type { PlatformTrustedHTML, SimpleElement } from '@glimmer/interfaces';
import { castToSimple } from '@glimmer/debug-util';
import { NodeDOMTreeConstruction } from '@glimmer/node';
import {
  JitRenderDelegate,
  NodeJitRenderDelegate,
  RenderTest,
  toInnerHTML,
} from '@glimmer-workspace/integration-tests';
import createHTMLDocument from '@simple-dom/document';

import { module } from './support';

interface TrustedTypesGlobal {
  // Missing in browsers that do not implement Trusted Types; the tests do not run there.
  trustedTypes?: {
    createPolicy(
      name: string,
      rules: { createHTML: (input: string) => string }
    ): { createHTML(input: string): PlatformTrustedHTML };
  };
}

class FrameRenderTest extends RenderTest {
  constructor(doc: Document) {
    super(new JitRenderDelegate({ doc }));
    this.element = castToSimple(doc.body);
  }
}

/** Renders with simple-dom and without interaction, as FastBoot does on the server. */
class ServerRenderTest extends RenderTest {
  constructor() {
    super(new NodeJitRenderDelegate());
  }

  get root(): SimpleElement {
    return this.element;
  }
}

module('Trusted Types', (hooks) => {
  let frame: HTMLIFrameElement | undefined;
  let renderTest: RenderTest | undefined;

  function teardown() {
    renderTest?.teardownDelegate();
    frame?.remove();
    renderTest = frame = undefined;
  }

  hooks.afterEach(teardown);

  /**
   * Renders into a frame that enforces Trusted Types, where insertAdjacentHTML takes a
   * TrustedHTML and throws for a string. The test page itself cannot enforce them, since
   * QUnit assigns strings to innerHTML.
   */
  async function enforcing() {
    teardown();
    frame = document.createElement('iframe');
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="require-trusted-types-for 'script'">`;
    let loaded = new Promise((resolve) => frame!.addEventListener('load', resolve, { once: true }));
    document.body.append(frame);
    await loaded;

    let win = frame.contentWindow as unknown as TrustedTypesGlobal;
    let body = frame.contentDocument!.body;
    renderTest = new FrameRenderTest(frame.contentDocument!);
    let policy = win.trustedTypes?.createPolicy('test', { createHTML: (input) => input });

    return { renderTest, body, policy };
  }

  /** A policy of the test page itself, which does not enforce Trusted Types. */
  function pagePolicy() {
    return (globalThis as TrustedTypesGlobal).trustedTypes?.createPolicy('test', {
      createHTML: (input) => input,
    });
  }

  hooks.test('{{{}}} renders a TrustedHTML where Trusted Types are enforced', async (assert) => {
    let { renderTest, body, policy } = await enforcing();
    if (!policy) return assert.expect(0);

    renderTest.render(
      '<p>{{{this.html}}}</p><p>{{{this.html}}}<i></i></p><p>{{{this.html}}}!</p>',
      {
        html: policy.createHTML('<b>hi</b>'),
      }
    );
    assert.strictEqual(body.innerHTML, '<p><b>hi</b></p><p><b>hi</b><i></i></p><p><b>hi</b>!</p>');

    renderTest.rerender({ html: policy.createHTML('<b>bye</b>') });
    assert.strictEqual(
      body.innerHTML,
      '<p><b>bye</b></p><p><b>bye</b><i></i></p><p><b>bye</b>!</p>',
      'at the end of the parent, before an element, and before a text node'
    );
  });

  hooks.test('{{{}}} renders an empty TrustedHTML like an empty string', async (assert) => {
    let { renderTest, body, policy } = await enforcing();
    if (!policy) return assert.expect(0);

    renderTest.render('<p>{{{this.html}}}</p>', { html: policy.createHTML('') });
    assert.strictEqual(body.innerHTML, '<p><!----></p>');
  });

  hooks.test(
    '{{{}}} still gives strings and htmlSafe strings to the DOM as strings',
    async (assert) => {
      let { renderTest, body, policy } = await enforcing();
      if (!policy) return assert.expect(0);

      // The message differs between browsers, and the error is a TypeError of the frame's realm.
      let isTypeError = (error: Error) => error.name === 'TypeError';

      assert.throws(() => renderTest.render('{{{this.html}}}', { html: '<b>hi</b>' }), isTypeError);
      assert.strictEqual(body.querySelector('b'), null);

      ({ renderTest, body } = await enforcing());
      assert.throws(
        () => renderTest.render('{{{this.html}}}', { html: { toHTML: () => '<b>hi</b>' } }),
        isTypeError
      );
      assert.strictEqual(body.querySelector('b'), null);
    }
  );

  hooks.test('{{}} and style={{}} still stringify a TrustedHTML', async (assert) => {
    let { renderTest, body, policy } = await enforcing();
    if (!policy) return assert.expect(0);

    renderTest.render('<p style={{this.css}}>{{this.html}}</p>', {
      css: policy.createHTML('color: red'),
      html: policy.createHTML('<b>hi</b>'),
    });
    assert.strictEqual(body.innerHTML, '<p style="color: red">&lt;b&gt;hi&lt;/b&gt;</p>');
  });

  hooks.test('NodeDOMTreeConstruction writes a TrustedHTML as its markup', (assert) => {
    let policy = pagePolicy();
    if (!policy) return assert.expect(0);

    let doc = createHTMLDocument();
    let parent = doc.createElement('div');
    new NodeDOMTreeConstruction(doc).insertHTMLBefore(parent, null, policy.createHTML('<b>hi</b>'));
    assert.strictEqual(toInnerHTML(parent), '<b>hi</b>');
    assert.strictEqual(typeof parent.firstChild?.nodeValue, 'string');
  });

  hooks.test('{{{}}} stringifies a TrustedHTML when the render is not interactive', (assert) => {
    let policy = pagePolicy();
    if (!policy) return assert.expect(0);

    let serverTest = new ServerRenderTest();
    renderTest = serverTest;
    serverTest.render('<p>{{{this.html}}}</p>', { html: policy.createHTML('<b>hi</b>') });
    assert.strictEqual(toInnerHTML(serverTest.root), '<p><b>hi</b></p>');
    assert.strictEqual(typeof serverTest.root.firstChild?.firstChild?.nodeValue, 'string');
  });
});
