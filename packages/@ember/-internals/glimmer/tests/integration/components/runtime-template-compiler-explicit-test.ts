import { template } from '@ember/template-compiler/runtime';
import { ALLOWED_GLOBALS } from '@ember/template-compiler';
import { RenderingTestCase, defineSimpleModifier, moduleFor } from 'internal-test-helpers';
import GlimmerComponent from '@glimmer/component';
import { on } from '@ember/modifier/on';
import { fn } from '@ember/helper';

moduleFor(
  'Strict Mode - Runtime Template Compiler (explicit)',
  class extends RenderingTestCase {
    async '@test Can use a component in scope'() {
      await this.renderComponentModule(() => {
        let Foo = template('Hello, world!');

        return template('<Foo />', {
          scope: () => ({ Foo }),
        });
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use a custom helper in scope (in append position)'() {
      await this.renderComponentModule(() => {
        let foo = () => 'Hello, world!';

        return template('{{foo}}', {
          scope: () => ({ foo }),
        });
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use a custom modifier in scope'() {
      await this.renderComponentModule(() => {
        let foo = defineSimpleModifier((element: Element) => (element.innerHTML = 'Hello, world!'));
        return template('<div {{foo}}></div>', {
          scope: () => ({ foo }),
        });
      });

      this.assertHTML('<div>Hello, world!</div>');
      this.assertStableRerender();
    }

    async '@test Can shadow keywords'() {
      await this.renderComponentModule(() => {
        let each = template(`{{yield}}`);

        return template(`{{#each}}Hello, world!{{/each}}`, {
          scope: () => ({ each }),
        });
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use constant values in ambiguous helper/component position'() {
      await this.renderComponentModule(() => {
        let value = 'Hello, world!';

        return template(`{{value}}`, {
          scope: () => ({ value }),
        });
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use `this` from explicit scope'() {
      await this.renderComponentModule(() => {
        let state = { cls: 'Hello, world!' };

        return template('<div>{{this.cls}}</div>', {
          scope: () => ({ this: state }),
        });
      });

      this.assertHTML('<div>Hello, world!</div>');
      this.assertStableRerender();
    }

    async '@test Can use inline if and unless in strict mode templates'() {
      await this.renderComponentModule(() => {
        return template('{{if true "foo" "bar"}}{{unless true "foo" "bar"}}');
      });

      this.assertHTML('foobar');
      this.assertStableRerender();
    }

    async '@test Can use a dynamic component definition'() {
      await this.renderComponentModule(() => {
        let Foo = template('Hello, world!');

        return class extends GlimmerComponent {
          static {
            template('<this.Foo />', {
              component: this,
            });
          }

          Foo = Foo;
        };
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use a dynamic component definition (curly)'() {
      await this.renderComponentModule(() => {
        let Foo = template('Hello, world!');

        return class extends GlimmerComponent {
          static {
            template('{{this.Foo}}', {
              component: this,
            });
          }

          Foo = Foo;
        };
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use a dynamic helper definition'() {
      await this.renderComponentModule(() => {
        let foo = () => 'Hello, world!';

        return class extends GlimmerComponent {
          static {
            template('{{this.foo}}', {
              component: this,
            });
          }

          foo = foo;
        };
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use a curried dynamic helper'() {
      await this.renderComponentModule(() => {
        let foo = (v: string) => v;

        let Foo = template('{{@value}}');

        return template('<Foo @value={{helper foo "Hello, world!"}}/>', {
          scope: () => ({ foo, Foo }),
        });
      });
      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use a curried dynamic modifier'() {
      await this.renderComponentModule(() => {
        let foo = defineSimpleModifier(
          (element: Element, [text]: [string]) => (element.innerHTML = text)
        );

        let Foo = template('<div {{@value}}></div>');

        return template('<Foo @value={{modifier foo "Hello, world!"}}/>', {
          scope: () => ({ foo, Foo }),
        });
      });
      this.assertHTML('<div>Hello, world!</div>');
      this.assertStableRerender();
    }
  }
);

moduleFor(
  'Strict Mode - Runtime Template Compiler (explicit) - built ins',
  class extends RenderingTestCase {
    async '@test Can use Input'() {
      const { Input } = await import('@ember/component');

      await this.renderComponentModule(() => {
        return template('<Input/>', {
          scope: () => ({
            Input,
          }),
        });
      });

      this.assertComponentElement(this.firstChild, {
        tagName: 'input',
        attrs: {
          type: 'text',
          class: 'ember-text-field ember-view',
        },
      });
      this.assertStableRerender();
    }

    async '@test Can use Textarea'() {
      const { Textarea } = await import('@ember/component');

      await this.renderComponentModule(() => {
        return template('<Textarea/>', {
          scope: () => ({
            Textarea,
          }),
        });
      });

      this.assertComponentElement(this.firstChild, {
        tagName: 'textarea',
        attrs: {
          class: 'ember-text-area ember-view',
        },
      });
      this.assertStableRerender();
    }

    async '@test Can use hash'() {
      const { hash } = await import('@ember/helper');

      await this.renderComponentModule(() => {
        return template('{{#let (hash value="Hello, world!") as |hash|}}{{hash.value}}{{/let}}', {
          scope: () => ({ hash }),
        });
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use array'() {
      const { array } = await import('@ember/helper');

      await this.renderComponentModule(() => {
        return template('{{#each (array "Hello, world!") as |value|}}{{value}}{{/each}}', {
          scope: () => ({ array }),
        });
      });
      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use concat'() {
      const { concat } = await import('@ember/helper');

      await this.renderComponentModule(() => {
        return template('{{(concat "Hello" ", " "world!")}}', {
          scope: () => ({ concat }),
        });
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use get'() {
      const { hash, get } = await import('@ember/helper');

      await this.renderComponentModule(() => {
        return template(
          '{{#let (hash value="Hello, world!") as |hash|}}{{(get hash "value")}}{{/let}}',
          {
            scope: () => ({ hash, get }),
          }
        );
      });

      this.assertHTML('Hello, world!');
      this.assertStableRerender();
    }

    async '@test Can use on and fn'(assert: QUnit['assert']) {
      assert.expect(1);

      await this.renderComponentModule(() => {
        let handleClick = (value: unknown) => {
          assert.equal(value, 123);
        };

        return template('<button {{on "click" (fn handleClick 123)}}>Click</button>', {
          scope: () => ({ handleClick, on, fn }),
        });
      });

      this.click('button');
    }

    // Test some of the additional keywords not built-in to glimmer-vm (those
    // we specifically enable them when calling `precompile`)

    // Ember currently uses AST plugins to implement certain features that
    // glimmer-vm does not natively provide, such as {{#each-in}}, {{outlet}}
    // {{mount}} and some features in {{#in-element}}. These rewrites the AST
    // and insert private keywords e.g. `{{#each (-each-in)}}`. These tests
    // ensures we have _some_ basic coverage for those features in strict mode.
    //
    // Ultimately, our test coverage for strict mode is quite inadequate. This
    // is particularly important as we expect more apps to start adopting the
    // feature. Ideally we would run our entire/most of our test suite against
    // both strict and resolution modes, and these things would be implicitly
    // covered elsewhere, but until then, these coverage are essential.

    async '@test Can use each-in'() {
      let obj = {
        foo: 'FOO',
        bar: 'BAR',
      };

      await this.renderComponentModule(() => {
        return template('{{#each-in obj as |k v|}}[{{k}}:{{v}}]{{/each-in}}', {
          scope: () => ({ obj }),
        });
      });

      this.assertHTML('[foo:FOO][bar:BAR]');
      this.assertStableRerender();
    }

    async '@test Can use in-element'() {
      const fixture = document.querySelector('#qunit-fixture')!;
      const element: HTMLTemplateElement = document.createElement('template');
      element.innerHTML = '[<div id="in-element-test"></div>]';
      fixture.appendChild(element.content);

      const getElement = (id: string) => document.querySelector(`#${id}`)!;

      await this.renderComponentModule(() => {
        return template(
          '{{#in-element (getElement "in-element-test")}}before{{/in-element}}after',
          {
            scope: () => ({ getElement }),
          }
        );
      });

      this.assertText('[before]after');
      this.assertStableRerender();
    }
  }
);

// These tests are more to ensure that we don't accidentally break anything from
// RFC#1070 -- but explicit scope does not _implicitly_ get access to anything
// so the globals here are still just passed in to the scope bag, as if they were
// normal variables.
moduleFor(
  'Strict Mode - Runtime Template Compiler (explicit) - allowed globals from RFC#1070',
  class AllowedGlobalsTest extends RenderingTestCase {
    static {
      for (let globalName of ALLOWED_GLOBALS) {
        if (!(globalName in globalThis)) continue;

        // @ts-expect-error - this *is* generally unsafe
        this.prototype[`@test Can use ${globalName}`] = async function () {
          await this.renderComponentModule(() => {
            return template(`{{if ${globalName} "exists"}}`, {
              scope: () => ({
                // @ts-expect-error - dynamic test gets minimally type safety
                [globalName]: globalThis[globalName],
              }),
            });
          });

          this.assertStableRerender();
        };
      }
    }
  }
);

moduleFor(
  'Strict Mode - Runtime Template Compiler (explicit) - security hardening',
  class extends RenderingTestCase {
    async '@test default-initializer scope key with undefined value does not execute code'(
      assert: QUnit['assert']
    ) {
      let executed = false;
      const markerKey = '__ember_scope_injection_test__';
      (globalThis as Record<string, unknown>)[markerKey] = () => {
        executed = true;
      };

      try {
        await this.renderComponentModule(() => {
          return template('{{greeting}}', {
            scope: () => ({
              greeting: 'safe',
              [`a=globalThis.${markerKey}()`]: undefined,
            }),
          });
        });

        assert.false(executed, 'malicious scope key was not evaluated as JavaScript');
        this.assertHTML('safe');
        this.assertStableRerender();
      } finally {
        delete (globalThis as Record<string, unknown>)[markerKey];
      }
    }

    async '@test non-identifier scope keys do not crash compilation'() {
      await this.renderComponentModule(() => {
        return template('{{greeting}}', {
          scope: () => ({
            greeting: 'ok',
            'non-identifier-key': 'ignored',
          }),
        });
      });

      this.assertHTML('ok');
      this.assertStableRerender();
    }

    async '@test explicit scope and no-scope template() do not invoke globalThis.Function'(
      assert: QUnit['assert']
    ) {
      const originalFunction = globalThis.Function;
      let functionCalled = false;
      let Outer: object;

      globalThis.Function = function () {
        functionCalled = true;
        throw new Error('Unexpected dynamic Function evaluation');
      } as unknown as FunctionConstructor;

      try {
        const Inner = template('Hello');
        Outer = template('<Inner /> {{name}}', {
          scope: () => ({ Inner, name: 'CSP' }),
        });
      } finally {
        globalThis.Function = originalFunction;
      }

      assert.false(functionCalled, 'globalThis.Function was not called during template()');
      await this.renderComponentModule(() => Outer);
      this.assertHTML('Hello CSP');
      this.assertStableRerender();
    }

    async '@test inherited prototype keys do not shift subsequent lexical bindings'() {
      await this.renderComponentModule(() => {
        const proto = { inheritedVal: 'from-proto' };
        const scopeObj = Object.create(proto) as Record<string, unknown>;
        scopeObj['first'] = 'one';
        scopeObj['second'] = 'two';

        return template('{{first}}-{{second}}', {
          scope: () => scopeObj,
        });
      });

      this.assertHTML('one-two');
      this.assertStableRerender();
    }

    async '@test inherited prototype bindings are excluded without shifting subsequent lexical bindings'() {
      await this.renderComponentModule(() => {
        const proto = { inheritedVal: 'from-proto' };
        const scopeObj = Object.create(proto) as Record<string, unknown>;
        scopeObj['value'] = 'second';

        return template('{{inheritedVal}}|{{value}}', {
          strictMode: false,
          scope: () => scopeObj,
        });
      });

      this.assertHTML('|second');
      this.assertStableRerender();
    }

    async '@test integer-index scope keys are excluded and do not reorder subsequent lexical bindings'() {
      await this.renderComponentModule(() => {
        return template('{{first}}-{{[0]}}-{{second}}', {
          strictMode: false,
          scope: () => ({
            first: 'one',
            0: 'zero',
            second: 'two',
          }),
        });
      });

      this.assertHTML('one--two');
      this.assertStableRerender();
    }

    async '@test getter deleting a subsequent own property does not capture inherited prototype value'() {
      await this.renderComponentModule(() => {
        const proto = { victim: 'inherited' };
        const scopeObj = Object.create(proto) as Record<string, unknown>;
        Object.defineProperty(scopeObj, 'first', {
          enumerable: true,
          get() {
            delete scopeObj['victim'];
            return 'one';
          },
        });
        scopeObj['victim'] = 'own';
        scopeObj['last'] = 'two';

        return template('{{first}}|{{victim}}|{{last}}', {
          strictMode: false,
          scope: () => scopeObj,
        });
      });

      this.assertHTML('one||two');
      this.assertStableRerender();
    }

    async '@test explicit scope callback is invoked once and preserves nullish this'(
      assert: QUnit['assert']
    ) {
      let calls = 0;

      await this.renderComponentModule(() => {
        return template('{{if this "truthy" "falsy"}}', {
          scope: () => {
            calls++;
            return { this: null };
          },
        });
      });

      assert.strictEqual(calls, 1, 'scope callback is invoked once during compilation');
      this.assertHTML('falsy');
      this.assertStableRerender();
    }

    async '@test passing scope: undefined behaves identically to omitting scope'() {
      await this.renderComponentModule(() => {
        return template('Hello', {
          scope: undefined as unknown as () => Record<string, unknown>,
        });
      });

      this.assertHTML('Hello');
      this.assertStableRerender();
    }
  }
);
