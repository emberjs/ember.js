import { CURRIED_COMPONENT, CURRIED_HELPER } from '@glimmer/constants/lib/curried';
import { isDestroyed } from '@glimmer/destroyable';
import GlimmerComponent from '@glimmer/component';
import { createConstRef, UNDEFINED_REFERENCE, valueForRef } from '@glimmer/reference';
import { curry, resolveCurriedValue } from '@glimmer/runtime/lib/curried-value';
import createCurryRef from '@glimmer/runtime/lib/references/curry-value';
import {
  defineComponent,
  defineSimpleHelper,
  jitSuite,
  RenderTest,
  test,
} from '@glimmer-workspace/integration-tests';

class DynamicHelpersResolutionModeTest extends RenderTest {
  static suiteName = 'dynamic helpers in resolution mode';

  @test
  'Can invoke a yielded nested helper in resolution mode'() {
    const foo = defineSimpleHelper(() => 'Hello, world!');
    this.registerComponent('TemplateOnly', 'Bar', '{{#let @x as |x|}}{{x.foo}}{{/let}}');

    this.render('<Bar @x={{this.x}} />', { x: { foo } });
    this.assertHTML('Hello, world!');
    this.assertStableRerender();
  }

  @test
  'Can use a dynamic helper with nested helpers'() {
    const foo = defineSimpleHelper(() => 'world!');
    const bar = defineSimpleHelper((value: string) => 'Hello, ' + value);
    const Bar = defineComponent({ foo }, '{{this.bar (foo)}}', {
      definition: class extends GlimmerComponent {
        bar = bar;
      },
    });

    this.renderComponent(Bar);
    this.assertHTML('Hello, world!');
    this.assertStableRerender();
  }

  @test
  'Can use a dynamic helper with nested dynamic helpers'() {
    const foo = defineSimpleHelper(() => 'world!');
    const bar = defineSimpleHelper((value: string) => 'Hello, ' + value);
    const Bar = defineComponent({}, '{{this.bar (this.foo)}}', {
      definition: class extends GlimmerComponent {
        foo = foo;
        bar = bar;
      },
    });

    this.renderComponent(Bar);
    this.assertHTML('Hello, world!');
    this.assertStableRerender();
  }

  @test
  'Switching between curried and plain dynamic helpers does not accumulate or leak args'(
    assert: Assert
  ) {
    let calls: Array<{ positional: unknown[]; named: Record<string, unknown> }> = [];
    const format = (...allArgs: unknown[]) => {
      let named = allArgs.pop() as Record<string, unknown>;
      calls.push({ positional: allArgs, named: Object.fromEntries(Object.entries(named)) });
      return `${allArgs.join(',')}|${Object.keys(named)
        .sort()
        .map((k) => `${k}=${String(named[k])}`)
        .join(',')}`;
    };

    this.render(
      `
      {{~#let (helper this.format 'a' shared='from-a' onlyA='1') (helper this.format 'b' shared='from-b' onlyB='2') as |hA hB|~}}
        {{~#let (if this.isA hA (if this.isB hB this.format)) as |active|~}}
          {{(active 'caller' keep='ok')}}
        {{~/let~}}
      {{~/let~}}
      `,
      { format, isA: true, isB: false }
    );

    this.assertHTML('a,caller|keep=ok,onlyA=1,shared=from-a');

    this.rerender({ isA: false, isB: true });
    this.assertHTML('b,caller|keep=ok,onlyB=2,shared=from-b');

    this.rerender({ isA: false, isB: false });
    this.assertHTML('caller|keep=ok');

    this.rerender({ isA: true, isB: false });
    this.assertHTML('a,caller|keep=ok,onlyA=1,shared=from-a');

    assert.deepEqual(
      calls.map((c) => c.positional),
      [['a', 'caller'], ['b', 'caller'], ['caller'], ['a', 'caller']]
    );
  }

  @test
  'Curried dynamic helper named args do not inherit Object.prototype'(assert: Assert) {
    const inspect = (named: Record<string, unknown>) => {
      assert.false('toString' in named, 'toString is not inherited');
      assert.strictEqual(named['toString'], undefined, 'toString lookup is undefined');
      assert.strictEqual(named['constructor'], undefined, 'constructor lookup is undefined');
      return String(named['a']);
    };

    this.render(`{{#let (helper this.inspect a='ok') as |curried|}}{{(curried b='two')}}{{/let}}`, {
      inspect,
    });
    this.assertHTML('ok');
  }

  @test
  'Switching a dynamic helper through null does not destroy UNDEFINED_REFERENCE'(assert: Assert) {
    assert.false(isDestroyed(UNDEFINED_REFERENCE), 'UNDEFINED_REFERENCE starts live');
    const greet = () => 'hi';

    this.render(`{{concat (this.fn)}}`, { fn: greet as unknown });
    this.assertHTML('hi');

    this.rerender({ fn: null });
    this.assertHTML('');
    assert.false(isDestroyed(UNDEFINED_REFERENCE), 'UNDEFINED_REFERENCE stays live after null');

    this.rerender({ fn: greet });
    this.assertHTML('hi');
    assert.false(
      isDestroyed(UNDEFINED_REFERENCE),
      'UNDEFINED_REFERENCE stays live after switching back from null'
    );
  }

  @test
  'createCurryRef handles initial undefined and null args on an already-curried value'(
    assert: Assert
  ) {
    let undefRef = createCurryRef(
      CURRIED_HELPER,
      createConstRef(undefined, 'undef'),
      {},
      null,
      null,
      true
    );
    assert.strictEqual(valueForRef(undefRef), null, 'initial undefined returns null');

    let fn = () => 'ok';
    let alreadyCurried = curry(CURRIED_HELPER, fn, {}, null);
    let passThroughRef = createCurryRef(
      CURRIED_HELPER,
      createConstRef(alreadyCurried, 'alreadyCurried'),
      {},
      null,
      null,
      true
    );
    assert.strictEqual(
      valueForRef(passThroughRef),
      alreadyCurried,
      'already-curried value with null args is preserved instead of returning null'
    );

    let curriedComp = curry(CURRIED_COMPONENT, {}, {}, null);
    let mismatched = curry(CURRIED_HELPER, curriedComp as unknown as object, {}, null);
    let resolved = resolveCurriedValue(mismatched);
    assert.strictEqual(
      resolved.definition,
      curriedComp,
      'resolveCurriedValue does not unwrap across mismatched CurriedType values'
    );
  }
}

jitSuite(DynamicHelpersResolutionModeTest);
