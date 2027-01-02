/**
 * A name that is not in scope is a syntax error of the template (compat,
 * GXT_MODE).
 *
 * Glimmer semantics (@glimmer/syntax lib/v2/normalize.ts, and the keywords and
 * `StrictModeValidationPass` of @glimmer/compiler): compiling a template
 * throws a `SyntaxError` with the code it points at and its place in the
 * module when
 *
 * - a strict-mode template uses a name that is neither a block param, a name of
 *   its scope (`scope`, or what `eval` resolves) nor a keyword: as a component
 *   (`<Foo />`, `{{#foo}}`), a value (`{{foo}}`, an argument, an attribute
 *   value), a component or helper (`{{foo 1}}`), a helper (`(foo)`,
 *   `attr={{foo 1}}`) or a modifier (`<p {{foo}}>`);
 * - a strict-mode template gives the `component` keyword a string, or reads a
 *   path of a keyword;
 * - a loose-mode template passes a name that is not in scope as an argument
 *   (`@arg={{foo}}`), or uses a path of one as a modifier (`<p {{foo.bar}}>`).
 *
 * A name that is in scope compiles whatever it holds; a strict-mode template
 * that calls one holding a string throws as it renders, and resolves no helper
 * by that string.
 *
 * Three tests state what is the compat backend's own (checked on the classic
 * test page):
 *
 * - the text of that last error, `not in scope: a-helper`. The Glimmer VM
 *   throws too, with "Attempted to use a value as a component, but it was not
 *   an object or function".
 * - a compat-only tolerance: a loose-mode template with a scope compiles with
 *   a modifier that is a path of a name of that scope (`<i {{x.foo}}></i>`
 *   with `x` in scope, the last case of its test). Glimmer rejects it: "You
 *   attempted to invoke a path (`{{x.foo}}`) as a modifier, but x was not in
 *   scope".
 * - the error of an `{{#each}}` without arguments: the syntax error of
 *   Glimmer's keyword. The Glimmer VM throws too, before the keyword checks
 *   its arguments (Ember's `transform-each-track-array`: "has firstParam" in
 *   development builds, a TypeError in production ones).
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { defineSimpleModifier, moduleFor, RenderingTestCase } from 'internal-test-helpers';
import { helper } from '@ember/component/helper';
import { template } from '@ember/template-compiler/runtime';

function syntaxError(message: string, code: string, line: number, column: number): Error {
  let error = new Error(
    `${message}: \n\n|\n|  ${code.split('\n').join('\n|  ')}\n|\n\n(error occurred in 'an unknown module' @ line ${line} : column ${column})`
  );
  error.name = 'SyntaxError';
  return error;
}

function notInScope(kind: string, name: string): string {
  return `Attempted to resolve a ${kind} in a strict mode template, but that value was not in scope: ${name}`;
}

// Keeps a variable that only a template's `eval` reads (see the implicit form
// tests of `template()`).
function hide(variable: unknown): void {
  new Function(`return (${JSON.stringify(variable)});`);
}

// A strict-mode template, the names its scope has, and the error: its message,
// the code it points at, and the line and column of that code.
type ScopeError = [
  source: string,
  scope: string[],
  message: string,
  code: string,
  line: number,
  column: number,
];

const COMPONENT_NOT_IN_SCOPE =
  'Attempted to invoke a component that was not in scope in a strict mode template, `<Foo>`. If you wanted to create an element with that name, convert it to lowercase - `<foo>`';

const STRICT_ERRORS: ScopeError[] = [
  ['<Foo/>', [], COMPONENT_NOT_IN_SCOPE, '<Foo/>', 1, 0],
  ['{{foo}}', [], notInScope('value', 'foo'), '{{foo}}', 1, 0],
  ['{{foo.bar}}', [], notInScope('value', 'foo'), '{{foo.bar}}', 1, 0],
  ['{{foo "bar"}}', [], notInScope('component or helper', 'foo'), '{{foo "bar"}}', 1, 0],
  ['{{foo a=1}}', [], notInScope('component or helper', 'foo'), '{{foo a=1}}', 1, 0],
  ['{{{foo "bar"}}}', [], notInScope('helper', 'foo'), '{{{foo "bar"}}}', 1, 0],
  ['<Foo @foo={{bar}}/>', ['Foo'], notInScope('value', 'bar'), '@foo={{bar}}', 1, 5],
  ['<div class={{foo}} />', [], notInScope('value', 'foo'), 'class={{foo}}', 1, 5],
  ['<div class="{{foo}}" />', [], notInScope('value', 'foo'), 'class="{{foo}}"', 1, 5],
  ['<div class="a {{foo}} b" />', [], notInScope('value', 'foo'), 'foo', 1, 16],
  ['<Foo @foo={{bar "aoeu"}}/>', ['Foo'], notInScope('helper', 'bar'), '@foo={{bar "aoeu"}}', 1, 5],
  ['<div class={{foo "bar"}} />', [], notInScope('helper', 'foo'), 'class={{foo "bar"}}', 1, 5],
  ['<div class="a {{foo "bar"}} b" />', [], notInScope('helper', 'foo'), '{{foo "bar"}}', 1, 14],
  ['{{foo (bar)}}', ['foo'], notInScope('helper', 'bar'), '(bar)', 1, 6],
  ['{{foo (bar 1)}}', ['foo'], notInScope('helper', 'bar'), '(bar 1)', 1, 6],
  ['{{foo bar}}', ['foo'], notInScope('value', 'bar'), 'bar', 1, 6],
  ['{{foo a=bar}}', ['foo'], notInScope('value', 'bar'), 'a=bar', 1, 6],
  ['{{foo a=(bar)}}', ['foo'], notInScope('helper', 'bar'), 'a=(bar)', 1, 6],
  ['<div {{foo}}></div>', [], notInScope('modifier', 'foo'), '{{foo}}', 1, 5],
  ['<div {{foo bar}}></div>', ['foo'], notInScope('value', 'bar'), 'bar', 1, 11],
  ['{{#foo}}{{/foo}}', [], notInScope('component', 'foo'), 'foo', 1, 3],
  ['{{component foo}}', [], notInScope('component', 'foo'), '{{component foo}}', 1, 0],
  ['{{#if foo}}x{{/if}}', [], notInScope('value', 'foo'), '{{#if foo}}x{{/if}}', 1, 0],
  ['{{#let foo as |x|}}{{x}}{{/let}}', [], notInScope('value', 'foo'), 'foo', 1, 7],
  ['{{#each foo as |x|}}{{x}}{{/each}}', [], notInScope('value', 'foo'), 'foo', 1, 8],
  ['{{if foo "a" "b"}}', [], notInScope('value', 'foo'), 'foo', 1, 5],
  ['{{yield foo}}', [], notInScope('value', 'foo'), '{{yield foo}}', 1, 0],
  ['<p>\n  {{foo}}\n</p>', [], notInScope('value', 'foo'), '{{foo}}', 2, 2],
  ['{{#let "a" as |foo|}}{{foo}}{{/let}}{{foo}}', [], notInScope('value', 'foo'), '{{foo}}', 1, 36],
  ['<Foo as |foo|>{{foo}}</Foo>{{foo}}', ['Foo'], notInScope('value', 'foo'), '{{foo}}', 1, 27],
  // Loose-mode templates resolve these three by their name; a strict-mode
  // template has to have them in scope.
  [
    '{{concat "a" "b"}}',
    [],
    notInScope('component or helper', 'concat'),
    '{{concat "a" "b"}}',
    1,
    0,
  ],
  ['{{get this.a "b"}}', [], notInScope('component or helper', 'get'), '{{get this.a "b"}}', 1, 0],
  ['{{unique-id}}', [], notInScope('value', 'unique-id'), '{{unique-id}}', 1, 0],
];

// Strict-mode templates that use keywords, `this`, arguments and elements only.
const STRICT_KEYWORDS: string[] = [
  '{{yield}}',
  '{{yield this.a to="inverse"}}',
  '{{outlet}}',
  '{{has-block}}',
  '{{(has-block-params)}}',
  '{{#if (has-block "inverse")}}a{{else}}b{{/if}}',
  '{{#unless this.a}}a{{/unless}}',
  '{{if this.a "a" "b"}}',
  '{{#let this.a as |a|}}{{a}}{{/let}}',
  '{{#each this.a key="@index" as |a i|}}{{a}}{{i}}{{else}}none{{/each}}',
  '{{#each-in this.a as |key value|}}{{key}}{{value}}{{/each-in}}',
  '{{#in-element this.a insertBefore=null}}a{{/in-element}}',
  '<p {{on "click" this.a}}></p>',
  '{{fn this.a 1}}',
  '{{#let (hash a=(array 1 2)) as |h|}}{{h.a}}{{/let}}',
  '{{eq 1 1}}{{neq 1 2}}{{and 1 2}}{{or 1 2}}{{not 1}}{{gt 2 1}}{{gte 2 1}}{{lt 1 2}}{{lte 1 2}}',
  '{{#let (element "p") as |Tag|}}<Tag>a</Tag>{{/let}}',
  '{{component this.a}}',
  '{{#component this.a}}a{{/component}}',
  '{{#let (component this.a) (helper this.b) as |A b|}}<A />{{b}}{{/let}}',
  '{{readonly this.a}}',
  '{{unbound this.a}}',
  '{{log this.a}}',
  '{{debugger}}',
  '<this.A @a={{@a}} title={{this.a}} />',
  '<@a />',
  '<div></div><my-element></my-element><foo.bar></foo.bar>',
];

// Loose-mode templates: names that are not in scope are resolved when the
// template renders, and an argument takes any value but a name that is not in
// scope.
const LOOSE_TEMPLATES: string[] = [
  '{{foo}}<Foo />{{foo-bar 1}}<p {{foo}} title={{foo}}></p>{{#foo}}{{/foo}}{{component "foo"}}',
  '<Bar @content={{this.foo}} />',
  '<Bar @content={{@foo}} />',
  '<Bar @content={{(foo)}} />',
  '<Bar @content={{foo 1}} />',
  '<Bar @content="{{foo}}" />',
  '<Bar @content={{has-block}} />',
  '<Bar @content={{true}} />',
  '{{#let this.foo as |foo|}}<Bar @content={{foo}} />{{/let}}',
  '<Bar as |foo|><Bar @content={{foo}} /></Bar>',
];

moduleFor(
  'GXT templates: names that are not in scope',
  class extends RenderingTestCase {
    ['@test a strict-mode template throws for a name that is not in scope'](
      assert: QUnit['assert']
    ) {
      for (let [source, names, message, code, line, column] of STRICT_ERRORS) {
        let scope = Object.fromEntries(names.map((name) => [name, undefined]));
        assert.throws(
          () => template(source, { scope: () => scope }),
          syntaxError(message, code, line, column),
          source
        );
      }
    }

    ['@test a strict-mode template without a scope throws for a name that is not in scope'](
      assert: QUnit['assert']
    ) {
      assert.throws(
        () => template('{{foo}}'),
        syntaxError(notInScope('value', 'foo'), '{{foo}}', 1, 0)
      );
    }

    ['@test a template compiled with a name in its scope is not the template of its source'](
      assert: QUnit['assert']
    ) {
      template('{{gxtScopedName}}', { scope: () => ({ gxtScopedName: 'scoped' }) });

      assert.throws(
        () => template('{{gxtScopedName}}'),
        syntaxError(notInScope('value', 'gxtScopedName'), '{{gxtScopedName}}', 1, 0)
      );
    }

    ['@test a strict-mode template throws for a string given to the `component` keyword'](
      assert: QUnit['assert']
    ) {
      for (let source of [
        '{{component "foo"}}',
        '{{#component "foo"}}{{/component}}',
        '{{#let (component "foo") as |Foo|}}<Foo />{{/let}}',
      ]) {
        assert.throws(
          () => template(source),
          /\(component\) cannot resolve string values in strict mode templates/,
          source
        );
      }
    }

    ['@test a strict-mode template throws for a path of a keyword'](assert: QUnit['assert']) {
      assert.throws(
        () => template('{{component.foo}}'),
        /The `component` keyword was used incorrectly\. It was used as `component\.foo`, but it cannot be used with additional path segments\./
      );
    }

    ['@test a template throws for an `{{#each}}` without arguments'](assert: QUnit['assert']) {
      for (let strictMode of [true, false]) {
        assert.throws(
          () => template('{{#each}}{{/each}}', { strictMode, scope: () => ({}) }),
          /\{\{#each\}\} requires an iterable value to be passed as its first positional parameter, did not receive any parameters: \(error occurred in 'an unknown module' @ line 1 : column 7\)/,
          strictMode ? 'strict mode' : 'loose mode'
        );
      }
    }

    ['@test a strict-mode template compiles with its keywords'](assert: QUnit['assert']) {
      for (let source of STRICT_KEYWORDS) {
        template(source);
        assert.ok(true, source);
      }
    }

    ['@test a strict-mode template renders the names its scope has']() {
      let Show = template('[{{@value}}]');
      let twice = (value: string) => value + value;
      let mark = defineSimpleModifier((element: Element, [name]: [string]) => {
        element.setAttribute('data-mark', name);
      });
      let Root = template(
        '{{greeting}}|{{twice "a"}}|<Show @value={{greeting}} />|<Show @value={{twice "b"}} />|' +
          '<i title={{greeting}} class={{twice "c"}} {{mark "m"}}></i>|{{twice (twice "d")}}',
        { scope: () => ({ greeting: 'hi', twice, Show, mark }) }
      );

      this.render('<this.Root />', { Root });

      this.assertText('hi|aa|[hi]|[bb]||dddd');
      let marked = this.element.querySelector('i')!;
      this.assert.strictEqual(marked.getAttribute('title'), 'hi');
      this.assert.strictEqual(marked.getAttribute('class'), 'cc');
      this.assert.strictEqual(marked.getAttribute('data-mark'), 'm');
      this.assertStableRerender();
    }

    ['@test a strict-mode template renders its block params and keywords']() {
      let Wrap = template('{{yield "y" (hash a="h")}}');
      let Root = template(
        '{{#let "l" as |x|}}{{x}}{{/let}}|<Wrap as |y h|>{{y}}{{h.a}}</Wrap>|{{#if true}}t{{/if}}|' +
          '{{#each (array "e" "f") as |item|}}{{item}}{{/each}}|{{if (eq 1 1) "q"}}',
        { scope: () => ({ Wrap }) }
      );

      this.render('<this.Root />', { Root });

      this.assertText('l|yh|t|ef|q');
      this.assertStableRerender();
    }

    // The name is in scope, so the template compiles; what it holds is known
    // when the template renders.
    ['@test a strict-mode template resolves no helper by the string a name in its scope holds'](
      assert: QUnit['assert']
    ) {
      this.owner.register(
        'helper:a-helper',
        helper(([value]: unknown[]) => `resolved ${String(value)}`)
      );
      let Root = template('{{name "hi"}}', { scope: () => ({ name: 'a-helper' }) });

      assert.throws(() => this.render('<this.Root />', { Root }), /not in scope: a-helper/);
    }

    async ['@test a name that the `eval` of a template resolves is in scope']() {
      await this.renderComponentModule(() => {
        let greeting = () => 'hello';

        hide(greeting);

        return template('{{greeting}}', {
          eval() {
            return eval(arguments[0]);
          },
        });
      });

      this.assertHTML('hello');
      this.assertStableRerender();
    }

    ['@test a name that the `eval` of a template does not resolve is not in scope'](
      assert: QUnit['assert']
    ) {
      assert.throws(
        () =>
          template('{{gxtMissingName}}', {
            eval() {
              return eval(arguments[0]);
            },
          }),
        syntaxError(notInScope('value', 'gxtMissingName'), '{{gxtMissingName}}', 1, 0)
      );
    }

    ['@test a loose-mode template throws for an argument that is a name not in scope'](
      assert: QUnit['assert']
    ) {
      assert.throws(
        () => template('<Bar @content={{foo}} />', { strictMode: false, scope: () => ({}) }),
        syntaxError(
          'You attempted to pass a path as argument (`@content={{foo}}`) but foo was not in scope. Try:\n' +
            '* `@content={{this.foo}}` if this is meant to be a property lookup, or\n' +
            '* `@content={{(foo)}}` if this is meant to invoke the resolved helper, or\n' +
            '* `@content={{helper "foo"}}` if this is meant to pass the resolved helper by value',
          '@content={{foo}}',
          1,
          5
        )
      );
    }

    ['@test a loose-mode template throws for a modifier that is a path of a name not in scope'](
      assert: QUnit['assert']
    ) {
      let message = (path: string, head: string) =>
        `You attempted to invoke a path (\`{{${path}}}\`) as a modifier, but ${head} was not in scope`;
      let options = { strictMode: false, scope: () => ({}) };

      assert.throws(
        () => template('<div {{x.foo}}></div>', options),
        syntaxError(message('x.foo', 'x'), '{{x.foo}}', 1, 5)
      );
      assert.throws(
        () => template('<p>\n  <i title="t" {{x.foo.bar 1 a=2}}></i>\n</p>', options),
        syntaxError(message('x.foo.bar', 'x'), '{{x.foo.bar 1 a=2}}', 2, 15)
      );
      assert.throws(
        () => template('{{#let this.a as |x|}}<i {{x.foo}}></i>{{/let}}<i {{x.foo}}></i>', options),
        syntaxError(message('x.foo', 'x'), '{{x.foo}}', 1, 50)
      );
    }

    ['@test a loose-mode template compiles with a modifier that is a path of a name in scope'](
      assert: QUnit['assert']
    ) {
      for (let source of [
        '<i {{this.foo.bar}}></i>',
        '<i {{@foo.bar}}></i>',
        '{{#let this.a as |x|}}<i {{x.foo}}></i>{{/let}}',
        '<Bar as |x|><i {{x.foo}}></i></Bar>',
      ]) {
        template(source, { strictMode: false, scope: () => ({}) });
        assert.ok(true, source);
      }
      template('<i {{x.foo}}></i>', { strictMode: false, scope: () => ({ x: {} }) });
      assert.ok(true, 'a name of the scope');
    }

    ['@test a loose-mode template compiles with other names that are not in scope'](
      assert: QUnit['assert']
    ) {
      for (let source of LOOSE_TEMPLATES) {
        template(source, { strictMode: false, scope: () => ({}) });
        assert.ok(true, source);
      }
    }

    ['@test a loose-mode template passes a block param as an argument']() {
      let Show = template('[{{@value}}]');

      this.render('{{#let this.greeting as |greeting|}}<this.Show @value={{greeting}} />{{/let}}', {
        greeting: 'hi',
        Show,
      });

      this.assertText('[hi]');
      this.assertStableRerender();
    }
  }
);
