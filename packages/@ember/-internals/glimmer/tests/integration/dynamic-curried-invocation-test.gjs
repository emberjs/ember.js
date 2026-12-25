import Component from '@glimmer/component';
import { isDestroyed, registerDestructor } from '@glimmer/destroyable';
import { DEBUG } from '@glimmer/env';
import {
  helperCapabilities,
  modifierCapabilities,
  setHelperManager,
  setModifierManager,
} from '@glimmer/manager';
import { UNDEFINED_REFERENCE } from '@glimmer/reference';
import { tracked } from '@glimmer/tracking';
import Helper from '@ember/component/helper';
import { concat } from '@ember/helper';
import { on } from '@ember/modifier';
import { click, render, settled } from '@ember/test-helpers';
import { setupRenderingTest } from 'ember-qunit';
import { module, test } from 'qunit';

const isEq = (a, b) => a === b;

function createFunctionModifier(fn) {
  let def = function modifierFn() {
    fn(...arguments);
  };
  setModifierManager(
    () => ({
      capabilities: modifierCapabilities('3.22'),
      createModifier() {
        return { teardown: null };
      },
      installModifier(state, element, args) {
        state.teardown = fn(element, args.positional, args.named) || null;
      },
      updateModifier(state, args) {
        if (state.teardown) {
          state.teardown();
          state.teardown = null;
        }
        state.teardown = fn(state.element, args.positional, args.named) || null;
      },
      destroyModifier(state) {
        if (state.teardown) {
          state.teardown();
          state.teardown = null;
        }
      },
    }),
    def
  );
  return def;
}

module('Dynamic & curried invocation', function (hooks) {
  setupRenderingTest(hooks);

  test('switching between curried helpers does not accumulate positional args or leak named args', async function (assert) {
    class State {
      @tracked which = 'a';
      @tracked callerPos = 'caller';
      @tracked callerNamed = 'caller-z';
    }

    let state = new State();
    let calls = [];

    function record(...allArgs) {
      let named = allArgs.pop();
      calls.push({
        positional: allArgs,
        named: Object.fromEntries(Object.entries(named)),
      });
      return `${allArgs.join(',')}|${Object.keys(named)
        .sort()
        .map((k) => `${k}=${named[k]}`)
        .join(',')}`;
    }

    await render(
      <template>
        {{#let
          (helper record 'a' shared='from-a' onlyA='A')
          (helper record 'b' shared='from-b' onlyB='B')
          as |helperA helperB|
        }}
          {{#let (if (isEq state.which 'a') helperA helperB) as |activeHelper|}}
            {{(activeHelper state.callerPos z=state.callerNamed)}}
          {{/let}}
        {{/let}}
      </template>
    );

    assert.dom().hasText('a,caller|onlyA=A,shared=from-a,z=caller-z');

    state.which = 'b';
    await settled();

    assert.dom().hasText('b,caller|onlyB=B,shared=from-b,z=caller-z');

    state.which = 'a';
    await settled();

    assert.dom().hasText('a,caller|onlyA=A,shared=from-a,z=caller-z');
    assert.deepEqual(
      calls.map((c) => c.positional),
      [
        ['a', 'caller'],
        ['b', 'caller'],
        ['a', 'caller'],
      ],
      'positional arguments never accumulate across dynamic curried helper switches'
    );
  });

  test('switching from a curried helper to a plain helper does not leak curried args', async function (assert) {
    class State {
      @tracked useCurried = true;
    }

    let state = new State();

    function format(...allArgs) {
      let named = allArgs.pop();
      return `${allArgs.join(',')}|${Object.keys(named)
        .sort()
        .map((k) => `${k}=${named[k]}`)
        .join(',')}`;
    }

    await render(
      <template>
        {{#let (helper format 'curried' leaked='yes') as |curriedHelper|}}
          {{#let (if state.useCurried curriedHelper format) as |activeHelper|}}
            {{(activeHelper 'caller' keep='ok')}}
          {{/let}}
        {{/let}}
      </template>
    );

    assert.dom().hasText('curried,caller|keep=ok,leaked=yes');

    state.useCurried = false;
    await settled();

    assert.dom().hasText('caller|keep=ok');

    state.useCurried = true;
    await settled();

    assert.dom().hasText('curried,caller|keep=ok,leaked=yes');
  });

  test('toggling a curried helper on and off does not duplicate positional args', async function (assert) {
    class State {
      @tracked enabled = true;
    }

    let state = new State();

    function joinPos(...allArgs) {
      return allArgs.join('-');
    }

    await render(
      <template>
        {{#let (helper joinPos 'first') as |h1|}}
          {{#let (if state.enabled (helper h1 'second')) as |active|}}
            {{concat (active 'third')}}
          {{/let}}
        {{/let}}
      </template>
    );

    assert.dom().hasText('first-second-third');

    state.enabled = false;
    await settled();
    assert.dom().hasText('');

    state.enabled = true;
    await settled();
    assert.dom().hasText('first-second-third');

    state.enabled = false;
    await settled();
    state.enabled = true;
    await settled();
    assert.dom().hasText('first-second-third');
  });

  test('curried helper named args use a null-prototype map and ignore Object.prototype keys', async function (assert) {
    function inspect(named) {
      let protoChecks = ['toString', 'constructor', 'valueOf', 'hasOwnProperty'].map(
        (key) => `${key}:${key in named}:${named[key] === undefined}`
      );
      return `${named.a}|${protoChecks.join(',')}`;
    }

    await render(
      <template>
        {{#let (helper inspect a='ok') as |curried|}}
          {{(curried b='two')}}
        {{/let}}
      </template>
    );

    assert
      .dom()
      .hasText(
        'ok|toString:false:true,constructor:false:true,valueOf:false:true,hasOwnProperty:false:true'
      );
  });

  test('switching a dynamic helper through null does not destroy UNDEFINED_REFERENCE and destroys old helper instances', async function (assert) {
    assert.false(isDestroyed(UNDEFINED_REFERENCE), 'precond: UNDEFINED_REFERENCE is live');

    class TrackedClassHelper extends Helper {
      compute([label]) {
        return `class:${label}`;
      }

      willDestroy() {
        assert.step('class-helper-destroyed');
        super.willDestroy();
      }
    }

    class State {
      @tracked currentHelper = TrackedClassHelper;
      @tracked show = true;
    }

    let state = new State();

    await render(
      <template>
        {{#if state.show}}
          {{concat (state.currentHelper 'v1')}}
        {{/if}}
      </template>
    );

    assert.dom().hasText('class:v1');

    state.currentHelper = null;
    await settled();

    assert.dom().hasText('');
    assert.verifySteps(['class-helper-destroyed']);
    assert.false(
      isDestroyed(UNDEFINED_REFERENCE),
      'UNDEFINED_REFERENCE is not destroyed when helper switches to null'
    );

    state.currentHelper = TrackedClassHelper;
    await settled();

    assert.dom().hasText('class:v1');
    assert.false(
      isDestroyed(UNDEFINED_REFERENCE),
      'UNDEFINED_REFERENCE is not destroyed when switching away from null'
    );

    state.show = false;
    await settled();

    assert.verifySteps(['class-helper-destroyed']);
    assert.false(
      isDestroyed(UNDEFINED_REFERENCE),
      'UNDEFINED_REFERENCE remains live after unmount'
    );
  });

  test('dynamic curried helper with custom helper manager cleans up destroyables on switch and unmount', async function (assert) {
    class ResourceHelper {}

    setHelperManager(
      () => ({
        capabilities: helperCapabilities('3.23', {
          hasValue: true,
          hasDestroyable: true,
        }),
        createHelper(_def, args) {
          let bucket = { args };
          registerDestructor(bucket, () => {
            assert.step(`destroy:${args.positional[0]}`);
          });
          return bucket;
        },
        getValue(bucket) {
          return `${bucket.args.positional.join(':')}|${bucket.args.named.tag}`;
        },
        getDestroyable(bucket) {
          return bucket;
        },
      }),
      ResourceHelper
    );

    class State {
      @tracked mode = 'first';
      @tracked show = true;
    }

    let state = new State();

    await render(
      <template>
        {{#if state.show}}
          {{#let
            (helper ResourceHelper 'h1' tag='t1') (helper ResourceHelper 'h2' tag='t2')
            as |h1 h2|
          }}
            {{#let
              (if (isEq state.mode 'first') h1 (if (isEq state.mode 'second') h2 null))
              as |h|
            }}
              {{(h 'caller')}}
            {{/let}}
          {{/let}}
        {{/if}}
      </template>
    );

    assert.dom().hasText('h1:caller|t1');

    state.mode = 'second';
    await settled();
    assert.dom().hasText('h2:caller|t2');
    assert.verifySteps(['destroy:h1']);

    state.mode = 'none';
    await settled();
    assert.dom().hasText('');
    assert.verifySteps(['destroy:h2']);

    state.mode = 'first';
    await settled();
    assert.dom().hasText('h1:caller|t1');
    assert.false(isDestroyed(UNDEFINED_REFERENCE), 'UNDEFINED_REFERENCE stays live');

    state.show = false;
    await settled();
    assert.verifySteps(['destroy:h1']);
  });

  test('switching from a curried modifier to an uncurried modifier or positional-less curried modifier does not leak args', async function (assert) {
    let observed = [];

    let recordMod = createFunctionModifier((_el, positional, named) => {
      observed.push({
        positional: [...positional],
        named: Object.fromEntries(Object.entries(named)),
      });
    });

    class State {
      @tracked mode = 'curriedBoth';
    }

    let state = new State();

    await render(
      <template>
        {{#let
          (modifier recordMod 'curriedPos' leaked='yes') (modifier recordMod onlyNamed='two')
          as |curriedBoth curriedNamedOnly|
        }}
          {{#let
            (if
              (isEq state.mode 'curriedBoth')
              curriedBoth
              (if (isEq state.mode 'namedOnly') curriedNamedOnly recordMod)
            )
            as |activeMod|
          }}
            <div {{activeMod 'callerPos' keep='ok'}}></div>
          {{/let}}
        {{/let}}
      </template>
    );

    assert.deepEqual(observed, [
      { positional: ['curriedPos', 'callerPos'], named: { leaked: 'yes', keep: 'ok' } },
    ]);

    state.mode = 'plain';
    await settled();

    assert.deepEqual(observed[1], {
      positional: ['callerPos'],
      named: { keep: 'ok' },
    });

    state.mode = 'curriedBoth';
    await settled();
    state.mode = 'namedOnly';
    await settled();

    assert.deepEqual(observed[3], {
      positional: ['callerPos'],
      named: { onlyNamed: 'two', keep: 'ok' },
    });
  });

  test('curried modifier named args use a null-prototype map and ignore Object.prototype keys', async function (assert) {
    let result;

    let inspectMod = createFunctionModifier((_el, _positional, named) => {
      let protoChecks = ['toString', 'constructor', 'valueOf', 'hasOwnProperty'].map(
        (key) => `${key}:${key in named}:${named[key] === undefined}`
      );
      result = `${named.a}|${protoChecks.join(',')}`;
    });

    await render(
      <template>
        {{#let (modifier inspectMod a='ok') as |curried|}}
          <div {{curried b='two'}}></div>
        {{/let}}
      </template>
    );

    assert.strictEqual(
      result,
      'ok|toString:false:true,constructor:false:true,valueOf:false:true,hasOwnProperty:false:true'
    );
  });

  test('clearing a reactive dynamic modifier to null and updating tracked state does not crash', async function (assert) {
    class State {
      @tracked show = true;
      @tracked enabled = true;
      @tracked count = 1;
    }

    let state = new State();

    let countMod = {};
    setModifierManager(
      () => ({
        capabilities: modifierCapabilities('3.22'),
        createModifier() {
          return { element: null };
        },
        installModifier(instance, element, args) {
          instance.element = element;
          let value = args.positional[0];
          element.textContent = `count:${value}`;
          assert.step(`install:${value}`);
        },
        updateModifier(instance, args) {
          let value = args.positional[0];
          instance.element.textContent = `count:${value}`;
          assert.step(`update:${value}`);
        },
        destroyModifier(instance) {
          instance.element.textContent = 'removed';
          assert.step('destroy');
        },
      }),
      countMod
    );

    await render(
      <template>
        {{#if state.show}}
          <div {{(if state.enabled countMod) state.count}}></div>
        {{/if}}
      </template>
    );

    assert.dom('div').hasText('count:1');
    assert.verifySteps(['install:1']);

    state.count = 2;
    await settled();
    assert.dom('div').hasText('count:2');
    assert.verifySteps(['update:2']);

    state.enabled = false;
    await settled();
    assert.dom('div').hasText('removed');
    assert.verifySteps(['destroy']);

    // Updating the previously tracked argument while the modifier is null must not crash.
    state.count = 3;
    await settled();
    assert.dom('div').hasText('removed');
    assert.verifySteps([]);

    state.enabled = true;
    await settled();
    assert.dom('div').hasText('count:3');
    assert.verifySteps(['install:3']);

    state.count = 4;
    await settled();
    assert.dom('div').hasText('count:4');
    assert.verifySteps(['update:4']);

    state.show = false;
    await settled();
    assert.verifySteps(['destroy']);
  });

  test('switching a curried {{on}} modifier to null and updating its reactive handler does not crash', async function (assert) {
    class State {
      @tracked enabled = true;
      @tracked handler = () => assert.step('handler-1');
    }

    let state = new State();

    await render(
      <template>
        <button type='button' {{(if state.enabled (modifier on 'click' state.handler))}}>
          Click
        </button>
      </template>
    );

    await click('button');
    assert.verifySteps(['handler-1']);

    state.enabled = false;
    await settled();

    state.handler = () => assert.step('handler-2');
    await settled();

    await click('button');
    assert.verifySteps([]);

    state.enabled = true;
    await settled();

    await click('button');
    assert.verifySteps(['handler-2']);
  });

  test('currying undefined consistently returns null on initial and subsequent evaluations', async function (assert) {
    class SampleComponent extends Component {
      <template>sample</template>
    }

    let sampleHelper = () => 'h';
    let sampleMod = createFunctionModifier(() => {});

    class State {
      @tracked comp = undefined;
      @tracked h = undefined;
      @tracked mod = undefined;
    }

    let state = new State();
    let seen = [];

    function capture(comp, h, mod) {
      seen.push({ comp, h, mod });
      return `${comp === null}:${h === null}:${mod === null}`;
    }

    await render(
      <template>
        {{(capture (component state.comp) (helper state.h) (modifier state.mod))}}
      </template>
    );

    assert.dom().hasText('true:true:true');
    assert.strictEqual(seen[0].comp, null, 'initial undefined component curries to null');
    assert.strictEqual(seen[0].h, null, 'initial undefined helper curries to null');
    assert.strictEqual(seen[0].mod, null, 'initial undefined modifier curries to null');

    state.comp = SampleComponent;
    state.h = sampleHelper;
    state.mod = sampleMod;
    await settled();

    assert.dom().hasText('false:false:false');

    state.comp = undefined;
    state.h = undefined;
    state.mod = undefined;
    await settled();

    assert.dom().hasText('true:true:true');
  });

  if (DEBUG) {
    test('cross-type currying: curried modifier wrapped in (helper) does not invoke modifier as a helper', async function (assert) {
      let modCalled = false;
      let fnMod = createFunctionModifier(() => {
        modCalled = true;
      });

      await assert.rejects(
        render(
          <template>
            {{#let (modifier fnMod 'arg') as |curriedMod|}}
              {{#let (helper curriedMod 'extra') as |badHelper|}}
                {{(badHelper)}}
              {{/let}}
            {{/let}}
          </template>
        ),
        /Expected a dynamic helper definition, but received an object or function that did not have a helper manager associated with it/
      );
      assert.false(modCalled, 'curried modifier was not invoked as a helper');
    });

    test('cross-type currying: curried component wrapped in (helper) rejects with missing helper manager', async function (assert) {
      class MyComp extends Component {
        <template>comp</template>
      }

      await assert.rejects(
        render(
          <template>
            {{#let (component MyComp) as |curriedComp|}}
              {{#let (helper curriedComp) as |badHelper|}}
                {{(badHelper)}}
              {{/let}}
            {{/let}}
          </template>
        ),
        /Expected a dynamic helper definition, but received an object or function that did not have a helper manager associated with it/
      );
    });

    test('cross-type currying: curried helper invoked as angle-bracket component rejects cleanly', async function (assert) {
      let plainFn = () => 'helper-value';

      await assert.rejects(
        render(
          <template>
            {{#let (helper plainFn 'arg') as |curriedHelper|}}
              <curriedHelper />
            {{/let}}
          </template>
        ),
        /Expected a dynamic component definition, but received an object or function that did not have a component manager associated with it/
      );
    });

    test('cross-type currying: curried modifier invoked as angle-bracket component rejects cleanly', async function (assert) {
      let fnMod = createFunctionModifier(() => {});

      await assert.rejects(
        render(
          <template>
            {{#let (modifier fnMod 'arg') as |curriedMod|}}
              <curriedMod />
            {{/let}}
          </template>
        ),
        /Expected a dynamic component definition, but received an object or function that did not have a component manager associated with it/
      );
    });

    test('cross-type currying: curried helper passed to block {{#component}} rejects cleanly', async function (assert) {
      let plainFn = () => 'helper-value';

      await assert.rejects(
        render(
          <template>
            {{#let (helper plainFn 'arg') as |curriedHelper|}}
              {{#component curriedHelper}}{{/component}}
            {{/let}}
          </template>
        ),
        /The `\{\{component\}\}` helper received an invalid value/
      );
    });

    test('cross-type currying: curried helper wrapped in (modifier) rejects with missing modifier manager', async function (assert) {
      let plainFn = () => 'helper-value';

      await assert.rejects(
        render(
          <template>
            {{#let (helper plainFn 'arg') as |curriedHelper|}}
              {{#let (modifier curriedHelper) as |badMod|}}
                <div {{badMod}}></div>
              {{/let}}
            {{/let}}
          </template>
        ),
        /Expected a dynamic modifier definition, but received an object or function that did not have a modifier manager associated with it/
      );
    });
  }

  test('curried component preserves __proto__ named argument without mutating prototype', async function (assert) {
    class ShowProto extends Component {
      get ownKeys() {
        return Object.keys(this.args).join(',');
      }

      get protoVal() {
        return this.args['__proto__'];
      }

      <template>{{this.ownKeys}}:{{this.protoVal}}</template>
    }

    await render(
      <template>
        {{#let (component ShowProto __proto__='custom-proto') as |Curried|}}
          <Curried />
        {{/let}}
      </template>
    );

    assert.dom().hasText('__proto__:custom-proto');
  });
});
