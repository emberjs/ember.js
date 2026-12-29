import { tracked } from '@glimmer/tracking';
import type { SimpleElement } from '@glimmer/interfaces';
import { NS_SVG } from '@glimmer/constants';
import { castToBrowser, expect } from '@glimmer/debug-util';
import { normalizeProperty } from '@glimmer/runtime';
import {
  assertingElement,
  hasAttribute,
  jitSuite,
  RenderTest,
  test,
} from '@glimmer-workspace/integration-tests';

export class AttributesTests extends RenderTest {
  static suiteName = 'Attributes';

  protected readDOMAttr(attr: string, element = this.element.firstChild as SimpleElement) {
    const isSVG = element.namespaceURI === NS_SVG;
    const { type, normalized } = normalizeProperty(element, attr);

    if (isSVG) {
      return element.getAttribute(normalized);
    }

    if (type === 'attr') {
      return element.getAttribute(normalized);
    }

    return (element as any)[normalized];
  }

  protected nativeValueForElementProperty<
    T extends keyof HTMLElementTagNameMap,
    P extends keyof HTMLElementTagNameMap[T],
  >(tagName: T, property: P, value: HTMLElementTagNameMap[T][P]) {
    const element = document.createElement<T>(tagName);
    element[property] = value;
    return element[property];
  }

  @test
  'helpers shadow self'() {
    this.registerHelper('foo', () => {
      return 'hello';
    });

    this.render('<div data-test="{{foo}}"></div>', { foo: 'bye' });
    this.assertHTML('<div data-test="hello"></div>');
    this.assertStableRerender();

    this.rerender({ foo: 'bar' });
    this.assertHTML('<div data-test="hello"></div>');
    this.assertStableNodes();

    this.rerender({ foo: 'bye' });
    this.assertHTML('<div data-test="hello"></div>');
    this.assertStableNodes();
  }

  @test
  'disable updates properly'() {
    this.render('<input disabled={{this.enabled}} />', { enabled: true });
    this.assertHTML('<input disabled />');
    this.assertStableRerender();

    this.rerender({ enabled: false });
    this.assertHTML('<input />');
    this.assertStableNodes();

    this.rerender({ enabled: 'wat' });
    this.assertHTML('<input disabled />');
    this.assertStableNodes();

    this.rerender({ enabled: null });
    this.assertHTML('<input />');
    this.assertStableNodes();

    this.rerender({ enabled: true });
    this.assertHTML('<input disabled />');
    this.assertStableNodes();

    this.rerender({ enabled: undefined });
    this.assertHTML('<input />');
    this.assertStableNodes();

    this.rerender({ enabled: true });
    this.assertHTML('<input disabled />');
    this.assertStableNodes();
  }

  @test
  'Quoted disabled is always disabled if a not-null, not-undefined value is given'() {
    this.render('<input disabled="{{this.enabled}}" />', { enabled: true });
    this.assertHTML('<input disabled />');
    this.assertStableRerender();

    this.rerender({ enabled: false });
    this.assertHTML('<input disabled />');
    this.assertStableNodes();

    this.rerender({ enabled: 'wat' });
    this.assertHTML('<input disabled />');
    this.assertStableNodes();

    this.rerender({ enabled: null });
    this.assertHTML('<input />');
    this.assertStableNodes();

    this.rerender({ enabled: true });
    this.assertHTML('<input disabled />');
    this.assertStableNodes();

    this.rerender({ enabled: undefined });
    this.assertHTML('<input />');
    this.assertStableNodes();

    this.rerender({ enabled: true });
    this.assertHTML('<input disabled />');
    this.assertStableNodes();
  }

  @test
  'disabled without an explicit value is truthy'() {
    this.render('<input disabled />');
    this.assertHTML('<input disabled />');
    this.assert.ok(this.readDOMAttr('disabled'));

    this.assertStableRerender();
    this.assert.ok(this.readDOMAttr('disabled'));
  }

  @test
  'div[href] is not marked as unsafe'() {
    this.render('<div href="{{this.foo}}"></div>', { foo: 'javascript:foo()' });
    this.assertHTML('<div href="javascript:foo()"></div>');
    this.assertStableRerender();

    this.rerender({ foo: 'example.com' });
    this.assertHTML('<div href="example.com"></div>');
    this.assertStableNodes();

    this.rerender({ foo: 'javascript:foo()' });
    this.assertHTML('<div href="javascript:foo()"></div>');
    this.assertStableNodes();
  }

  @test
  'triple curlies in attribute position'() {
    this.render('<div data-bar="bar" data-foo={{{this.rawString}}}>Hello</div>', {
      rawString: 'TRIPLE',
    });
    this.assertHTML('<div data-foo="TRIPLE" data-bar="bar">Hello</div>');
    this.assertStableRerender();

    this.rerender({ rawString: 'DOUBLE' });
    this.assertHTML('<div data-foo="DOUBLE" data-bar="bar">Hello</div>');
    this.assertStableNodes();

    this.rerender({ rawString: 'TRIPLE' });
    this.assertHTML('<div data-foo="TRIPLE" data-bar="bar">Hello</div>');
    this.assertStableNodes();
  }

  @test
  'can read attributes'() {
    this.render('<div data-bar="bar"></div>');
    this.assert.strictEqual(this.readDOMAttr('data-bar'), 'bar');
    this.assertStableRerender();
  }

  @test
  'can read attributes from namespace elements'() {
    this.render('<svg viewBox="0 0 0 0"></svg>');
    this.assert.strictEqual(this.readDOMAttr('viewBox'), '0 0 0 0');
    this.assertStableRerender();
  }

  @test
  'can read properties'() {
    this.render('<input value="gnargnar" />');
    this.assert.strictEqual(this.readDOMAttr('value'), 'gnargnar');
    this.assertStableRerender();
  }

  @test
  'can read the form attribute'() {
    this.render('<button form="gnargnar" />');
    this.assert.strictEqual(this.readDOMAttr('form'), 'gnargnar');
    this.assertStableRerender();
  }

  @test
  'can set attributes on form properties'() {
    this.render('<form id={{this.foo}}></form><output form={{this.foo}}></output>', { foo: 'bar' });

    const outputElement = assertingElement(this.element.lastChild);

    this.assert.ok(hasAttribute(outputElement, 'form'));
    this.assert.strictEqual(this.readDOMAttr('form', outputElement), 'bar');

    this.assertStableRerender();
    this.assertStableNodes();
  }

  @test
  'handles null input values'() {
    this.render('<input value={{this.isNull}} />', { isNull: null });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableRerender();

    this.rerender({ isNull: 'hey' });
    this.assert.strictEqual(this.readDOMAttr('value'), 'hey');
    this.assertStableNodes();

    this.rerender({ isNull: null });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableNodes();
  }

  @test
  'handles undefined input values'() {
    this.render('<input value={{this.isUndefined}} />', { isUndefined: null });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableRerender();

    this.rerender({ isUndefined: 'hey' });
    this.assert.strictEqual(this.readDOMAttr('value'), 'hey');
    this.assertStableNodes();

    this.rerender({ isUndefined: null });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableNodes();
  }

  @test
  'handles undefined `toString` input values'() {
    const obj = Object.create(null);
    this.render('<input value={{this.obj}} />', { obj });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableRerender();

    this.rerender({ obj: 'hello' });
    this.assert.strictEqual(this.readDOMAttr('value'), 'hello');
    this.assertStableNodes();

    this.rerender({ obj });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableNodes();
  }

  @test
  'handles successive updates to the same value'() {
    class Model {
      @tracked value = '';
    }

    const model = new Model();

    this.render('<input value={{this.model.value}} />', { model });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableRerender();

    const inputElement = castToBrowser(
      expect(this.element.firstChild, 'expected input to exist'),
      'input'
    );

    inputElement.value = 'bar';
    this.assert.strictEqual(this.readDOMAttr('value'), 'bar');

    model.value = 'foo';
    this.rerender();
    this.assert.strictEqual(this.readDOMAttr('value'), 'foo');
    this.assertStableNodes();

    inputElement.value = 'bar';
    this.assert.strictEqual(this.readDOMAttr('value'), 'bar');

    model.value = 'foo';
    this.rerender();
    this.assert.strictEqual(this.readDOMAttr('value'), 'foo');
    this.assertStableNodes();
  }

  @test
  'input[checked] prop updates when set to undefined'() {
    this.registerHelper('if', (params) => {
      if (params[0]) {
        return params[1];
      } else {
        return params[2];
      }
    });

    this.render('<input checked={{if this.foo true undefined}} />', { foo: true });
    this.assert.strictEqual(this.readDOMAttr('checked'), true);
    this.assertStableRerender();

    this.rerender({ foo: false });
    this.assert.strictEqual(this.readDOMAttr('checked'), false);
    this.assertStableNodes();

    this.rerender({ foo: true });
    this.assert.strictEqual(this.readDOMAttr('checked'), true);
    this.assertStableNodes();
  }

  @test
  'input[checked] prop updates when set to null'() {
    this.render('<input checked={{this.foo}} />', { foo: true });
    this.assert.strictEqual(this.readDOMAttr('checked'), true);
    this.assertStableRerender();

    this.rerender({ foo: null });
    this.assert.strictEqual(this.readDOMAttr('checked'), false);
    this.assertStableNodes();

    this.rerender({ foo: true });
    this.assert.strictEqual(this.readDOMAttr('checked'), true);
    this.assertStableNodes();
  }

  @test
  'select[value] prop updates when set to undefined'() {
    // setting `select[value]` only works after initial render, just use
    this.render(
      '<select value={{this.foo}}><option></option><option value="us" selected>us</option></select>',
      { foo: undefined }
    );
    this.assert.strictEqual(this.readDOMAttr('value'), 'us');
    this.assertStableRerender();

    // now setting the `value` property will have an effect
    this.rerender({ foo: null });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableNodes();

    this.rerender({ foo: 'us' });
    this.assert.strictEqual(this.readDOMAttr('value'), 'us');
    this.assertStableNodes();
  }

  @test
  'progress[value] and progress[max] are removed when set to undefined or null'() {
    this.render('<progress value={{this.value}} max={{this.max}}></progress>', {
      value: 50,
      max: 100,
    });
    this.assertHTML('<progress value="50" max="100"></progress>');
    this.assertStableRerender();

    this.rerender({ value: undefined });
    this.assertHTML('<progress max="100"></progress>');
    this.assertStableNodes();

    this.rerender({ value: 0.5, max: undefined });
    this.assertHTML('<progress value="0.5"></progress>');
    this.assertStableNodes();

    this.rerender({ value: null, max: null });
    this.assertHTML('<progress></progress>');
    this.assertStableNodes();

    this.rerender({ value: 0, max: 10 });
    this.assertHTML('<progress value="0" max="10"></progress>');
    this.assertStableNodes();
  }

  @test
  'meter attributes are removed when set to undefined'() {
    this.render(
      '<meter value={{this.n}} min={{this.n}} max={{this.n}} low={{this.n}} high={{this.n}} optimum={{this.n}}></meter>',
      { n: 5 }
    );
    this.assertHTML('<meter value="5" min="5" max="5" low="5" high="5" optimum="5"></meter>');
    this.assertStableRerender();

    this.rerender({ n: undefined });
    this.assertHTML('<meter></meter>');
    this.assertStableNodes();

    this.rerender({ n: 1 });
    this.assertHTML('<meter value="1" min="1" max="1" low="1" high="1" optimum="1"></meter>');
    this.assertStableNodes();
  }

  @test
  'input[size] is removed when set to undefined or null'() {
    this.render('<input size={{this.size}} />', { size: 10 });
    this.assertHTML('<input size="10" />');
    this.assertStableRerender();

    this.rerender({ size: undefined });
    this.assertHTML('<input />');
    this.assertStableNodes();

    this.rerender({ size: 5 });
    this.assertHTML('<input size="5" />');
    this.assertStableNodes();

    this.rerender({ size: null });
    this.assertHTML('<input />');
    this.assertStableNodes();
  }

  @test
  'handles empty string textarea values'() {
    this.render('<textarea value={{this.name}} />', { name: '' });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableRerender();

    this.rerender({ name: 'Alex' });
    this.assert.strictEqual(this.readDOMAttr('value'), 'Alex');
    this.assertStableNodes();

    this.rerender({ name: '' });
    this.assert.strictEqual(this.readDOMAttr('value'), '');
    this.assertStableNodes();
  }

  @test
  'handles empty string input placeholders'() {
    this.render('<input type="text" placeholder={{this.name}} />', { name: '' });
    this.assert.strictEqual(this.readDOMAttr('placeholder'), '');
    this.assertStableRerender();

    this.rerender({ name: 'Alex' });
    this.assert.strictEqual(this.readDOMAttr('placeholder'), 'Alex');

    this.rerender({ name: '' });
    this.assert.strictEqual(this.readDOMAttr('placeholder'), '');
    this.assertStableNodes();
  }

  @test
  'type attribute can be set to non-valid type'() {
    this.render('<input type="yolo" />');
    this.assert.strictEqual(this.readDOMAttr('type'), 'text');
    this.assertStableRerender();

    this.rerender();
    this.assertStableNodes();
  }

  @test
  'does not set undefined attributes'() {
    this.render('<div data-foo={{this.isUndefined}} /><div data-foo={{this.isNotUndefined}} />', {
      isUndefined: undefined,
      isNotUndefined: 'hello',
    });

    const firstElement = assertingElement(this.element.firstChild);
    const secondElement = assertingElement(this.element.lastChild);

    this.assert.notOk(hasAttribute(firstElement, 'data-foo'));
    this.assert.ok(hasAttribute(secondElement, 'data-foo'));
    this.assert.strictEqual(this.readDOMAttr('data-foo', secondElement), 'hello');
    this.assertStableRerender();

    this.rerender({ isUndefined: 'hey', isNotUndefined: 'hello' });
    this.assert.ok(hasAttribute(firstElement, 'data-foo'));
    this.assert.ok(hasAttribute(secondElement, 'data-foo'));
    this.assert.strictEqual(this.readDOMAttr('data-foo', firstElement), 'hey');
    this.assert.strictEqual(this.readDOMAttr('data-foo', secondElement), 'hello');
    this.assertStableNodes();

    this.rerender({ isUndefined: 'hey', isNotUndefined: 'world' });
    this.assert.ok(hasAttribute(firstElement, 'data-foo'));
    this.assert.ok(hasAttribute(secondElement, 'data-foo'));
    this.assert.strictEqual(this.readDOMAttr('data-foo', firstElement), 'hey');
    this.assert.strictEqual(this.readDOMAttr('data-foo', secondElement), 'world');
    this.assertStableNodes();

    this.rerender({ isUndefined: undefined, isNotUndefined: 'hello' });
    this.assert.notOk(hasAttribute(firstElement, 'data-foo'));
    this.assert.ok(hasAttribute(secondElement, 'data-foo'));
    this.assert.strictEqual(this.readDOMAttr('data-foo', secondElement), 'hello');
    this.assertStableNodes();
  }

  @test
  'does not set null attributes'() {
    this.render('<div data-foo={{this.isNull}} /><div data-foo={{this.isNotNull}} />', {
      isNull: null,
      isNotNull: 'hello',
    });

    const firstElement = assertingElement(this.element.firstChild);
    const secondElement = assertingElement(this.element.lastChild);

    this.assert.notOk(hasAttribute(firstElement, 'data-foo'));
    this.assert.ok(hasAttribute(secondElement, 'data-foo'));
    this.assert.strictEqual(this.readDOMAttr('data-foo', secondElement), 'hello');
    this.assertHTML('<div></div><div data-foo="hello" />');
    this.assertStableRerender();

    this.rerender({ isNull: 'hey', isNotNull: 'hello' });
    this.assert.ok(hasAttribute(firstElement, 'data-foo'));
    this.assert.ok(hasAttribute(secondElement, 'data-foo'));
    this.assert.strictEqual(this.readDOMAttr('data-foo', firstElement), 'hey');
    this.assert.strictEqual(this.readDOMAttr('data-foo', secondElement), 'hello');
    this.assertHTML('<div data-foo="hey"></div><div data-foo="hello" />');
    this.assertStableNodes();

    this.rerender({ isNull: 'hey', isNotNull: 'world' });
    this.assert.ok(hasAttribute(firstElement, 'data-foo'));
    this.assert.ok(hasAttribute(secondElement, 'data-foo'));
    this.assert.strictEqual(this.readDOMAttr('data-foo', firstElement), 'hey');
    this.assert.strictEqual(this.readDOMAttr('data-foo', secondElement), 'world');
    this.assertHTML('<div data-foo="hey"></div><div data-foo="world" />');
    this.assertStableNodes();

    this.rerender({ isNull: undefined, isNotNull: 'hello' });
    this.assert.notOk(hasAttribute(firstElement, 'data-foo'));
    this.assert.ok(hasAttribute(secondElement, 'data-foo'));
    this.assert.strictEqual(this.readDOMAttr('data-foo', secondElement), 'hello');
    this.assertHTML('<div></div><div data-foo="hello" />');
    this.assertStableNodes();
  }

  @test
  'does not set undefined properties initially'() {
    this.render('<div title={{this.isUndefined}} /><div title={{this.isNotUndefined}} />', {
      isUndefined: undefined,
      isNotUndefined: 'hello',
    });

    const firstElement = assertingElement(this.element.firstChild);
    const secondElement = assertingElement(this.element.lastChild);

    this.assert.notOk(hasAttribute(firstElement, 'title'));
    this.assert.strictEqual(this.readDOMAttr('title', secondElement), 'hello');
    this.assertHTML('<div></div><div title="hello"></div>');
    this.assertStableRerender();

    this.rerender({ isUndefined: 'hey', isNotUndefined: 'hello' });
    this.assert.strictEqual(this.readDOMAttr('title', firstElement), 'hey');
    this.assert.strictEqual(this.readDOMAttr('title', secondElement), 'hello');
    this.assertHTML('<div title="hey"></div><div title="hello"></div>');
    this.assertStableNodes();

    this.rerender({ isUndefined: 'hey', isNotUndefined: 'world' });
    this.assert.strictEqual(this.readDOMAttr('title', firstElement), 'hey');
    this.assert.strictEqual(this.readDOMAttr('title', secondElement), 'world');
    this.assertHTML('<div title="hey"></div><div title="world"></div>');
    this.assertStableNodes();

    this.rerender({ isUndefined: undefined, isNotUndefined: 'hello' });
    this.assert.strictEqual(this.readDOMAttr('title', secondElement), 'hello');
    this.assert.strictEqual(this.readDOMAttr('title', firstElement), '');
    this.assert.strictEqual(
      this.readDOMAttr('title', firstElement),
      this.nativeValueForElementProperty('div', 'title', '')
    );
    this.assertHTML('<div></div><div title="hello"></div>');
  }

  @test
  'does not set null properties initially'() {
    this.render('<div title={{this.isNull}} /><div title={{this.isNotNull}} />', {
      isNull: undefined,
      isNotNull: 'hello',
    });

    const firstElement = assertingElement(this.element.firstChild);
    const secondElement = assertingElement(this.element.lastChild);

    this.assert.notOk(hasAttribute(firstElement, 'title'));
    this.assert.strictEqual(this.readDOMAttr('title', secondElement), 'hello');
    this.assertHTML('<div></div><div title="hello"></div>');
    this.assertStableRerender();

    this.rerender({ isNull: 'hey', isNotNull: 'hello' });
    this.assert.strictEqual(this.readDOMAttr('title', firstElement), 'hey');
    this.assert.strictEqual(this.readDOMAttr('title', secondElement), 'hello');
    this.assertHTML('<div title="hey"></div><div title="hello"></div>');
    this.assertStableNodes();

    this.rerender({ isNull: 'hey', isNotNull: 'world' });
    this.assert.strictEqual(this.readDOMAttr('title', firstElement), 'hey');
    this.assert.strictEqual(this.readDOMAttr('title', secondElement), 'world');
    this.assertHTML('<div title="hey"></div><div title="world"></div>');
    this.assertStableNodes();

    this.rerender({ isNull: undefined, isNotNull: 'hello' });
    this.assert.strictEqual(this.readDOMAttr('title', secondElement), 'hello');
    this.assert.strictEqual(this.readDOMAttr('title', firstElement), '');
    this.assert.strictEqual(
      this.readDOMAttr('title', firstElement),
      this.nativeValueForElementProperty('div', 'title', '')
    );
    this.assertHTML('<div></div><div title="hello"></div>');
  }

  @test
  'input list attribute updates properly'() {
    this.render('<input list="{{this.foo}}" />', { foo: 'bar' });
    this.assertHTML('<input list="bar" />');
    this.assertStableRerender();

    this.rerender({ foo: 'baz' });
    this.assertHTML('<input list="baz" />');
    this.assertStableNodes();

    this.rerender({ foo: 'bar' });
    this.assertHTML('<input list="bar" />');
    this.assertStableNodes();
  }

  @test
  'prefix attribute renders, updates, and removes properly'() {
    this.render('<div prefix={{this.foo}}></div>', { foo: 'og: https://ogp.me/ns#' });
    this.assertHTML('<div prefix="og: https://ogp.me/ns#"></div>');
    this.assert.strictEqual(this.readDOMAttr('prefix'), 'og: https://ogp.me/ns#');
    this.assertStableRerender();

    this.rerender({ foo: 'dc: http://purl.org/dc/terms/' });
    this.assertHTML('<div prefix="dc: http://purl.org/dc/terms/"></div>');
    this.assert.strictEqual(this.readDOMAttr('prefix'), 'dc: http://purl.org/dc/terms/');
    this.assertStableNodes();

    this.rerender({ foo: null });
    this.assertHTML('<div></div>');
    this.assert.strictEqual(this.readDOMAttr('prefix'), null);
    this.assertStableNodes();

    this.rerender({ foo: 'og: https://ogp.me/ns#' });
    this.assertHTML('<div prefix="og: https://ogp.me/ns#"></div>');
    this.assertStableNodes();

    this.rerender({ foo: undefined });
    this.assertHTML('<div></div>');
    this.assertStableNodes();
  }

  @test
  'prefix attribute works case-insensitively on any element'() {
    this.render('<span PREFIX={{this.foo}}></span>', { foo: 'og: https://ogp.me/ns#' });
    this.assertHTML('<span prefix="og: https://ogp.me/ns#"></span>');
    this.assert.strictEqual(this.readDOMAttr('PREFIX'), 'og: https://ogp.me/ns#');
    this.assertStableRerender();

    this.rerender({ foo: 'foaf: http://xmlns.com/foaf/0.1/' });
    this.assertHTML('<span prefix="foaf: http://xmlns.com/foaf/0.1/"></span>');
    this.assertStableNodes();
  }

  @test
  'autocorrect attribute renders, updates, and removes properly on textarea'() {
    this.render('<textarea autocorrect={{this.foo}}></textarea>', { foo: 'off' });
    this.assertHTML('<textarea autocorrect="off"></textarea>');
    this.assert.strictEqual(this.readDOMAttr('autocorrect'), 'off');
    this.assertStableRerender();

    this.rerender({ foo: 'on' });
    this.assertHTML('<textarea autocorrect="on"></textarea>');
    this.assert.strictEqual(this.readDOMAttr('autocorrect'), 'on');
    this.assertStableNodes();

    this.rerender({ foo: null });
    this.assertHTML('<textarea></textarea>');
    this.assert.strictEqual(this.readDOMAttr('autocorrect'), null);
    this.assertStableNodes();

    this.rerender({ foo: 'off' });
    this.assertHTML('<textarea autocorrect="off"></textarea>');
    this.assertStableNodes();

    this.rerender({ foo: undefined });
    this.assertHTML('<textarea></textarea>');
    this.assert.strictEqual(this.readDOMAttr('autocorrect'), null);
    this.assertStableNodes();
  }

  @test
  'autocorrect attribute renders on contenteditable div'() {
    this.render('<div contenteditable="true" autocorrect={{this.foo}}></div>', { foo: 'off' });
    this.assertHTML('<div contenteditable="true" autocorrect="off"></div>');
    this.assert.strictEqual(this.readDOMAttr('autocorrect'), 'off');
    this.assertStableRerender();
  }

  @test
  'autocorrect attribute works case-insensitively on any element'() {
    this.render('<div AUTOCORRECT={{this.foo}}></div>', { foo: 'off' });
    this.assertHTML('<div autocorrect="off"></div>');
    this.assert.strictEqual(this.readDOMAttr('AUTOCORRECT'), 'off');
    this.assertStableRerender();

    this.rerender({ foo: 'on' });
    this.assertHTML('<div autocorrect="on"></div>');
    this.assertStableNodes();
  }

  @test
  'normalizes lowercase dynamic properties correctly'() {
    this.render('<div tiTle={{this.foo}} />', { foo: 'bar' });
    this.assertHTML('<div title="bar" />');
    this.assertStableRerender();

    this.rerender({ foo: 'baz' });
    this.assertHTML('<div title="baz" />');
    this.assertStableNodes();

    this.rerender({ foo: 'bar' });
    this.assertHTML('<div title="bar" />');
    this.assertStableNodes();
  }

  @test
  'normalizes mix-case dynamic properties correctly'() {
    this.render('<svg viewBox={{this.foo}} />', { foo: '0 0 100 100' });
    this.assertHTML('<svg viewBox="0 0 100 100" />');
    this.assertStableRerender();

    this.rerender({ foo: '0 0 100 200' });
    this.assertHTML('<svg viewBox="0 0 100 200" />');
    this.assertStableNodes();

    this.rerender({ foo: '0 0 100 100' });
    this.assertHTML('<svg viewBox="0 0 100 100" />');
    this.assertStableNodes();
  }

  @test
  'svg a[href] marks javascript: protocol as unsafe'() {
    this.render('<svg><a href={{this.foo}}></a></svg>', { foo: 'javascript:foo()' });
    let anchor = (this.element.firstChild as SimpleElement).firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('href', anchor), 'unsafe:javascript:foo()');

    this.rerender({ foo: 'http://foo.bar' });
    this.assert.strictEqual(this.readDOMAttr('href', anchor), 'http://foo.bar');
  }

  @test
  'svg a[xlink:href] marks javascript: protocol as unsafe'() {
    this.render('<svg><a xlink:href={{this.foo}}></a></svg>', { foo: 'javascript:foo()' });
    let anchor = (this.element.firstChild as SimpleElement).firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('xlink:href', anchor), 'unsafe:javascript:foo()');

    this.rerender({ foo: 'http://foo.bar' });
    this.assert.strictEqual(this.readDOMAttr('xlink:href', anchor), 'http://foo.bar');
  }

  @test
  'math element [href] marks javascript: protocol as unsafe'() {
    this.render('<math><mtext href={{this.foo}}>x</mtext></math>', { foo: 'javascript:foo()' });
    let mtext = (this.element.firstChild as SimpleElement).firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('href', mtext), 'unsafe:javascript:foo()');

    this.rerender({ foo: 'http://foo.bar' });
    this.assert.strictEqual(this.readDOMAttr('href', mtext), 'http://foo.bar');

    this.rerender({ foo: 'javascript:foo()' });
    this.assert.strictEqual(this.readDOMAttr('href', mtext), 'unsafe:javascript:foo()');
  }

  @test
  'math element [xlink:href] marks javascript: protocol as unsafe'() {
    this.render('<math><mrow xlink:href={{this.foo}}></mrow></math>', { foo: 'javascript:foo()' });
    let mrow = (this.element.firstChild as SimpleElement).firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('xlink:href', mrow), 'unsafe:javascript:foo()');

    this.rerender({ foo: 'http://foo.bar' });
    this.assert.strictEqual(this.readDOMAttr('xlink:href', mrow), 'http://foo.bar');
  }

  @test
  'svg animate[to] and animate[from] mark javascript: protocol as unsafe'() {
    this.render(
      '<svg><a><animate attributeName="href" from={{this.foo}} to={{this.foo}} /></a></svg>',
      { foo: 'javascript:foo()' }
    );
    let animate = ((this.element.firstChild as SimpleElement).firstChild as SimpleElement)
      .firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('to', animate), 'unsafe:javascript:foo()');
    this.assert.strictEqual(this.readDOMAttr('from', animate), 'unsafe:javascript:foo()');

    this.rerender({ foo: 'http://foo.bar' });
    this.assert.strictEqual(this.readDOMAttr('to', animate), 'http://foo.bar');
    this.assert.strictEqual(this.readDOMAttr('from', animate), 'http://foo.bar');
  }

  @test
  'svg set[to] marks javascript: protocol as unsafe'() {
    this.render('<svg><a><set attributeName="href" to={{this.foo}} /></a></svg>', {
      foo: 'javascript:foo()',
    });
    let set = ((this.element.firstChild as SimpleElement).firstChild as SimpleElement)
      .firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('to', set), 'unsafe:javascript:foo()');

    this.rerender({ foo: 'http://foo.bar' });
    this.assert.strictEqual(this.readDOMAttr('to', set), 'http://foo.bar');

    this.rerender({ foo: 'javascript:foo()' });
    this.assert.strictEqual(this.readDOMAttr('to', set), 'unsafe:javascript:foo()');
  }

  @test
  'set[to] outside svg is not sanitized'() {
    this.render('<set attributeName="href" to={{this.foo}} />', { foo: 'javascript:foo()' });
    this.assert.strictEqual(this.readDOMAttr('to'), 'javascript:foo()');
  }

  @test
  'mtext[href] outside math is not sanitized'() {
    this.render('<mtext href={{this.foo}}>x</mtext>', { foo: 'javascript:foo()' });
    this.assert.strictEqual(this.readDOMAttr('href'), 'javascript:foo()');
  }

  @test
  'svg animate[values] marks each javascript: item as unsafe'() {
    this.render('<svg><a><animate attributeName="href" values={{this.foo}} /></a></svg>', {
      foo: '#top;javascript:foo()',
    });
    let animate = ((this.element.firstChild as SimpleElement).firstChild as SimpleElement)
      .firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('values', animate), '#top;unsafe:javascript:foo()');

    this.rerender({ foo: '#top; javascript:foo()' });
    this.assert.strictEqual(this.readDOMAttr('values', animate), '#top;unsafe: javascript:foo()');

    this.rerender({ foo: '#top;#bottom' });
    this.assert.strictEqual(this.readDOMAttr('values', animate), '#top;#bottom');
  }

  @test
  'svg animate[values] leaves values that are not urls alone'() {
    this.render('<svg><circle><animate attributeName="r" values={{this.foo}} /></circle></svg>', {
      foo: '0;10;0',
    });
    let animate = ((this.element.firstChild as SimpleElement).firstChild as SimpleElement)
      .firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('values', animate), '0;10;0');
  }

  @test
  'sanitized properties are removed when set to false'() {
    this.render(
      '<a href={{this.url}}></a><img src={{this.url}} /><form action={{this.url}}></form>',
      { url: false }
    );
    this.assertHTML('<a></a><img /><form></form>');
    this.assertStableRerender();

    this.rerender({ url: '/a' });
    this.assertHTML('<a href="/a"></a><img src="/a" /><form action="/a"></form>');
    this.assertStableNodes();

    this.rerender({ url: false });
    this.assertHTML('<a></a><img /><form></form>');
    this.assertStableNodes();
  }

  @test
  'sanitized attributes are removed when set to false'() {
    this.render(
      '<svg><a href={{this.foo}}><set attributeName="href" to={{this.foo}} /></a></svg><math><mtext href={{this.foo}}>x</mtext></math>',
      { foo: false }
    );
    let [svg, math] = [this.element.firstChild, this.element.lastChild] as SimpleElement[];
    let a = svg!.firstChild as SimpleElement;
    let set = a.firstChild as SimpleElement;
    let mtext = math!.firstChild as SimpleElement;

    let assertValue = (expected: string | null) => {
      this.assert.strictEqual(this.readDOMAttr('href', a), expected, 'svg a[href]');
      this.assert.strictEqual(this.readDOMAttr('to', set), expected, 'svg set[to]');
      this.assert.strictEqual(this.readDOMAttr('href', mtext), expected, 'mtext[href]');
    };

    assertValue(null);

    this.rerender({ foo: 'javascript:foo()' });
    assertValue('unsafe:javascript:foo()');

    this.rerender({ foo: false });
    assertValue(null);

    this.rerender({ foo: true });
    assertValue('');

    this.rerender({ foo: { toHTML: () => 'javascript:foo()' } });
    assertValue('javascript:foo()');
  }

  @test
  'marks data: urls as unsafe on iframe[src] and object[data]'() {
    this.render('<iframe src={{this.foo}}></iframe>', {
      foo: 'data:text/html,<script>alert(1)</script>',
    });
    this.assertHTML('<iframe src="unsafe:data:text/html,<script>alert(1)</script>"></iframe>');
    this.assertStableRerender();

    this.rerender({ foo: 'https://example.com/page' });
    this.assertHTML('<iframe src="https://example.com/page"></iframe>');
    this.assertStableNodes();
  }

  @test
  'object[data] marks data: and javascript: urls as unsafe but allows http'() {
    this.render('<object data={{this.foo}}></object>', {
      foo: 'data:text/html,<script>alert(1)</script>',
    });
    this.assertHTML('<object data="unsafe:data:text/html,<script>alert(1)</script>"></object>');

    this.rerender({ foo: 'javascript:foo()' });
    this.assertHTML('<object data="unsafe:javascript:foo()"></object>');

    // the allowed URL must be same-origin and actually loadable: Safari 15
    // hangs (and times out the BrowserStack run) when an <object> points at
    // unreachable cross-origin content
    let allowedUrl = new URL('/testem.js', window.location.href).href;
    this.rerender({ foo: allowedUrl });
    this.assertHTML(`<object data="${allowedUrl}"></object>`);
    this.assertStableNodes();
  }

  @test
  'marks javascript: protocol as unsafe on a camelCased url attribute'() {
    // `formAction` resolves to the DOM property, so the attribute name reaches
    // the sanitizer camelCased rather than as the lowercase `formaction`.
    this.render('<button formAction={{this.foo}}></button>', { foo: 'javascript:foo()' });
    let button = this.element.firstChild as SimpleElement;
    this.assert.strictEqual(this.readDOMAttr('formAction', button), 'unsafe:javascript:foo()');

    this.rerender({ foo: 'http://foo.bar/derp' });
    this.assert.strictEqual(this.readDOMAttr('formAction', button), 'http://foo.bar/derp');
  }
}

jitSuite(AttributesTests);

abstract class BoundValuesToSpecialAttributeTests extends RenderTest {
  protected abstract tag: string;
  protected abstract attr: string;
  protected isEmptyElement = false;
  protected selfClosing = true;

  @test
  'marks javascript: protocol as unsafe'() {
    this.render(this.tmplt('{{this.foo}}'), {
      foo: 'javascript:foo()',
    });
    this.assertHTML(this.tmplt('unsafe:javascript:foo()'));
    this.assertStableRerender();

    this.rerender({ foo: 'example.com' });
    this.assertHTML(this.tmplt('example.com'));
    this.assertStableNodes();

    this.rerender({ foo: 'javascript:foo()' });
    this.assertHTML(this.tmplt('unsafe:javascript:foo()'));
    this.assertStableNodes();
  }

  @test
  'marks javascript: protocol as unsafe, http as safe'() {
    this.render(this.tmplt('{{this.foo}}'), { foo: 'javascript:foo()' });
    this.assertHTML(this.tmplt('unsafe:javascript:foo()'));
    this.assertStableRerender();

    this.rerender({ foo: 'http://foo.bar' });
    this.assertHTML(this.tmplt('http://foo.bar'));
    this.assertStableNodes();

    this.rerender({ foo: 'javascript:foo()' });
    this.assertHTML(this.tmplt('unsafe:javascript:foo()'));
    this.assertStableNodes();
  }

  @test
  'marks javascript: protocol as unsafe on updates'() {
    this.render(this.tmplt('{{this.foo}}'), { foo: 'http://foo.bar' });
    this.assertHTML(this.tmplt('http://foo.bar', true));
    this.assertStableRerender();

    this.rerender({ foo: 'javascript:foo()' });
    this.assertHTML(this.tmplt('unsafe:javascript:foo()'));
    this.assertStableNodes();

    this.rerender({ foo: 'http://foo.bar' });
    this.assertHTML(this.tmplt('http://foo.bar'));
    this.assertStableNodes();
  }

  @test
  'marks vbscript: protocol as unsafe'() {
    this.render(this.tmplt('{{this.foo}}'), { foo: 'vbscript:foo()' });
    this.assertHTML(this.tmplt('unsafe:vbscript:foo()', true));
    this.assertStableRerender();

    this.rerender({ foo: 'example.com' });
    this.assertHTML(this.tmplt('example.com', true));
    this.assertStableNodes();

    this.rerender({ foo: 'vbscript:foo()' });
    this.assertHTML(this.tmplt('unsafe:vbscript:foo()', true));
    this.assertStableNodes();
  }

  @test
  'can be removed by setting to `null`'() {
    this.render(this.tmplt('{{this.foo}}', false), { foo: 'http://foo.bar/derp.jpg' });
    this.assertHTML(this.tmplt('http://foo.bar/derp.jpg'));
    this.assertStableRerender();

    this.rerender({ foo: null });
    this.assertHTML(this.emptyElementTemplate());
    this.assertStableNodes();

    this.rerender({ foo: 'http://foo.bar/derp.jpg' });
    this.assertHTML(this.tmplt('http://foo.bar/derp.jpg'));
    this.assertStableNodes();
  }

  @test
  'can be removed by setting to `undefined`'() {
    this.render(this.tmplt('{{this.foo}}', false), { foo: 'http://foo.bar/derp.jpg' });
    this.assertHTML(this.tmplt('http://foo.bar/derp.jpg'));
    this.assertStableRerender();

    this.rerender({ foo: undefined });
    this.assertHTML(this.emptyElementTemplate());
    this.assertStableNodes();

    this.rerender({ foo: 'http://foo.bar/derp.jpg' });
    this.assertHTML(this.tmplt('http://foo.bar/derp.jpg'));
    this.assertStableNodes();
  }

  protected emptyElementTemplate(): string {
    let template = `<${this.tag}>`;
    if (!this.isEmptyElement) {
      template += `</${this.tag}>`;
    }

    return template;
  }

  protected tmplt(valueForAttr: string, quoteValue = true): string {
    let value = valueForAttr;
    if (quoteValue) {
      value = `"${value}"`;
    }
    let template = `<${this.tag} ${this.attr}=${value}`;
    if (this.isEmptyElement) {
      if (this.selfClosing) {
        template += ` />`;
      }
    } else {
      template += `></${this.tag}>`;
    }

    return template;
  }
}

jitSuite(
  class extends BoundValuesToSpecialAttributeTests {
    static suiteName = 'a[href] attribute';
    tag = 'a';
    attr = 'href';
  }
);

jitSuite(
  class extends BoundValuesToSpecialAttributeTests {
    static suiteName = 'img[src] attribute';
    protected tag = 'img';
    protected attr = 'src';
    protected override isEmptyElement = true;
    protected isSelfClosing = false;
  }
);

jitSuite(
  class extends BoundValuesToSpecialAttributeTests {
    static suiteName = 'button[formaction] attribute';
    protected tag = 'button';
    protected attr = 'formaction';
  }
);

jitSuite(
  class extends BoundValuesToSpecialAttributeTests {
    static suiteName = 'input[formaction] attribute';
    protected tag = 'input';
    protected attr = 'formaction';
    protected override isEmptyElement = true;
    protected isSelfClosing = false;
  }
);

jitSuite(
  class extends BoundValuesToSpecialAttributeTests {
    static suiteName = 'area[href] attribute';
    protected tag = 'area';
    protected attr = 'href';
    protected override isEmptyElement = true;
  }
);
