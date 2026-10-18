/**
 * `(modifier …)` and `(helper …)` of a value the template reads (compat,
 * GXT_MODE).
 *
 * Glimmer semantics: the keyword's first argument is a definition, and a
 * template compiles whatever its path will hold; what the path holds is known
 * when the template renders:
 *
 * - a definition is curried, in a strict-mode and in a loose-mode template:
 *   `{{#let (modifier this.mark) as |m|}}`, `@mod={{modifier this.mark}}`,
 *   `{{helper this.greet}}`, `@value={{helper this.greet}}`;
 * - a string is not resolved: Ember asserts when the keyword is evaluated
 *   (`-disallow-dynamic-resolution`).
 *
 * That assertion is one of loose-mode templates. For a strict-mode template
 * the two `strict-mode … throws as it renders` tests state a compat check:
 * the compat backend throws the same error, and the Glimmer VM renders such a
 * modifier or helper as nothing (`<i></i>`, `[]`) without an error (checked on
 * the classic test page).
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  defineSimpleHelper,
  defineSimpleModifier,
  moduleFor,
  RenderingTestCase,
} from 'internal-test-helpers';
import templateOnly from '@ember/component/template-only';
import { precompileTemplate } from '@ember/template-compilation';
import Component from '@glimmer/component';
import { DEBUG } from '@glimmer/env';
import { setComponentTemplate } from '@glimmer/manager';

declare const expectAssertion: (fn: () => unknown, expected?: RegExp | string) => void;

const DYNAMIC_MODIFIER_STRING =
  /Passing a dynamic string to the `\(modifier\)` keyword is disallowed\./;
const DYNAMIC_HELPER_STRING =
  /Passing a dynamic string to the `\(helper\)` keyword is disallowed\./;

function markModifier(): object {
  return defineSimpleModifier((element: Element, [name]: [string | undefined]) => {
    element.setAttribute('data-mark', name ?? 'none');
  });
}

function greetHelper(): object {
  return defineSimpleHelper((name: unknown) => `hi ${typeof name === 'string' ? name : 'you'}`);
}

moduleFor(
  'GXT (modifier) and (helper) of a value',
  class extends RenderingTestCase {
    marks(): (string | null)[] {
      return Array.from(this.element.querySelectorAll('[data-mark]'), (element) =>
        element.getAttribute('data-mark')
      );
    }

    ['@test a strict-mode template curries the modifier definition a path holds']() {
      let Apply = setComponentTemplate(
        precompileTemplate('<b {{@mod "arg"}}></b>', { strictMode: true }),
        templateOnly()
      );
      let Inner = setComponentTemplate(
        precompileTemplate('{{#let (modifier @mark) as |m|}}<u {{m "inner"}}></u>{{/let}}', {
          strictMode: true,
        }),
        templateOnly()
      );
      class Root extends Component {
        mark = markModifier();
      }
      setComponentTemplate(
        precompileTemplate(
          '{{#let (modifier this.mark) as |m|}}<i {{m "let"}}></i>{{/let}}' +
            '<Apply @mod={{modifier this.mark}} /><Inner @mark={{this.mark}} /><s {{(modifier this.mark)}}></s>',
          { strictMode: true, scope: () => ({ Apply, Inner }) }
        ),
        Root
      );

      this.render('<this.Root />', { Root });

      this.assert.deepEqual(this.marks(), ['let', 'arg', 'inner', 'none']);
      this.assertStableRerender();
    }

    ['@test a loose-mode template curries the modifier definition a path holds']() {
      this.owner.register(
        'component:apply-mod',
        setComponentTemplate(precompileTemplate('<b {{@mod "arg"}}></b>'), templateOnly())
      );
      this.owner.register(
        'component:inner-mod',
        setComponentTemplate(
          precompileTemplate('{{#let (modifier @mark) as |m|}}<u {{m "inner"}}></u>{{/let}}'),
          templateOnly()
        )
      );

      this.render(
        '{{#let (modifier this.mark) as |m|}}<i {{m "let"}}></i>{{/let}}' +
          '<ApplyMod @mod={{modifier this.mark}} /><InnerMod @mark={{this.mark}} /><s {{(modifier this.mark)}}></s>',
        { mark: markModifier() }
      );

      this.assert.deepEqual(this.marks(), ['let', 'arg', 'inner', 'none']);
      this.assertStableRerender();
    }

    ['@test a strict-mode template curries the helper definition a path holds']() {
      let Show = setComponentTemplate(
        precompileTemplate('[{{@value "arg"}}]', { strictMode: true }),
        templateOnly()
      );
      class Root extends Component {
        greet = greetHelper();
      }
      setComponentTemplate(
        precompileTemplate(
          '[{{helper this.greet}}]{{#let (helper this.greet) as |h|}}[{{h "let"}}]{{/let}}' +
            '<Show @value={{helper this.greet}} />',
          { strictMode: true, scope: () => ({ Show }) }
        ),
        Root
      );

      this.render('<this.Root />', { Root });

      this.assertText('[hi you][hi let][hi arg]');
      this.assertStableRerender();
    }

    ['@test a loose-mode template curries the helper definition a path holds']() {
      this.owner.register(
        'component:show-value',
        setComponentTemplate(precompileTemplate('[{{@value "arg"}}]'), templateOnly())
      );

      this.render(
        '[{{helper this.greet}}]{{#let (helper this.greet) as |h|}}[{{h "let"}}]{{/let}}' +
          '<ShowValue @value={{helper this.greet}} />',
        { greet: greetHelper() }
      );

      this.assertText('[hi you][hi let][hi arg]');
      this.assertStableRerender();
    }

    ['@test a loose-mode (modifier) of a path that holds a string asserts as it renders'](
      assert: QUnit['assert']
    ) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      this.owner.register('modifier:mark-it', markModifier());
      let source = '{{#let (modifier this.name) as |m|}}<i {{m "let"}}></i>{{/let}}';

      // The template compiles: the path can hold a definition.
      this.compile(source);
      expectAssertion(() => this.render(source, { name: 'mark-it' }), DYNAMIC_MODIFIER_STRING);
    }

    ['@test a strict-mode (modifier) of a path that holds a string throws as it renders'](
      assert: QUnit['assert']
    ) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      this.owner.register('modifier:mark-it', markModifier());
      class Root extends Component {
        name = 'mark-it';
      }
      setComponentTemplate(
        precompileTemplate('{{#let (modifier this.name) as |m|}}<i {{m "let"}}></i>{{/let}}', {
          strictMode: true,
        }),
        Root
      );

      assert.throws(() => this.render('<this.Root />', { Root }), DYNAMIC_MODIFIER_STRING);
    }

    ['@test a loose-mode (helper) of a path that holds a string asserts as it renders'](
      assert: QUnit['assert']
    ) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      this.registerHelper('greet-it', () => 'resolved');
      let source = '{{#let (helper this.name) as |h|}}[{{h}}]{{/let}}';

      // The template compiles: the path can hold a definition.
      this.compile(source);
      this.compile('{{helper this.name}}');
      expectAssertion(() => this.render(source, { name: 'greet-it' }), DYNAMIC_HELPER_STRING);
    }

    ['@test a strict-mode (helper) of a path that holds a string throws as it renders'](
      assert: QUnit['assert']
    ) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      this.registerHelper('greet-it', () => 'resolved');
      class Root extends Component {
        name = 'greet-it';
      }
      setComponentTemplate(
        precompileTemplate('[{{helper this.name}}]', { strictMode: true }),
        Root
      );

      assert.throws(() => this.render('<this.Root />', { Root }), DYNAMIC_HELPER_STRING);
    }
  }
);
