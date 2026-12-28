import Controller from '@ember/controller';
import { getDebugFunction, setDebugFunction } from '@ember/debug';
import { dasherize } from '@ember/-internals/string';
import EmberObject, { action } from '@ember/object';
import { RSVP } from '@ember/-internals/runtime';
import { run } from '@ember/runloop';
import { peekMeta } from '@ember/-internals/meta';
import { tracked } from '@ember/-internals/metal';
import Route from '@ember/routing/route';
import { PARAMS_SYMBOL } from 'router_js';
import Service, { service } from '@ember/service';

import { precompileTemplate } from '@ember/template-compilation';
import {
  QueryParamTestCase,
  moduleFor,
  getTextOf,
  runLoopSettled,
  expectDeprecation,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

const QP_EMBER_ARRAY = DEPRECATIONS.DEPRECATE_QUERY_PARAM_EMBER_ARRAY;

moduleFor(
  'Query Params - main',
  class extends QueryParamTestCase {
    async ['@test a controller first created by a <LinkTo> can update tracked state in its constructor'](
      assert
    ) {
      this.router.map(function () {
        this.route('home', { path: '/' });
        this.route('other');
      });

      this.add(
        'service:prefs',
        class extends Service {
          @tracked loaded = false;

          load() {
            if (!this.loaded) this.loaded = true;
          }
        }
      );

      this.add(
        'controller:other',
        class extends Controller {
          @service prefs;
          queryParams = ['sort'];
          @tracked sort = 'name';

          constructor() {
            super(...arguments);
            this.prefs.load();
          }
        }
      );

      this.add(
        'template:home',
        precompileTemplate('<LinkTo @route="other" id="other-link">Other</LinkTo>')
      );

      await this.visitAndAssert('/');
      assert.equal(document.getElementById('other-link').getAttribute('href'), '/other');
    }

    async refreshModelWhileLoadingTest(loadingReturn) {
      let assert = this.assert;

      assert.expect(9);

      let appModelCount = 0;
      let promiseResolve;

      this.add(
        'route:application',
        class extends Route {
          queryParams = {
            appomg: {
              defaultValue: 'applol',
            },
          };
          model(/* params */) {
            appModelCount++;
          }
        }
      );

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg;
        }
      );

      let actionName = typeof loadingReturn !== 'undefined' ? 'loading' : 'ignore';
      let indexModelCount = 0;
      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            omg: {
              refreshModel: true,
            },
          };
          [actionName] = action(function () {
            return loadingReturn;
          });
          model(params) {
            indexModelCount++;
            if (indexModelCount === 2) {
              assert.deepEqual(params, { omg: 'lex' });
              return new RSVP.Promise(function (resolve) {
                promiseResolve = resolve;
                return;
              });
            } else if (indexModelCount === 3) {
              assert.deepEqual(
                params,
                { omg: 'hello' },
                "Model hook reruns even if the previous one didn't finish"
              );
            }
          }
        }
      );

      await this.visit('/');
      assert.equal(appModelCount, 1, 'appModelCount is 1');
      assert.equal(indexModelCount, 1);

      let indexController = this.getController('index');
      await this.setAndFlush(indexController, 'omg', 'lex');

      assert.equal(appModelCount, 1, 'appModelCount is 1');
      assert.equal(indexModelCount, 2);

      await this.setAndFlush(indexController, 'omg', 'hello');
      assert.equal(appModelCount, 1, 'appModelCount is 1');
      assert.equal(indexModelCount, 3);

      run(function () {
        promiseResolve();
      });

      assert.equal(indexController.omg, 'hello', 'At the end last value prevails');
    }

    ["@test No replaceURL occurs on startup because default values don't show up in URL"](assert) {
      assert.expect(1);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      return this.visitAndAssert('/');
    }

    ['@test Calling transitionTo does not lose query params already on the activeTransition'](
      assert
    ) {
      assert.expect(2);

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child');
          this.route('sibling');
        });
      });

      this.add(
        'route:parent.child',
        class extends Route {
          @service
          router;
          afterModel() {
            this.router.transitionTo('parent.sibling');
          }
        }
      );

      this.add(
        'controller:parent',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      return this.visit('/parent/child?foo=lol').then(() => {
        this.assertCurrentPath(
          '/parent/sibling?foo=lol',
          'redirected to the sibling route, instead of child route'
        );
        assert.equal(
          this.getController('parent').foo,
          'lol',
          'controller has value from the active transition'
        );
      });
    }

    ['@test Calling transitionTo does not serialize query params already serialized on the activeTransition'](
      assert
    ) {
      assert.expect(3);

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child');
          this.route('sibling');
        });
      });

      this.add(
        'route:parent.child',
        class extends Route {
          @service
          router;
          afterModel() {
            this.router.transitionTo('parent.sibling');
          }
        }
      );

      this.add(
        'controller:parent',
        class extends Controller {
          queryParams = ['array', 'string'];
          array = [];
          string = '';
        }
      );

      // `/parent/child?array=["one",2]&string=hello`
      return this.visit('/parent/child?array=%5B%22one%22%2C2%5D&string=hello').then(() => {
        this.assertCurrentPath(
          '/parent/sibling?array=%5B%22one%22%2C2%5D&string=hello',
          'redirected to the sibling route, instead of child route'
        );
        assert.equal(
          this.getController('parent').string,
          'hello',
          'controller has value from the active transition'
        );
        assert.deepEqual(
          this.getController('parent').array,
          ['one', 2],
          'controller has value from the active transition'
        );
      });
    }

    async ['@test Single query params can be set on the controller and reflected in the url'](
      assert
    ) {
      assert.expect(3);

      this.router.map(function () {
        this.route('home', { path: '/' });
      });

      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      await this.visitAndAssert('/');
      let controller = this.getController('home');

      await this.setAndFlush(controller, 'foo', '456');
      this.assertCurrentPath('/?foo=456');

      await this.setAndFlush(controller, 'foo', '987');
      this.assertCurrentPath('/?foo=987');
    }

    async ['@test Query params can map to different url keys configured on the controller'](
      assert
    ) {
      assert.expect(6);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = [{ foo: 'other_foo', bar: { as: 'other_bar' } }];
          foo = 'FOO';
          bar = 'BAR';
        }
      );

      await this.visitAndAssert('/');
      let controller = this.getController('index');

      await this.setAndFlush(controller, 'foo', 'LEX');
      this.assertCurrentPath('/?other_foo=LEX', "QP mapped correctly without 'as'");

      await this.setAndFlush(controller, 'foo', 'WOO');
      this.assertCurrentPath('/?other_foo=WOO', "QP updated correctly without 'as'");

      await this.transitionTo('/?other_foo=NAW');
      assert.equal(controller.foo, 'NAW', 'QP managed correctly on URL transition');

      await this.setAndFlush(controller, 'bar', 'NERK');
      this.assertCurrentPath('/?other_bar=NERK&other_foo=NAW', "QP mapped correctly with 'as'");

      await this.setAndFlush(controller, 'bar', 'NUKE');
      this.assertCurrentPath('/?other_bar=NUKE&other_foo=NAW', "QP updated correctly with 'as'");
    }

    async ['@test Routes have a private overridable serializeQueryParamKey hook'](assert) {
      assert.expect(2);

      this.add(
        'route:index',
        class extends Route {
          serializeQueryParamKey = dasherize;
        }
      );

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['funTimes'];
          @tracked funTimes = '';
        }
      );

      await this.visitAndAssert('/');
      let controller = this.getController('index');

      await this.setAndFlush(controller, 'funTimes', 'woot');
      this.assertCurrentPath('/?fun-times=woot');
    }

    async ['@test Routes can override serializeQueryParam to customize serialization (GH#11288)'](
      assert
    ) {
      assert.expect(2);

      this.add(
        'route:index',
        class extends Route {
          serializeQueryParam(value) {
            return 'v' + value;
          }
        }
      );

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 1;
        }
      );

      await this.visitAndAssert('/');

      await this.setAndFlush(this.getController('index'), 'foo', 5);
      this.assertCurrentPath('/?foo=v5');
    }

    ['@test model hooks receives query params'](assert) {
      assert.expect(2);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(params) {
            assert.deepEqual(params, { foo: 'bar' });
          }
        }
      );

      return this.visitAndAssert('/');
    }

    ['@test model hooks receives query params with dynamic segment params'](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.route('index', { path: '/:id' });
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(params) {
            assert.deepEqual(params, { foo: 'bar', id: 'baz' });
          }
        }
      );

      return this.visitAndAssert('/baz');
    }

    ['@test model hooks receives query params (overridden by incoming url value)'](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.route('index', { path: '/:id' });
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(params) {
            assert.deepEqual(params, { foo: 'baz', id: 'boo' });
          }
        }
      );

      return this.visitAndAssert('/boo?foo=baz');
    }

    async ['@test error is thrown if dynamic segment and query param have same name'](assert) {
      this.router.map(function () {
        this.route('index', { path: '/:foo' });
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      await assert.rejectsAssertion(
        this.visitAndAssert('/boo?foo=baz'),
        `The route 'index' has both a dynamic segment and query param with name 'foo'. Please rename one to avoid collisions.`
      );
    }

    ['@test query params have been set by the time setupController is called'](assert) {
      assert.expect(2);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      this.add(
        'route:application',
        class extends Route {
          setupController(controller) {
            assert.equal(
              controller.foo,
              'YEAH',
              "controller's foo QP property set before setupController called"
            );
          }
        }
      );

      return this.visitAndAssert('/?foo=YEAH');
    }

    ['@test mapped query params have been set by the time setupController is called'](assert) {
      assert.expect(2);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = [{ faz: 'foo' }];
          @tracked faz;
        }
      );

      this.add(
        'route:application',
        class extends Route {
          setupController(controller) {
            assert.equal(
              controller.faz,
              'YEAH',
              "controller's foo QP property set before setupController called"
            );
          }
        }
      );

      return this.visitAndAssert('/?foo=YEAH');
    }

    ['@test Route#paramsFor fetches query params with default value'](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.route('index', { path: '/:something' });
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(/* params, transition */) {
            assert.deepEqual(
              this.paramsFor('index'),
              { something: 'baz', foo: 'bar' },
              'could retrieve params for index'
            );
          }
        }
      );

      return this.visitAndAssert('/baz');
    }

    ['@test Route#paramsFor fetches query params with non-default value'](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.route('index', { path: '/:something' });
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'bar';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(/* params, transition */) {
            assert.deepEqual(
              this.paramsFor('index'),
              { something: 'baz', foo: 'boo' },
              'could retrieve params for index'
            );
          }
        }
      );

      return this.visitAndAssert('/baz?foo=boo');
    }

    ['@test Route#paramsFor fetches default falsy query params'](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.route('index', { path: '/:something' });
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = false;
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(/* params, transition */) {
            assert.deepEqual(
              this.paramsFor('index'),
              { something: 'baz', foo: false },
              'could retrieve params for index'
            );
          }
        }
      );

      return this.visitAndAssert('/baz');
    }

    ['@test Route#paramsFor fetches non-default falsy query params'](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.route('index', { path: '/:something' });
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = true;
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(/* params, transition */) {
            assert.deepEqual(
              this.paramsFor('index'),
              { something: 'baz', foo: false },
              'could retrieve params for index'
            );
          }
        }
      );

      return this.visitAndAssert('/baz?foo=false');
    }

    ['@test model hook can query prefix-less application params'](assert) {
      assert.expect(4);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['appomg'];
          @tracked appomg = 'applol';
        }
      );
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      this.add(
        'route:application',
        class extends Route {
          model(params) {
            assert.deepEqual(params, { appomg: 'applol' });
          }
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(params) {
            assert.deepEqual(params, { omg: 'lol' });
            assert.deepEqual(this.paramsFor('application'), {
              appomg: 'applol',
            });
          }
        }
      );

      return this.visitAndAssert('/');
    }

    ['@test model hook can query prefix-less application params (overridden by incoming url value)'](
      assert
    ) {
      assert.expect(4);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['appomg'];
          @tracked appomg = 'applol';
        }
      );
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      this.add(
        'route:application',
        class extends Route {
          model(params) {
            assert.deepEqual(params, { appomg: 'appyes' });
          }
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(params) {
            assert.deepEqual(params, { omg: 'yes' });
            assert.deepEqual(this.paramsFor('application'), {
              appomg: 'appyes',
            });
          }
        }
      );

      return this.visitAndAssert('/?appomg=appyes&omg=yes');
    }

    async ['@test can opt into full transition by setting refreshModel in route queryParams'](
      assert
    ) {
      assert.expect(7);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['appomg'];
          @tracked appomg = 'applol';
        }
      );
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      let appModelCount = 0;
      this.add(
        'route:application',
        class extends Route {
          model(/* params, transition */) {
            appModelCount++;
          }
        }
      );

      let indexModelCount = 0;
      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            omg: {
              refreshModel: true,
            },
          };
          model(params) {
            indexModelCount++;

            if (indexModelCount === 1) {
              assert.deepEqual(params, { omg: 'lol' }, 'params are correct on first pass');
            } else if (indexModelCount === 2) {
              assert.deepEqual(params, { omg: 'lex' }, 'params are correct on second pass');
            }
          }
        }
      );

      await this.visitAndAssert('/');
      assert.equal(appModelCount, 1, 'app model hook ran');
      assert.equal(indexModelCount, 1, 'index model hook ran');

      let indexController = this.getController('index');
      await this.setAndFlush(indexController, 'omg', 'lex');

      assert.equal(appModelCount, 1, 'app model hook did not run again');
      assert.equal(indexModelCount, 2, 'index model hook ran again due to refreshModel');
    }

    async ['@test refreshModel and replace work together'](assert) {
      assert.expect(8);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['appomg'];
          @tracked appomg = 'applol';
        }
      );
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      let appModelCount = 0;
      this.add(
        'route:application',
        class extends Route {
          model(/* params */) {
            appModelCount++;
          }
        }
      );

      let indexModelCount = 0;
      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            omg: {
              refreshModel: true,
              replace: true,
            },
          };
          model(params) {
            indexModelCount++;

            if (indexModelCount === 1) {
              assert.deepEqual(params, { omg: 'lol' }, 'params are correct on first pass');
            } else if (indexModelCount === 2) {
              assert.deepEqual(params, { omg: 'lex' }, 'params are correct on second pass');
            }
          }
        }
      );

      await this.visitAndAssert('/');
      assert.equal(appModelCount, 1, 'app model hook ran');
      assert.equal(indexModelCount, 1, 'index model hook ran');

      let indexController = this.getController('index');
      this.expectedReplaceURL = '/?omg=lex';
      await this.setAndFlush(indexController, 'omg', 'lex');

      assert.equal(appModelCount, 1, 'app model hook did not run again');
      assert.equal(indexModelCount, 2, 'index model hook ran again due to refreshModel');
    }

    async ['@test multiple QP value changes only cause a single model refresh'](assert) {
      assert.expect(2);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['alex'];
          @tracked alex = 'lol';
        }
      );
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['steely'];
          @tracked steely = 'lel';
        }
      );

      let refreshCount = 0;
      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            alex: {
              refreshModel: true,
            },
            steely: {
              refreshModel: true,
            },
          };
          refresh() {
            refreshCount++;
          }
        }
      );

      await this.visitAndAssert('/');

      let indexController = this.getController('index');
      await this.setAndFlush(indexController, {
        alex: 'fran',
        steely: 'david',
      });

      assert.equal(refreshCount, 1, 'index refresh hook only run once');
    }

    ['@test refreshModel does not cause a second transition during app boot '](assert) {
      assert.expect(1);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['appomg'];
          @tracked appomg = 'applol';
        }
      );
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            omg: {
              refreshModel: true,
            },
          };
          refresh() {
            assert.ok(false);
          }
        }
      );

      return this.visitAndAssert('/?appomg=hello&omg=world');
    }

    async ['@test queryParams are updated when a controller property is set and the route is refreshed. Issue #13263  '](
      assert
    ) {
      this.add(
        'template:application',
        precompileTemplate(
          '<button id="test-button" {{on "click" this.increment}}>Increment</button><span id="test-value">{{this.foo}}</span>{{outlet}}'
        )
      );

      this.add(
        'controller:application',
        class extends Controller {
          @service router;

          queryParams = ['foo'];
          @tracked foo = 1;

          @action
          increment() {
            this.foo++;
            this.router.refresh();
          }
        }
      );

      this.add('route:application', Route);

      await this.visitAndAssert('/');
      assert.equal(getTextOf(document.getElementById('test-value')), '1');

      document.getElementById('test-button').click();
      await runLoopSettled();

      assert.equal(getTextOf(document.getElementById('test-value')), '2');
      this.assertCurrentPath('/?foo=2');

      document.getElementById('test-button').click();
      await runLoopSettled();

      assert.equal(getTextOf(document.getElementById('test-value')), '3');
      this.assertCurrentPath('/?foo=3');
    }

    async ["@test Use Ember.get to retrieve query params 'refreshModel' configuration"](assert) {
      assert.expect(7);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['appomg'];
          @tracked appomg = 'applol';
        }
      );
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      let appModelCount = 0;
      this.add(
        'route:application',
        class extends Route {
          model(/* params */) {
            appModelCount++;
          }
        }
      );

      let indexModelCount = 0;
      this.add(
        'route:index',
        class extends Route {
          queryParams = EmberObject.create({
            unknownProperty() {
              return { refreshModel: true };
            },
          });
          model(params) {
            indexModelCount++;

            if (indexModelCount === 1) {
              assert.deepEqual(params, { omg: 'lol' });
            } else if (indexModelCount === 2) {
              assert.deepEqual(params, { omg: 'lex' });
            }
          }
        }
      );

      await this.visitAndAssert('/');
      assert.equal(appModelCount, 1);
      assert.equal(indexModelCount, 1);

      let indexController = this.getController('index');
      await this.setAndFlush(indexController, 'omg', 'lex');

      assert.equal(appModelCount, 1);
      assert.equal(indexModelCount, 2);
    }

    async ['@test can use refreshModel even with URL changes that remove QPs from address bar'](
      assert
    ) {
      assert.expect(4);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      let indexModelCount = 0;
      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            omg: {
              refreshModel: true,
            },
          };
          model(params) {
            indexModelCount++;

            let data;
            if (indexModelCount === 1) {
              data = 'foo';
            } else if (indexModelCount === 2) {
              data = 'lol';
            }

            assert.deepEqual(params, { omg: data }, 'index#model receives right data');
          }
        }
      );

      await this.visitAndAssert('/?omg=foo');
      await this.transitionTo('/');

      let indexController = this.getController('index');
      assert.equal(indexController.omg, 'lol');
    }

    ['@test query params are based on actual model not on url params of lowest route only'](
      assert
    ) {
      assert.expect(2);

      this.router.map(function () {
        this.route('parent', { path: '/parent/:parent_id/' }, function () {
          this.route('child', { path: '/child/:child_id' });
        });
      });

      let parentCache = {};
      let childCache = {};

      this.add(
        'route:parent',
        Route.extend({
          model({ parent_id }) {
            return parentCache[parent_id] || (parentCache[parent_id] = { id: parent_id });
          },
        })
      );

      this.add(
        'route:parent.child',
        Route.extend({
          model({ child_id }) {
            let parent = this.modelFor('parent');
            let id = `${parent.id}:${child_id}`;
            return childCache[id] || (childCache[id] = { id });
          },
        })
      );

      this.setSingleQPController('parent.child', 'query', '');

      return this.visitAndAssert('/parent/1/child/2?query=foo').then(() => {
        this.transitionTo('parent.child', { id: 2 }, { id: 2 });
        // Since Child { id: '2:2' } != Child { id: '1:2' } we should not have the same query
        // params even though the url param for the parent.child route matches.
        this.assertCurrentPath('/parent/2/child/2');
      });
    }

    async ['@test can opt into a replace query by specifying replace:true in the Route config hash'](
      assert
    ) {
      assert.expect(2);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['alex'];
          @tracked alex = 'matchneer';
        }
      );

      this.add(
        'route:application',
        class extends Route {
          queryParams = {
            alex: {
              replace: true,
            },
          };
        }
      );

      await this.visitAndAssert('/');

      let appController = this.getController('application');
      this.expectedReplaceURL = '/?alex=wallace';

      await this.setAndFlush(appController, 'alex', 'wallace');
    }

    async ['@test Route query params config can be configured using property name instead of URL key'](
      assert
    ) {
      assert.expect(2);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = [{ commitBy: 'commit_by' }];
        }
      );

      this.add(
        'route:application',
        class extends Route {
          queryParams = {
            commitBy: {
              replace: true,
            },
          };
        }
      );

      await this.visitAndAssert('/');

      let appController = this.getController('application');
      this.expectedReplaceURL = '/?commit_by=igor_seb';

      await this.setAndFlush(appController, 'commitBy', 'igor_seb');
    }

    async ['@test An explicit replace:false on a changed QP always wins and causes a pushState'](
      assert
    ) {
      assert.expect(3);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['alex', 'steely'];
          alex = 'matchneer';
          steely = 'dan';
        }
      );

      this.add(
        'route:application',
        class extends Route {
          queryParams = {
            alex: {
              replace: true,
            },
            steely: {
              replace: false,
            },
          };
        }
      );

      await this.visit('/');
      let appController = this.getController('application');
      this.expectedPushURL = '/?alex=wallace&steely=jan';
      await this.setAndFlush(appController, { alex: 'wallace', steely: 'jan' });

      this.expectedPushURL = '/?alex=wallace&steely=fran';
      await this.setAndFlush(appController, { steely: 'fran' });

      this.expectedReplaceURL = '/?alex=sriracha&steely=fran';
      await this.setAndFlush(appController, 'alex', 'sriracha');
    }

    async ['@test can opt into full transition by setting refreshModel in route queryParams when transitioning from child to parent'](
      assert
    ) {
      this.add('template:parent', precompileTemplate('{{outlet}}'));
      this.add(
        'template:parent.child',
        precompileTemplate(
          "<LinkTo @route='parent' @query={{hash foo='change'}} id='parent-link'>Parent</LinkTo>"
        )
      );

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child');
        });
      });

      let parentModelCount = 0;
      this.add(
        'route:parent',
        class extends Route {
          model() {
            parentModelCount++;
          }
          queryParams = {
            foo: {
              refreshModel: true,
            },
          };
        }
      );

      this.add(
        'controller:parent',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'abc';
        }
      );

      await this.visit('/parent/child?foo=lol');

      assert.equal(parentModelCount, 1);

      run(document.getElementById('parent-link'), 'click');
      assert.equal(parentModelCount, 2);
    }

    async ["@test Use Ember.get to retrieve query params 'replace' configuration"](assert) {
      assert.expect(2);

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['alex'];
          @tracked alex = 'matchneer';
        }
      );

      this.add(
        'route:application',
        class extends Route {
          queryParams = EmberObject.create({
            unknownProperty(/* keyName */) {
              // We are simulating all qps requiring refresh
              return { replace: true };
            },
          });
        }
      );

      await this.visitAndAssert('/');

      let appController = this.getController('application');
      this.expectedReplaceURL = '/?alex=wallace';

      await this.setAndFlush(appController, 'alex', 'wallace');
    }

    async ['@test can override incoming QP values in setupController'](assert) {
      assert.expect(3);

      this.router.map(function () {
        this.route('about');
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          setupController(controller) {
            assert.ok(true, 'setupController called');
            controller.omg = 'OVERRIDE';
          }
          @action
          queryParamsDidChange() {
            assert.ok(false, "queryParamsDidChange shouldn't fire");
          }
        }
      );

      await this.visitAndAssert('/about');
      await this.transitionTo('index');

      this.assertCurrentPath('/?omg=OVERRIDE');
    }

    async ['@test can override incoming QP array values in setupController'](assert) {
      assert.expect(3);

      this.router.map(function () {
        this.route('about');
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = ['lol'];
        }
      );

      this.add(
        'route:index',
        class extends Route {
          setupController(controller) {
            assert.ok(true, 'setupController called');
            controller.omg = ['OVERRIDE'];
          }
          @action
          queryParamsDidChange() {
            assert.ok(false, "queryParamsDidChange shouldn't fire");
          }
        }
      );

      await this.visitAndAssert('/about');
      await this.transitionTo('index');

      this.assertCurrentPath('/?omg=' + encodeURIComponent(JSON.stringify(['OVERRIDE'])));
    }

    ['@test URL transitions that remove QPs still register as QP changes'](assert) {
      assert.expect(2);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['omg'];
          @tracked omg = 'lol';
        }
      );

      return this.visit('/?omg=borf').then(() => {
        let indexController = this.getController('index');
        assert.equal(indexController.omg, 'borf');

        this.transitionTo('/');
        assert.equal(indexController.omg, 'lol');
      });
    }

    async ['@test Subresource naming style is supported'](assert) {
      this.router.map(function () {
        this.route('abc.def', { path: '/abcdef' }, function () {
          this.route('zoo');
        });
      });

      this.add(
        'template:application',
        precompileTemplate(
          `
        <LinkTo @route='abc.def' @query={{hash foo='123'}} id='one'>A</LinkTo>
        <LinkTo @route='abc.def.zoo' @query={{hash foo='123' bar='456'}} id='two'>B</LinkTo>
        {{outlet}}
        `
        )
      );

      this.add(
        'controller:abc.def',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'lol';
        }
      );
      this.add(
        'controller:abc.def.zoo',
        class extends Controller {
          queryParams = ['bar'];
          @tracked bar = 'haha';
        }
      );

      await this.visitAndAssert('/');

      assert.equal(this.$('#one').attr('href'), '/abcdef?foo=123');
      assert.equal(this.$('#two').attr('href'), '/abcdef/zoo?bar=456&foo=123');

      run(this.$('#one'), 'click');
      this.assertCurrentPath('/abcdef?foo=123');

      run(this.$('#two'), 'click');
      this.assertCurrentPath('/abcdef/zoo?bar=456&foo=123');
    }

    async ['@test transitionTo supports query params']() {
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = 'lol';
        }
      );

      await this.visitAndAssert('/');
      await this.transitionTo({ queryParams: { foo: 'borf' } });

      this.assertCurrentPath('/?foo=borf', 'shorthand supported');

      await this.transitionTo({ queryParams: { 'index:foo': 'blaf' } });
      this.assertCurrentPath('/?foo=blaf', 'longform supported');

      await this.transitionTo({ queryParams: { 'index:foo': false } });
      this.assertCurrentPath('/?foo=false', 'longform supported (bool)');

      await this.transitionTo({ queryParams: { foo: false } });
      this.assertCurrentPath('/?foo=false', 'shorhand supported (bool)');
    }

    async ['@test transitionTo supports query params (multiple)']() {
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo', 'bar'];
          foo = 'lol';
          bar = 'wat';
        }
      );

      await this.visitAndAssert('/');
      await this.transitionTo({ queryParams: { foo: 'borf' } });
      this.assertCurrentPath('/?foo=borf', 'shorthand supported');

      await this.transitionTo({ queryParams: { 'index:foo': 'blaf' } });
      this.assertCurrentPath('/?foo=blaf', 'longform supported');

      await this.transitionTo({ queryParams: { 'index:foo': false } });
      this.assertCurrentPath('/?foo=false', 'longform supported (bool)');

      await this.transitionTo({ queryParams: { foo: false } });
      this.assertCurrentPath('/?foo=false', 'shorhand supported (bool)');
    }

    async ["@test setting controller QP to empty string doesn't generate null in URL"](assert) {
      assert.expect(1);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = '123';
        }
      );

      await this.visit('/');
      let controller = this.getController('index');

      this.expectedPushURL = '/?foo=';
      await this.setAndFlush(controller, 'foo', '');
    }

    async ["@test setting QP to empty string doesn't generate null in URL"](assert) {
      assert.expect(1);

      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            foo: {
              defaultValue: '123',
            },
          };
        }
      );

      await this.visit('/');
      let controller = this.getController('index');

      this.expectedPushURL = '/?foo=';
      await this.setAndFlush(controller, 'foo', '');
    }

    ['@test A default boolean value deserializes QPs as booleans rather than strings'](assert) {
      assert.expect(3);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = false;
        }
      );

      this.add(
        'route:index',
        class extends Route {
          model(params) {
            assert.equal(params.foo, true, 'model hook received foo as boolean true');
          }
        }
      );

      return this.visit('/?foo=true').then(() => {
        let controller = this.getController('index');
        assert.equal(controller.foo, true);

        this.transitionTo('/?foo=false');
        assert.equal(controller.foo, false);
      });
    }

    ['@test Query param without value are empty string'](assert) {
      assert.expect(1);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          foo = '';
        }
      );

      return this.visit('/?foo=').then(() => {
        let controller = this.getController('index');
        assert.equal(controller.foo, '');
      });
    }

    async ['@test Array query params can be set'](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.route('home', { path: '/' });
      });

      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = [];
        }
      );

      await this.visit('/');
      let controller = this.getController('home');

      await this.setAndFlush(controller, 'foo', [1, 2]);
      this.assertCurrentPath('/?foo=%5B1%2C2%5D');

      await this.setAndFlush(controller, 'foo', [3, 4]);
      this.assertCurrentPath('/?foo=%5B3%2C4%5D');
    }

    async ['@test (de)serialization: arrays'](assert) {
      assert.expect(4);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = [1];
        }
      );

      await this.visitAndAssert('/');
      await this.transitionTo({ queryParams: { foo: [2, 3] } });
      this.assertCurrentPath('/?foo=%5B2%2C3%5D', 'shorthand supported');

      await this.transitionTo({ queryParams: { 'index:foo': [4, 5] } });
      this.assertCurrentPath('/?foo=%5B4%2C5%5D', 'longform supported');

      await this.transitionTo({ queryParams: { foo: [] } });
      this.assertCurrentPath('/?foo=%5B%5D', 'longform supported');
    }

    ['@test Url with array query param sets controller property to array'](assert) {
      assert.expect(1);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = '';
        }
      );

      return this.visit('/?foo[]=1&foo[]=2&foo[]=3').then(() => {
        let controller = this.getController('index');
        assert.deepEqual(controller.foo, ['1', '2', '3']);
      });
    }

    async ['@test Url with an array query param that is not a serialized array asserts'](assert) {
      assert.expect(1);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = [];
        }
      );

      await assert.rejectsAssertion(
        this.visit('/?foo=not-json'),
        /Expected the array query param to be a serialized array, got `not-json`/
      );
    }

    async ['@test Url with an array query param that is not a serialized array does not break the transition'](
      assert
    ) {
      assert.expect(4);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = [];
        }
      );

      // The assertion above is stripped from production builds, where the value
      // is usually one a user typed or edited and the transition has to survive
      // it. Drop the assertion here to exercise that path.
      let originalAssert = getDebugFunction('assert');
      setDebugFunction('assert', () => {});

      try {
        await this.visit('/?foo=not-json');
        let controller = this.getController('index');
        assert.deepEqual(controller.foo, [], 'a value that is not JSON');

        await this.transitionTo('/?foo=');
        assert.deepEqual(controller.foo, [], 'a value that is empty');

        await this.transitionTo('/?foo=42');
        assert.deepEqual(controller.foo, [], 'JSON that is not an array');

        await this.transitionTo('/?foo=%5B1%2C2%5D');
        assert.deepEqual(controller.foo, [1, 2], 'a serialized array still round-trips');
      } finally {
        setDebugFunction('assert', originalAssert);
      }
    }

    async [`${testUnless(QP_EMBER_ARRAY.isRemoved)} @test Array query params can be pushed/popped`](
      assert
    ) {
      if (QP_EMBER_ARRAY.isEnabled) {
        expectDeprecation(/`pushObject` was used on the array value of a query param/);
        expectDeprecation(/`popObject` was used on the array value of a query param/);
        expectDeprecation(/`unshiftObject` was used on the array value of a query param/);
      }

      this.router.map(function () {
        this.route('home', { path: '/' });
      });

      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = [];
        }
      );

      await this.visitAndAssert('/');
      let controller = this.getController('home');

      controller.foo.pushObject(1);
      await runLoopSettled();
      this.assertCurrentPath('/?foo=%5B1%5D');
      assert.deepEqual(controller.foo, [1]);

      controller.foo.popObject();
      await runLoopSettled();
      this.assertCurrentPath('/');
      assert.deepEqual(controller.foo, []);

      controller.foo.pushObject(1);
      await runLoopSettled();
      this.assertCurrentPath('/?foo=%5B1%5D');
      assert.deepEqual(controller.foo, [1]);

      controller.foo.popObject();
      await runLoopSettled();
      this.assertCurrentPath('/');
      assert.deepEqual(controller.foo, []);

      controller.foo.pushObject(1);
      await runLoopSettled();
      this.assertCurrentPath('/?foo=%5B1%5D');
      assert.deepEqual(controller.foo, [1]);

      controller.foo.pushObject(2);
      await runLoopSettled();
      this.assertCurrentPath('/?foo=%5B1%2C2%5D');
      assert.deepEqual(controller.foo, [1, 2]);

      controller.foo.popObject();
      await runLoopSettled();
      this.assertCurrentPath('/?foo=%5B1%5D');
      assert.deepEqual(controller.foo, [1]);

      controller.foo.unshiftObject('lol');
      await runLoopSettled();
      this.assertCurrentPath('/?foo=%5B%22lol%22%2C1%5D');
      assert.deepEqual(controller.foo, ['lol', 1]);
    }

    async ["@test Overwriting with array with same content shouldn't refire update"](assert) {
      assert.expect(4);

      this.router.map(function () {
        this.route('home', { path: '/' });
      });

      let modelCount = 0;
      this.add(
        'route:home',
        class extends Route {
          model() {
            modelCount++;
          }
        }
      );

      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = [1];
        }
      );

      await this.visitAndAssert('/');
      assert.equal(modelCount, 1);

      let controller = this.getController('home');
      await this.setAndFlush(controller, 'model', [1]);

      assert.equal(modelCount, 1);
      this.assertCurrentPath('/');
    }

    ['@test Defaulting to params hash as the model should not result in that params object being watched'](
      assert
    ) {
      assert.expect(1);

      this.router.map(function () {
        this.route('other');
      });

      // This causes the params hash, which is returned as a route's
      // model if no other model could be resolved given the provided
      // params (and no custom model hook was defined), to be watched,
      // unless we return a copy of the params hash.
      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['woot'];
          @tracked woot = 'wat';
        }
      );

      this.add(
        'route:other',
        class extends Route {
          model(p, trans) {
            let m = peekMeta(trans[PARAMS_SYMBOL].application);
            assert.ok(m === null, "A meta object isn't constructed for this params POJO");
          }
        }
      );

      return this.visit('/').then(() => {
        return this.transitionTo('other');
      });
    }

    async ['@test Setting bound query param property to null or undefined does not serialize to url'](
      assert
    ) {
      assert.expect(9);

      this.router.map(function () {
        this.route('home');
      });

      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = [1, 2];
        }
      );

      await this.visitAndAssert('/home');
      let controller = this.getController('home');

      assert.deepEqual(controller.foo, [1, 2]);
      this.assertCurrentPath('/home');

      await this.setAndFlush(controller, 'foo', [1, 3]);
      this.assertCurrentPath('/home?foo=%5B1%2C3%5D');

      await this.transitionTo('/home');

      assert.deepEqual(controller.foo, [1, 2]);
      this.assertCurrentPath('/home');

      await this.setAndFlush(controller, 'foo', null);
      this.assertCurrentPath('/home', 'Setting property to null');

      await this.setAndFlush(controller, 'foo', [1, 3]);
      this.assertCurrentPath('/home?foo=%5B1%2C3%5D');

      await this.setAndFlush(controller, 'foo', undefined);
      this.assertCurrentPath('/home', 'Setting property to undefined');
    }

    async ['@test <LinkTo> with null or undefined QPs does not get serialized into url'](assert) {
      this.add(
        'template:home',
        precompileTemplate(
          `
        <LinkTo @route='home' @query={{hash foo=this.nullValue}} id='null-link'>Home</LinkTo>
        <LinkTo @route='home' @query={{hash foo=this.undefinedValue}} id='undefined-link'>Home</LinkTo>
        `
        )
      );

      this.router.map(function () {
        this.route('home');
      });

      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo = [];
          nullValue = null;
          undefinedValue = undefined;
        }
      );

      await this.visitAndAssert('/home');

      assert.equal(this.$('#null-link').attr('href'), '/home');
      assert.equal(this.$('#undefined-link').attr('href'), '/home');
    }

    ["@test A child of a resource route still defaults to parent route's model even if the child route has a query param"](
      assert
    ) {
      assert.expect(2);

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['woot'];
          @tracked woot;
        }
      );

      this.add(
        'route:application',
        class extends Route {
          model(/* p, trans */) {
            return { woot: true };
          }
        }
      );

      this.add(
        'route:index',
        class extends Route {
          setupController(controller, model) {
            assert.deepEqual(
              model,
              { woot: true },
              'index route inherited model route from parent route'
            );
          }
        }
      );

      return this.visitAndAssert('/');
    }

    async ['@test opting into replace does not affect transitions between routes']() {
      this.add(
        'template:application',
        precompileTemplate(
          `
        <LinkTo @route='foo' id='foo-link'>Foo</LinkTo>
        <LinkTo @route='bar' id='bar-no-qp-link'>Bar</LinkTo>
        <LinkTo @route='bar' @query={{hash raytiley='isthebest'}} id='bar-link'>Bar</LinkTo>
        {{outlet}}
        `
        )
      );

      this.router.map(function () {
        this.route('foo');
        this.route('bar');
      });

      this.add(
        'controller:bar',
        class extends Controller {
          queryParams = ['raytiley'];
          @tracked raytiley = 'israd';
        }
      );

      this.add(
        'route:bar',
        class extends Route {
          queryParams = {
            raytiley: {
              replace: true,
            },
          };
        }
      );

      await this.visit('/');
      let controller = this.getController('bar');

      this.expectedPushURL = '/foo';
      run(document.getElementById('foo-link'), 'click');

      this.expectedPushURL = '/bar';
      run(document.getElementById('bar-no-qp-link'), 'click');

      this.expectedReplaceURL = '/bar?raytiley=woot';
      await this.setAndFlush(controller, 'raytiley', 'woot');

      this.expectedPushURL = '/foo';
      run(document.getElementById('foo-link'), 'click');

      this.expectedPushURL = '/bar?raytiley=isthebest';
      run(document.getElementById('bar-link'), 'click');
    }

    async ["@test undefined isn't serialized or deserialized into a string"](assert) {
      this.router.map(function () {
        this.route('example');
      });

      this.add(
        'template:application',
        precompileTemplate(
          "<LinkTo @route='example' @query={{hash foo=undefined}} id='the-link'>Example</LinkTo>"
        )
      );

      this.add(
        'controller:example',
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo;
        }
      );

      let entered = 0;

      this.add(
        'route:example',
        class extends Route {
          model(params) {
            entered++;
            assert.deepEqual(params, { foo: undefined });
          }
        }
      );

      await this.visitAndAssert('/');

      assert.equal(
        this.$('#the-link').attr('href'),
        '/example',
        'renders without undefined qp serialized'
      );

      await this.transitionTo('example', {
        queryParams: { foo: undefined },
      });

      assert.equal(entered, 1, 'Should have entered example route');

      this.assertCurrentPath('/example');
    }

    ['@test when refreshModel is true and loading hook is undefined, model hook will rerun when QPs change even if previous did not finish']() {
      return this.refreshModelWhileLoadingTest();
    }

    ['@test when refreshModel is true and loading hook returns false, model hook will rerun when QPs change even if previous did not finish']() {
      return this.refreshModelWhileLoadingTest(false);
    }

    ['@test when refreshModel is true and loading hook returns true, model hook will rerun when QPs change even if previous did not finish']() {
      return this.refreshModelWhileLoadingTest(true);
    }

    async ['@test a plain assignment to an untracked query param asserts']() {
      this.router.map(function () {
        this.route('home', { path: '/' });
      });
      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['sort'];
          sort = 'a';
        }
      );

      await this.visit('/');

      let controller = this.getController('home');

      expectAssertion(() => {
        controller.sort = 'b';
      }, /You attempted to update .*\.sort to "b", but it is being tracked by a tracking context/);
    }

    async ['@test set() on an untracked query param updates the URL']() {
      this.router.map(function () {
        this.route('home', { path: '/' });
      });
      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['sort'];
          sort = 'a';
        }
      );

      await this.visit('/');
      await this.setAndFlush(this.getController('home'), 'sort', 'b');

      this.assertCurrentPath('/?sort=b');
    }

    async ['@test a getter that depends on a query param with a native getter updates on assignment'](
      assert
    ) {
      this.router.map(function () {
        this.route('home', { path: '/' });
      });

      this.add(
        'controller:home',
        class extends Controller {
          queryParams = ['sort'];
          @tracked _sort = 'name';

          get sort() {
            return this._sort;
          }

          set sort(value) {
            this._sort = value;
          }

          get label() {
            return `sorted by ${this.sort}`;
          }
        }
      );
      this.add('template:home', precompileTemplate('{{this.label}}'));

      await this.visitAndAssert('/');
      let controller = this.getController('home');
      this.assertText('sorted by name');

      controller.sort = 'date';
      await runLoopSettled();
      this.assertText('sorted by date');
      assert.equal(this.appRouter.location.path, '/?sort=date');
    }

    async ['@test handle route names that clash with Object.prototype properties'](assert) {
      assert.expect(1);

      this.router.map(function () {
        this.route('constructor');
      });

      this.add(
        'route:constructor',
        class extends Route {
          queryParams = {
            foo: {
              defaultValue: '123',
            },
          };
        }
      );

      await this.visit('/');
      await this.transitionTo('constructor', { queryParams: { foo: '999' } });
      let controller = this.getController('constructor');
      assert.equal(controller.foo, '999');
    }

    async ['@test Single query params defined with tracked properties can be on the controller and reflected in the url'](
      assert
    ) {
      assert.expect(3);

      this.router.map(function () {
        this.route('home', { path: '/' });
      });

      this.add(
        `controller:home`,
        class extends Controller {
          queryParams = ['foo'];
          @tracked foo;
        }
      );

      await this.visitAndAssert('/');
      let controller = this.getController('home');

      controller.foo = '456';
      await runLoopSettled();
      this.assertCurrentPath('/?foo=456');

      controller.foo = '987';
      await runLoopSettled();
      this.assertCurrentPath('/?foo=987');
    }

    async ['@test Single query params defined with tracked properties can be linked to (and log is present)'](
      assert
    ) {
      assert.expect(3);

      this.add(
        'template:application',
        precompileTemplate(
          `
          <LinkTo @route="application" id="the-link">
            Home
          </LinkTo>
          <LinkTo @route="application" @query={{hash foo=(array 123)}} id="the-link-with-params">
            'Home (with params)'
          </LinkTo>

          <!-- this log caused a failure previously, so we leave it to make sure this case is tested -->
          {{log this.foo}}
        `
        )
      );

      this.add(
        `controller:application`,
        class extends Controller {
          queryParams = ['foo', 'bar'];
          @tracked foo = [];
          @tracked bar = [];
        }
      );

      await this.visitAndAssert('/');

      document.getElementById('the-link').click();
      await runLoopSettled();
      this.assertCurrentPath('/');

      document.getElementById('the-link-with-params').click();
      await runLoopSettled();
      this.assertCurrentPath('/?foo=%5B123%5D');
    }

    async ['@test Single query params defined with native getters and tracked properties can be on the controller and reflected in the url'](
      assert
    ) {
      assert.expect(3);

      this.router.map(function () {
        this.route('home', { path: '/' });
      });

      this.add(
        `controller:home`,
        class extends Controller {
          queryParams = ['foo'];
          get foo() {
            return this.bar;
          }
          set foo(value) {
            this.bar = value;
          }

          @tracked bar;
        }
      );

      await this.visitAndAssert('/');
      let controller = this.getController('home');

      controller.bar = '456';
      await runLoopSettled();
      this.assertCurrentPath('/?foo=456');

      controller.bar = '987';
      await runLoopSettled();
      this.assertCurrentPath('/?foo=987');
    }

    async [`@test Updating single query parameter doesn't affect other query parameters. Issue #14438`](
      assert
    ) {
      assert.expect(5);

      this.router.map(function () {
        this.route('grandparent', { path: 'grandparent/:foo' }, function () {
          this.route('parent', function () {
            this.route('child');
          });
        });
      });

      this.add('template:grandparent.parent.loading', precompileTemplate('Loading...'));

      this.add(
        'route:index',
        class extends Route {
          @service router;
          redirect() {
            this.router.transitionTo('grandparent.parent.child', 1);
          }
        }
      );

      this.add(
        'route:grandparent.parent.child',
        class extends Route {
          model() {
            return Promise.resolve();
          }
        }
      );

      this.add(
        'controller:grandparent.parent',
        class extends Controller {
          queryParams = ['foo', 'bar'];

          foo = 'FOO';
          bar = 'BAR';
        }
      );

      await this.visit('/');

      this.assertCurrentPath('/grandparent/1/parent/child');
      let parentController = this.getController('grandparent.parent');

      await this.setAndFlush(parentController, 'foo', 'NEW_FOO');
      assert.equal(parentController.foo, 'NEW_FOO');
      this.assertCurrentPath('/grandparent/1/parent/child?foo=NEW_FOO');

      await this.setAndFlush(parentController, 'bar', 'NEW_BAR');
      assert.equal(parentController.bar, 'NEW_BAR');
      this.assertCurrentPath('/grandparent/1/parent/child?bar=NEW_BAR&foo=NEW_FOO');
    }

    // V742-PARITY-BUG: pins a known bug, kept on purpose. See the note on the
    // abort in `onTransitionSettled` in router_js.
    async ['@test a transition aborted while its query params are finalised keeps the old route, as in v7.4.2'](
      assert
    ) {
      let events = [];
      let settling;

      this.router.map(function () {
        this.route('list');
      });
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:list', precompileTemplate('list'));
      this.add(
        'controller:list',
        class extends Controller {
          queryParams = ['sort'];
          sort = 'asc';
        }
      );
      this.add(
        'route:list',
        class extends Route {
          setupController(controller, model, transition) {
            super.setupController(controller, model, transition);
            settling = transition;
          }

          serializeQueryParam(value, urlKey, type) {
            if (settling !== undefined) {
              events.push('serializeQueryParam aborts');
              settling.abort();
              settling = undefined;
            }
            return super.serializeQueryParam(value, urlKey, type);
          }

          @action
          didTransition() {
            events.push('didTransition list');
            return true;
          }
        }
      );

      await this.visit('/');
      let router = this.applicationInstance.lookup('service:router');
      router.on('routeDidChange', (transition) =>
        events.push(
          `routeDidChange ${transition.to?.name}${transition.isAborted ? ' (aborted)' : ''}`
        )
      );

      let outcome = await router.transitionTo('list', { queryParams: { sort: 'desc' } }).then(
        () => 'completed',
        (error) => error.name
      );
      await runLoopSettled();

      assert.strictEqual(outcome, 'TransitionAborted', 'the transition rejected as aborted');
      assert.deepEqual(
        events,
        ['serializeQueryParam aborts', 'routeDidChange index (aborted)'],
        'routeDidChange fired once, naming the old route, and didTransition did not fire'
      );
      assert.strictEqual(
        router.currentRouteName,
        'index',
        'the router service names the old route'
      );
      assert.strictEqual(router.currentURL, '/', 'the URL is the old one');
      assert.strictEqual(this.element.textContent, 'app:list', 'the new route is on screen');
    }
  }
);
