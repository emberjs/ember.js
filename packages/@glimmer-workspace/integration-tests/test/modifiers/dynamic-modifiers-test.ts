import { trackedObject } from '@ember/reactive/collections';
import GlimmerComponent from '@glimmer/component';
import {
  defineComponent,
  defineSimpleHelper,
  defineSimpleModifier,
  jitSuite,
  RenderTest,
  syntaxErrorFor,
  test,
} from '@glimmer-workspace/integration-tests';

class DynamicModifiersResolutionModeTest extends RenderTest {
  static suiteName = 'dynamic modifiers in resolution mode';

  @test
  'Can use a dynamic modifier'() {
    const foo = defineSimpleModifier((element: Element) => (element.innerHTML = 'Hello, world!'));

    this.registerComponent(
      'Glimmer',
      'Bar',
      '<div {{this.foo}}></div>',
      class extends GlimmerComponent {
        foo = foo;
      }
    );

    this.render('<Bar/>');
    this.assertHTML('<div>Hello, world!</div>');
    this.assertStableRerender();
  }

  @test
  'Can use a nested argument as a modifier'() {
    const foo = defineSimpleModifier((element: Element) => (element.innerHTML = 'Hello, world!'));
    this.registerComponent('TemplateOnly', 'Foo', '<div {{@x.foo}}></div>');

    this.render('<Foo @x={{this.x}}/>', { x: { foo } });
    this.assertHTML('<div>Hello, world!</div>');
    this.assertStableRerender();
  }

  @test
  'Can pass curried modifier as argument and invoke dynamically'() {
    const foo = defineSimpleModifier((element: Element, [value]: [string]): void => {
      element.innerHTML = value;
    });
    this.registerComponent('TemplateOnly', 'Foo', '<div {{@value}}></div>');

    this.render('<Foo @value={{modifier this.foo "Hello, world!"}}/>', { foo });
    this.assertHTML('<div>Hello, world!</div>');
    this.assertStableRerender();
  }

  @test
  'Can pass curried modifier as argument and invoke dynamically (with args, multi-layer)'() {
    const foo = defineSimpleModifier(
      (element: Element, values: string[]) => (element.innerHTML = values.join(' '))
    );
    this.registerComponent('TemplateOnly', 'Foo', '<div {{@value "three"}}></div>');
    this.registerComponent('TemplateOnly', 'Bar', '<Foo @value={{modifier @value "two"}}/>');

    this.render('<Bar @value={{modifier this.foo "one"}}/>', { foo });
    this.assertHTML('<div>one two three</div>');
    this.assertStableRerender();
  }

  @test
  'Modifiers with dynamic arguments receive the correct number of arguments'(assert: Assert) {
    let receivedArgs: unknown[] = [];
    const foo = defineSimpleModifier((_element: unknown, args: unknown[]) => (receivedArgs = args));

    this.render(
      `
      {{~#let (modifier this.foo this.outer) as |foo|~}}
        <div {{ (if this.cond (modifier foo this.inner)) }}>General Kenobi!</div>
      {{~/let~}}
      `,
      { foo, inner: 'x', outer: 'y', cond: true }
    );

    this.assertHTML('<div>General Kenobi!</div>');
    this.assertStableRerender();
    assert.deepEqual(receivedArgs, ['y', 'x']);
    this.rerender({ cond: false });
    this.rerender({ cond: true });
    assert.deepEqual(receivedArgs, ['y', 'x']);
  }

  @test
  'Can pass curried modifier as argument and invoke dynamically (with args)'() {
    const foo = defineSimpleModifier(
      (element: Element, [first, second]: string[]) => (element.innerHTML = `${first} ${second}`)
    );
    this.registerComponent('TemplateOnly', 'Foo', '<div {{@value "world!"}}></div>');

    this.render('<Foo @value={{modifier this.foo "Hello,"}}/>', { foo });
    this.assertHTML('<div>Hello, world!</div>');
    this.assertStableRerender();
  }

  @test
  'Can pass curried modifier as argument and invoke dynamically (with named args)'() {
    const foo = defineSimpleModifier(
      (element: Element, _: unknown, { greeting }: { greeting: string }) =>
        (element.innerHTML = greeting)
    );
    this.registerComponent(
      'TemplateOnly',
      'Foo',
      '<div {{@value greeting="Hello, Nebula!"}}></div>'
    );

    this.render('<Foo @value={{modifier this.foo greeting="Hello, world!"}}/>', { foo });
    this.assertHTML('<div>Hello, Nebula!</div>');
    this.assertStableRerender();
  }

  @test
  'Can pass curried modifier as argument and invoke dynamically (with named args, multi-layer)'() {
    const foo = defineSimpleModifier(
      (element: Element, _: unknown, { greeting, name }: { greeting: string; name: string }) =>
        (element.innerHTML = `${greeting} ${name}`)
    );

    this.registerComponent('TemplateOnly', 'Foo', '<div {{@value name="Nebula!"}}></div>');
    this.registerComponent(
      'TemplateOnly',
      'Bar',
      '<Foo @value={{modifier @value greeting="Hello," name="world!"}}/>'
    );

    this.render('<Bar @value={{modifier this.foo greeting="Hola,"}}/>', { foo });
    this.assertHTML('<div>Hello, Nebula!</div>');
    this.assertStableRerender();
  }

  @test
  'Can invoke a yielded nested modifier'() {
    const foo = defineSimpleModifier((element: Element) => (element.innerHTML = 'Hello, world!'));
    this.registerComponent(
      'TemplateOnly',
      'Bar',
      '{{#let @x as |x|}}<div {{x.foo}}></div>{{/let}}'
    );

    this.render('<Bar @x={{this.x}} />', { x: { foo } });
    this.assertHTML('<div>Hello, world!</div>');
    this.assertStableRerender();
  }

  @test
  'Cannot invoke a modifier definition based on this fallback lookup in resolution mode'() {
    this.assert.throws(
      () => {
        this.registerComponent('TemplateOnly', 'Bar', '<div {{x.foo}}></div>');
      },
      syntaxErrorFor(
        'You attempted to invoke a path (`{{x.foo}}`) as a modifier, but x was not in scope',
        '{{x.foo}}',
        'an unknown module',
        1,
        5
      )
    );
  }

  @test
  'Can use a dynamic modifier with a nested helper'() {
    const foo = defineSimpleHelper(() => 'Hello, world!');
    const bar = defineSimpleModifier(
      (element: Element, value: string) => (element.innerHTML = value)
    );
    const Bar = defineComponent({ foo }, '<div {{this.bar (foo)}}></div>', {
      definition: class extends GlimmerComponent {
        bar = bar;
      },
    });

    this.renderComponent(Bar);
    this.assertHTML('<div>Hello, world!</div>');
    this.assertStableRerender();
  }

  @test
  'Can use a dynamic modifier with a nested dynamic helper'() {
    const foo = defineSimpleHelper(() => 'Hello, world!');
    const bar = defineSimpleModifier(
      (element: Element, value: string) => (element.innerHTML = value)
    );
    const Bar = defineComponent({}, '<div {{this.bar (this.foo)}}></div>', {
      definition: class extends GlimmerComponent {
        foo = foo;
        bar = bar;
      },
    });

    this.renderComponent(Bar);
    this.assertHTML('<div>Hello, world!</div>');
    this.assertStableRerender();
  }

  @test
  'Destroys a dynamic modifier that was set after the initial render when its block is removed'(
    assert: Assert
  ) {
    const foo = defineSimpleModifier(() => {
      assert.step('install');

      return () => assert.step('destroy');
    });

    const Bar = defineComponent({}, '{{#if @show}}<div {{@foo}}></div>{{/if}}');
    const args = trackedObject<Record<string, unknown>>({ show: true, foo: undefined });

    this.renderComponent(Bar, args);
    assert.verifySteps([]);

    args['foo'] = foo;
    this.rerender();
    assert.verifySteps(['install']);

    args['show'] = false;
    this.rerender();
    assert.verifySteps(['destroy']);
  }

  @test
  'Destroys a dynamic modifier that was set after the initial render when the render result is destroyed'(
    assert: Assert
  ) {
    const foo = defineSimpleModifier(() => {
      assert.step('install');

      return () => assert.step('destroy');
    });

    const Bar = defineComponent({}, '<div {{@foo}}></div>');
    const args = trackedObject<Record<string, unknown>>({ foo: undefined });

    this.renderComponent(Bar, args);
    assert.verifySteps([]);

    args['foo'] = foo;
    this.rerender();
    assert.verifySteps(['install']);

    this.destroy();
    assert.verifySteps(['destroy']);
  }

  @test
  'Switching from a curried modifier to an uncurried modifier or positional-less curried modifier does not leak args'(
    assert: Assert
  ) {
    let observed: Array<{ positional: unknown[]; named: Record<string, unknown> }> = [];
    const record = defineSimpleModifier(
      (_element: Element, positional: unknown[], named: Record<string, unknown>) => {
        observed.push({
          positional: [...positional],
          named: Object.fromEntries(Object.entries(named)),
        });
      }
    );

    this.render(
      `
      {{~#let (modifier this.record 'curriedPos' leaked='yes') (modifier this.record onlyNamed='two') as |curriedBoth curriedNamedOnly|~}}
        {{~#let (if this.isBoth curriedBoth (if this.isNamedOnly curriedNamedOnly this.record)) as |active|~}}
          <div {{active 'callerPos' keep='ok'}}></div>
        {{~/let~}}
      {{~/let~}}
      `,
      { record, isBoth: true, isNamedOnly: false }
    );

    assert.deepEqual(observed[0], {
      positional: ['curriedPos', 'callerPos'],
      named: { leaked: 'yes', keep: 'ok' },
    });

    this.rerender({ isBoth: false, isNamedOnly: false });
    assert.deepEqual(observed[1], {
      positional: ['callerPos'],
      named: { keep: 'ok' },
    });

    this.rerender({ isBoth: true, isNamedOnly: false });
    this.rerender({ isBoth: false, isNamedOnly: true });
    assert.deepEqual(observed[3], {
      positional: ['callerPos'],
      named: { onlyNamed: 'two', keep: 'ok' },
    });
  }

  @test
  'Curried dynamic modifier named args do not inherit Object.prototype'(assert: Assert) {
    const inspect = defineSimpleModifier(
      (_element: Element, _positional: unknown[], named: Record<string, unknown>) => {
        assert.false('toString' in named, 'toString is not inherited');
        assert.strictEqual(named['toString'], undefined, 'toString lookup is undefined');
        assert.strictEqual(named['constructor'], undefined, 'constructor lookup is undefined');
        assert.strictEqual(named['a'], 'ok');
      }
    );

    this.render(
      `{{#let (modifier this.inspect a='ok') as |curried|}}<div {{curried b='two'}}></div>{{/let}}`,
      { inspect }
    );
  }

  @test
  'Clearing a reactive dynamic modifier to null and updating tracked args does not crash'(
    assert: Assert
  ) {
    const mod = defineSimpleModifier((element: Element, [count]: [number]) => {
      element.textContent = `count:${count}`;
      assert.step(`run:${count}`);
    });

    const Bar = defineComponent({}, '<div {{@mod @count}}></div>');
    const args = trackedObject<Record<string, unknown>>({ mod, count: 1 });

    this.renderComponent(Bar, args);
    this.assertHTML('<div>count:1</div>');
    assert.verifySteps(['run:1']);

    args['count'] = 2;
    this.rerender();
    this.assertHTML('<div>count:2</div>');
    assert.verifySteps(['run:2']);

    args['mod'] = null;
    this.rerender();
    assert.verifySteps([]);

    args['count'] = 3;
    this.rerender();
    assert.verifySteps([]);

    args['mod'] = mod;
    this.rerender();
    this.assertHTML('<div>count:3</div>');
    assert.verifySteps(['run:3']);
  }
}

jitSuite(DynamicModifiersResolutionModeTest);
