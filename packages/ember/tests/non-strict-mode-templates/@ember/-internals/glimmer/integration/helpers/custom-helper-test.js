import { DEBUG } from '@glimmer/env';

import { RenderingTestCase, moduleFor, runTask, defineSimpleHelper } from 'internal-test-helpers';
import { Helper } from '@ember/-internals/glimmer';
import Component from '@glimmer/component';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';

moduleFor(
  'non-strict-mode-templates: Helpers test: custom helpers',
  class extends RenderingTestCase {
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

    ['@test it cannot override built-in syntax']() {
      this.registerHelper('array', () => 'Nope');
      expectAssertion(() => {
        this.render(`{{array this.foo 'LOL'}}`, { foo: true });
      }, /You attempted to overwrite the built-in helper "array" which is not allowed. Please rename the helper./);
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
  }
);

if (DEBUG) {
  moduleFor(
    'non-strict-mode-templates: Helpers test: argument-less helper invocation in named arguments position',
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
