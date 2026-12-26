import { compile, compileOptions, _preprocess, _print } from '../../index';
import { template } from '@ember/template-compiler/runtime';
import { moduleFor, AbstractTestCase, RenderingTestCase } from 'internal-test-helpers';

function transform(source, options = {}) {
  let ast = _preprocess(source, compileOptions({ moduleName: '-top-level', ...options }));
  return _print(ast, { entityEncoding: 'raw' });
}

moduleFor(
  'ember-template-compiler: local scoping AST transforms',
  class extends AbstractTestCase {
    ['@test nested shadowed block params do not leak out of the outer block'](assert) {
      let baselineEach = transform(`{{#each this.items as |item|}}{{item}}{{/each}}`);
      assert.ok(
        baselineEach.includes('-track-array'),
        'baseline {{#each}} wraps with -track-array'
      );
      assert.strictEqual(
        transform(
          `{{#let "outer" as |each|}}{{#let "inner" as |each|}}{{each}}{{/let}}{{each}}{{/let}}{{#each this.items as |item|}}{{item}}{{/each}}`
        ),
        `{{#let "outer" as |each|}}{{#let "inner" as |each|}}{{each}}{{/let}}{{each}}{{/let}}${baselineEach}`
      );

      assert.strictEqual(
        transform(
          `{{#let "outer" as |outlet|}}{{#let "inner" as |outlet|}}{{outlet}}{{/let}}{{outlet}}{{/let}}{{outlet}}`
        ),
        `{{#let "outer" as |outlet|}}{{#let "inner" as |outlet|}}{{outlet}}{{/let}}{{outlet}}{{/let}}{{component (-outlet @outlet)}}`
      );

      // Duplicate param name in a single block must also cleanly balance on exit
      assert.strictEqual(
        transform(`{{#let "a" "b" as |outlet outlet|}}{{outlet}}{{/let}}{{outlet}}`),
        `{{#let "a" "b" as |outlet outlet|}}{{outlet}}{{/let}}{{component (-outlet @outlet)}}`
      );
    }

    ['@test nested shadowed block params preserve assert-against-attrs inside and after blocks'](
      assert
    ) {
      // Still shadowed inside the outer block after the inner block exits
      assert.strictEqual(
        transform(
          `{{#let this.a as |attrs|}}{{#let this.b as |attrs|}}{{attrs.foo}}{{/let}}{{attrs.foo}}{{/let}}`
        ),
        `{{#let this.a as |attrs|}}{{#let this.b as |attrs|}}{{attrs.foo}}{{/let}}{{attrs.foo}}{{/let}}`
      );

      // No longer shadowed after the outer block exits
      expectAssertion(() => {
        compile(
          `{{#let this.a as |attrs|}}{{#let this.b as |attrs|}}{{attrs.foo}}{{/let}}{{/let}}{{attrs.foo}}`,
          { moduleName: 'test/attrs' }
        );
      }, /Using {{attrs}} to reference named arguments is not supported\. {{attrs\.foo}} should be updated to {{@foo}}\./);
    }

    ['@test element block params do not apply to the element own attributes']() {
      expectAssertion(() => {
        compile(`<Foo @bar={{attrs.foo}} as |attrs|>{{attrs.foo}}</Foo>`, {
          moduleName: 'test/attrs',
        });
      }, /Using {{attrs}} to reference named arguments is not supported\. {{attrs\.foo}} should be updated to {{@foo}}\./);

      expectAssertion(() => {
        compile(`<Foo @bar={{outlet "named"}} as |outlet|>{{outlet}}</Foo>`, {
          moduleName: 'test/outlet',
        });
      }, /Named outlets were removed in Ember 4\.0\./);
    }

    ['@test transform-resolutions leaves local helper and modifier block params untouched'](
      assert
    ) {
      assert.strictEqual(
        transform(`{{#let this.fn as |helper|}}{{helper}}{{/let}}`),
        `{{#let this.fn as |helper|}}{{helper}}{{/let}}`
      );

      assert.strictEqual(
        transform(`{{#let this.fn as |modifier|}}{{modifier}}{{/let}}`),
        `{{#let this.fn as |modifier|}}{{modifier}}{{/let}}`
      );

      assert.strictEqual(
        transform(`{{#let this.fn as |helper|}}{{helper "foo"}}{{(helper "bar")}}{{/let}}`),
        `{{#let this.fn as |helper|}}{{helper "foo"}}{{(helper "bar")}}{{/let}}`
      );

      assert.strictEqual(
        transform(`<Foo @h={{helper "foo"}} as |helper|>{{helper "bar"}}</Foo>`),
        `<Foo @h={{helper (-resolve "helper:foo")}} as |helper|>{{helper "bar"}}</Foo>`
      );

      assert.strictEqual(
        transform(
          `{{#let "a" as |helper|}}{{#let "b" as |helper|}}{{helper}}{{/let}}{{helper}}{{/let}}{{helper "foo"}}`
        ),
        `{{#let "a" as |helper|}}{{#let "b" as |helper|}}{{helper}}{{/let}}{{helper}}{{/let}}{{helper (-resolve "helper:foo")}}`
      );
    }

    ['@test transform-resolutions respects template-level locals'](assert) {
      assert.strictEqual(transform(`{{helper "foo"}}`, { locals: ['helper'] }), `{{helper "foo"}}`);
      assert.strictEqual(
        transform(`{{(modifier "foo")}}`, { locals: ['modifier'] }),
        `{{(modifier "foo")}}`
      );
    }

    ['@test transform-each-in-into-each leaves local each-in block params untouched'](assert) {
      assert.strictEqual(
        transform(`{{#let this.Comp as |each-in|}}{{#each-in}}hello{{/each-in}}{{/let}}`),
        `{{#let this.Comp as |each-in|}}{{#each-in}}hello{{/each-in}}{{/let}}`
      );

      assert.strictEqual(
        transform(
          `{{#let this.Comp as |each-in|}}{{#each-in this.obj as |k v|}}{{k}}:{{v}}{{/each-in}}{{/let}}`
        ),
        `{{#let this.Comp as |each-in|}}{{#each-in this.obj as |k v|}}{{k}}:{{v}}{{/each-in}}{{/let}}`
      );

      // Still transforms after nested shadowed blocks exit
      assert.strictEqual(
        transform(
          `{{#let this.a as |each-in|}}{{#let this.b as |each-in|}}{{#each-in}}{{/each-in}}{{/let}}{{/let}}{{#each-in this.obj as |k v|}}{{k}}:{{v}}{{/each-in}}`
        ),
        `{{#let this.a as |each-in|}}{{#let this.b as |each-in|}}{{#each-in}}{{/each-in}}{{/let}}{{/let}}{{#each (-each-in this.obj) as |v k|}}{{k}}:{{v}}{{/each}}`
      );
    }

    ['@test transform-in-element leaves local in-element block params untouched'](assert) {
      assert.strictEqual(
        transform(
          `{{#let this.Comp as |in-element|}}{{#in-element this.target insertBefore="not-null"}}hello{{/in-element}}{{/let}}`
        ),
        `{{#let this.Comp as |in-element|}}{{#in-element this.target insertBefore="not-null"}}hello{{/in-element}}{{/let}}`
      );
    }
  }
);

moduleFor(
  'ember-template-compiler: local scoping rendering',
  class extends RenderingTestCase {
    async ['@test strict-mode auto-import-builtins works with nested shadowed block params']() {
      await this.renderComponentModule(() => {
        return template(
          `{{#let "outer" as |eq|}}{{#let "inner" as |eq|}}{{eq}}{{/let}}-{{eq}}{{/let}}-{{if (eq 1 1) "yes" "no"}}`
        );
      });

      this.assertText('inner-outer-yes');
      this.assertStableRerender();
    }

    async ['@test strict-mode auto-import-builtins works with nested shadowed element block params'](
      assert
    ) {
      let sum = 0;

      await this.renderComponentModule(() => {
        let Yielder = template(`{{yield @value}}`);
        let recordSum = (a, b) => {
          sum = a + b;
        };

        return template(
          `<Yielder @value="outer" as |fn|><Yielder @value="inner" as |fn|>{{fn}}</Yielder>-{{fn}}</Yielder><button type="button" {{on "click" (fn recordSum 2 3)}}>go</button>`,
          {
            scope: () => ({ Yielder, recordSum }),
          }
        );
      });

      this.assertText('inner-outergo');
      this.click('button');
      assert.strictEqual(sum, 5, 'auto-imported `fn` still works after nested shadowed elements');
      this.assertStableRerender();
    }

    async ['@test strict-mode auto-import-builtins works on element own arguments and modifiers when shadowed by its block params'](
      assert
    ) {
      let clicked = 0;

      await this.renderComponentModule(() => {
        let Echo = template(
          `<button type="button" ...attributes>{{yield @value "yielded-on"}}</button>`
        );
        let onClick = () => {
          clicked++;
        };

        return template(
          `<Echo @value={{array "a" "b"}} {{on "click" onClick}} as |array on|>{{#each array as |x|}}{{x}}{{/each}}:{{on}}</Echo>`,
          {
            scope: () => ({ Echo, onClick }),
          }
        );
      });

      this.assertText('ab:yielded-on');
      this.click('button');
      assert.strictEqual(clicked, 1, 'auto-imported `on` modifier attached listener on element');
      this.assertStableRerender();
    }

    ['@test resolution-mode local helper and modifier block params render and invoke normally']() {
      this.registerHelper('upper', ([str]) => str.toUpperCase());

      let shout = (str) => `${str}!`;

      this.render(
        `{{#let "h" as |helper|}}{{helper}}{{/let}}-{{#let "m" as |modifier|}}{{modifier}}{{/let}}-{{#let this.shout as |helper|}}{{helper "hi"}}-{{(helper "yo")}}{{/let}}-{{(helper "upper" "ok")}}`,
        { shout }
      );

      this.assertText('h-m-hi!-yo!-OK');
      this.assertStableRerender();
    }

    async ['@test shadowed each-in and in-element block params invoke the local component']() {
      await this.renderComponentModule(() => {
        let Wrapper = template(`[{{yield}}]`);

        return template(
          `{{#let Wrapper as |each-in|}}{{#each-in}}one{{/each-in}}{{/let}}{{#let Wrapper as |in-element|}}{{#in-element "arg" insertBefore="custom"}}two{{/in-element}}{{/let}}`,
          {
            scope: () => ({ Wrapper }),
          }
        );
      });

      this.assertText('[one][two]');
      this.assertStableRerender();
    }
  }
);
