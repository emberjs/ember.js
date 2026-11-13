import { DEBUG } from '@glimmer/env';

import {
  RenderingTestCase,
  moduleFor,
  runDestroy,
  runTask,
  defineSimpleHelper,
} from 'internal-test-helpers';
import { Helper } from '@ember/-internals/glimmer';
import Component from '@glimmer/component';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { registerDestructor } from '@ember/destroyable';

class JoinWords extends Helper {
  compute(params) {
    return params.join(' ');
  }
}

moduleFor(
  'Helpers test: custom helpers',
  class extends RenderingTestCase {
    ['@test a class helper and a function helper get `(fn)` results and actions passed as named arguments as they are'](
      assert
    ) {
      // In the compat build a helper's named arguments were read by calling
      // every function among them. The native build passes every argument as
      // a literal or a getter it reads with exactly one call, so a function
      // value is never taken for a getter there; the test guards both.
      let received = {};
      let calls = [];
      this.registerCustomHelper(
        'class-helper',
        class extends Helper {
          compute(_positional, named) {
            received.classSave = named.save;
            received.classAction = named.action;
            return 'class';
          }
        }
      );
      this.registerHelper('function-helper', (_positional, named) => {
        received.functionSave = named.save;
        received.functionAction = named.action;
        return 'function';
      });

      this.render(
        `{{class-helper save=(fn this.save 1) action=this.act}} {{function-helper save=(fn this.save 2) action=this.act}}`,
        {
          save: (n) => calls.push(`save ${n}`),
          act: () => calls.push('act'),
        }
      );

      this.assertText('class function');
      assert.deepEqual(calls, [], 'nothing is called when the helpers render');
      assert.strictEqual(typeof received.classSave, 'function', 'the class helper gets the (fn)');
      assert.strictEqual(
        typeof received.functionSave,
        'function',
        'the function helper gets the (fn)'
      );
      assert.strictEqual(
        received.classAction,
        this.context.act,
        'the class helper gets the action'
      );
      assert.strictEqual(
        received.functionAction,
        this.context.act,
        'the function helper gets the action'
      );

      received.classSave();
      received.functionSave();
      received.classAction();
      assert.deepEqual(calls, ['save 1', 'save 2', 'act'], 'and calls them when it likes');
    }

    ['@test an arrow a helper returns, passed positionally to another helper, is the value'](
      assert
    ) {
      let received = [];
      this.registerHelper('make-arrow', () => () => 'called');
      this.registerHelper('describe', ([fn]) => {
        received.push(fn);
        return typeof fn;
      });
      this.registerCustomHelper(
        'describe-class',
        class extends Helper {
          compute([fn]) {
            received.push(fn);
            return typeof fn;
          }
        }
      );

      this.render('{{describe (make-arrow)}} {{describe-class (make-arrow)}}');

      this.assertText('function function');
      assert.strictEqual(received.length, 2);
      assert.deepEqual(
        received.map((fn) => fn()),
        ['called', 'called'],
        'the arrows, not their results'
      );
    }

    ['@test it cannot override built-in syntax']() {
      this.registerHelper('array', () => 'Nope');
      expectAssertion(() => {
        this.render(`{{array this.foo 'LOL'}}`, { foo: true });
      }, /You attempted to overwrite the built-in helper "array" which is not allowed. Please rename the helper./);
    }

    ['@test it can resolve custom simple helpers with or without dashes']() {
      this.registerHelper('hello', () => 'hello');
      this.registerHelper('hello-world', () => 'hello world');

      this.render('{{hello}} | {{hello-world}}');

      this.assertText('hello | hello world');

      runTask(() => this.rerender());

      this.assertText('hello | hello world');
    }

    ['@test it does not resolve helpers with a `.` (period)'](assert) {
      if (!DEBUG) {
        assert.ok(true, 'nothing to do in prod builds, assertion is stripped');
        return;
      }

      this.registerHelper('hello.world', () => 'hello world');

      // cannot use `expectAssertion` because the error is thrown in glimmer-vm
      // (and doesn't go through Ember's own assertion internals)
      assert.throws(() => {
        this.render('{{hello.world}}');
      }, /You attempted to render a path \(`\{\{hello\.world\}\}`\), but hello was not in scope/);
    }

    ['@test it can resolve custom class-based helpers with or without dashes']() {
      this.registerCustomHelper(
        'hello',
        class extends Helper {
          compute() {
            return 'hello';
          }
        }
      );

      this.registerCustomHelper(
        'hello-world',
        class extends Helper {
          compute() {
            return 'hello world';
          }
        }
      );

      this.render('{{hello}} | {{hello-world}}');

      this.assertText('hello | hello world');

      runTask(() => this.rerender());

      this.assertText('hello | hello world');
    }

    ['@test class-based helper can recompute a new value'](assert) {
      let computeCount = 0;
      let helper;

      this.registerCustomHelper(
        'hello-world',
        class extends Helper {
          constructor(owner) {
            super(owner);
            helper = this;
            registerDestructor(this, () => assert.step('destructor'));
          }

          compute() {
            return ++computeCount;
          }
        }
      );

      this.render('{{hello-world}}');

      this.assertText('1');

      runTask(() => this.rerender());

      this.assertText('1');

      runTask(() => helper.recompute());

      this.assertText('2');

      assert.verifySteps([], 'the helper is not destroyed on recomputation');

      runDestroy(this.root);

      assert.verifySteps(['destructor']);
    }

    ['@test class-based helper lifecycle'](assert) {
      let helper;

      this.registerCustomHelper(
        'hello-world',
        class extends Helper {
          constructor(owner) {
            super(owner);
            assert.step('constructor');
            helper = this;
            registerDestructor(this, () => assert.step('destructor'));
          }

          compute() {
            assert.step('compute');
          }
        }
      );

      this.render('{{#if this.show}}{{hello-world}}{{/if}}', {
        show: true,
      });

      assert.verifySteps(['constructor', 'compute']);

      runTask(() => this.rerender());

      assert.verifySteps([]);

      runTask(() => helper.recompute());

      assert.verifySteps(['compute']);

      runTask(() => set(this.context, 'show', false));

      assert.verifySteps(['destructor']);
    }

    ['@test class-based helper with static arguments can recompute a new value'](assert) {
      let computeCount = 0;
      let helper;

      this.registerCustomHelper(
        'hello-world',
        class extends Helper {
          constructor(owner) {
            super(owner);
            helper = this;
            registerDestructor(this, () => assert.step('destructor'));
          }

          compute() {
            return ++computeCount;
          }
        }
      );

      this.render('{{hello-world "whut"}}');

      this.assertText('1');

      runTask(() => this.rerender());

      this.assertText('1');

      runTask(() => helper.recompute());

      this.assertText('2');

      assert.verifySteps([], 'the helper is not destroyed on recomputation');

      runDestroy(this.root);

      assert.verifySteps(['destructor']);
    }

    // https://github.com/emberjs/ember.js/issues/14774
    ['@test class-based helper with static arguments can recompute a new value without a runloop'](
      assert
    ) {
      let computeCount = 0;
      let helper;

      this.registerCustomHelper(
        'hello-world',
        class extends Helper {
          constructor(owner) {
            super(owner);
            helper = this;
            registerDestructor(this, () => assert.step('destructor'));
          }

          compute() {
            return ++computeCount;
          }
        }
      );

      this.render('{{hello-world "whut"}}');

      this.assertText('1');

      runTask(() => this.rerender());

      this.assertText('1');

      helper.recompute();

      this.assertText('2');

      assert.verifySteps([], 'the helper is not destroyed on recomputation');

      runDestroy(this.root);

      assert.verifySteps(['destructor']);
    }

    ['@test helper params can be returned']() {
      this.registerHelper('hello-world', (values) => {
        return values;
      });

      this.render('{{#each (hello-world this.model) as |item|}}({{item}}){{/each}}', {
        model: ['bob'],
      });

      this.assertText('(bob)');
    }

    ['@test helper hash can be returned']() {
      this.registerHelper('hello-world', (_, hash) => {
        return hash.model;
      });

      this.render(`{{get (hello-world model=this.model) 'name'}}`, {
        model: { name: 'bob' },
      });

      this.assertText('bob');
    }

    ['@test simple helper is called for param changes'](assert) {
      let computeCount = 0;

      this.registerHelper('hello-world', ([value]) => {
        computeCount++;
        return `${value}-value`;
      });

      this.render('{{hello-world this.model.name}}', {
        model: { name: 'bob' },
      });

      this.assertText('bob-value');

      assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

      runTask(() => this.rerender());

      this.assertText('bob-value');

      assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

      runTask(() => set(this.context, 'model.name', 'sal'));

      this.assertText('sal-value');

      assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');

      runTask(() => set(this.context, 'model', { name: 'bob' }));

      this.assertText('bob-value');

      assert.strictEqual(computeCount, 3, 'compute is called exactly 3 times');
    }

    ['@test class-based helper compute is called for param changes'](assert) {
      let createCount = 0;
      let computeCount = 0;

      this.registerCustomHelper(
        'hello-world',
        class extends Helper {
          constructor(owner) {
            super(owner);
            createCount++;
          }

          compute([value]) {
            computeCount++;
            return `${value}-value`;
          }
        }
      );

      this.render('{{hello-world this.model.name}}', {
        model: { name: 'bob' },
      });

      this.assertText('bob-value');

      assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

      runTask(() => this.rerender());

      this.assertText('bob-value');

      assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

      runTask(() => set(this.context, 'model.name', 'sal'));

      this.assertText('sal-value');

      assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');

      runTask(() => set(this.context, 'model', { name: 'bob' }));

      this.assertText('bob-value');

      assert.strictEqual(computeCount, 3, 'compute is called exactly 3 times');
      assert.strictEqual(createCount, 1, 'helper is only created once');
    }

    ['@test simple helper receives params, hash']() {
      this.registerHelper('hello-world', (_params, _hash) => {
        return `params: ${JSON.stringify(_params)}, hash: ${JSON.stringify(_hash)}`;
      });

      this.render('{{hello-world this.model.name "rich" first=this.model.age last="sam"}}', {
        model: {
          name: 'bob',
          age: 42,
        },
      });

      this.assertText('params: ["bob","rich"], hash: {"first":42,"last":"sam"}');

      runTask(() => this.rerender());

      this.assertText('params: ["bob","rich"], hash: {"first":42,"last":"sam"}');

      runTask(() => set(this.context, 'model.name', 'sal'));

      this.assertText('params: ["sal","rich"], hash: {"first":42,"last":"sam"}');

      runTask(() => set(this.context, 'model.age', 28));

      this.assertText('params: ["sal","rich"], hash: {"first":28,"last":"sam"}');

      runTask(() => set(this.context, 'model', { name: 'bob', age: 42 }));

      this.assertText('params: ["bob","rich"], hash: {"first":42,"last":"sam"}');
    }

    ['@test class-based helper receives params, hash']() {
      this.registerCustomHelper(
        'hello-world',
        class extends Helper {
          compute(_params, _hash) {
            return `params: ${JSON.stringify(_params)}, hash: ${JSON.stringify(_hash)}`;
          }
        }
      );

      this.render('{{hello-world this.model.name "rich" first=this.model.age last="sam"}}', {
        model: {
          name: 'bob',
          age: 42,
        },
      });

      this.assertText('params: ["bob","rich"], hash: {"first":42,"last":"sam"}');

      runTask(() => this.rerender());

      this.assertText('params: ["bob","rich"], hash: {"first":42,"last":"sam"}');

      runTask(() => set(this.context, 'model.name', 'sal'));

      this.assertText('params: ["sal","rich"], hash: {"first":42,"last":"sam"}');

      runTask(() => set(this.context, 'model.age', 28));

      this.assertText('params: ["sal","rich"], hash: {"first":28,"last":"sam"}');

      runTask(() => set(this.context, 'model', { name: 'bob', age: 42 }));

      this.assertText('params: ["bob","rich"], hash: {"first":42,"last":"sam"}');
    }

    ['@test class-based helper usable in subexpressions']() {
      this.registerCustomHelper(
        'join-words',
        class extends Helper {
          compute(params) {
            return params.join(' ');
          }
        }
      );

      this.render(
        `{{join-words "Who"
                   (join-words "overcomes" "by")
                   this.model.reason
                   (join-words (join-words "hath overcome but" "half"))
                   (join-words "his" (join-words "foe"))}}`,
        { model: { reason: 'force' } }
      );

      this.assertText('Who overcomes by force hath overcome but half his foe');

      runTask(() => this.rerender());

      this.assertText('Who overcomes by force hath overcome but half his foe');

      runTask(() => set(this.context, 'model.reason', 'Nickleback'));

      this.assertText('Who overcomes by Nickleback hath overcome but half his foe');

      runTask(() => set(this.context, 'model', { reason: 'force' }));

      this.assertText('Who overcomes by force hath overcome but half his foe');
    }

    ['@test parameterless helper is usable in subexpressions']() {
      this.registerHelper('should-show', () => {
        return true;
      });

      this.render(`{{#if (should-show)}}true{{/if}}`);

      this.assertText('true');

      runTask(() => this.rerender());

      this.assertText('true');
    }

    ['@test parameterless helper is usable in attributes']() {
      this.registerHelper('foo-bar', () => {
        return 'baz';
      });

      this.render(`<div data-foo-bar="{{foo-bar}}"></div>`);

      this.assertHTML('<div data-foo-bar="baz"></div>');

      runTask(() => this.rerender());

      this.assertHTML('<div data-foo-bar="baz"></div>');
    }

    ['@test simple helper not usable with a block'](assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      this.registerHelper('some-helper', () => {});

      assert.throws(() => {
        this.render(`{{#some-helper}}{{/some-helper}}`);
      }, /Attempted to resolve `some-helper`, which was expected to be a component, but nothing was found./);
    }

    ['@test class-based helper not usable with a block'](assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      this.registerCustomHelper(
        'some-helper',
        class extends Helper {
          compute() {}
        }
      );

      assert.throws(() => {
        this.render(`{{#some-helper}}{{/some-helper}}`);
      }, /Attempted to resolve `some-helper`, which was expected to be a component, but nothing was found./);
    }

    ['@test simple helper not usable within element'](assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      this.registerHelper('some-helper', () => {});

      assert.throws(() => {
        this.render(`<div {{some-helper}}></div>`);
      }, /Attempted to resolve `some-helper`, which was expected to be a modifier, but nothing was found./);
    }

    ['@test class-based helper not usable within element'](assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      this.registerCustomHelper(
        'some-helper',
        class extends Helper {
          compute() {}
        }
      );

      assert.throws(() => {
        this.render(`<div {{some-helper}}></div>`);
      }, /Attempted to resolve `some-helper`, which was expected to be a modifier, but nothing was found./);
    }

    ['@test class-based helper is torn down'](assert) {
      this.registerCustomHelper(
        'some-helper',
        class extends Helper {
          constructor(owner) {
            super(owner);
            registerDestructor(this, () => assert.step('destructor'));
          }

          compute() {
            return 'must define a compute';
          }
        }
      );

      this.render(`{{some-helper}}`);

      runDestroy(this.root);

      assert.verifySteps(['destructor']);
    }

    ['@test class-based helper used in subexpression can recompute']() {
      let helper;
      let phrase = 'overcomes by';

      this.registerCustomHelper(
        'dynamic-segment',
        class extends Helper {
          constructor(owner) {
            super(owner);
            helper = this;
          }

          compute() {
            return phrase;
          }
        }
      );

      this.registerCustomHelper('join-words', JoinWords);

      this.render(
        `{{join-words "Who"
                   (dynamic-segment)
                   "force"
                   (join-words (join-words "hath overcome but" "half"))
                   (join-words "his" (join-words "foe"))}}`
      );

      this.assertText('Who overcomes by force hath overcome but half his foe');

      runTask(() => this.rerender());

      this.assertText('Who overcomes by force hath overcome but half his foe');

      phrase = 'believes his';

      runTask(() => helper.recompute());

      this.assertText('Who believes his force hath overcome but half his foe');

      phrase = 'overcomes by';

      runTask(() => helper.recompute());

      this.assertText('Who overcomes by force hath overcome but half his foe');
    }

    ['@test class-based helper used in subexpression can recompute component']() {
      let helper;
      let phrase = 'overcomes by';

      this.registerCustomHelper(
        'dynamic-segment',
        class extends Helper {
          constructor(owner) {
            super(owner);
            helper = this;
          }

          compute() {
            return phrase;
          }
        }
      );

      this.registerCustomHelper('join-words', JoinWords);

      this.owner.register(
        'component:some-component',
        setComponentTemplate(
          precompileTemplate('{{@first}} {{@second}} {{@third}} {{@fourth}} {{@fifth}}'),
          class extends Component {}
        )
      );

      this.render(
        `{{some-component first="Who"
                   second=(dynamic-segment)
                   third="force"
                   fourth=(join-words (join-words "hath overcome but" "half"))
                   fifth=(join-words "his" (join-words "foe"))}}`
      );

      this.assertText('Who overcomes by force hath overcome but half his foe');

      runTask(() => this.rerender());

      this.assertText('Who overcomes by force hath overcome but half his foe');

      phrase = 'believes his';

      runTask(() => helper.recompute());

      this.assertText('Who believes his force hath overcome but half his foe');

      phrase = 'overcomes by';

      runTask(() => helper.recompute());

      this.assertText('Who overcomes by force hath overcome but half his foe');
    }

    ['@test class-based helper used in subexpression is destroyed'](assert) {
      this.registerCustomHelper(
        'dynamic-segment',
        class extends Helper {
          phrase = 'overcomes by';

          constructor(owner) {
            super(owner);
            registerDestructor(this, () => assert.step('destructor'));
          }

          compute() {
            return this.phrase;
          }
        }
      );

      this.registerCustomHelper('join-words', JoinWords);

      this.render(
        `{{join-words "Who"
                   (dynamic-segment)
                   "force"
                   (join-words (join-words "hath overcome but" "half"))
                   (join-words "his" (join-words "foe"))}}`
      );

      runDestroy(this.root);

      assert.verifySteps(['destructor'], 'the helper is destroyed after a view is destroyed');
    }

    ['@test simple helper can be invoked manually via `owner.factoryFor(...).create().compute()'](
      assert
    ) {
      this.registerHelper('some-helper', () => {
        assert.ok(true, 'some-helper helper invoked');
        return 'lolol';
      });

      let instance = this.owner.factoryFor('helper:some-helper').create();

      assert.equal(typeof instance.compute, 'function', 'expected instance.compute to be present');
      assert.equal(instance.compute(), 'lolol', 'can invoke `.compute`');
    }

    ['@test class-based helper can be invoked manually via `owner.factoryFor(...).create().compute()'](
      assert
    ) {
      this.registerCustomHelper(
        'some-helper',
        class extends Helper {
          compute() {
            assert.ok(true, 'some-helper helper invoked');
            return 'lolol';
          }
        }
      );

      let instance = this.owner.factoryFor('helper:some-helper').create();

      assert.equal(typeof instance.compute, 'function', 'expected instance.compute to be present');
      assert.equal(instance.compute(), 'lolol', 'can invoke `.compute`');
    }

    ['@test class-based helper in native ES syntax receives owner'](assert) {
      let testContext = this;
      this.add(
        'helper:hello-world',
        class extends Helper {
          constructor(owner) {
            super(owner);

            assert.equal(owner, testContext.owner, 'owner was passed as a constructor argument');
          }

          compute() {
            return 'huzza!';
          }
        }
      );

      this.render('{{hello-world}}');

      this.assertText('huzza!');
    }

    '@test Can resolve a helper'() {
      this.registerHelper('hello-world', ([text]) => text ?? 'Hello, world!');

      this.render('[{{helper "hello-world"}}][{{helper (helper "hello-world") "wow"}}]');
      this.assertText('[Hello, world!][wow]');
      this.assertStableRerender();
    }

    '@test Cannot dynamically resolve a helper'(assert) {
      this.registerHelper('hello-world', () => 'Hello, world!');

      if (DEBUG) {
        expectAssertion(
          () => this.render('{{helper this.name}}', { name: 'hello-world' }),
          /Passing a dynamic string to the `\(helper\)` keyword is disallowed\./
        );
      } else {
        assert.expect(0);
      }
    }

    '@test Can use a curried dynamic helper'() {
      let val = defineSimpleHelper((value) => value);

      this.owner.register(
        'component:foo',
        setComponentTemplate(precompileTemplate('{{@value}}'), class extends Component {})
      );

      this.owner.register(
        'component:bar',
        setComponentTemplate(
          precompileTemplate('<Foo @value={{helper this.val "Hello, world!"}}/>'),
          class extends Component {
            val = val;
          }
        )
      );

      this.render('<Bar/>');
      this.assertText('Hello, world!');
      this.assertStableRerender();
    }

    '@test Can use a dynamic helper with nested helpers'() {
      let foo = defineSimpleHelper(() => 'world!');
      let bar = defineSimpleHelper((value) => 'Hello, ' + value);

      this.owner.register(
        'component:baz',
        setComponentTemplate(
          precompileTemplate('{{this.bar (this.foo)}}'),
          class extends Component {
            foo = foo;
            bar = bar;
          }
        )
      );

      this.render('<Baz/>');
      this.assertText('Hello, world!');
      this.assertStableRerender();
    }

    ['@test helpers are not computed eagerly when used with if expressions'](assert) {
      this.registerHelper('is-ok', () => 'hello');
      this.registerHelper('throws-error', () => assert.ok(false, 'helper was computed eagerly'));

      this.render('{{if true (is-ok) (throws-error)}}');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }

    ['@test accessing negative index of positional args returns undefined']() {
      this.registerHelper('my-helper', (positional) => {
        return String(positional[-1]);
      });

      this.render('{{my-helper "hello"}}');

      this.assertText('undefined');
      this.assertStableRerender();
    }
  }
);

if (DEBUG) {
  class HelperMutatingArgsTests extends RenderingTestCase {
    buildCompute() {
      return (params, hash) => {
        this.assert.throws(() => {
          params.push('foo');

          // cannot assert error message as it varies by platform
        });

        this.assert.throws(() => {
          hash.foo = 'bar';

          // cannot assert error message as it varies by platform
        });

        this.assert.throws(() => {
          hash.someUnusedHashProperty = 'bar';

          // cannot assert error message as it varies by platform
        });
      };
    }

    ['@test cannot mutate params - no positional specified / named specified']() {
      this.render('{{test-helper foo=this.bar}}', { bar: 'derp' });
    }

    ['@test cannot mutate params - positional specified / no named specified']() {
      this.render('{{test-helper this.bar}}', { bar: 'derp' });
    }

    ['@test cannot mutate params - positional specified / named specified']() {
      this.render('{{test-helper this.bar foo=this.qux}}', { bar: 'derp', qux: 'baz' });
    }

    ['@test cannot mutate params - no positional specified / no named specified']() {
      this.render('{{test-helper}}', { bar: 'derp', qux: 'baz' });
    }
  }

  moduleFor(
    'Helpers test: mutation triggers errors - class based helper',
    class extends HelperMutatingArgsTests {
      constructor() {
        super(...arguments);

        let compute = this.buildCompute();

        this.registerCustomHelper(
          'test-helper',
          class extends Helper {
            compute = compute;
          }
        );
      }
    }
  );

  moduleFor(
    'Helpers test: mutation triggers errors - simple helper',
    class extends HelperMutatingArgsTests {
      constructor() {
        super(...arguments);

        let compute = this.buildCompute();

        this.registerHelper('test-helper', compute);
      }
    }
  );

  moduleFor(
    'Helpers test: argument-less helper invocation in named arguments position',
    class extends RenderingTestCase {
      constructor() {
        super(...arguments);

        this.owner.register(
          'component:bar',
          setComponentTemplate(
            precompileTemplate('[{{is-string @content}}][{{@content}}]'),
            class extends Component {}
          )
        );

        this.registerHelper('is-string', ([value]) => typeof value === 'string');
      }

      ['@test invoking an argument-less helper without parens in named argument position throws'](
        assert
      ) {
        this.registerHelper('foo', () => 'Hello, world!');

        assert.throws(
          () => this.render('<Bar @content={{foo}} />', { foo: 'Not it!' }),
          `A resolved helper cannot be passed as a named argument as the syntax is ` +
            `ambiguously a pass-by-reference or invocation. Use the ` +
            `\`{{helper 'foo-helper}}\` helper to pass by reference or explicitly ` +
            `invoke the helper with parens: \`{{(fooHelper)}}\`.`
        );
      }

      ['@test invoking an argument-less helper with parens in named argument position']() {
        this.registerHelper('foo', () => 'Hello, world!');

        expectNoDeprecation(() => this.render('<Bar @content={{(foo)}} />', { foo: 'Not it!' }));

        this.assertText('[true][Hello, world!]');
        this.assertStableRerender();
      }

      ['@test invoking an argument-less helper with quotes in named argument position']() {
        this.registerHelper('foo', () => 'Hello, world!');

        expectNoDeprecation(() => this.render('<Bar @content="{{foo}}" />', { foo: 'Not it!' }));

        this.assertText('[true][Hello, world!]');
        this.assertStableRerender();
      }

      ['@test passing a local helper in named argument position']() {
        let foo = defineSimpleHelper(() => 'Hello, world!');

        expectNoDeprecation(() =>
          this.render(`{{#let this.foo as |foo|}}<Bar @content={{foo}} />{{/let}}`, { foo })
        );

        this.assertText('[false][Hello, world!]');
        this.assertStableRerender();
      }

      // TODO: this one really should work, and there is a passing test in glimmer-vm,
      // but somehow it doesn't work here. This is almost certainly a VM bug as something
      // is trying to call `block.compile()` but `block` is the reference for `this.foo`.
      // So the execution stack is probably off-by-one or something.

      ['@test invoking a local helper with parens in named argument position']() {
        let foo = defineSimpleHelper(() => 'Hello, world!');

        expectNoDeprecation(() =>
          this.render(`{{#let this.foo as |foo|}}<Bar @content={{(foo)}} />{{/let}}`, { foo })
        );

        this.assertText('[true][Hello, world!]');
        this.assertStableRerender();
      }

      ['@skip invoking a helper with quotes in named argument position']() {
        let foo = defineSimpleHelper(() => 'Hello, world!');

        expectNoDeprecation(() =>
          this.render(`{{#let this.foo as |foo|}}<Bar @content="{{foo}}" />{{/let}}`, { foo })
        );

        this.assertText('[true][Hello, world!]');
        this.assertStableRerender();
      }
    }
  );
}
