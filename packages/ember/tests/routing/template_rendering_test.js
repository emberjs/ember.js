/* eslint-disable no-console */
import Route from '@ember/routing/route';
import Controller from '@ember/controller';
import EmberObject from '@ember/object';
import {
  moduleFor,
  ApplicationTestCase,
  getTextOf,
  defineSimpleModifier,
} from 'internal-test-helpers';
import { settled } from '@ember/test-helpers';
import { run } from '@ember/runloop';
import Component from '@glimmer/component';
import { setComponentTemplate } from '@glimmer/manager';
import { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';

let originalConsoleError;

moduleFor(
  'Route - template rendering',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);
      this.add('template:home', precompileTemplate('<h3 class="hours">Hours</h3>'));
      this.add(
        'template:camelot',
        precompileTemplate('<section id="camelot"><h3>Is a silly place</h3></section>')
      );
      this.add(
        'template:homepage',
        precompileTemplate('<h3 id="troll">Megatroll</h3><p>{{this.name}}</p>')
      );

      this.router.map(function () {
        this.route('home', { path: '/' });
      });

      originalConsoleError = console.error;
    }

    teardown() {
      super.teardown();
      console.error = originalConsoleError;
    }

    get currentPath() {
      let currentPath;
      expectDeprecation(() => {
        currentPath = this.applicationInstance.lookup('controller:application').get('currentPath');
      }, 'Accessing `currentPath` on `controller:application` is deprecated, use the `currentPath` property on `service:router` instead.');
      return currentPath;
    }

    async ['@test warn on URLs not included in the route set'](assert) {
      await this.visit('/');

      await assert.rejects(this.visit('/what-is-this-i-dont-even'), /\/what-is-this-i-dont-even/);
    }

    ['@test render uses templateName from route'](assert) {
      this.add(
        'template:the_real_home_template',
        precompileTemplate('<p>THIS IS THE REAL HOME</p>')
      );
      this.add(
        'route:home',
        class extends Route {
          templateName = 'the_real_home_template';
        }
      );

      return this.visit('/').then(() => {
        let text = this.$('p').text();

        assert.equal(text, 'THIS IS THE REAL HOME', 'the homepage template was rendered');
      });
    }

    ['@test Generated names can be customized when providing routes with dot notation'](assert) {
      assert.expect(4);

      this.add('template:index', precompileTemplate('<div>Index</div>'));
      this.add(
        'template:application',
        precompileTemplate("<h1>Home</h1><div class='main'>{{outlet}}</div>")
      );
      this.add('template:foo', precompileTemplate("<div class='middle'>{{outlet}}</div>"));
      this.add('template:bar', precompileTemplate("<div class='bottom'>{{outlet}}</div>"));
      this.add('template:bar.baz', precompileTemplate('<p>{{this.name}}Bottom!</p>'));

      this.router.map(function () {
        this.route('foo', { path: '/top' }, function () {
          this.route('bar', { path: '/middle', resetNamespace: true }, function () {
            this.route('baz', { path: '/bottom' });
          });
        });
      });

      this.add(
        'route:foo',
        class extends Route {
          setupController() {
            assert.ok(true, 'FooBarRoute was called');
            return this._super(...arguments);
          }
        }
      );

      this.add(
        'route:bar.baz',
        class extends Route {
          setupController() {
            assert.ok(true, 'BarBazRoute was called');
            return this._super(...arguments);
          }
        }
      );

      this.add(
        'controller:bar',
        class extends Controller {
          name = 'Bar';
        }
      );

      this.add(
        'controller:bar.baz',
        class extends Controller {
          name = 'BarBaz';
        }
      );

      return this.visit('/top/middle/bottom').then(() => {
        assert.ok(true, '/top/middle/bottom has been handled');
        let rootElement = document.getElementById('qunit-fixture');
        assert.equal(
          getTextOf(rootElement.querySelector('.main .middle .bottom p')),
          'BarBazBottom!',
          'The templates were rendered into their appropriate parents'
        );
      });
    }

    ["@test Child routes render into their parent route's template by default"](assert) {
      this.add('template:index', precompileTemplate('<div>Index</div>'));
      this.add(
        'template:application',
        precompileTemplate("<h1>Home</h1><div class='main'>{{outlet}}</div>")
      );
      this.add('template:top', precompileTemplate("<div class='middle'>{{outlet}}</div>"));
      this.add('template:middle', precompileTemplate("<div class='bottom'>{{outlet}}</div>"));
      this.add('template:middle.bottom', precompileTemplate('<p>Bottom!</p>'));

      this.router.map(function () {
        this.route('top', function () {
          this.route('middle', { resetNamespace: true }, function () {
            this.route('bottom');
          });
        });
      });

      return this.visit('/top/middle/bottom').then(() => {
        assert.ok(true, '/top/middle/bottom has been handled');
        let rootElement = document.getElementById('qunit-fixture');
        assert.equal(
          getTextOf(rootElement.querySelector('.main .middle .bottom p')),
          'Bottom!',
          'The templates were rendered into their appropriate parents'
        );
      });
    }

    ['@test Application template does not duplicate when re-rendered'](assert) {
      this.add(
        'template:application',
        precompileTemplate('<h3 class="render-once">I render once</h3>{{outlet}}')
      );

      this.router.map(function () {
        this.route('posts');
      });

      this.add(
        'route:application',
        class extends Route {
          model() {
            return [];
          }
        }
      );

      return this.visit('/posts').then(() => {
        assert.ok(true, '/posts has been handled');
        let rootElement = document.getElementById('qunit-fixture');
        assert.equal(getTextOf(rootElement.querySelector('h3.render-once')), 'I render once');
      });
    }

    ['@test Child routes should render inside the application template if the application template causes a redirect'](
      assert
    ) {
      this.add('template:application', precompileTemplate('<h3>App</h3> {{outlet}}'));
      this.add('template:posts', precompileTemplate('posts'));

      this.router.map(function () {
        this.route('posts');
        this.route('photos');
      });

      this.add(
        'route:application',
        class extends Route {
          @service
          router;
          afterModel() {
            this.router.transitionTo('posts');
          }
        }
      );

      return this.visit('/posts').then(() => {
        let rootElement = document.getElementById('qunit-fixture');
        assert.equal(rootElement.textContent.trim(), 'App posts');
      });
    }

    async ["@test The template is not re-rendered when the route's model changes"](assert) {
      this.router.map(function () {
        this.route('page', { path: '/page/:name' });
      });

      this.add(
        'route:page',
        class extends Route {
          model(params) {
            return EmberObject.create({ name: params.name });
          }
        }
      );

      let insertionCount = 0;
      this.add(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate(''),
          class extends Component {
            constructor(owner, args) {
              super(owner, args);
              insertionCount += 1;
            }
          }
        )
      );

      this.add('template:page', precompileTemplate('<p>{{@model.name}}{{foo-bar}}</p>'));

      let rootElement = document.getElementById('qunit-fixture');

      await this.visit('/page/first');

      assert.ok(true, '/page/first has been handled');
      assert.equal(getTextOf(rootElement.querySelector('p')), 'first');
      assert.equal(insertionCount, 1);

      await this.visit('/page/second');

      assert.ok(true, '/page/second has been handled');
      assert.equal(getTextOf(rootElement.querySelector('p')), 'second');
      assert.equal(insertionCount, 1, 'view should have inserted only once');
      let router = this.applicationInstance.lookup('router:main');

      await run(() => router.transitionTo('page', EmberObject.create({ name: 'third' })));

      assert.equal(getTextOf(rootElement.querySelector('p')), 'third');
      assert.equal(insertionCount, 1, 'view should still have inserted only once');
    }

    async ["@test A route's model does not change again after the route renders"](assert) {
      this.router.map(function () {
        this.route('page', { path: '/page/:name' });
      });

      this.add(
        'route:page',
        class extends Route {
          model(params) {
            return { name: params.name };
          }
        }
      );

      let reads = 0;
      this.add(
        'component:model-name',
        setComponentTemplate(
          precompileTemplate('{{this.name}}'),
          class extends Component {
            get name() {
              reads += 1;
              return this.args.model.name;
            }
          }
        )
      );

      this.add('template:page', precompileTemplate('<p><ModelName @model={{@model}} /></p>'));

      await this.visit('/page/first');
      await settled();

      assert.equal(getTextOf(document.querySelector('#qunit-fixture p')), 'first');
      assert.equal(reads, 1, 'the model is read once');
    }

    async ['@test {{outlet}} works when created after initial render'](assert) {
      this.add(
        'template:sample',
        precompileTemplate('Hi{{#if this.showTheThing}}{{outlet}}{{/if}}Bye')
      );
      this.add('template:sample.inner', precompileTemplate('Yay'));
      this.add('template:sample.inner2', precompileTemplate('Boo'));
      this.router.map(function () {
        this.route('sample', { path: '/' }, function () {
          this.route('inner', { path: '/' });
          this.route('inner2', { path: '/2' });
        });
      });

      let rootElement;
      return this.visit('/')
        .then(() => {
          rootElement = document.getElementById('qunit-fixture');
          assert.equal(rootElement.textContent.trim(), 'HiBye', 'initial render');

          run(() => this.applicationInstance.lookup('controller:sample').set('showTheThing', true));

          assert.equal(rootElement.textContent.trim(), 'HiYayBye', 'second render');
          return this.visit('/2');
        })
        .then(() => {
          assert.equal(rootElement.textContent.trim(), 'HiBooBye', 'third render');
        });
    }

    ['@test Components inside an outlet have their modifiers installed when the route is displayed'](
      assert
    ) {
      this.add(
        'template:index',
        precompileTemplate(
          '{{#if this.showFirst}}{{my-component}}{{else}}{{other-component}}{{/if}}'
        )
      );

      let myComponentCounter = 0;
      let otherComponentCounter = 0;
      let indexController;

      this.router.map(function () {
        this.route('index', { path: '/' });
      });

      this.add(
        'controller:index',
        class extends Controller {
          showFirst = true;
        }
      );

      this.add(
        'route:index',
        class extends Route {
          setupController(controller) {
            indexController = controller;
          }
        }
      );

      this.add(
        'component:my-component',
        setComponentTemplate(
          precompileTemplate('<div {{this.inserted}}></div>'),
          class extends Component {
            inserted = defineSimpleModifier(() => {
              myComponentCounter++;
            });
          }
        )
      );

      this.add(
        'component:other-component',
        setComponentTemplate(
          precompileTemplate('<div {{this.inserted}}></div>'),
          class extends Component {
            inserted = defineSimpleModifier(() => {
              otherComponentCounter++;
            });
          }
        )
      );

      return this.visit('/').then(() => {
        assert.strictEqual(myComponentCounter, 1, 'the displayed component installs its modifier');
        assert.strictEqual(
          otherComponentCounter,
          0,
          'the other component does not install its modifier'
        );

        run(() => indexController.set('showFirst', false));

        assert.strictEqual(
          myComponentCounter,
          1,
          'the removed component does not install its modifier again'
        );
        assert.strictEqual(
          otherComponentCounter,
          1,
          'the newly displayed component installs its modifier'
        );
      });
    }
  }
);
