/**
 * Dynamic component invocations (compat, GXT_MODE).
 *
 * Glimmer semantics: `{{component this.value}}`, `{{#component this.value}}`
 * and `<this.value />` render the component the value defines (a component
 * definition, a curried component or, for `{{component}}` in a loose-mode
 * template, a component name). When the value changes to another definition,
 * the component of the old one is destroyed and the component of the new one
 * renders in its place, whatever the old one rendered (nothing included).
 * While the value defines no component, the invocation renders nothing (an
 * empty comment holds its place), wherever the invocation is: in the template
 * of a component or of a route, alone or among other content, in a block.
 *
 * What the old component rendered is what it renders at the time of the
 * change: a block at an edge of its template (an `{{#if}}`, an `{{#each}}`,
 * another dynamic component) may have replaced the nodes it first rendered.
 * Those leave the DOM too and the block stops updating; the blocks of the new
 * component update in the place it rendered in. A content mustache whose
 * value changed its kind (text, the HTML of a SafeString, a DOM node, a
 * component) replaced its nodes likewise.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  ApplicationTestCase,
  expectClassicComponentDeprecation,
  moduleFor,
  RenderingTestCase,
  runTask,
} from 'internal-test-helpers';
import type Owner from '@ember/owner';
import ClassicComponent from '@ember/component';
import Controller from '@ember/controller';
import { set } from '@ember/object';
import templateOnly from '@ember/component/template-only';
import { htmlSafe } from '@ember/template';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import GlimmerComponent from '@glimmer/component';
import { tracked } from '@glimmer/tracking';

moduleFor(
  'GXT dynamic components follow their definition',
  class extends RenderingTestCase {
    // Two Glimmer components that render their name and `@name`, and record
    // their instances. A destroyed one is `isDestroying` once its manager
    // destroys it (its `willDestroy` runs in the run loop after).
    defineComponents() {
      let instances: GlimmerComponent[] = [];
      class Recorded extends GlimmerComponent {
        constructor(owner: Owner, args: object) {
          super(owner, args);
          instances.push(this);
        }
      }
      let Foo = setComponentTemplate(this.compile('Foo {{@name}}'), class extends Recorded {});
      let Bar = setComponentTemplate(this.compile('Bar {{@name}}'), class extends Recorded {});
      return { Foo, Bar, instances };
    }

    ['@test {{component}} renders the component of the definition its value changes to'](
      assert: QUnit['assert']
    ) {
      let { Foo, Bar, instances } = this.defineComponents();

      this.render('[{{component this.value name=this.name}}]', { value: Foo, name: 'a' });
      this.assertText('[Foo a]');

      runTask(() => set(this.context, 'value', Bar));
      this.assertText('[Bar a]');
      assert.strictEqual(instances.length, 2, 'a component of the new definition is created');
      assert.true(instances[0]!.isDestroying, 'the component of the old definition is destroyed');

      runTask(() => set(this.context, 'name', 'b'));
      this.assertText('[Bar b]');

      runTask(() => set(this.context, 'value', Foo));
      this.assertText('[Foo b]');
      assert.strictEqual(instances.length, 3, 'a component of the definition is created again');
      assert.true(instances[1]!.isDestroying, 'the component it replaces is destroyed');
    }

    ['@test an angle-bracket invocation renders the component of the definition its value changes to'](
      assert: QUnit['assert']
    ) {
      let { Foo, Bar, instances } = this.defineComponents();

      this.render('[<this.value @name={{this.name}} />]', { value: Foo, name: 'a' });
      this.assertText('[Foo a]');

      runTask(() => set(this.context, 'value', Bar));
      this.assertText('[Bar a]');
      assert.true(instances[0]!.isDestroying, 'the component of the old definition is destroyed');

      runTask(() => set(this.context, 'value', Foo));
      this.assertText('[Foo a]');
      assert.true(instances[1]!.isDestroying, 'the component it replaces is destroyed');
    }

    ['@test a dynamic component renders nothing while its value defines no component'](
      assert: QUnit['assert']
    ) {
      let { Foo, instances } = this.defineComponents();

      this.render('<p>{{component this.value name="a"}}</p>', { value: null });
      this.assertHTML('<p><!----></p>');

      runTask(() => set(this.context, 'value', Foo));
      this.assertHTML('<p>Foo a</p>');

      runTask(() => set(this.context, 'value', null));
      this.assertHTML('<p><!----></p>');
      assert.true(instances[0]!.isDestroying, 'the component is destroyed');

      runTask(() => set(this.context, 'value', Foo));
      this.assertHTML('<p>Foo a</p>');
    }

    ['@test a dynamic component that rendered nothing renders the component its value changes to']() {
      let { Foo } = this.defineComponents();
      let Empty = setComponentTemplate(this.compile(''), templateOnly());

      this.render('[{{component this.value name="a"}}]', { value: Empty });
      this.assertText('[]');

      runTask(() => set(this.context, 'value', Foo));
      this.assertText('[Foo a]');

      runTask(() => set(this.context, 'value', Empty));
      this.assertText('[]');
    }
  }
);

// A dynamic component invocation between two text nodes, whose content has a
// block at its edges: an `{{#if}}` (`@on`), an `{{#each}}` (`@list`) or
// another dynamic component (`@inner`). Each test changes what the blocks
// render and the invocation's definition, in both orders.
moduleFor(
  'GXT dynamic components replace content whose blocks changed',
  class extends RenderingTestCase {
    Plain = setComponentTemplate(this.compile('Plain'), templateOnly());
    InnerA = setComponentTemplate(this.compile('A'), templateOnly());
    InnerB = setComponentTemplate(this.compile('B'), templateOnly());

    renderInvocation(value: object) {
      this.owner.register(
        'component:flip-item',
        setComponentTemplate(this.compile('{{#if @on}}on{{else}}off{{/if}}'), templateOnly())
      );
      this.render(
        '[{{component this.value on=this.on list=this.list inner=this.inner}}]{{#if this.more}}more{{/if}}',
        { value, on: true, list: ['a'], inner: this.InnerA, more: false }
      );
    }

    // What every block of the content renders changes.
    changeBlocks() {
      runTask(() => {
        set(this.context, 'on', false);
        set(this.context, 'list', ['b', 'c']);
        set(this.context, 'inner', this.InnerB);
      });
    }

    restoreBlocks() {
      runTask(() => {
        set(this.context, 'on', true);
        set(this.context, 'list', ['a']);
        set(this.context, 'inner', this.InnerA);
      });
    }

    // The content's blocks change, then another definition replaces it: what
    // the blocks rendered last leaves the DOM, and they update no more.
    assertReplacedAfterChange(template: string, before: string, after: string) {
      let Content = setComponentTemplate(this.compile(template), templateOnly());
      this.renderInvocation(Content);
      this.assertText(`[${before}]`);

      this.changeBlocks();
      this.assertText(`[${after}]`);

      runTask(() => set(this.context, 'value', this.Plain));
      this.assertText('[Plain]');

      this.restoreBlocks();
      this.assertText('[Plain]');

      runTask(() => set(this.context, 'value', Content));
      this.assertText(`[${before}]`);

      runTask(() => set(this.context, 'more', true));
      this.assertText(`[${before}]more`);
    }

    // Another definition replaces the content, then what its blocks read
    // changes: they update no more. Rendered again in place of that
    // definition's content, its blocks render there and update there.
    assertReplacedBeforeChange(template: string, before: string, after: string) {
      let Content = setComponentTemplate(this.compile(template), templateOnly());
      this.renderInvocation(Content);
      this.assertText(`[${before}]`);

      runTask(() => set(this.context, 'value', this.Plain));
      this.assertText('[Plain]');

      this.changeBlocks();
      this.assertText('[Plain]');

      runTask(() => set(this.context, 'value', Content));
      this.assertText(`[${after}]`);

      this.restoreBlocks();
      this.assertText(`[${before}]`);

      this.changeBlocks();
      this.assertText(`[${after}]`);

      runTask(() => set(this.context, 'value', this.Plain));
      this.assertText('[Plain]');

      this.restoreBlocks();
      this.assertText('[Plain]');
    }

    ['@test content that starts with an {{#if}} block is replaced after the block changed']() {
      this.assertReplacedAfterChange('{{#if @on}}on{{else}}off{{/if}}!', 'on!', 'off!');
    }

    ['@test content that starts with an {{#if}} block is replaced before the block changes']() {
      this.assertReplacedBeforeChange('{{#if @on}}on{{else}}off{{/if}}!', 'on!', 'off!');
    }

    ['@test content that ends with an {{#if}} block is replaced after the block changed']() {
      this.assertReplacedAfterChange('!{{#if @on}}on{{else}}off{{/if}}', '!on', '!off');
    }

    ['@test content that ends with an {{#if}} block is replaced before the block changes']() {
      this.assertReplacedBeforeChange('!{{#if @on}}on{{else}}off{{/if}}', '!on', '!off');
    }

    ['@test content that is an {{#if}} block without an inverse is replaced after the block changed']() {
      this.assertReplacedAfterChange('{{#if @on}}on{{/if}}', 'on', '');
    }

    ['@test content that is an {{#if}} block without an inverse is replaced before the block changes']() {
      this.assertReplacedBeforeChange('{{#if @on}}on{{/if}}', 'on', '');
    }

    ['@test content that is an {{#unless}} block without an inverse is replaced after the block changed']() {
      this.assertReplacedAfterChange('{{#unless @on}}off{{/unless}}', '', 'off');
    }

    ['@test content that is an {{#unless}} block without an inverse is replaced before the block changes']() {
      this.assertReplacedBeforeChange('{{#unless @on}}off{{/unless}}', '', 'off');
    }

    ['@test content that starts with an {{#each}} block is replaced after the block changed']() {
      this.assertReplacedAfterChange('{{#each @list as |item|}}{{item}}{{/each}}!', 'a!', 'bc!');
    }

    ['@test content that starts with an {{#each}} block is replaced before the block changes']() {
      this.assertReplacedBeforeChange('{{#each @list as |item|}}{{item}}{{/each}}!', 'a!', 'bc!');
    }

    ['@test content that ends with an {{#each}} block is replaced after the block changed']() {
      this.assertReplacedAfterChange('!{{#each @list as |item|}}{{item}}{{/each}}', '!a', '!bc');
    }

    ['@test content that ends with an {{#each}} block is replaced before the block changes']() {
      this.assertReplacedBeforeChange('!{{#each @list as |item|}}{{item}}{{/each}}', '!a', '!bc');
    }

    ['@test content that starts with a dynamic component is replaced after that component changed']() {
      this.assertReplacedAfterChange('{{component @inner}}!', 'A!', 'B!');
    }

    ['@test content that starts with a dynamic component is replaced before that component changes']() {
      this.assertReplacedBeforeChange('{{component @inner}}!', 'A!', 'B!');
    }

    ['@test content that ends with a dynamic component is replaced after that component changed']() {
      this.assertReplacedAfterChange('!{{component @inner}}', '!A', '!B');
    }

    ['@test content that ends with a dynamic component is replaced before that component changes']() {
      this.assertReplacedBeforeChange('!{{component @inner}}', '!A', '!B');
    }

    ['@test content that is a dynamic component is replaced after that component changed']() {
      this.assertReplacedAfterChange('{{component @inner}}', 'A', 'B');
    }

    ['@test content that is a dynamic component is replaced before that component changes']() {
      this.assertReplacedBeforeChange('{{component @inner}}', 'A', 'B');
    }

    ['@test content that is a component starting with an {{#if}} block is replaced after the block changed']() {
      this.assertReplacedAfterChange('{{flip-item on=@on}}', 'on', 'off');
    }

    ['@test content that is a component starting with an {{#if}} block is replaced before the block changes']() {
      this.assertReplacedBeforeChange('{{flip-item on=@on}}', 'on', 'off');
    }

    ['@test the content a dynamic component rendered after a change leaves with the block around it']() {
      let Flip = setComponentTemplate(
        this.compile('{{#if @on}}on{{else}}off{{/if}}'),
        templateOnly()
      );
      this.render('({{#if this.show}}[{{component this.value on=this.on}}]{{/if}})', {
        show: true,
        value: this.Plain,
        on: true,
      });
      this.assertText('([Plain])');

      runTask(() => set(this.context, 'value', Flip));
      this.assertText('([on])');

      runTask(() => set(this.context, 'on', false));
      this.assertText('([off])');

      runTask(() => set(this.context, 'show', false));
      this.assertText('()');

      runTask(() => set(this.context, 'on', true));
      this.assertText('()');

      runTask(() => set(this.context, 'show', true));
      this.assertText('([on])');
    }
  }
);

// A dynamic component invocation whose value defines no component when its
// template renders. `host.definition` is the value: of a Glimmer component
// (`this.definition`), of a classic one, or the `@definition` of a
// template-only one. `expected` is the text the host renders around the text
// of the invocation's component.
moduleFor(
  'GXT dynamic components that start without a definition',
  class extends RenderingTestCase {
    Foo = setComponentTemplate(this.compile('Foo'), templateOnly());
    Bar = setComponentTemplate(this.compile('Bar'), templateOnly());

    // Renders nothing, a component, another one, nothing, a component.
    assertFollows(setDefinition: (value: unknown) => void, expected: (content: string) => string) {
      this.assertText(expected(''));

      runTask(() => setDefinition(this.Foo));
      this.assertText(expected('Foo'));

      runTask(() => setDefinition(this.Bar));
      this.assertText(expected('Bar'));

      runTask(() => setDefinition(null));
      this.assertText(expected(''));

      runTask(() => setDefinition(this.Foo));
      this.assertText(expected('Foo'));
    }

    // `layout` is the template of a Glimmer component whose `definition`
    // starts as `initial`.
    assertGlimmerHost(
      layout: string,
      expected: (content: string) => string,
      initial: null | undefined = null
    ) {
      let hosts: Array<{ definition: unknown }> = [];
      class Host extends GlimmerComponent {
        @tracked definition: unknown = initial;
        on = true;
        list = ['a', 'b'];

        constructor(owner: Owner, args: object) {
          super(owner, args);
          hosts.push(this);
        }
      }
      this.owner.register('component:host', setComponentTemplate(this.compile(layout), Host));
      this.render('<Host />|{{#if this.more}}more{{/if}}', { more: false });
      this.assertFollows(
        (value) => (hosts[0]!.definition = value),
        (content) => `${expected(content)}|`
      );

      runTask(() => set(this.context, 'more', true));
      this.assertText(`${expected('Foo')}|more`);
    }

    // `layout` is the template of a template-only component with the
    // argument `@definition`.
    assertTemplateOnlyHost(layout: string, expected: (content: string) => string) {
      this.owner.register(
        'component:host',
        setComponentTemplate(this.compile(layout), templateOnly())
      );
      this.render('<Host @definition={{this.definition}} />|', { definition: null });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `${expected(content)}|`
      );
    }

    // The template of a classic component with the element `tagName` (none
    // for '') is the invocation of its `definition`.
    assertClassicHost(tagName: string) {
      expectClassicComponentDeprecation();
      let hosts: Host[] = [];
      class Host extends ClassicComponent {
        tagName = tagName;
        definition: unknown = null;

        init(properties?: object) {
          super.init(properties);
          hosts.push(this);
        }
      }
      this.owner.register(
        'component:host',
        setComponentTemplate(this.compile('{{component this.definition}}'), Host)
      );
      this.render('[<Host />]');
      this.assertFollows(
        (value) => set(hosts[0]!, 'definition', value),
        (content) => `[${content}]`
      );
    }

    ['@test {{component}} that is the template of a Glimmer component']() {
      this.assertGlimmerHost('{{component this.definition}}', (content) => content);
    }

    ['@test {{component}} of an undefined value that is the template of a Glimmer component']() {
      this.assertGlimmerHost('{{component this.definition}}', (content) => content, undefined);
    }

    ['@test {{component}} between text in the template of a Glimmer component']() {
      this.assertGlimmerHost('[{{component this.definition}}]', (content) => `[${content}]`);
    }

    ['@test {{component}} between elements in the template of a Glimmer component']() {
      this.assertGlimmerHost(
        '<b>[</b>{{component this.definition}}<b>]</b>',
        (content) => `[${content}]`
      );
    }

    ['@test {{component}} in an element in the template of a Glimmer component']() {
      this.assertGlimmerHost('<p>{{component this.definition}}</p>', (content) => content);
    }

    ['@test an angle-bracket invocation that is the template of a Glimmer component']() {
      this.assertGlimmerHost('<this.definition />', (content) => content);
    }

    ['@test an angle-bracket invocation between text in the template of a Glimmer component']() {
      this.assertGlimmerHost('[<this.definition />]', (content) => `[${content}]`);
    }

    ['@test {{component}} in an {{#if}} block of a Glimmer component']() {
      this.assertGlimmerHost(
        '{{#if this.on}}{{component this.definition}}{{/if}}',
        (content) => content
      );
    }

    ['@test {{component}} between text in an {{#if}} block of a Glimmer component']() {
      this.assertGlimmerHost(
        '({{#if this.on}}[{{component this.definition}}]{{/if}})',
        (content) => `([${content}])`
      );
    }

    ['@test {{component}} in an {{#each}} block of a Glimmer component']() {
      this.assertGlimmerHost(
        '{{#each this.list as |item|}}{{component this.definition}}{{/each}}',
        (content) => `${content}${content}`
      );
    }

    ['@test {{component}} after text in an {{#each}} block of a Glimmer component']() {
      this.assertGlimmerHost(
        '{{#each this.list as |item|}}{{item}}{{component this.definition}}{{/each}}',
        (content) => `a${content}b${content}`
      );
    }

    ['@test two {{component}} invocations next to each other in a Glimmer component']() {
      this.assertGlimmerHost(
        '{{component this.definition}}{{component this.definition}}',
        (content) => `${content}${content}`
      );
    }

    ['@test {{component}} that is the template of a template-only component']() {
      this.assertTemplateOnlyHost('{{component @definition}}', (content) => content);
    }

    ['@test {{component}} between text in the template of a template-only component']() {
      this.assertTemplateOnlyHost('[{{component @definition}}]', (content) => `[${content}]`);
    }

    ['@test an angle-bracket invocation that is the template of a template-only component']() {
      this.assertTemplateOnlyHost('<@definition />', (content) => content);
    }

    ['@test {{component}} between text in the precompiled template of a component']() {
      this.owner.register(
        'component:host',
        setComponentTemplate(precompileTemplate('[{{component @definition}}]'), templateOnly())
      );
      this.render('<Host @definition={{this.definition}} />|', { definition: null });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `[${content}]|`
      );
    }

    ['@test {{component}} in the block a component yields']() {
      this.owner.register(
        'component:host',
        setComponentTemplate(this.compile('[{{yield}}]'), templateOnly())
      );
      this.render('<Host>{{component this.definition}}</Host>|', { definition: null });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `[${content}]|`
      );
    }

    ['@test {{component}} in the template of a component in another component']() {
      this.owner.register(
        'component:inner-host',
        setComponentTemplate(this.compile('{{component @definition}}'), templateOnly())
      );
      this.owner.register(
        'component:host',
        setComponentTemplate(
          this.compile('<InnerHost @definition={{@definition}} />'),
          templateOnly()
        )
      );
      this.render('[<Host @definition={{this.definition}} />]', { definition: null });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `[${content}]`
      );
    }

    ['@test {{component}} that is the template of a classic component without an element']() {
      this.assertClassicHost('');
    }

    ['@test {{component}} that is the template of a classic component with an element']() {
      this.assertClassicHost('div');
    }

    ['@test {{component}} that is the root template']() {
      this.render('{{component this.definition}}', { definition: null });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => content
      );
    }

    ['@test {{component}} between text in the root template']() {
      this.render('[{{component this.definition}}]', { definition: undefined });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `[${content}]`
      );
    }

    ['@test an angle-bracket invocation between text in the root template']() {
      this.render('[<this.definition />]', { definition: null });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `[${content}]`
      );
    }

    ['@test {{component}} in an {{#if}} block of the root template']() {
      this.render('({{#if this.on}}{{component this.definition}}{{/if}})', {
        definition: null,
        on: true,
      });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `(${content})`
      );
    }

    ['@test {{component}} in an {{#each}} block of the root template']() {
      this.render('{{#each this.list as |item|}}{{item}}{{component this.definition}}{{/each}}', {
        definition: null,
        list: ['a', 'b'],
      });
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `a${content}b${content}`
      );
    }

    ['@test {{component}} in a block that renders after its template']() {
      this.owner.register(
        'component:host',
        setComponentTemplate(
          this.compile('({{#if @on}}[{{component @definition}}]{{/if}})'),
          templateOnly()
        )
      );
      this.render('<Host @on={{this.on}} @definition={{this.definition}} />', {
        on: false,
        definition: null,
      });
      this.assertText('()');

      runTask(() => set(this.context, 'on', true));
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `([${content}])`
      );
    }

    ['@test a component that starts with a definition renders nothing and a component again']() {
      this.owner.register(
        'component:host',
        setComponentTemplate(this.compile('[{{component @definition}}]'), templateOnly())
      );
      this.render('<Host @definition={{this.definition}} />', { definition: this.Foo });
      this.assertText('[Foo]');

      runTask(() => set(this.context, 'definition', null));
      this.assertFollows(
        (value) => set(this.context, 'definition', value),
        (content) => `[${content}]`
      );
    }
  }
);

moduleFor(
  'GXT dynamic components that start without a definition in a route template',
  class extends ApplicationTestCase {
    Foo = setComponentTemplate(precompileTemplate('Foo'), templateOnly());
    Bar = setComponentTemplate(precompileTemplate('Bar'), templateOnly());

    async assertFollows(template: string, expected: (content: string) => string) {
      class IndexController extends Controller {
        @tracked definition: unknown = null;
        on = true;
        list = ['a', 'b'];
      }
      this.add('controller:index', IndexController);
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.addTemplate('index', template);

      await this.visit('/');
      let controller = this.applicationInstance!.lookup('controller:index') as IndexController;
      this.assertText(`app:${expected('')}`);

      runTask(() => (controller.definition = this.Foo));
      this.assertText(`app:${expected('Foo')}`);

      runTask(() => (controller.definition = this.Bar));
      this.assertText(`app:${expected('Bar')}`);

      runTask(() => (controller.definition = null));
      this.assertText(`app:${expected('')}`);

      runTask(() => (controller.definition = this.Foo));
      this.assertText(`app:${expected('Foo')}`);
    }

    async ['@test {{component}} that is the route template']() {
      await this.assertFollows('{{component this.definition}}', (content) => content);
    }

    async ['@test {{component}} between text in the route template']() {
      await this.assertFollows('[{{component this.definition}}]', (content) => `[${content}]`);
    }

    async ['@test an angle-bracket invocation that is the route template']() {
      await this.assertFollows('<this.definition />', (content) => content);
    }

    async ['@test {{component}} in an {{#if}} block of the route template']() {
      await this.assertFollows(
        '({{#if this.on}}{{component this.definition}}{{/if}})',
        (content) => `(${content})`
      );
    }

    async ['@test {{component}} in an {{#each}} block of the route template']() {
      await this.assertFollows(
        '{{#each this.list as |item|}}{{item}}{{component this.definition}}{{/each}}',
        (content) => `a${content}b${content}`
      );
    }
  }
);

// What a content mustache renders for a value of each kind.
type ContentKind = 'text' | 'html' | 'empty' | 'node' | 'component';

// A dynamic component invocation between two text nodes, whose content has a
// content mustache (`{{@value}}`) at its edges, between its elements, or as
// its only node. The value changes its kind, so the mustache replaces its
// nodes, and the invocation's definition changes after.
moduleFor(
  'GXT dynamic components replace content whose values changed their kind',
  class extends RenderingTestCase {
    Plain = setComponentTemplate(this.compile('Plain'), templateOnly());
    Inner = setComponentTemplate(this.compile('<u>inner</u>'), templateOnly());
    node = document.createElement('p');

    valueOf(kind: ContentKind): unknown {
      switch (kind) {
        case 'text':
          return 'text';
        case 'html':
          return htmlSafe('<b>bold</b><i>italic</i>');
        case 'empty':
          return htmlSafe('');
        case 'node':
          return this.node;
        case 'component':
          return this.Inner;
      }
    }

    htmlOf(kind: ContentKind): string {
      switch (kind) {
        case 'text':
          return 'text';
        case 'html':
          return '<b>bold</b><i>italic</i>';
        case 'empty':
          return '';
        case 'node':
          return '<p></p>';
        case 'component':
          return '<u>inner</u>';
      }
    }

    // `Content` renders a value of the kind `from`, which changes to one of
    // the kind `to`; then another definition replaces the content: what the
    // mustache rendered last leaves the DOM, and it updates no more. Rendered
    // again, the content shows the value and follows it, and the invocation
    // follows its definition.
    assertReplaced(
      Content: object,
      wrap: (html: string) => string,
      from: ContentKind,
      to: ContentKind
    ) {
      this.render('[{{component this.definition value=this.value}}]{{#if this.more}}more{{/if}}', {
        definition: Content,
        value: this.valueOf(from),
        more: false,
      });
      this.assertHTML(`[${wrap(this.htmlOf(from))}]`);

      runTask(() => set(this.context, 'value', this.valueOf(to)));
      this.assertHTML(`[${wrap(this.htmlOf(to))}]`);

      runTask(() => set(this.context, 'definition', this.Plain));
      this.assertHTML('[Plain]');

      runTask(() => set(this.context, 'value', this.valueOf(from)));
      this.assertHTML('[Plain]');

      runTask(() => set(this.context, 'definition', Content));
      this.assertHTML(`[${wrap(this.htmlOf(from))}]`);

      runTask(() => set(this.context, 'value', this.valueOf(to)));
      this.assertHTML(`[${wrap(this.htmlOf(to))}]`);

      runTask(() => set(this.context, 'definition', null));
      this.assertHTML('[]');

      runTask(() => set(this.context, 'more', true));
      this.assertHTML('[]more');

      runTask(() => set(this.context, 'definition', Content));
      this.assertHTML(`[${wrap(this.htmlOf(to))}]more`);
    }

    // The content is a template-only component with the template `template`.
    assertTemplateReplaced(
      template: string,
      wrap: (html: string) => string,
      from: ContentKind,
      to: ContentKind
    ) {
      this.assertReplaced(
        setComponentTemplate(this.compile(template), templateOnly()),
        wrap,
        from,
        to
      );
    }

    ['@test content that is a value is replaced after text became HTML']() {
      this.assertTemplateReplaced('{{@value}}', (html) => html, 'text', 'html');
    }

    ['@test content that is a value is replaced after text became a node']() {
      this.assertTemplateReplaced('{{@value}}', (html) => html, 'text', 'node');
    }

    ['@test content that is a value is replaced after text became a component']() {
      this.assertTemplateReplaced('{{@value}}', (html) => html, 'text', 'component');
    }

    ['@test content that is a value is replaced after HTML became text']() {
      this.assertTemplateReplaced('{{@value}}', (html) => html, 'html', 'text');
    }

    ['@test content that is a value is replaced after empty HTML became HTML']() {
      this.assertTemplateReplaced('{{@value}}', (html) => html, 'empty', 'html');
    }

    ['@test content that is a value is replaced after HTML became empty HTML']() {
      this.assertTemplateReplaced('{{@value}}', (html) => html, 'html', 'empty');
    }

    ['@test content that is a value is replaced after a component became HTML']() {
      this.assertTemplateReplaced('{{@value}}', (html) => html, 'component', 'html');
    }

    ['@test content that starts with a value is replaced after text became HTML']() {
      this.assertTemplateReplaced('{{@value}}!', (html) => `${html}!`, 'text', 'html');
    }

    ['@test content that starts with a value is replaced after text became a component']() {
      this.assertTemplateReplaced('{{@value}}!', (html) => `${html}!`, 'text', 'component');
    }

    ['@test content that starts with a value is replaced after HTML became text']() {
      this.assertTemplateReplaced('{{@value}}!', (html) => `${html}!`, 'html', 'text');
    }

    ['@test content that ends with a value is replaced after text became HTML']() {
      this.assertTemplateReplaced('!{{@value}}', (html) => `!${html}`, 'text', 'html');
    }

    ['@test content that ends with a value is replaced after text became a node']() {
      this.assertTemplateReplaced('!{{@value}}', (html) => `!${html}`, 'text', 'node');
    }

    ['@test content that ends with a value is replaced after a component became text']() {
      this.assertTemplateReplaced('!{{@value}}', (html) => `!${html}`, 'component', 'text');
    }

    ['@test content with a value between its elements is replaced after text became HTML']() {
      this.assertTemplateReplaced(
        '<s>a</s>{{@value}}<s>b</s>',
        (html) => `<s>a</s>${html}<s>b</s>`,
        'text',
        'html'
      );
    }

    ['@test content with a value between its elements is replaced after HTML became a component']() {
      this.assertTemplateReplaced(
        '<s>a</s>{{@value}}<s>b</s>',
        (html) => `<s>a</s>${html}<s>b</s>`,
        'html',
        'component'
      );
    }

    ['@test content with a value in an element is replaced after text became HTML']() {
      this.assertTemplateReplaced('<s>{{@value}}</s>', (html) => `<s>${html}</s>`, 'text', 'html');
    }

    ['@test content with two values is replaced after text became HTML']() {
      this.assertTemplateReplaced(
        '{{@value}}{{@value}}',
        (html) => `${html}${html}`,
        'text',
        'html'
      );
    }

    ['@test content that is a value in an {{#if}} block is replaced after text became HTML']() {
      this.assertTemplateReplaced('{{#if true}}{{@value}}{{/if}}', (html) => html, 'text', 'html');
    }

    ['@test content that is a value of a Glimmer component is replaced after text became HTML']() {
      class Content extends GlimmerComponent<{ Args: { value: unknown } }> {
        get value() {
          return this.args.value;
        }
      }
      this.assertReplaced(
        setComponentTemplate(this.compile('{{this.value}}'), Content),
        (html) => html,
        'text',
        'html'
      );
    }

    ['@test content that ends with a value of a Glimmer component is replaced after HTML became text']() {
      class Content extends GlimmerComponent<{ Args: { value: unknown } }> {
        get value() {
          return this.args.value;
        }
      }
      this.assertReplaced(
        setComponentTemplate(this.compile('!{{this.value}}'), Content),
        (html) => `!${html}`,
        'html',
        'text'
      );
    }

    ['@test content of a precompiled template that is a value is replaced after text became HTML']() {
      this.assertReplaced(
        setComponentTemplate(precompileTemplate('{{@value}}'), templateOnly()),
        (html) => html,
        'text',
        'html'
      );
    }

    ['@test content of a precompiled template that starts with a value is replaced after HTML became text']() {
      this.assertReplaced(
        setComponentTemplate(precompileTemplate('{{@value}}!'), templateOnly()),
        (html) => `${html}!`,
        'html',
        'text'
      );
    }

    ['@test content that is a component whose template is a value is replaced after text became HTML']() {
      this.owner.register(
        'component:show-value',
        setComponentTemplate(this.compile('{{@value}}'), templateOnly())
      );
      this.assertTemplateReplaced(
        '<ShowValue @value={{@value}} />',
        (html) => html,
        'text',
        'html'
      );
    }

    ['@test a value that changed its kind leaves with the {{#if}} block around its component']() {
      this.owner.register(
        'component:show-value',
        setComponentTemplate(this.compile('{{@value}}'), templateOnly())
      );
      this.render('({{#if this.show}}<ShowValue @value={{this.value}} />{{/if}})', {
        show: true,
        value: 'text',
      });
      this.assertHTML('(text)');

      runTask(() => set(this.context, 'value', this.valueOf('html')));
      this.assertHTML(`(${this.htmlOf('html')})`);

      runTask(() => set(this.context, 'show', false));
      this.assertHTML('()');

      runTask(() => set(this.context, 'value', 'text'));
      this.assertHTML('()');

      runTask(() => set(this.context, 'show', true));
      this.assertHTML('(text)');
    }

    ['@test a value that changed its kind leaves with the {{#each}} row of its component']() {
      this.owner.register(
        'component:show-value',
        setComponentTemplate(this.compile('{{@value}}'), templateOnly())
      );
      this.render('({{#each this.list as |item|}}<ShowValue @value={{this.value}} />{{/each}})', {
        list: ['a', 'b'],
        value: 'text',
      });
      this.assertHTML('(texttext)');

      runTask(() => set(this.context, 'value', this.valueOf('html')));
      this.assertHTML(`(${this.htmlOf('html')}${this.htmlOf('html')})`);

      runTask(() => set(this.context, 'list', ['a']));
      this.assertHTML(`(${this.htmlOf('html')})`);

      runTask(() => set(this.context, 'list', []));
      this.assertHTML('()');
    }

    ['@test a value in a yielded block that changed its kind leaves with the {{#if}} block around the component']() {
      this.owner.register(
        'component:wrap-block',
        setComponentTemplate(this.compile('[{{yield}}]'), templateOnly())
      );
      this.render('({{#if this.show}}<WrapBlock>{{this.value}}</WrapBlock>{{/if}})', {
        show: true,
        value: 'text',
      });
      this.assertHTML('([text])');

      runTask(() => set(this.context, 'value', this.valueOf('html')));
      this.assertHTML(`([${this.htmlOf('html')}])`);

      runTask(() => set(this.context, 'show', false));
      this.assertHTML('()');

      runTask(() => set(this.context, 'show', true));
      this.assertHTML(`([${this.htmlOf('html')}])`);

      runTask(() => set(this.context, 'value', 'text'));
      this.assertHTML('([text])');
    }

    ['@test a value in the block of a dynamic component that changed its kind is replaced with it']() {
      let WrapBlock = setComponentTemplate(this.compile('{{yield}}'), templateOnly());
      this.render('[{{#component this.definition}}{{this.value}}{{/component}}]', {
        definition: WrapBlock,
        value: 'text',
      });
      this.assertHTML('[text]');

      runTask(() => set(this.context, 'value', this.valueOf('html')));
      this.assertHTML(`[${this.htmlOf('html')}]`);

      runTask(() => set(this.context, 'definition', this.Plain));
      this.assertHTML('[Plain]');

      runTask(() => set(this.context, 'value', 'text'));
      this.assertHTML('[Plain]');

      runTask(() => set(this.context, 'definition', WrapBlock));
      this.assertHTML('[text]');

      runTask(() => set(this.context, 'definition', null));
      this.assertHTML('[]');
    }

    ['@test a value that changed its kind leaves with the {{#if}} block it is in']() {
      this.render('({{#if this.show}}{{this.value}}{{/if}})', { show: true, value: 'text' });
      this.assertHTML('(text)');

      runTask(() => set(this.context, 'value', this.valueOf('html')));
      this.assertHTML(`(${this.htmlOf('html')})`);

      runTask(() => set(this.context, 'show', false));
      this.assertHTML('()');

      runTask(() => set(this.context, 'show', true));
      this.assertHTML(`(${this.htmlOf('html')})`);
    }

    ['@test a Glimmer component whose template starts with a value that changed its kind is not destroyed'](
      assert: QUnit['assert']
    ) {
      let instances: GlimmerComponent[] = [];
      class Content extends GlimmerComponent {
        constructor(owner: Owner, args: object) {
          super(owner, args);
          instances.push(this);
        }
      }
      this.owner.register(
        'component:show-value',
        setComponentTemplate(this.compile('{{@value}}!'), Content)
      );
      this.render('[<ShowValue @value={{this.value}} />]{{#if this.more}}more{{/if}}', {
        value: 'text',
        more: true,
      });
      this.assertHTML('[text!]more');

      runTask(() => set(this.context, 'value', this.valueOf('html')));
      this.assertHTML(`[${this.htmlOf('html')}!]more`);

      // The block's teardown destroys the components that left the document.
      runTask(() => set(this.context, 'more', false));
      this.assertHTML(`[${this.htmlOf('html')}!]`);
      assert.strictEqual(instances.length, 1, 'one component is created');
      assert.false(instances[0]!.isDestroying, 'the component is not destroyed');

      runTask(() => set(this.context, 'value', 'again'));
      this.assertHTML('[again!]');
    }
  }
);
