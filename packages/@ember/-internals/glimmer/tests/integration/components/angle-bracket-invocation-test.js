import {
  classes,
  expectClassicComponentDeprecation,
  moduleFor,
  RenderingTestCase,
  runTask,
  strip,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { setModifierManager, modifierCapabilities, setComponentTemplate } from '@glimmer/manager';
import EmberObject from '@ember/object';

import { set, setProperties } from '@ember/object';

import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import ClassicComponent from '@ember/component';
import { template } from '@ember/template-compiler/runtime';
import templateOnly from '@ember/component/template-only';
import { precompileTemplate } from '@ember/template-compilation';

import { PositionalComponent } from '../../utils/positional-component';

// The classic `Component` is deprecated, and with the
// UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag it is not exported.
const NO_CLASSIC_COMPONENT =
  DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved ||
  Boolean(import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES);

class CustomModifierManager {
  constructor(owner) {
    this.capabilities = modifierCapabilities('3.22');
    this.owner = owner;
  }

  createModifier(factory, args) {
    return factory.create(args);
  }

  installModifier(instance, element, args) {
    instance.element = element;
    let { positional, named } = args;
    instance.didInsertElement(positional, named);
  }

  updateModifier(instance, args) {
    let { positional, named } = args;
    instance.didUpdate(positional, named);
  }

  destroyModifier(instance) {
    instance.willDestroyElement();
  }
}
let BaseModifier = setModifierManager(
  (owner) => {
    return new CustomModifierManager(owner);
  },
  class extends EmberObject {
    didInsertElement() {}
    didUpdate() {}
    willDestroyElement() {}
  }
);

moduleFor(
  'AngleBracket Invocation',
  class extends RenderingTestCase {
    '@test it can resolve <XBlah /> to x-blah'() {
      this.owner.register(
        'component:x-blah',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<XBlah />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }

    '@test it can resolve <X-Blah /> to x-blah'() {
      this.owner.register(
        'component:x-blah',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<X-Blah />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }

    '@test it can render a basic template only component'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<FooBar />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }

    '@test it can render a basic component with template and javascript'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('FIZZ BAR {{this.local}}'),
          class extends Component {
            local = 'hey';
          }
        )
      );

      this.render('<FooBar />');

      this.assertText('FIZZ BAR hey');
    }

    '@test it can render a single word component name'() {
      this.owner.register(
        'component:foo',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<Foo />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }

    '@test it can not render a component name without initial capital letter'(assert) {
      this.owner.register(
        'component:div',
        class extends Component {
          constructor() {
            super(...arguments);
            assert.ok(false, 'should not have created component');
          }
        }
      );

      this.render('<div></div>');

      this.assertElement(this.firstChild, { tagName: 'div', content: '' });
    }

    '@test it renders passed named arguments'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(precompileTemplate('{{@foo}}'), class extends Component {})
      );

      this.render('<FooBar @foo={{this.model.bar}} />', {
        model: {
          bar: 'Hola',
        },
      });

      this.assertText('Hola');

      runTask(() => this.rerender());

      this.assertText('Hola');

      runTask(() => this.context.set('model.bar', 'Hello'));

      this.assertText('Hello');

      runTask(() => this.context.set('model', { bar: 'Hola' }));

      this.assertText('Hola');
    }

    '@test it can have a custom id attribute and it is bound'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<div ...attributes>hello</div>'),
          class extends Component {}
        )
      );

      this.render('<FooBar id={{this.customId}} />', {
        customId: 'bizz',
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { id: 'bizz' },
        content: 'hello',
      });

      this.assertStableRerender();

      runTask(() => set(this.context, 'customId', 'bar'));

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { id: 'bar' },
        content: 'hello',
      });

      runTask(() => set(this.context, 'customId', 'bizz'));

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { id: 'bizz' },
        content: 'hello',
      });
    }

    '@test it reflects named arguments on `this.args`'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(precompileTemplate('{{this.args.foo}}'), class extends Component {})
      );

      this.render('<FooBar @foo={{this.model.bar}} />', {
        model: {
          bar: 'Hola',
        },
      });

      this.assertText('Hola');

      runTask(() => this.rerender());

      this.assertText('Hola');

      runTask(() => this.context.set('model.bar', 'Hello'));

      this.assertText('Hello');

      runTask(() => this.context.set('model', { bar: 'Hola' }));

      this.assertText('Hola');
    }

    '@test it can render a basic component with a block'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('{{yield}} - In component'),
          class extends Component {}
        )
      );

      this.render('<FooBar>hello</FooBar>');

      this.assertText('hello - In component');

      runTask(() => this.rerender());

      this.assertText('hello - In component');
    }

    '@test it can yield internal and external properties positionally'() {
      let instance;

      let FooBarComponent = class extends Component {
        @tracked greeting = 'hello';
        constructor() {
          super(...arguments);
          instance = this;
        }
      };

      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('{{yield this.greeting @greetee.firstName}}'),
          FooBarComponent
        )
      );

      this.render(
        '<FooBar @greetee={{this.person}} as |greeting name|>{{name}} {{this.person.lastName}}, {{greeting}}</FooBar>',
        {
          person: {
            firstName: 'Joel',
            lastName: 'Kang',
          },
        }
      );

      this.assertText('Joel Kang, hello');

      runTask(() => this.rerender());

      this.assertText('Joel Kang, hello');

      runTask(() =>
        set(this.context, 'person', {
          firstName: 'Dora',
          lastName: 'the Explorer',
        })
      );

      this.assertText('Dora the Explorer, hello');

      runTask(() => (instance.greeting = 'hola'));

      this.assertText('Dora the Explorer, hola');

      runTask(() => {
        instance.greeting = 'hello';
        set(this.context, 'person', {
          firstName: 'Joel',
          lastName: 'Kang',
        });
      });

      this.assertText('Joel Kang, hello');
    }

    '@test can invoke curried components with capitalized block param names'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render(strip`
        {{#let (component 'foo-bar') as |Other|}}
          <Other />
        {{/let}}
      `);

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');

      this.assertStableRerender();
    }

    '@test can invoke curried components with named args'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );
      this.owner.register(
        'component:test-harness',
        setComponentTemplate(precompileTemplate('<@foo />'), class extends Component {})
      );
      this.render(strip`{{test-harness foo=(component 'foo-bar')}}`);

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');

      this.assertStableRerender();
    }

    '@test can invoke curried components with a path'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );
      this.owner.register(
        'component:test-harness',
        setComponentTemplate(
          precompileTemplate('<this.foo />'),
          class extends Component {
            get foo() {
              return this.args.foo;
            }
          }
        )
      );
      this.render(strip`{{test-harness foo=(component 'foo-bar')}}`);

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');

      this.assertStableRerender();
    }

    '@test can not invoke curried components with an implicit `this` path'(assert) {
      assert.throws(() => {
        // attempting to compile this template will throw
        this.owner.register(
          'component:test-harness',
          template('<foo.bar />', { component: class extends Component {}, strictMode: false })
        );
      }, /Error: You used foo.bar as a tag name, but foo is not in scope/);
    }

    '@test has-block'() {
      this.owner.register(
        'component:check-block',
        template(
          strip`
            {{#if (has-block)}}
              Yes
            {{else}}
              No
            {{/if}}
          `,
          { component: class extends Component {}, strictMode: false }
        )
      );

      this.render(strip`
        <CheckBlock />
        <CheckBlock></CheckBlock>`);

      this.assertText('NoYes');

      this.assertStableRerender();
    }

    '@test has-block-params is false for a block nested in another component block with params'() {
      this.owner.register(
        'component:yield-value',
        template('{{yield "outer"}}', { component: class extends Component {}, strictMode: false })
      );
      this.owner.register(
        'component:check-block-params',
        template('{{#if (has-block-params)}}Yes{{else}}No{{/if}}:{{yield}}', {
          component: class extends Component {},
          strictMode: false,
        })
      );

      this.render(
        '<YieldValue as |value|><CheckBlockParams><i title={{value}}></i></CheckBlockParams></YieldValue>'
      );

      this.assertText('No:');

      this.assertStableRerender();
    }

    '@test attributes without values passed at invocation are included in `...attributes` ("splattributes")'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<div ...attributes>hello</div>'),
          class extends Component {}
        )
      );

      this.render('<FooBar data-bar />');

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-bar': '' },
        content: 'hello',
      });

      this.assertStableRerender();
    }

    '@test attributes without values at definition are included in `...attributes` ("splattributes")'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<div data-bar ...attributes>hello</div>'),
          class extends Component {}
        )
      );

      this.render('<FooBar />');

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-bar': '' },
        content: 'hello',
      });

      this.assertStableRerender();
    }

    '@test includes invocation specified attributes in `...attributes` slot in tagless component ("splattributes")'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<div ...attributes>hello</div>'),
          class extends Component {}
        )
      );

      this.render('<FooBar data-foo={{this.foo}} data-bar={{this.bar}} />', {
        foo: 'foo',
        bar: 'bar',
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });

      runTask(() => this.rerender());

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });

      runTask(() => {
        set(this.context, 'foo', 'FOO');
        set(this.context, 'bar', undefined);
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': 'FOO' },
        content: 'hello',
      });

      runTask(() => {
        set(this.context, 'foo', 'foo');
        set(this.context, 'bar', 'bar');
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });
    }

    '@test merges attributes with `...attributes` in tagless component ("splattributes")'() {
      let instance;
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<div data-derp={{this.localProp}} ...attributes>hello</div>'),
          class extends Component {
            @tracked localProp = 'qux';
            constructor() {
              super(...arguments);
              instance = this;
            }
          }
        )
      );

      this.render('<FooBar data-foo={{this.foo}} data-bar={{this.bar}} />', {
        foo: 'foo',
        bar: 'bar',
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-derp': 'qux', 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });

      runTask(() => this.rerender());

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-derp': 'qux', 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });

      runTask(() => {
        set(this.context, 'foo', 'FOO');
        set(this.context, 'bar', undefined);
        instance.localProp = 'QUZ';
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-derp': 'QUZ', 'data-foo': 'FOO' },
        content: 'hello',
      });

      runTask(() => {
        set(this.context, 'foo', 'foo');
        set(this.context, 'bar', 'bar');
        instance.localProp = 'qux';
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-derp': 'qux', 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });
    }

    '@test merges class attribute with `...attributes` in tagless component ("splattributes")'() {
      let instance;
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<div class={{this.localProp}} ...attributes>hello</div>'),
          class extends Component {
            @tracked localProp = 'qux';
            constructor() {
              super(...arguments);
              instance = this;
            }
          }
        )
      );

      this.render('<FooBar class={{this.bar}} />', { bar: 'bar' });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('qux bar') },
        content: 'hello',
      });

      runTask(() => this.rerender());

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('qux bar') },
        content: 'hello',
      });

      runTask(() => {
        set(this.context, 'bar', undefined);
        instance.localProp = 'QUZ';
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('QUZ') },
        content: 'hello',
      });

      runTask(() => {
        set(this.context, 'bar', 'bar');
        instance.localProp = 'qux';
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('qux bar') },
        content: 'hello',
      });
    }

    '@test merges trailing class attribute with `...attributes` in tagless component ("splattributes")'() {
      let instance;
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<div ...attributes class={{this.localProp}}>hello</div>'),
          class extends Component {
            @tracked localProp = 'qux';
            constructor() {
              super(...arguments);
              instance = this;
            }
          }
        )
      );

      this.render('<FooBar class={{this.bar}} />', { bar: 'bar' });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('bar qux') },
        content: 'hello',
      });

      runTask(() => this.rerender());

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('bar qux') },
        content: 'hello',
      });

      runTask(() => {
        set(this.context, 'bar', undefined);
        instance.localProp = 'QUZ';
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('QUZ') },
        content: 'hello',
      });

      runTask(() => {
        set(this.context, 'bar', 'bar');
        instance.localProp = 'qux';
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('bar qux') },
        content: 'hello',
      });
    }

    '@test merges class attribute with `...attributes` in yielded contextual component ("splattributes")'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('{{yield (hash baz=(component "foo-bar/baz"))}}'),
          class extends Component {}
        )
      );
      this.owner.register(
        'component:foo-bar/baz',
        setComponentTemplate(
          precompileTemplate('<div class="default-class" ...attributes>hello</div>'),
          class extends Component {}
        )
      );

      this.render('<FooBar as |fb|><fb.baz class="custom-class" title="foo"></fb.baz></FooBar>');

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('default-class custom-class'), title: 'foo' },
        content: 'hello',
      });
    }

    '@test merges trailing class attribute with `...attributes` in yielded contextual component ("splattributes")'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('{{yield (hash baz=(component "foo-bar/baz"))}}'),
          class extends Component {}
        )
      );
      this.owner.register(
        'component:foo-bar/baz',
        setComponentTemplate(
          precompileTemplate('<div ...attributes class="default-class" >hello</div>'),
          class extends Component {}
        )
      );

      this.render('<FooBar as |fb|><fb.baz class="custom-class" title="foo"></fb.baz></FooBar>');

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { class: classes('custom-class default-class'), title: 'foo' },
        content: 'hello',
      });
    }

    '@test the attributes passed on invocation trump over the default ones on elements with `...attributes` in yielded contextual component ("splattributes")'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('{{yield (hash baz=(component "foo-bar/baz"))}}'),
          class extends Component {}
        )
      );
      this.owner.register(
        'component:foo-bar/baz',
        setComponentTemplate(
          precompileTemplate('<div title="bar" ...attributes>hello</div>'),
          class extends Component {}
        )
      );

      this.render('<FooBar as |fb|><fb.baz title="foo"></fb.baz></FooBar>');

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { title: 'foo' },
        content: 'hello',
      });
    }

    '@test can forward ...attributes to dynamic component invocation ("splattributes")'() {
      this.owner.register(
        'component:x-outer',
        setComponentTemplate(
          precompileTemplate('<XInner ...attributes>{{yield}}</XInner>'),
          class extends Component {}
        )
      );

      this.owner.register(
        'component:x-inner',
        setComponentTemplate(
          precompileTemplate('<div ...attributes>{{yield}}</div>'),
          class extends Component {}
        )
      );

      this.render(strip`
        {{#let (component 'x-outer') as |Thing|}}
          <Thing data-foo>Hello!</Thing>
        {{/let}}
      `);

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': '' },
        content: 'Hello!',
      });
    }

    '@test an inner angle invocation can forward ...attributes through dynamic component invocation ("splattributes")'() {
      this.owner.register(
        'component:x-outer',
        setComponentTemplate(
          precompileTemplate(
            `{{#let (component 'x-inner') as |Thing|}}<Thing ...attributes>{{yield}}</Thing>{{/let}}`
          ),
          class extends Component {}
        )
      );

      this.owner.register(
        'component:x-inner',
        setComponentTemplate(
          precompileTemplate('<div ...attributes>{{yield}}</div>'),
          class extends Component {}
        )
      );

      this.render('<XOuter data-foo>Hello!</XOuter>');

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': '' },
        content: 'Hello!',
      });
    }

    '@test an inner angle invocation can forward ...attributes through static component invocation ("splattributes")'() {
      this.owner.register(
        'component:x-outer',
        setComponentTemplate(
          precompileTemplate(`<XInner ...attributes>{{yield}}</XInner>`),
          class extends Component {}
        )
      );

      this.owner.register(
        'component:x-inner',
        setComponentTemplate(
          precompileTemplate('<div ...attributes>{{yield}}</div>'),
          class extends Component {}
        )
      );

      this.render('<XOuter data-foo>Hello!</XOuter>');

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': '' },
        content: 'Hello!',
      });
    }

    '@test can include `...attributes` in multiple elements in tagless component ("splattributes")'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<div ...attributes>hello</div><p ...attributes>world</p>'),
          class extends Component {}
        )
      );

      this.render('<FooBar data-foo={{this.foo}} data-bar={{this.bar}} />', {
        foo: 'foo',
        bar: 'bar',
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });
      this.assertElement(this.nthChild(1), {
        tagName: 'p',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'world',
      });

      runTask(() => this.rerender());

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });
      this.assertElement(this.nthChild(1), {
        tagName: 'p',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'world',
      });

      runTask(() => {
        set(this.context, 'foo', 'FOO');
        set(this.context, 'bar', undefined);
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': 'FOO' },
        content: 'hello',
      });
      this.assertElement(this.nthChild(1), {
        tagName: 'p',
        attrs: { 'data-foo': 'FOO' },
        content: 'world',
      });

      runTask(() => {
        set(this.context, 'foo', 'foo');
        set(this.context, 'bar', 'bar');
      });

      this.assertElement(this.firstChild, {
        tagName: 'div',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'hello',
      });
      this.assertElement(this.nthChild(1), {
        tagName: 'p',
        attrs: { 'data-foo': 'foo', 'data-bar': 'bar' },
        content: 'world',
      });
    }

    '@test can yield content to contextual components invoked with angle-bracket components that receives splattributes'() {
      this.owner.register(
        'component:foo-bar/inner',
        setComponentTemplate(
          precompileTemplate('<h1 ...attributes>{{yield}}</h1>'),
          class extends Component {}
        )
      );
      this.owner.register(
        'component:foo-bar',
        template(
          strip`
            {{#let (component "foo-bar/inner") as |Inner|}}
              <Inner ...attributes>{{yield}}</Inner>
              <h2>Inside the let</h2>
            {{/let}}
            <h3>Outside the let</h3>
          `,
          {
            component: class extends Component {},
            strictMode: false,
          }
        )
      );

      this.render('<FooBar>Yielded content</FooBar>');
      this.assertElement(this.firstChild, {
        tagName: 'h1',
        attrs: {},
        content: 'Yielded content',
      });
      this.assertElement(this.nthChild(1), {
        tagName: 'h2',
        attrs: {},
        content: 'Inside the let',
      });
      this.assertElement(this.nthChild(2), {
        tagName: 'h3',
        attrs: {},
        content: 'Outside the let',
      });
    }

    '@test positional parameters are not allowed'() {
      this.owner.register(
        'component:sample-component',
        setComponentTemplate(
          precompileTemplate('{{this.positional.length}}'),
          class extends PositionalComponent {}
        )
      );

      this.render('<SampleComponent one two />');

      this.assertText('0');
    }
  }
);

moduleFor(
  'AngleBracket Invocation (splattributes)',
  class extends RenderingTestCase {
    '@test angle bracket invocation can pass merge ...attributes'() {
      this.owner.register(
        'component:qux',
        setComponentTemplate(
          precompileTemplate('<div data-from-qux-before ...attributes data-from-qux-after></div>'),
          templateOnly()
        )
      );
      this.owner.register(
        'component:bar',
        setComponentTemplate(
          precompileTemplate('<Qux data-from-bar-before ...attributes data-from-bar-after />'),
          templateOnly()
        )
      );
      this.owner.register(
        'component:foo',
        setComponentTemplate(
          precompileTemplate('<Bar data-from-foo-before ...attributes data-from-foo-after />'),
          templateOnly()
        )
      );

      this.render('<Foo data-from-top />');
      this.assertHTML(`<div
        data-from-qux-before=""
        data-from-bar-before=""
        data-from-foo-before=""
        data-from-top=""
        data-from-foo-after=""
        data-from-bar-after=""
        data-from-qux-after=""
      ></div>`);
    }

    '@test angle bracket invocation can allow invocation side to override attributes with ...attributes'() {
      this.owner.register(
        'component:qux',
        setComponentTemplate(precompileTemplate('<div id="qux" ...attributes />'), templateOnly())
      );
      this.owner.register(
        'component:bar',
        setComponentTemplate(precompileTemplate('<Qux id="bar" ...attributes />'), templateOnly())
      );
      this.owner.register(
        'component:foo',
        setComponentTemplate(precompileTemplate('<Bar id="foo" ...attributes />'), templateOnly())
      );

      this.render('<Foo id="top" />');
      this.assertHTML('<div id="top"></div>');
    }

    '@test angle bracket invocation can override invocation side attributes with ...attributes'() {
      this.owner.register(
        'component:qux',
        setComponentTemplate(precompileTemplate('<div ...attributes id="qux" />'), templateOnly())
      );
      this.owner.register(
        'component:bar',
        setComponentTemplate(precompileTemplate('<Qux ...attributes id="bar" />'), templateOnly())
      );
      this.owner.register(
        'component:foo',
        setComponentTemplate(precompileTemplate('<Bar ...attributes id="foo" />'), templateOnly())
      );

      this.render('<Foo id="top" />');
      this.assertHTML('<div id="qux"></div>');
    }

    '@test angle bracket invocation can forward classes before ...attributes to a nested component'() {
      this.owner.register(
        'component:qux',
        setComponentTemplate(
          precompileTemplate('<div class="qux" ...attributes />'),
          templateOnly()
        )
      );
      this.owner.register(
        'component:bar',
        setComponentTemplate(
          precompileTemplate('<Qux class="bar" ...attributes />'),
          templateOnly()
        )
      );
      this.owner.register(
        'component:foo',
        setComponentTemplate(
          precompileTemplate('<Bar class="foo" ...attributes />'),
          templateOnly()
        )
      );

      this.render('<Foo class="top" />');
      this.assertHTML('<div class="qux bar foo top"></div>');
    }

    '@test angle bracket invocation can forward classes after ...attributes to a nested component'() {
      this.owner.register(
        'component:qux',
        setComponentTemplate(
          precompileTemplate('<div ...attributes class="qux" />'),
          templateOnly()
        )
      );
      this.owner.register(
        'component:bar',
        setComponentTemplate(
          precompileTemplate('<Qux ...attributes class="bar" />'),
          templateOnly()
        )
      );
      this.owner.register(
        'component:foo',
        setComponentTemplate(
          precompileTemplate('<Bar ...attributes class="foo" />'),
          templateOnly()
        )
      );

      this.render('<Foo class="top" />');
      this.assertHTML('<div class="top foo bar qux"></div>');
    }
  }
);

// Glimmer sanitizes every dynamic URL attribute (SafeDynamicAttribute), also
// the ones a component's element receives from the invocation through
// `...attributes`: a `javascript:` / `vbscript:` URL gets the `unsafe:` prefix.
class UrlState {
  @tracked url;

  constructor(url) {
    this.url = url;
  }
}

moduleFor(
  'AngleBracket Invocation (URL sanitization of forwarded attributes)',
  class extends RenderingTestCase {
    '@test a bound URL attribute forwarded by ...attributes is sanitized, also on update'() {
      this.owner.register(
        'component:foo-link',
        setComponentTemplate(precompileTemplate('<a ...attributes>link</a>'), templateOnly())
      );
      let state = new UrlState('javascript:alert(1)');

      this.render('<FooLink href={{this.state.url}} />', { state });
      let href = () => this.element.querySelector('a').getAttribute('href');
      this.assert.strictEqual(href(), 'unsafe:javascript:alert(1)');

      runTask(() => (state.url = 'https://emberjs.com/'));
      this.assert.strictEqual(href(), 'https://emberjs.com/');

      runTask(() => (state.url = 'vbscript:alert(1)'));
      this.assert.strictEqual(href(), 'unsafe:vbscript:alert(1)');
    }

    [`${testUnless(NO_CLASSIC_COMPONENT)} a bound URL attribute on a classic component element is sanitized, also on update`]() {
      expectClassicComponentDeprecation();

      this.owner.register(
        'component:foo-link',
        setComponentTemplate(
          precompileTemplate('link'),
          class extends ClassicComponent {
            tagName = 'a';
          }
        )
      );
      let state = new UrlState('javascript:alert(1)');

      this.render('<FooLink href={{this.state.url}} />', { state });
      let href = () => this.element.querySelector('a').getAttribute('href');
      this.assert.strictEqual(href(), 'unsafe:javascript:alert(1)');

      runTask(() => (state.url = 'https://emberjs.com/'));
      this.assert.strictEqual(href(), 'https://emberjs.com/');

      runTask(() => (state.url = 'vbscript:alert(1)'));
      this.assert.strictEqual(href(), 'unsafe:vbscript:alert(1)');
    }

    '@test a modifier forwarded by ...attributes sees the sanitized URL'(assert) {
      let seen = [];
      class CaptureHref {}
      setModifierManager(
        () => ({
          capabilities: modifierCapabilities('3.22'),
          createModifier() {
            return {};
          },
          installModifier(_state, element) {
            seen.push(element.getAttribute('href'));
          },
          updateModifier() {},
          destroyModifier() {},
        }),
        CaptureHref
      );
      this.owner.register('modifier:capture-href', CaptureHref);
      this.owner.register(
        'component:foo-link',
        setComponentTemplate(
          precompileTemplate('<a href={{@url}} ...attributes>link</a>'),
          templateOnly()
        )
      );

      this.render('<FooLink @url={{this.url}} {{capture-href}} />', {
        url: 'javascript:alert(1)',
      });

      assert.deepEqual(seen, ['unsafe:javascript:alert(1)']);
      assert.strictEqual(
        this.element.querySelector('a').getAttribute('href'),
        'unsafe:javascript:alert(1)'
      );
    }
  }
);

// An invocation's attributes go to the component's element (through
// `...attributes`, or a classic component's own element) and never become
// arguments: only `@`-prefixed names are arguments.
moduleFor(
  'AngleBracket Invocation (attributes are not arguments)',
  class extends RenderingTestCase {
    '@test a template-only component does not see an attribute as an argument'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<p ...attributes>[{{@title}}][{{@class}}][{{@label}}]</p>'),
          templateOnly()
        )
      );

      this.render('<FooBar title={{this.title}} class="c" @label="label" />', { title: 'a' });
      this.assertElement(this.firstChild, {
        tagName: 'p',
        attrs: { title: 'a', class: 'c' },
        content: '[][][label]',
      });

      runTask(() => set(this.context, 'title', 'b'));
      this.assertElement(this.firstChild, {
        tagName: 'p',
        attrs: { title: 'b', class: 'c' },
        content: '[][][label]',
      });
    }

    '@test a component invoked from a component template does not see an attribute as an argument'() {
      this.owner.register(
        'component:inner-bar',
        setComponentTemplate(
          precompileTemplate('<p ...attributes>[{{@title}}][{{@class}}]</p>'),
          templateOnly()
        )
      );
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<InnerBar title={{@title}} class="c" />'),
          templateOnly()
        )
      );

      this.render('<FooBar @title={{this.title}} />', { title: 'a' });
      this.assertElement(this.firstChild, {
        tagName: 'p',
        attrs: { title: 'a', class: 'c' },
        content: '[][]',
      });

      runTask(() => set(this.context, 'title', 'b'));
      this.assertElement(this.firstChild, {
        tagName: 'p',
        attrs: { title: 'b', class: 'c' },
        content: '[][]',
      });
    }

    '@test a component does not see attributes on this.args'() {
      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('<p ...attributes>{{this.seen}}</p>'),
          class extends Component {
            get seen() {
              return ['title', 'data-test', 'role', 'class', 'id', 'label']
                .filter((name) => this.args[name] !== undefined)
                .join(',');
            }
          }
        )
      );

      this.render('<FooBar title="t" data-test="d" role="r" class="c" id="i" @label="l" />');
      this.assertElement(this.firstChild, {
        tagName: 'p',
        attrs: { title: 't', 'data-test': 'd', role: 'r', class: 'c', id: 'i' },
        content: 'label',
      });
    }

    [`${testUnless(NO_CLASSIC_COMPONENT)} a classic component does not see an attribute as a property`](
      assert
    ) {
      expectClassicComponentDeprecation();

      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('[{{this.title}}][{{this.id}}][{{this.label}}]'),
          class extends ClassicComponent {
            tagName = 'p';
          }
        )
      );

      this.render('<FooBar title="t" id="i" @label="l" />');
      let element = this.element.querySelector('p');
      assert.strictEqual(element.getAttribute('title'), 't');
      assert.strictEqual(element.id, 'i');
      assert.strictEqual(element.textContent, '[][][l]');
    }
  }
);

moduleFor(
  'AngleBracket Invocation Nested Lookup',
  class extends RenderingTestCase {
    '@test it can resolve <Foo::Bar::BazBing /> to foo/bar/baz-bing'() {
      this.owner.register(
        'component:foo/bar/baz-bing',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<Foo::Bar::BazBing />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }
  }
);

moduleFor(
  'Element modifiers on AngleBracket components',
  class extends RenderingTestCase {
    assertNamedArgs(actual, expected, message) {
      // `actual` is likely to be a named args proxy, while the `deepEqual` below would see
      // the values as the same it would still flag as not deep equals because the constructors
      // of the two objects do not match (one is a proxy, one is Object)
      let reifiedActual = Object.assign({}, actual);

      this.assert.deepEqual(reifiedActual, expected, message);
    }

    '@test modifiers are forwarded to a single element receiving the splattributes'(assert) {
      let modifierParams = null;
      let modifierNamedArgs = null;
      let modifiedElement;
      this.owner.register(
        'component:the-foo',
        setComponentTemplate(
          precompileTemplate('<div id="inner-div" ...attributes>Foo</div>'),
          class extends Component {}
        )
      );
      this.registerModifier(
        'bar',
        class extends BaseModifier {
          didInsertElement(params, namedArgs) {
            modifierParams = params;
            modifierNamedArgs = namedArgs;
            modifiedElement = this.element;
          }
        }
      );
      this.render('<TheFoo {{bar "something" foo="else"}}/>', {});
      assert.deepEqual(modifierParams, ['something'], 'positional arguments');
      this.assertNamedArgs(modifierNamedArgs, { foo: 'else' }, 'named arguments');
      assert.equal(
        modifiedElement && modifiedElement.getAttribute('id'),
        'inner-div',
        'Modifier is called on the element receiving the splattributes'
      );
    }

    '@test modifiers are forwarded to all the elements receiving the splattributes'(assert) {
      let elementIds = [];
      this.owner.register(
        'component:the-foo',
        setComponentTemplate(
          precompileTemplate(
            '<div id="inner-one" ...attributes>Foo</div><div id="inner-two" ...attributes>Bar</div>'
          ),
          class extends Component {}
        )
      );
      let test = this;
      this.registerModifier(
        'bar',
        class extends BaseModifier {
          didInsertElement(params, namedArgs) {
            assert.deepEqual(params, ['something']);
            test.assertNamedArgs(namedArgs, { foo: 'else' });
            if (this.element) {
              elementIds.push(this.element.getAttribute('id'));
            }
          }
        }
      );
      this.render('<TheFoo {{bar "something" foo="else"}}/>');
      assert.deepEqual(
        elementIds,
        ['inner-one', 'inner-two'],
        'The modifier has been instantiated twice, once for each element with splattributes'
      );
    }

    '@test modifiers on components accept bound arguments and track changes on the'(assert) {
      let modifierParams = null;
      let modifierNamedArgs = null;
      let modifiedElement;
      this.owner.register(
        'component:the-foo',
        setComponentTemplate(
          precompileTemplate('<div id="inner-div" ...attributes>Foo</div>'),
          class extends Component {}
        )
      );
      this.registerModifier(
        'bar',
        class extends BaseModifier {
          didInsertElement(params, namedArgs) {
            modifierParams = params;
            modifierNamedArgs = namedArgs;
            modifiedElement = this.element;
          }
          didUpdate(params, namedArgs) {
            modifierParams = params;
            modifierNamedArgs = namedArgs;
            modifiedElement = this.element;
          }
        }
      );
      this.render('<TheFoo {{bar this.something foo=this.foo}}/>', {
        something: 'something',
        foo: 'else',
      });
      assert.deepEqual(modifierParams, ['something']);
      this.assertNamedArgs(modifierNamedArgs, { foo: 'else' });
      assert.equal(
        modifiedElement && modifiedElement.getAttribute('id'),
        'inner-div',
        'Modifier is called on the element receiving the splattributes'
      );
      runTask(() => setProperties(this.context, { something: 'another', foo: 'thingy' }));
      assert.deepEqual(modifierParams, ['another']);
      this.assertNamedArgs(modifierNamedArgs, { foo: 'thingy' });
      assert.equal(
        modifiedElement && modifiedElement.getAttribute('id'),
        'inner-div',
        'Modifier is called on the element receiving the splattributes'
      );
    }

    '@test modifiers on components accept `this` in both positional params and named arguments, and updates when it changes'(
      assert
    ) {
      let modifierParams = null;
      let modifierNamedArgs = null;
      let modifiedElement;
      let context = { id: 1 };
      let context2 = { id: 2 };
      this.owner.register(
        'component:the-foo',
        setComponentTemplate(
          precompileTemplate('<div id="inner-div" ...attributes>Foo</div>'),
          class extends Component {}
        )
      );
      this.registerModifier(
        'bar',
        class extends BaseModifier {
          didInsertElement(params, namedArgs) {
            modifierParams = params;
            modifierNamedArgs = namedArgs;
            modifiedElement = this.element;
          }
          didUpdate(params, namedArgs) {
            modifierParams = params;
            modifierNamedArgs = namedArgs;
            modifiedElement = this.element;
          }
        }
      );
      this.render('<TheFoo {{bar "name" this foo=this}}/>', context);
      assert.equal(modifierParams[1].id, 1);
      assert.equal(modifierNamedArgs.foo.id, 1);
      assert.equal(
        modifiedElement && modifiedElement.getAttribute('id'),
        'inner-div',
        'Modifier is called on the element receiving the splattributes'
      );
      runTask(() => setProperties(this.context, context2));
      assert.equal(modifierParams[1].id, 2);
      assert.equal(modifierNamedArgs.foo.id, 2);
      assert.equal(
        modifiedElement && modifiedElement.getAttribute('id'),
        'inner-div',
        'Modifier is called on the element receiving the splattributes'
      );
    }

    '@test modifiers on components accept local variables in both positional params and named arguments, and updates when they change'(
      assert
    ) {
      let modifierParams = null;
      let modifierNamedArgs = null;
      let modifiedElement;
      this.owner.register(
        'component:the-foo',
        setComponentTemplate(
          precompileTemplate('<div id="inner-div" ...attributes>Foo</div>'),
          class extends Component {}
        )
      );
      this.registerModifier(
        'bar',
        class extends BaseModifier {
          didInsertElement(params, namedArgs) {
            modifierParams = params;
            modifierNamedArgs = namedArgs;
            modifiedElement = this.element;
          }
          didUpdate(params, namedArgs) {
            modifierParams = params;
            modifierNamedArgs = namedArgs;
            modifiedElement = this.element;
          }
        }
      );
      this.render(
        `
        {{#let this.foo as |v|}}
          <TheFoo {{bar v foo=v}}/>
        {{/let}}`,
        { foo: 'bar' }
      );
      assert.deepEqual(modifierParams, ['bar']);
      this.assertNamedArgs(modifierNamedArgs, { foo: 'bar' });
      assert.equal(
        modifiedElement && modifiedElement.getAttribute('id'),
        'inner-div',
        'Modifier is called on the element receiving the splattributes'
      );
      runTask(() => setProperties(this.context, { foo: 'qux' }));
      assert.deepEqual(modifierParams, ['qux']);
      this.assertNamedArgs(modifierNamedArgs, { foo: 'qux' });
      assert.equal(
        modifiedElement && modifiedElement.getAttribute('id'),
        'inner-div',
        'Modifier is called on the element receiving the splattributes'
      );
    }

    '@test modifiers on components can be received and forwarded to inner component'(assert) {
      let modifierParams = null;
      let modifierNamedArgs = null;
      let elementIds = [];

      this.owner.register(
        'component:the-inner',
        setComponentTemplate(
          precompileTemplate('<div id="inner-div" ...attributes>{{yield}}</div>'),
          class extends Component {}
        )
      );
      this.owner.register(
        'component:the-foo',
        setComponentTemplate(
          precompileTemplate(
            '<div id="outer-div" ...attributes>Outer</div><TheInner ...attributes>Hello</TheInner>'
          ),
          class extends Component {}
        )
      );
      this.registerModifier(
        'bar',
        class extends BaseModifier {
          didInsertElement(params, namedArgs) {
            modifierParams = params;
            modifierNamedArgs = namedArgs;
            if (this.element) {
              elementIds.push(this.element.getAttribute('id'));
            }
          }
        }
      );
      this.render(
        `
        {{#let this.foo as |v|}}
          <TheFoo {{bar v foo=v}}/>
        {{/let}}
      `,
        { foo: 'bar' }
      );
      assert.deepEqual(modifierParams, ['bar']);
      this.assertNamedArgs(modifierNamedArgs, { foo: 'bar' });
      assert.deepEqual(
        elementIds,
        ['outer-div', 'inner-div'],
        'Modifiers are called on all levels'
      );
    }
  }
);
