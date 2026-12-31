import { precompile } from '@glimmer/compiler';
import { NS_MATHML, NS_SVG, NS_XLINK } from '@glimmer/constants';
import { NodeDOMTreeConstruction } from '@glimmer/node';

import { blockStack } from '../dom/blocks';
import { toInnerHTML } from '../dom/simple-utils';
import { AbstractNodeTest } from '../modes/node/env';
import { withRoot } from '../markers';
import { RenderTest } from '../render-test';
import { test } from '../test-decorator';
import { strip } from '../test-helpers/strings';

export class DOMHelperTests extends AbstractNodeTest {
  static suiteName = 'Server-side rendering in Node.js (normal)';

  @test
  'can instantiate NodeDOMTreeConstruction without a document'() {
    // this emulates what happens in Ember when using `App.visit('/', { shouldRender: false });`

    let helper = new NodeDOMTreeConstruction(null as any);

    this.assert.ok(!!helper, 'helper was instantiated without errors');
  }

  @test
  'preserves SVG and MathML element namespaces'() {
    let helper = new NodeDOMTreeConstruction(null);

    let svg = helper.createElement('svg');
    let animate = helper.createElement('animate', svg);
    let math = helper.createElement('math');
    let mtext = helper.createElement('mtext', math);

    this.assert.strictEqual(svg.namespaceURI, NS_SVG);
    this.assert.strictEqual(animate.namespaceURI, NS_SVG);
    this.assert.strictEqual(math.namespaceURI, NS_MATHML);
    this.assert.strictEqual(mtext.namespaceURI, NS_MATHML);
  }

  @test
  'preserves attribute namespaces'() {
    let helper = new NodeDOMTreeConstruction(null);
    let svg = helper.createElement('svg');

    helper.setAttribute(svg, 'xlink:href', 'javascript:test()', NS_XLINK);

    let attribute = Array.from(svg.attributes).find((attr) => attr.name === 'xlink:href');

    this.assert.ok(attribute);
    this.assert.strictEqual(attribute.namespaceURI, NS_XLINK);
  }
}

export class CompilationTests extends RenderTest {
  static suiteName = 'Id generation';

  @test
  'generates id in node'() {
    let template = precompile('hello');
    let obj = JSON.parse(template);
    this.assert.strictEqual(obj.id, 'G0ggkEjw', 'short sha of template source');
    template = precompile('hello', { meta: { moduleName: 'template/hello' } });
    obj = JSON.parse(template);
    this.assert.strictEqual(obj.id, '4vC0bnaR', 'short sha of template source and meta');
  }
}

export class SerializedDOMHelperTests extends DOMHelperTests {
  static override suiteName = 'Server-side rendering in Node.js (serialize)';

  @test
  'modifiers do not run in a serialize render'() {
    let installs: string[] = [];

    this.registerModifier(
      'probe',
      class {
        didInsertElement() {
          installs.push('install');
        }
      }
    );

    this.render('<div {{probe}}>content</div>');
    this.assert.deepEqual(installs, [], 'the modifier did not run');
  }

  @test
  'The compiler can handle unescaped HTML'() {
    this.render('<div>{{{this.title}}}</div>', { title: '<strong>hello</strong>' });
    let b = blockStack();
    this.assertHTML(strip`
      <div>
        ${b(1)}
        <!--%glmr%-->
        <strong>hello</strong>
        <!--%glmr%-->
        ${b(1)}
      </div>
    `);
  }

  @test
  'Unescaped helpers render correctly'() {
    this.registerHelper('testing-unescaped', (params) => params[0]);
    this.render('{{{testing-unescaped "<span>hi</span>"}}}');
    let b = blockStack();
    this.assertHTML(strip`
      ${b(1)}
      <!--%glmr%-->
      <span>hi</span>
      <!--%glmr%-->
      ${b(1)}
    `);
  }

  @test
  'Null literals do not have representation in DOM'() {
    this.render('{{null}}');
    this.assertHTML(strip`<!--% %-->`);
  }

  @test
  'Elements inside a yielded block'() {
    this.render('{{#if true}}<div id="test">123</div>{{/if}}');
    let b = blockStack();
    this.assertHTML(strip`
      ${b(1)}
      <div id=\"test\">123</div>
      ${b(1)}
    `);
  }

  @test
  'A simple block helper can return text'() {
    this.render('{{#if true}}test{{else}}not shown{{/if}}');
    let b = blockStack();
    this.assertHTML(strip`
      ${b(1)}
      test
      ${b(1)}
    `);
  }

  override assertHTML(html: string) {
    let b = blockStack();
    let serialized = toInnerHTML(this.element);
    this.assert.strictEqual(serialized, withRoot(`${b(0)}${html}${b(0)}`));
  }
}

export class InteractiveSerializedDOMHelperTests extends AbstractNodeTest {
  static suiteName = 'Interactive server-side rendering in Node.js (serialize)';

  @test
  'modifiers run in an interactive serialize render'() {
    let steps: string[] = [];

    this.registerModifier(
      'probe',
      class {
        didInsertElement() {
          steps.push('install');
        }
      }
    );

    this.render('<div {{probe}}>content</div>');

    let b = blockStack();
    this.assertHTML(withRoot(`${b(0)}<div>content</div>${b(0)}`));
    this.assert.deepEqual(steps, ['install'], 'the modifier ran one time');
  }
}
