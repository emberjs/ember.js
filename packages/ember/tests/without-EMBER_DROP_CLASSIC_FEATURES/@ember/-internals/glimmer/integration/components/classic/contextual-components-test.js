import {
  moduleFor,
  RenderingTestCase,
  applyMixins,
  strip,
  runTask,
  expectClassicComponentDeprecation,
  testUnless,
  expectMutHelperDeprecation,
} from 'internal-test-helpers';
import { action } from '@ember/object';
import { trackedArray } from '@ember/reactive/collections';
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { Component as EmberComponent } from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Components test: contextual components (classic component)',
      class extends RenderingTestCase {
        ['@test conflicting positional and hash parameters does not raise an assertion if rerendered']() {
          expectClassicComponentDeprecation();

          // In some cases, rerendering with a positional param used to cause an
          // assertion. This test checks it does not.
          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{this.greeting}} {{this.name}}'),
              class extends EmberComponent {
                static positionalParams = ['name'];
              }
            )
          );

          this.render('{{component (component "-looked-up" this.model.name greeting="Hodi")}}', {
            model: {
              name: 'Hodari',
            },
          });

          this.assertText('Hodi Hodari');

          runTask(() => this.rerender());

          this.assertText('Hodi Hodari');

          runTask(() => this.context.set('model.name', 'Sergio'));

          this.assertText('Hodi Sergio');

          runTask(() => this.context.set('model', { name: 'Hodari' }));

          this.assertText('Hodi Hodari');
        }

        ['@test renders with dot path and rest parameter does not leak'](assert) {
          expectClassicComponentDeprecation();

          // In the original implementation, positional parameters were not handled
          // correctly causing the first positional parameter to be the contextual
          // component itself.
          let value = false;

          this.owner.register(
            'component:my-component',
            class extends EmberComponent {
              static positionalParams = ['value'];

              didReceiveAttrs() {
                value = this.getAttr('value');
              }
            }
          );

          this.render(
            strip`
      {{#let (hash my-component=(component 'my-component' this.first)) as |c|}}
        {{c.my-component}}
      {{/let}}`,
            { first: 'first' }
          );

          assert.equal(value, 'first', 'value is the expected parameter');
        }

        ['@test renders with dot path and updates attributes'](assert) {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:my-nested-component',
            setComponentTemplate(
              precompileTemplate('<span id="nested-prop">{{this.myProp}}</span>'),
              class extends EmberComponent {
                static positionalParams = ['my-parent-attr'];

                didReceiveAttrs() {
                  this.set('myProp', this.getAttr('my-parent-attr'));
                }
              }
            )
          );

          this.owner.register(
            'component:my-component',
            setComponentTemplate(
              precompileTemplate(
                '{{yield (hash my-nested-component=(component "my-nested-component" my-parent-attr=@my-attr))}}'
              ),
              class extends Component {}
            )
          );

          this.owner.register(
            'component:my-action-component',
            setComponentTemplate(
              precompileTemplate(
                '{{#my-component my-attr=this.myProp as |api|}}{{api.my-nested-component}}{{/my-component}}<br><button onclick={{this.changeValue}}>Change value</button>'
              ),
              class extends EmberComponent {
                @action
                changeValue() {
                  this.incrementProperty('myProp');
                }
              }
            )
          );

          this.render('{{my-action-component myProp=this.model.myProp}}', {
            model: {
              myProp: 1,
            },
          });

          assert.equal(this.$('#nested-prop').text(), '1');

          runTask(() => this.rerender());

          assert.equal(this.$('#nested-prop').text(), '1');

          runTask(() => this.$('button').click());

          assert.equal(this.$('#nested-prop').text(), '2');

          runTask(() => this.$('button').click());

          assert.equal(this.$('#nested-prop').text(), '3');

          runTask(() => this.context.set('model', { myProp: 1 }));

          assert.equal(this.$('#nested-prop').text(), '1');
        }

        [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} parameters in a contextual component are mutable when value is a param`](
          assert
        ) {
          expectClassicComponentDeprecation();
          expectMutHelperDeprecation();

          // This checks that a `(mut)` is added to parameters and attributes to
          // contextual components when it is a param.
          this.owner.register(
            'component:change-button',
            setComponentTemplate(
              precompileTemplate(
                '<button {{on "click" (fn (mut this.val) 10)}} class="my-button">Change to 10</button>'
              ),
              class extends EmberComponent {
                static positionalParams = ['val'];
              }
            )
          );

          this.render(
            strip`
      {{component (component "change-button" this.model.val2)}}
      <span class="value">{{this.model.val2}}</span>`,
            {
              model: {
                val2: 8,
              },
            }
          );

          assert.equal(this.$('.value').text(), '8');

          runTask(() => this.rerender());

          assert.equal(this.$('.value').text(), '8');

          runTask(() => this.$('.my-button').click());

          assert.equal(this.$('.value').text(), '10');

          runTask(() => this.context.set('model', { val2: 8 }));

          assert.equal(this.$('.value').text(), '8');
        }

        ['@test tagless blockless components render'](assert) {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:my-comp',
            class extends EmberComponent {
              tagName = '';
            }
          );

          this.render(`{{my-comp}}`);

          runTask(() => this.rerender());

          assert.equal(this.$().text(), '');
        }

        ['@test GH#13494 tagless blockless component with property binding'](assert) {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:outer-component',
            setComponentTemplate(
              precompileTemplate(
                'message: {{this.message}}{{inner-component message=this.message}}<button onclick={{this.change}} />'
              ),
              class extends Component {
                @tracked message = 'hello';
                @action
                change() {
                  this.message = 'goodbye';
                }
              }
            )
          );

          this.owner.register(
            'component:inner-component',
            class extends EmberComponent {
              tagName = '';
            }
          );

          this.render(`{{outer-component}}`);

          assert.equal(this.$().text(), 'message: hello');

          runTask(() => this.rerender());

          assert.equal(this.$().text(), 'message: hello');

          runTask(() => this.$('button').click());

          assert.equal(this.$().text(), 'message: goodbye');

          runTask(() => this.rerender());

          assert.equal(this.$().text(), 'message: goodbye');
        }

        ['@test GH#14508 rest positional params are received when passed as named parameter']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:my-link',
            setComponentTemplate(
              precompileTemplate('{{#each this.params as |p|}}{{p}}{{/each}}'),
              class extends EmberComponent {
                positionalParams = 'params';
              }
            )
          );

          this.render('{{component (component "my-link") params=this.allParams}}', {
            allParams: trackedArray(['a', 'b']),
          });

          this.assertText('ab');

          runTask(() => this.rerender());

          this.assertText('ab');

          runTask(() => this.context.get('allParams').push('c'));

          this.assertText('abc');

          runTask(() => this.context.get('allParams').pop());

          this.assertText('ab');

          runTask(() => this.context.get('allParams').splice(0));

          this.assertText('');

          runTask(() => this.context.set('allParams', ['1', '2']));

          this.assertText('12');

          runTask(() => this.context.set('allParams', ['a', 'b']));

          this.assertText('ab');
        }

        ['@test GH#14508 rest positional params are received when passed as named parameter with dot notation']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:my-link',
            setComponentTemplate(
              precompileTemplate('{{#each this.params as |p|}}{{p}}{{/each}}'),
              class extends EmberComponent {
                positionalParams = 'params';
              }
            )
          );

          this.render(
            '{{#let (hash link=(component "my-link")) as |c|}}{{c.link params=this.allParams}}{{/let}}',
            {
              allParams: trackedArray(['a', 'b']),
            }
          );

          this.assertText('ab');

          runTask(() => this.rerender());

          this.assertText('ab');

          runTask(() => this.context.get('allParams').push('c'));

          this.assertText('abc');

          runTask(() => this.context.get('allParams').pop());

          this.assertText('ab');

          runTask(() => this.context.get('allParams').splice(0));

          this.assertText('');

          runTask(() => this.context.set('allParams', ['1', '2']));

          this.assertText('12');

          runTask(() => this.context.set('allParams', ['a', 'b']));

          this.assertText('ab');
        }

        '@test component helper can curry arguments'() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(
              precompileTemplate(
                '1. [{{this.one}}]2. [{{this.two}}]3. [{{this.three}}]4. [{{this.four}}]5. [{{this.five}}]6. [{{this.six}}]{{yield}}a. [{{this.a}}]b. [{{this.b}}]c. [{{this.c}}]d. [{{this.d}}]e. [{{this.e}}]f. [{{this.f}}]'
              ),
              class extends EmberComponent {
                static positionalParams = ['one', 'two', 'three', 'four', 'five', 'six'];
              }
            )
          );

          this.render(strip`
        {{#let (component "foo-bar" "outer 1" "outer 2" a="outer a" b="outer b" c="outer c" e="outer e") as |outer|}}
          {{#let (component outer "inner 1" a="inner a" d="inner d" e="inner e") as |inner|}}
            {{#component inner "invocation 1" "invocation 2" a="invocation a" b="invocation b"}}---{{/component}}
          {{/let}}
        {{/let}}
      `);

          this.assertText(
            '1. [outer 1]2. [outer 2]3. [inner 1]4. [invocation 1]5. [invocation 2]6. []---a. [invocation a]b. [invocation b]c. [outer c]d. [inner d]e. [inner e]f. []'
          );
        }

        '@test component helper: currying works inline'() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(
              precompileTemplate(
                '1. [{{this.one}}]2. [{{this.two}}]3. [{{this.three}}]4. [{{this.four}}]5. [{{this.five}}]6. [{{this.six}}]'
              ),
              class extends EmberComponent {
                static positionalParams = ['one', 'two', 'three', 'four', 'five', 'six'];
              }
            )
          );

          this.render(
            strip`
          {{component (component (component 'foo-bar' this.foo.first this.foo.second) 'inner 1') 'invocation 1' 'invocation 2'}}
        `,
            { foo: { first: 'outer 1', second: 'outer 2' } }
          );

          this.assertText(
            '1. [outer 1]2. [outer 2]3. [inner 1]4. [invocation 1]5. [invocation 2]6. []'
          );
        }

        ['@test renders with component helper with invocation params, hash']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{@greeting}} {{this.name}}'),
              class extends EmberComponent {
                static positionalParams = ['name'];
              }
            )
          );

          this.render(strip`
      {{component (component "-looked-up") "Hodari" greeting="Hodi"}}`);

          this.assertText('Hodi Hodari');

          runTask(() => this.rerender());

          this.assertText('Hodi Hodari');
        }

        ['@test GH#13742 keeps nested rest positional parameters if rendered with no positional parameters']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{#each this.params as |p|}}{{p}}{{/each}}'),
              class extends EmberComponent {
                static positionalParams = 'params';
              }
            )
          );

          this.render(
            '{{component (component "-looked-up" this.model.greeting this.model.name)}}',
            {
              model: {
                greeting: 'Gabon ',
                name: 'Zack',
              },
            }
          );

          this.assertText('Gabon Zack');

          runTask(() => this.rerender());

          this.assertText('Gabon Zack');

          runTask(() => this.context.set('model.greeting', 'Good morning '));

          this.assertText('Good morning Zack');

          runTask(() => this.context.set('model.name', 'Matthew'));

          this.assertText('Good morning Matthew');

          runTask(() => this.context.set('model', { greeting: 'Gabon ', name: 'Zack' }));

          this.assertText('Gabon Zack');
        }

        // Take a look at this one. Seems to pass even when currying isn't implemented.
        ['@test overwrites nested rest positional parameters if rendered with positional parameters']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{#each this.params as |p|}}{{p}}{{/each}}'),
              class extends EmberComponent {
                static positionalParams = 'params';
              }
            )
          );

          this.render(
            '{{component (component "-looked-up" this.model.greeting this.model.name) this.model.name this.model.greeting}}',
            {
              model: {
                greeting: 'Gabon ',
                name: 'Zack ',
              },
            }
          );

          this.assertText('Gabon Zack Zack Gabon ');

          runTask(() => this.rerender());

          this.assertText('Gabon Zack Zack Gabon ');

          runTask(() => this.context.set('model.greeting', 'Good morning '));

          this.assertText('Good morning Zack Zack Good morning ');

          runTask(() => this.context.set('model.name', 'Matthew '));

          this.assertText('Good morning Matthew Matthew Good morning ');

          runTask(() => this.context.set('model', { greeting: 'Gabon ', name: 'Zack ' }));

          this.assertText('Gabon Zack Zack Gabon ');
        }

        ['@test GH#13742  keeps nested rest positional parameters if nested and rendered with no positional parameters']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{#each this.params as |p|}}{{p}}{{/each}}'),
              class extends EmberComponent {
                static positionalParams = 'params';
              }
            )
          );

          this.render(
            '{{component (component (component "-looked-up" this.model.greeting this.model.name))}}',
            {
              model: {
                greeting: 'Gabon ',
                name: 'Zack',
              },
            }
          );

          this.assertText('Gabon Zack');

          runTask(() => this.rerender());

          this.assertText('Gabon Zack');

          runTask(() => this.context.set('model.greeting', 'Good morning '));

          this.assertText('Good morning Zack');

          runTask(() => this.context.set('model.name', 'Matthew'));

          this.assertText('Good morning Matthew');

          runTask(() => this.context.set('model', { greeting: 'Gabon ', name: 'Zack' }));

          this.assertText('Gabon Zack');
        }

        ['@test overwrites nested rest positional parameters if nested with new pos params and rendered with no positional parameters']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{#each this.params as |p|}}{{p}}{{/each}}'),
              class extends EmberComponent {
                static positionalParams = 'params';
              }
            )
          );

          this.render(
            '{{component (component (component "-looked-up" this.model.greeting this.model.name) this.model.name this.model.greeting)}}',
            {
              model: {
                greeting: 'Gabon ',
                name: 'Zack ',
              },
            }
          );

          this.assertText('Gabon Zack Zack Gabon ');

          runTask(() => this.rerender());

          this.assertText('Gabon Zack Zack Gabon ');

          runTask(() => this.context.set('model.greeting', 'Good morning '));

          this.assertText('Good morning Zack Zack Good morning ');

          runTask(() => this.context.set('model.name', 'Matthew '));

          this.assertText('Good morning Matthew Matthew Good morning ');

          runTask(() => this.context.set('model', { greeting: 'Gabon ', name: 'Zack ' }));

          this.assertText('Gabon Zack Zack Gabon ');
        }

        ['@test renders with component helper with curried params, hash']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{@greeting}} {{this.name}}'),
              class extends EmberComponent {
                static positionalParams = ['name'];
              }
            )
          );

          this.render(strip`
      {{component (component "-looked-up" "Hodari" greeting="Hodi")
                  greeting="Hola"}}`);

          this.assertText('Hola Hodari');

          runTask(() => this.rerender());

          this.assertText('Hola Hodari');
        }

        ['@test nested components do not overwrite positional parameters']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{this.name}} {{this.age}}'),
              class extends EmberComponent {
                static positionalParams = ['name', 'age'];
              }
            )
          );

          this.render(
            '{{component (component (component "-looked-up" "Sergio" 29) "Marvin" 21) "Hodari"}}'
          );

          this.assertText('Sergio 29');

          runTask(() => this.rerender());

          this.assertText('Sergio 29');
        }

        ['@test positional parameters are combined not clobbered']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{this.greeting}} {{this.name}} {{this.age}}'),
              class extends EmberComponent {
                static positionalParams = ['greeting', 'name', 'age'];
              }
            )
          );

          this.render('{{component (component (component "-looked-up" "Hi") "Max") 9}}');

          this.assertText('Hi Max 9');

          runTask(() => this.rerender());

          this.assertText('Hi Max 9');
        }

        ['@test bound outer named parameters get updated in the right scope']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-inner-component',
            setComponentTemplate(
              precompileTemplate('{{component this.comp "Inner"}}'),
              class extends EmberComponent {
                static positionalParams = ['comp'];
              }
            )
          );

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{this.name}} {{this.age}}'),
              class extends EmberComponent {
                static positionalParams = ['name', 'age'];
              }
            )
          );

          this.render(
            '{{component "-inner-component" (component "-looked-up" this.model.outerName this.model.outerAge)}}',
            {
              model: {
                outerName: 'Outer',
                outerAge: 28,
              },
            }
          );

          this.assertText('Outer 28');

          runTask(() => this.rerender());

          this.assertText('Outer 28');

          runTask(() => this.context.set('model.outerAge', 29));

          this.assertText('Outer 29');

          runTask(() => this.context.set('model.outerName', 'Not outer'));

          this.assertText('Not outer 29');

          runTask(() => {
            this.context.set('model', {
              outerName: 'Outer',
              outerAge: 28,
            });
          });

          this.assertText('Outer 28');
        }

        ['@test renders with dot path and with rest positional parameters']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:-looked-up',
            setComponentTemplate(
              precompileTemplate('{{this.params}}'),
              class extends EmberComponent {
                static positionalParams = 'params';
              }
            )
          );

          let expectedText = 'Hodi';

          this.render(
            strip`
      {{#let (hash lookedup=(component "-looked-up")) as |object|}}
        {{object.lookedup this.model.expectedText "Hola"}}
      {{/let}}`,
            {
              model: {
                expectedText,
              },
            }
          );

          this.assertText(`${expectedText},Hola`);

          runTask(() => this.rerender());

          this.assertText(`${expectedText},Hola`);

          runTask(() => this.context.set('model.expectedText', 'Kaixo'));

          this.assertText('Kaixo,Hola');

          runTask(() => this.context.set('model', { expectedText }));

          this.assertText(`${expectedText},Hola`);
        }

        ['@test renders with dot path and rest parameter does not leak (read in init)'](assert) {
          expectClassicComponentDeprecation();

          // In the original implementation, positional parameters were not handled
          // correctly causing the first positional parameter to be the contextual
          // component itself.
          let value = false;

          this.owner.register(
            'component:my-component',
            setComponentTemplate(
              precompileTemplate(''),
              class extends EmberComponent {
                static positionalParams = ['value'];

                // a classic component gets its positional params as properties before `init`,
                // not in the constructor
                init() {
                  super.init(...arguments);
                  value = this.value;
                }
              }
            )
          );

          this.render(
            strip`
      {{#let (hash my-component=(component 'my-component' this.first)) as |c|}}
        {{c.my-component}}
      {{/let}}`,
            { first: 'first' }
          );

          assert.equal(value, 'first', 'value is the expected parameter');
        }

        ['@test GH#17121 local variable should win over helper (with arguments)']() {
          expectClassicComponentDeprecation();

          this.registerHelper('foo', (params) => `foo helper: ${params.join(' ')}`);

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(
              precompileTemplate(
                'foo-bar component:{{#each this.params as |param|}} {{param}}{{/each}}'
              ),
              class extends EmberComponent {
                static positionalParams = 'params';
              }
            )
          );

          this.render(strip`
        {{#let (component 'foo-bar') as |foo|}}
          {{foo 1 2 3}}
        {{/let}}
      `);

          this.assertText('foo-bar component: 1 2 3');

          this.assertStableRerender();
        }

        ['@test RFC#311 invoking named args (with arguments)']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:x-outer',
            setComponentTemplate(precompileTemplate('{{@inner 1 2 3}}'), class extends Component {})
          );

          this.owner.register(
            'component:x-inner',
            setComponentTemplate(
              precompileTemplate('inner:{{#each this.params as |param|}} {{param}}{{/each}}'),
              class extends EmberComponent {
                static positionalParams = 'params';
              }
            )
          );

          this.render('{{x-outer inner=(component "x-inner")}}');

          this.assertText('inner: 1 2 3');

          this.assertStableRerender();
        }
      }
    );

    class ContextualComponentMutableParamsTest extends RenderingTestCase {
      render(templateStr, context = {}) {
        super.render(
          `${templateStr}<span class="value">{{this.model.val2}}</span>`,
          Object.assign(context, { model: { val2: 8 } })
        );
      }
    }

    class MutableParamTestGenerator {
      constructor(cases) {
        this.cases = cases;
      }

      generate({ title, setup }) {
        return {
          [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} parameters in a contextual component are mutable when value is a ${title}`](
            assert
          ) {
            expectClassicComponentDeprecation();
            expectMutHelperDeprecation();

            this.owner.register(
              'component:change-button',
              setComponentTemplate(
                precompileTemplate(
                  '<button {{on "click" (fn (mut this.val) 10)}} class="my-button">Change to 10</button>'
                ),
                class extends EmberComponent {
                  static positionalParams = ['val'];
                }
              )
            );

            setup.call(this, assert);

            assert.equal(this.$('.value').text(), '8');

            runTask(() => this.rerender());

            assert.equal(this.$('.value').text(), '8');

            runTask(() => this.$('.my-button').click());

            assert.equal(this.$('.value').text(), '10');

            runTask(() => this.context.set('model', { val2: 8 }));

            assert.equal(this.$('.value').text(), '8');
          },
        };
      }
    }

    applyMixins(
      ContextualComponentMutableParamsTest,
      new MutableParamTestGenerator([
        {
          title: 'param',
          setup() {
            this.render('{{component (component "change-button" this.model.val2)}}');
          },
        },

        {
          title: 'nested param',
          setup() {
            this.owner.register(
              'component:my-comp',
              setComponentTemplate(
                precompileTemplate('{{component this.components.comp}}'),
                class extends EmberComponent {
                  static positionalParams = ['components'];
                }
              )
            );

            this.render('{{my-comp (hash comp=(component "change-button" this.model.val2))}}');
          },
        },
      ])
    );

    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Components test: contextual components -- mutable params (classic component)',
      ContextualComponentMutableParamsTest
    );
  }
}
