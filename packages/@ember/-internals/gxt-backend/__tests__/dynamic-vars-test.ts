/**
 * `-with-dynamic-vars` and `-get-dynamic-var` keys (compat, GXT_MODE).
 *
 * `outletState` is the only key of Ember's `DynamicScope` (renderer.ts), which
 * asserts for another one. The compat backend raises that assertion when the
 * block or the call renders, not when the template compiles: what a render
 * creates before it gets there is created, and a branch that does not render
 * asserts nothing.
 *
 * The three `asserts as it renders` tests state a compat check on these two
 * private keywords. The Glimmer VM does not reach the assertion (checked on
 * the classic test page): a `-with-dynamic-vars` block with another key
 * renders its body, and `-get-dynamic-var` of another key throws "Expected
 * value to be present".
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { moduleFor, RenderingTestCase } from 'internal-test-helpers';
import { DEBUG } from '@glimmer/env';

declare const expectAssertion: (fn: () => unknown, expected?: RegExp | string) => void;

const WITH_FOO =
  /Using `-with-dynamic-scope` is only supported for `outletState` \(you used `foo`\)\./;
const GET_FOO =
  /Using `-get-dynamic-scope` is only supported for `outletState` \(you used `foo`\)\./;

moduleFor(
  'GXT -with-dynamic-vars keys',
  class extends RenderingTestCase {
    ['@test a -with-dynamic-vars block with another key asserts as it renders'](
      assert: QUnit['assert']
    ) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      let source = '{{#-with-dynamic-vars foo="bar"}}body{{/-with-dynamic-vars}}';

      this.compile(source);
      expectAssertion(() => this.render(source), WITH_FOO);
    }

    ['@test a -get-dynamic-var of another key asserts as it renders'](assert: QUnit['assert']) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      let source = '{{-get-dynamic-var "foo"}}';

      this.compile(source);
      expectAssertion(() => this.render(source), GET_FOO);
    }

    ['@test a (-get-dynamic-var) of another key asserts as it renders'](assert: QUnit['assert']) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      let source = '{{#let (-get-dynamic-var "foo") as |value|}}[{{value}}]{{/let}}';

      this.compile(source);
      expectAssertion(() => this.render(source), GET_FOO);
    }

    ['@test another key in a branch that does not render asserts nothing']() {
      this.render(
        '{{#if this.show}}{{#-with-dynamic-vars foo="bar"}}body{{/-with-dynamic-vars}}{{-get-dynamic-var "foo"}}{{else}}hidden{{/if}}',
        { show: false }
      );
      this.assertText('hidden');
      this.assertStableRerender();
    }
  }
);
