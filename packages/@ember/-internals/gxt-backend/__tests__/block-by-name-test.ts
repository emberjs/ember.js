/**
 * A block whose head is a one-word name invokes the component of that name
 * (compat, GXT_MODE).
 *
 * In a loose-mode template Glimmer resolves the head of a block that is no
 * keyword and no name in scope as a component, by its name, whatever its
 * spelling: `{{#wrap}}…{{/wrap}}` invokes the component `wrap` as
 * `{{#foo-bar}}…{{/foo-bar}}` invokes `foo-bar`, with its hash, its positional
 * params, its block params and its `{{else}}` block, and a name that resolves
 * to no component is an error.
 *
 * A helper registered under the same name takes no part in it: a block, a
 * `{{component}}` invocation and an angle-bracket invocation resolve a
 * component only, and a content mustache of a dashed name resolves a
 * component before a helper (`resolveComponentOrHelper` of
 * @glimmer/opcode-compiler). Where Glimmer resolves a helper only (a
 * subexpression, an attribute value), the name is the helper.
 *
 * A Handlebars raw block, `{{{{wrap}}}}…{{{{/wrap}}}}`, is such a block: its
 * body is the text and the elements of the source, and a mustache in it is
 * text.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  moduleFor,
  RenderingTestCase,
  runTask,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';
import ClassicComponent from '@ember/component';
import { helper } from '@ember/component/helper';
import templateOnly from '@ember/component/template-only';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';

moduleFor(
  'GXT blocks by name',
  class extends RenderingTestCase {
    registerLayout(name: string, layout: string, definition: object = templateOnly()): void {
      this.owner.register(
        `component:${name}`,
        setComponentTemplate(precompileTemplate(layout) as any, definition)
      );
    }

    ['@test a one-word block invokes the component of that name']() {
      this.registerLayout('wrap', '({{@k}}:{{yield}})');
      this.render('[{{#wrap k=this.k}}hi {{this.x}}{{/wrap}}]', { k: 1, x: 'X' });
      this.assertText('[(1:hi X)]');

      runTask(() => set(this.context, 'k', 2));
      this.assertText('[(2:hi X)]');

      runTask(() => set(this.context, 'x', 'Y'));
      this.assertText('[(2:hi Y)]');
    }

    ['@test a one-word block passes its {{else}} block']() {
      this.registerLayout(
        'cond',
        '{{#if @on}}Yes:{{yield}}{{else}}No:{{yield to="inverse"}}{{/if}}'
      );
      this.render('{{#cond on=this.on}}A{{else}}B{{/cond}}', { on: true });
      this.assertText('Yes:A');

      runTask(() => set(this.context, 'on', false));
      this.assertText('No:B');
    }

    ['@test a one-word block passes its positional params']() {
      expectClassicComponentDeprecation();
      this.registerLayout(
        'pair',
        '{{this.first}}+{{this.second}}={{yield}}',
        class extends ClassicComponent {
          static positionalParams = ['first', 'second'];
          tagName = '';
        }
      );
      this.render('{{#pair "a" this.b}}x{{/pair}}', { b: 'b' });
      this.assertText('a+b=x');

      runTask(() => set(this.context, 'b', 'c'));
      this.assertText('a+c=x');
    }

    ['@test a one-word block in an element and in another block']() {
      this.registerLayout('wrap', '({{@k}}:{{yield}})');
      this.render('<p>{{#if this.on}}{{#wrap k=1}}{{#wrap k=2}}x{{/wrap}}{{/wrap}}{{/if}}</p>', {
        on: true,
      });
      this.assertHTML('<p>(1:(2:x))</p>');

      runTask(() => set(this.context, 'on', false));
      this.assertHTML('<p></p>');
    }

    ['@test a one-word block gets the params of each yield']() {
      this.registerLayout('twice', '{{yield @first 1}}|{{yield "" 2}}');
      this.render('{{#twice first=this.first as |s n|}}[{{s}}-{{n}}]{{/twice}}', { first: 'foo' });
      this.assertText('[foo-1]|[-2]');

      runTask(() => set(this.context, 'first', 'bar'));
      this.assertText('[bar-1]|[-2]');
    }

    ['@test a one-word block with an {{else}} block gets its params']() {
      this.registerLayout(
        'cond',
        '{{#if @on}}Yes:{{yield @value}}{{else}}No:{{yield to="inverse"}}{{/if}}'
      );
      this.render('{{#cond on=this.on value=42 as |v|}}A{{v}}{{else}}B{{/cond}}', { on: true });
      this.assertText('Yes:A42');

      runTask(() => set(this.context, 'on', false));
      this.assertText('No:B');
    }

    ['@test a one-word block naming no component is an error'](assert: QUnit['assert']) {
      assert.throws(
        () => this.render('{{#nope}}x{{/nope}}'),
        /Attempted to resolve `nope`, which was expected to be a component, but nothing was found/
      );
    }

    ['@test a block param of the name is what the block invokes']() {
      this.registerLayout('wrap', '({{@k}}:{{yield}})');
      this.registerLayout('other', '[{{@k}}:{{yield}}]');
      this.render('{{#let (component "other" k=3) as |wrap|}}{{#wrap}}x{{/wrap}}{{/let}}');
      this.assertText('[3:x]');
    }

    ['@test a raw block yields its body with mustaches as text']() {
      this.registerLayout('wrap', '({{yield}})');
      this.render('[{{{{wrap}}}}hi {{this.x}}{{{{/wrap}}}}]', { x: 'X' });
      this.assertHTML('[(hi {{this.x}})]');
      this.assertStableRerender();
    }

    ['@test a raw block takes arguments and its body keeps its elements']() {
      this.registerLayout('wrap', '({{@k}}:{{yield}})');
      this.render('{{{{wrap k=2}}}}<b>{{x}}</b>{{{{/wrap}}}}');
      this.assertHTML('(2:<b>{{x}}</b>)');
      this.assertStableRerender();
    }
  }
);

// A component and a helper registered under the same name: `name` is one
// word (`wrap`) or dashed (`x-wrap`), `Name` its angle-bracket spelling.
class SameNameCase extends RenderingTestCase {
  registerBoth(name: string): void {
    this.owner.register(
      `helper:${name}`,
      helper(([value]: unknown[]) => `helper ${value ?? ''}`)
    );
    this.owner.register(
      `component:${name}`,
      setComponentTemplate(precompileTemplate('({{@k}}:{{yield}})'), templateOnly())
    );
  }

  assertBlock(name: string) {
    this.registerBoth(name);
    this.render(`[{{#${name} k=this.k}}hi{{/${name}}}]`, { k: 1 });
    this.assertText('[(1:hi)]');

    runTask(() => set(this.context, 'k', 2));
    this.assertText('[(2:hi)]');
  }

  assertComponentBlock(name: string) {
    this.registerBoth(name);
    this.render(`[{{#component "${name}" k=this.k}}hi{{/component}}]`, { k: 1 });
    this.assertText('[(1:hi)]');

    runTask(() => set(this.context, 'k', 2));
    this.assertText('[(2:hi)]');
  }

  assertDynamicComponentBlock(name: string) {
    this.registerBoth(name);
    this.render('[{{#component this.name k=1}}hi{{/component}}]', { name });
    this.assertText('[(1:hi)]');
  }

  assertComponentInline(name: string) {
    this.registerBoth(name);
    this.render(`[{{component "${name}" k=1}}]`);
    this.assertText('[(1:)]');
  }

  assertAngleBracket(name: string, tag: string) {
    this.registerBoth(name);
    this.render(`[<${tag} @k={{1}}>hi</${tag}>][<${tag} @k={{2}} />]`);
    this.assertText('[(1:hi)][(2:)]');
  }

  assertMustache(name: string) {
    this.registerBoth(name);
    this.render(`[{{${name}}}][{{${name} k=1}}]`);
    this.assertText('[(:)][(1:)]');
  }

  assertHelperPositions(name: string) {
    this.registerBoth(name);
    this.render(`<p title={{${name} "a"}}>{{concat (${name} "b") "!"}}</p>`);
    this.assertText('helper b!');
    this.assert.strictEqual(this.element.querySelector('p')!.getAttribute('title'), 'helper a');
  }
}

moduleFor(
  'GXT a component and a helper of the same name',
  class extends SameNameCase {
    ['@test a one-word block invokes the component']() {
      this.assertBlock('wrap');
    }

    ['@test a dashed block invokes the component']() {
      this.assertBlock('x-wrap');
    }

    ['@test a {{#component}} block with the one-word name invokes the component']() {
      this.assertComponentBlock('wrap');
    }

    ['@test a {{#component}} block with the dashed name invokes the component']() {
      this.assertComponentBlock('x-wrap');
    }

    ['@test a {{#component}} block whose value is the one-word name invokes the component']() {
      this.assertDynamicComponentBlock('wrap');
    }

    ['@test a {{#component}} block whose value is the dashed name invokes the component']() {
      this.assertDynamicComponentBlock('x-wrap');
    }

    ['@test {{component}} with the one-word name invokes the component']() {
      this.assertComponentInline('wrap');
    }

    ['@test {{component}} with the dashed name invokes the component']() {
      this.assertComponentInline('x-wrap');
    }

    ['@test an angle-bracket invocation of the one-word name invokes the component']() {
      this.assertAngleBracket('wrap', 'Wrap');
    }

    ['@test an angle-bracket invocation of the dashed name invokes the component']() {
      this.assertAngleBracket('x-wrap', 'XWrap');
    }

    ['@test a content mustache of the dashed name invokes the component']() {
      this.assertMustache('x-wrap');
    }

    ['@test a subexpression and an attribute value of the one-word name invoke the helper']() {
      this.assertHelperPositions('wrap');
    }

    ['@test a subexpression and an attribute value of the dashed name invoke the helper']() {
      this.assertHelperPositions('x-wrap');
    }

    ['@test a block of a name that only a helper has is an error'](assert: QUnit['assert']) {
      this.owner.register(
        'helper:only-helper',
        helper(() => 'helper')
      );
      assert.throws(
        () => this.render('{{#only-helper}}x{{/only-helper}}'),
        /Attempted to resolve `only-helper`, which was expected to be a component, but nothing was found/
      );
    }

    ['@test a content mustache of a name that only a helper has invokes the helper']() {
      this.owner.register(
        'helper:only-helper',
        helper(([value]: unknown[]) => `helper ${value}`)
      );
      this.render('[{{only-helper "a"}}]');
      this.assertText('[helper a]');
    }
  }
);
