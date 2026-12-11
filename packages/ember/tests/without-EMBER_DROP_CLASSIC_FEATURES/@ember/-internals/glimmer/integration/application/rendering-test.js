import { moduleFor, ApplicationTestCase, strip } from 'internal-test-helpers';
import Controller from '@ember/controller';
import Route from '@ember/routing/route';
import { service } from '@ember/service';
import Component from '@glimmer/component';
import { tracked } from '@ember/-internals/metal';
import { set } from '@ember/object';
import { backtrackingMessageFor } from '../../../../../../../../@ember/-internals/glimmer/tests/utils/debug-stack';
import { runTask } from '../../../../../../../../internal-test-helpers/lib/run';
import { template } from '@ember/template-compiler';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Application test: rendering',
    class extends ApplicationTestCase {
      ['@test it can render the application template without a wrapper']() {
        this.add('template:application', precompileTemplate('Hello world!'));

        return this.visit('/').then(() => {
          this.assertInnerHTML('Hello world!');
        });
      }

      ['@test it can access the model provided by the route via @model']() {
        this.add(
          'route:application',
          class extends Route {
            model() {
              return ['red', 'yellow', 'blue'];
            }
          }
        );

        this.add(
          'template:application',
          precompileTemplate('<ul>{{#each @model as |item|}}<li>{{item}}</li>{{/each}}</ul>')
        );

        return this.visit('/').then(() => {
          this.assertInnerHTML(strip`
        <ul>
          <li>red</li>
          <li>yellow</li>
          <li>blue</li>
        </ul>
      `);
        });
      }

      ['@test it can access the model provided by the route via this.model']() {
        this.add(
          'route:application',
          class extends Route {
            model() {
              return ['red', 'yellow', 'blue'];
            }
          }
        );

        this.add(
          'template:application',
          precompileTemplate('<ul>{{#each this.model as |item|}}<li>{{item}}</li>{{/each}}</ul>')
        );

        return this.visit('/').then(() => {
          this.assertInnerHTML(strip`
        <ul>
          <li>red</li>
          <li>yellow</li>
          <li>blue</li>
        </ul>
      `);
        });
      }

      async ['@test interior mutations on the model with set'](assert) {
        this.router.map(function () {
          this.route('color', { path: '/:color' });
        });

        this.add(
          'route:color',
          class extends Route {
            model({ color }) {
              return { color };
            }
          }
        );

        this.add(
          'template:color',
          precompileTemplate(
            '[@model: {{@model.color}}][this.model: {{this.model.color}}][model: {{this.model.color}}]'
          )
        );

        await this.visit('/red');

        assert.equal(this.currentURL, '/red');

        this.assertInnerHTML(strip`
        [@model: red]
        [this.model: red]
        [model: red]
      `);

        await this.visit('/yellow');

        assert.equal(this.currentURL, '/yellow');

        this.assertInnerHTML(strip`
        [@model: yellow]
        [this.model: yellow]
        [model: yellow]
      `);

        runTask(() => {
          let { model } = this.controllerFor('color');
          set(model, 'color', 'blue');
        });

        assert.equal(this.currentURL, '/yellow');

        this.assertInnerHTML(strip`
        [@model: blue]
        [this.model: blue]
        [model: blue]
      `);
      }

      async ['@test interior mutations on the model with tracked properties'](assert) {
        class Model {
          @tracked color;

          constructor(color) {
            this.color = color;
          }
        }

        this.router.map(function () {
          this.route('color', { path: '/:color' });
        });

        this.add(
          'route:color',
          class extends Route {
            model({ color }) {
              return new Model(color);
            }
          }
        );

        this.add(
          'template:color',
          precompileTemplate(
            '[@model: {{@model.color}}][this.model: {{this.model.color}}][model: {{this.model.color}}]'
          )
        );

        await this.visit('/red');

        assert.equal(this.currentURL, '/red');

        this.assertInnerHTML(strip`
        [@model: red]
        [this.model: red]
        [model: red]
      `);

        await this.visit('/yellow');

        assert.equal(this.currentURL, '/yellow');

        this.assertInnerHTML(strip`
        [@model: yellow]
        [this.model: yellow]
        [model: yellow]
      `);

        runTask(() => {
          this.controllerFor('color').model.color = 'blue';
        });

        assert.equal(this.currentURL, '/yellow');

        this.assertInnerHTML(strip`
        [@model: blue]
        [this.model: blue]
        [model: blue]
      `);
      }

      async ['@test exterior mutations on the model with set'](assert) {
        this.router.map(function () {
          this.route('color', { path: '/:color' });
        });

        this.add(
          'route:color',
          class extends Route {
            model({ color }) {
              return color;
            }
          }
        );

        this.add(
          'template:color',
          precompileTemplate(
            '[@model: {{@model}}][this.model: {{this.model}}][model: {{this.model}}]'
          )
        );

        await this.visit('/red');

        assert.equal(this.currentURL, '/red');

        this.assertInnerHTML(strip`
        [@model: red]
        [this.model: red]
        [model: red]
      `);

        await this.visit('/yellow');

        assert.equal(this.currentURL, '/yellow');

        this.assertInnerHTML(strip`
        [@model: yellow]
        [this.model: yellow]
        [model: yellow]
      `);

        runTask(() => {
          let controller = this.controllerFor('color');
          set(controller, 'model', 'blue');
        });

        assert.equal(this.currentURL, '/yellow');

        this.assertInnerHTML(strip`
        [@model: yellow]
        [this.model: blue]
        [model: blue]
      `);
      }

      async ['@test exterior mutations on the model with tracked properties'](assert) {
        this.router.map(function () {
          this.route('color', { path: '/:color' });
        });

        this.add(
          'route:color',
          class extends Route {
            model({ color }) {
              return color;
            }
          }
        );

        this.add(
          'controller:color',
          class ColorController extends Controller {
            @tracked model;
          }
        );

        this.add(
          'template:color',
          precompileTemplate(
            '[@model: {{@model}}][this.model: {{this.model}}][model: {{this.model}}]'
          )
        );

        await this.visit('/red');

        assert.equal(this.currentURL, '/red');

        this.assertInnerHTML(strip`
        [@model: red]
        [this.model: red]
        [model: red]
      `);

        await this.visit('/yellow');

        assert.equal(this.currentURL, '/yellow');

        this.assertInnerHTML(strip`
        [@model: yellow]
        [this.model: yellow]
        [model: yellow]
      `);

        runTask(() => {
          this.controllerFor('color').model = 'blue';
        });

        assert.equal(this.currentURL, '/yellow');

        this.assertInnerHTML(strip`
        [@model: yellow]
        [this.model: blue]
        [model: blue]
      `);
      }

      ['@test it can render a nested route']() {
        this.router.map(function () {
          this.route('lists', function () {
            this.route('colors', function () {
              this.route('favorite');
            });
          });
        });

        // The "favorite" route will inherit the model
        this.add(
          'route:lists.colors',
          class extends Route {
            model() {
              return ['red', 'yellow', 'blue'];
            }
          }
        );

        this.add(
          'template:lists.colors.favorite',
          precompileTemplate('<ul>{{#each @model as |item|}}<li>{{item}}</li>{{/each}}</ul>')
        );

        return this.visit('/lists/colors/favorite').then(() => {
          this.assertInnerHTML(strip`
          <ul>
            <li>red</li>
            <li>yellow</li>
            <li>blue</li>
          </ul>
        `);
        });
      }

      ['@test it should update the outlets when switching between routes']() {
        this.router.map(function () {
          this.route('a');
          this.route('b', function () {
            this.route('c');
            this.route('d');
          });
        });

        this.add('template:a', precompileTemplate('A{{outlet}}'));
        this.add('template:b', precompileTemplate('B{{outlet}}'));
        this.add('template:b.c', precompileTemplate('C'));
        this.add('template:b.d', precompileTemplate('D'));

        return this.visit('/b/c')
          .then(() => {
            // this.assertComponentElement(this.firstChild, { content: 'BC' });
            this.assertText('BC');
            return this.visit('/a');
          })
          .then(() => {
            // this.assertComponentElement(this.firstChild, { content: 'A' });
            this.assertText('A');
            return this.visit('/b/d');
          })
          .then(() => {
            this.assertText('BD');
            // this.assertComponentElement(this.firstChild, { content: 'BD' });
          });
      }

      ['@test it should produce a stable DOM when the model changes']() {
        this.router.map(function () {
          this.route('color', { path: '/colors/:color' });
        });

        this.add(
          'route:color',
          class extends Route {
            model(params) {
              return params.color;
            }
          }
        );

        this.add('template:color', precompileTemplate('color: {{@model}}'));

        return this.visit('/colors/red')
          .then(() => {
            this.assertInnerHTML('color: red');
            this.takeSnapshot();
            return this.visit('/colors/green');
          })
          .then(() => {
            this.assertInnerHTML('color: green');
            this.assertInvariants();
          });
      }

      ['@test it should have the right controller in scope for the route template']() {
        this.router.map(function () {
          this.route('a');
          this.route('b');
        });

        this.add(
          'controller:a',
          class extends Controller {
            value = 'a';
          }
        );

        this.add(
          'controller:b',
          class extends Controller {
            value = 'b';
          }
        );

        this.add('template:a', precompileTemplate('{{this.value}}'));
        this.add('template:b', precompileTemplate('{{this.value}}'));

        return this.visit('/a')
          .then(() => {
            this.assertText('a');
            return this.visit('/b');
          })
          .then(() => this.assertText('b'));
      }

      // Regression test, glimmer child outlets tried to assume the first element.
      // but the if put-args clobbered the args used by did-create-element.
      // I wish there was a way to assert that the OutletComponentManager did not
      // receive a didCreateElement.
      ['@test a child outlet is always a fragment']() {
        this.add('template:application', precompileTemplate('{{outlet}}'));
        this.add('template:index', precompileTemplate('{{#if true}}1{{/if}}<div>2</div>'));
        return this.visit('/').then(() => {
          this.assertInnerHTML('1<div>2</div>');
        });
      }

      ['@test it allows a transition during route activate']() {
        this.router.map(function () {
          this.route('a');
        });

        this.add(
          'route:index',
          class extends Route {
            @service
            router;

            activate() {
              this.router.transitionTo('a');
            }
          }
        );

        this.add('template:a', precompileTemplate('Hello from A!'));

        return this.visit('/').then(() => {
          this.assertInnerHTML('Hello from A!');
        });
      }

      async ['@test it emits a useful backtracking re-render assertion message'](assert) {
        this.router.map(function () {
          this.route('routeWithError');
        });

        this.add(
          'route:routeWithError',
          class extends Route {
            model() {
              return {
                name: 'Alex',
                toString() {
                  return `Person (${this.name})`;
                },
              };
            }
          }
        );

        this.add(
          'template:routeWithError',
          precompileTemplate('Hi {{@model.name}} <Foo @person={{@model}} />')
        );

        let expectedBacktrackingMessage = backtrackingMessageFor('name', 'Person \\(Ben\\)', {
          renderTree: [
            '{{outlet}} for application',
            '@Component',
            '{{outlet}} for routeWithError',
            '@Component',
            '@model.name',
          ],
        });

        await this.visit('/');

        this.add(
          'component:foo',
          setComponentTemplate(
            precompileTemplate('Hi {{@person.name}} from component'),
            class extends Component {
              constructor(owner, args) {
                super(owner, args);
                set(this.args.person, 'name', 'Ben');
              }
            }
          )
        );

        return assert.rejectsAssertion(this.visit('/routeWithError'), expectedBacktrackingMessage);
      }

      ['@test route templates with {{{undefined}}} [GH#14924] [GH#16172]']() {
        this.router.map(function () {
          this.route('first');
          this.route('second');
        });

        this.add('template:first', precompileTemplate('first'));
        this.add('template:second', precompileTemplate('{{{undefined}}}second'));

        return this.visit('/first')
          .then(() => {
            this.assertText('first');
            return this.visit('/second');
          })
          .then(() => {
            this.assertText('second');
            return this.visit('/first');
          })
          .then(() => {
            this.assertText('first');
          });
      }

      async ['@test it can use a component as the route template'](assert) {
        this.router.map(function () {
          this.route('example');
        });

        this.add(
          'route:example',
          class extends Route {
            model() {
              return {
                message: 'I am the model',
              };
            }
          }
        );

        this.add(
          'controller:example',
          class extends Controller {
            message = 'I am the controller';
          }
        );

        this.add(
          'template:example',
          class extends Component {
            message = 'I am the component';

            static {
              template(
                `<div data-test="model">{{@model.message}}</div>
               <div data-test="controller">{{@controller.message}}</div>
               <div data-test="component">{{this.message}}</div>`,
                {
                  component: this,
                }
              );
            }
          }
        );

        await this.visit('/example');

        assert.strictEqual(this.$('[data-test="model"]').nodes[0]?.innerText, 'I am the model');
        assert.strictEqual(
          this.$('[data-test="controller"]').nodes[0]?.innerText,
          'I am the controller'
        );
        assert.strictEqual(
          this.$('[data-test="component"]').nodes[0]?.innerText,
          'I am the component'
        );
      }

      async ['@test can switch between component-defined routes']() {
        this.router.map(function () {
          this.route('first');
          this.route('second');
        });
        this.add('template:first', template('First'));
        this.add('template:second', template('Second'));
        await this.visit('/first');
        this.assertText('First');
        await this.visit('/second');
        this.assertText('Second');
      }

      async ['@test can switch from component-defined route to template-defined route']() {
        this.router.map(function () {
          this.route('first');
          this.route('second');
        });
        this.add('template:first', template('First'));
        this.add(
          'template:second',
          precompileTemplate('Second sees {{#if @component}}A Component{{else}}No Component{{/if}}')
        );
        await this.visit('/first');
        this.assertText('First');
        await this.visit('/second');
        this.assertText('Second sees No Component');
      }
    }
  );
}
