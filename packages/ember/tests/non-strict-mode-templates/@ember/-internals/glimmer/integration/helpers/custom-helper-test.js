import { DEBUG } from '@glimmer/env';

import { RenderingTestCase, moduleFor, runTask } from 'internal-test-helpers';
import { Helper } from '@ember/-internals/glimmer';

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
