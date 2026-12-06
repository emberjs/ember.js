import { DEBUG } from '@glimmer/env';
import { jitSuite, RenderTest, test, trimLines } from '@glimmer-workspace/integration-tests';

class UpdatingTest extends RenderTest {
  static suiteName = 'non-strict-mode-templates: Updating';

  @test({ skip: !DEBUG })
  'missing helper'(assert: Assert) {
    this.registerHelper('hello', () => 'hello');

    assert.throws(() => {
      this.render('{{helo world}}');
    }, /Error: Attempted to resolve `helo`, which was expected to be a component or helper, but nothing was found./u);
  }

  @test
  'block arguments should have higher precedence than helpers'() {
    // Note: This test intentionally tests property fallback
    this.registerHelper('foo', () => 'foo-helper');
    this.registerHelper('bar', () => 'bar-helper');
    this.registerHelper('echo', (args) => args[0]);

    let template = trimLines`
      <div>
        foo: "{{foo}}";
        bar: "{{bar}}";
        value: "{{this.value}}";
        echo foo: "{{echo this.foo}}";
        echo bar: "{{echo this.bar}}";
        echo value: "{{echo this.value}}";

        -----

        {{#let this.value as |foo|}}
          foo: "{{foo}}";
          bar: "{{bar}}";
          value: "{{this.value}}";
          echo foo: "{{echo foo}}";
          echo bar: "{{echo this.bar}}";
          echo value: "{{echo this.value}}";

          -----

          {{#let foo as |bar|}}
            foo: "{{foo}}";
            bar: "{{bar}}";
            value: "{{this.value}}";
            echo foo: "{{echo foo}}";
            echo bar: "{{echo bar}}";
            echo value: "{{echo this.value}}";
          {{/let}}
        {{/let}}

        -----

        {{#let this.value as |bar|}}
          foo: "{{foo}}";
          bar: "{{bar}}";
          value: "{{this.value}}";
          echo foo: "{{echo this.foo}}";
          echo bar: "{{echo bar}}";
          echo value: "{{echo this.value}}";
        {{/let}}
      </div>
    `;

    this.render(template, { foo: 'foo-value', bar: 'bar-value', value: 'value-value' });

    this.assertHTML(
      trimLines`
      <div>
        foo: "foo-helper";
        bar: "bar-helper";
        value: "value-value";
        echo foo: "foo-value";
        echo bar: "bar-value";
        echo value: "value-value";

        -----

        foo: "value-value";
        bar: "bar-helper";
        value: "value-value";
        echo foo: "value-value";
        echo bar: "bar-value";
        echo value: "value-value";

        -----

        foo: "value-value";
        bar: "value-value";
        value: "value-value";
        echo foo: "value-value";
        echo bar: "value-value";
        echo value: "value-value";

        -----

        foo: "foo-helper";
        bar: "value-value";
        value: "value-value";
        echo foo: "foo-value";
        echo bar: "value-value";
        echo value: "value-value";
      </div>`,
      'Initial render'
    );

    this.assertStableRerender();

    this.rerender({ value: 'NEW-VALUE' });

    this.assertHTML(
      trimLines`
      <div>
        foo: "foo-helper";
        bar: "bar-helper";
        value: "NEW-VALUE";
        echo foo: "foo-value";
        echo bar: "bar-value";
        echo value: "NEW-VALUE";

        -----

        foo: "NEW-VALUE";
        bar: "bar-helper";
        value: "NEW-VALUE";
        echo foo: "NEW-VALUE";
        echo bar: "bar-value";
        echo value: "NEW-VALUE";

        -----

        foo: "NEW-VALUE";
        bar: "NEW-VALUE";
        value: "NEW-VALUE";
        echo foo: "NEW-VALUE";
        echo bar: "NEW-VALUE";
        echo value: "NEW-VALUE";

        -----

        foo: "foo-helper";
        bar: "NEW-VALUE";
        value: "NEW-VALUE";
        echo foo: "foo-value";
        echo bar: "NEW-VALUE";
        echo value: "NEW-VALUE";
      </div>`,
      'After update'
    );

    this.rerender({ foo: 'foo-value', bar: 'bar-value', value: 'value-value' });

    this.assertHTML(
      trimLines`
      <div>
        foo: "foo-helper";
        bar: "bar-helper";
        value: "value-value";
        echo foo: "foo-value";
        echo bar: "bar-value";
        echo value: "value-value";

        -----

        foo: "value-value";
        bar: "bar-helper";
        value: "value-value";
        echo foo: "value-value";
        echo bar: "bar-value";
        echo value: "value-value";

        -----

        foo: "value-value";
        bar: "value-value";
        value: "value-value";
        echo foo: "value-value";
        echo bar: "value-value";
        echo value: "value-value";

        -----

        foo: "foo-helper";
        bar: "value-value";
        value: "value-value";
        echo foo: "foo-value";
        echo bar: "value-value";
        echo value: "value-value";
      </div>`,
      'After reset'
    );
  }
}

jitSuite(UpdatingTest);
