import Controller from '@ember/controller';
import Route from '@ember/routing/route';
import { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';
import { QueryParamTestCase, moduleFor } from 'internal-test-helpers';

moduleFor(
  'Query Params - Object.prototype keys',
  class extends QueryParamTestCase {
    async ['@test visiting a URL with undeclared Object.prototype query params does not throw'](
      assert
    ) {
      this.router.map(function () {
        this.route('about');
      });

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = ['foo'];
          foo = 'default';
        }
      );

      this.add('template:index', precompileTemplate('index:{{this.foo}}'));
      this.add('template:about', precompileTemplate('about'));

      await this.visit('/?toString=hello&constructor=world&valueOf=123&hasOwnProperty=yes&foo=bar');

      let indexController = this.getController('index');
      assert.strictEqual(indexController.foo, 'bar', 'declared query param is deserialized');
      assert.strictEqual(this.element.textContent, 'index:bar', 'route rendered cleanly');

      await this.visit('/?toString=changed&hasOwnProperty=changed&foo=baz');
      assert.strictEqual(
        indexController.foo,
        'baz',
        'query-param-only transition with Object.prototype keys succeeds'
      );

      await this.visit('/about?constructor=x&hasOwnProperty=y');
      assert.strictEqual(this.element.textContent, 'about', 'transition to another route succeeds');
    }

    async ['@test programmatic transitionTo with undeclared Object.prototype query params does not throw'](
      assert
    ) {
      this.add('template:index', precompileTemplate('index'));

      await this.visit('/');

      let routerService = this.applicationInstance.lookup('service:router');
      await routerService.transitionTo('index', {
        queryParams: {
          toString: 'hello',
          constructor: 'world',
          valueOf: '123',
          hasOwnProperty: 'yes',
        },
      });

      assert.strictEqual(routerService.currentRouteName, 'index', 'transition succeeded');
      assert.strictEqual(this.element.textContent, 'index', 'route rendered cleanly');
    }

    async ['@test controller query params aliased to Object.prototype keys handle defaults, URL values, transitions, and refreshModel'](
      assert
    ) {
      let modelCalls = 0;
      let lastParams;

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = [
            { filter: { as: 'toString' } },
            { kind: { as: 'constructor' } },
            { check: { as: 'hasOwnProperty' } },
            { metric: { as: 'valueOf' } },
          ];
          filter = 'default-filter';
          kind = 'default-kind';
          check = 'default-check';
          metric = 'default-metric';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            filter: { refreshModel: true },
          };

          model(params) {
            modelCalls++;
            lastParams = params;
          }
        }
      );

      this.add(
        'template:index',
        precompileTemplate('{{this.filter}}|{{this.kind}}|{{this.check}}|{{this.metric}}')
      );

      await this.visit('/');

      let controller = this.getController('index');
      assert.strictEqual(controller.filter, 'default-filter', 'toString alias uses default');
      assert.strictEqual(controller.kind, 'default-kind', 'constructor alias uses default');
      assert.strictEqual(controller.check, 'default-check', 'hasOwnProperty alias uses default');
      assert.strictEqual(controller.metric, 'default-metric', 'valueOf alias uses default');
      this.assertCurrentPath('/');
      assert.strictEqual(modelCalls, 1, 'model hook ran once on initial visit');

      await this.visit('/?toString=alpha&constructor=beta&hasOwnProperty=gamma&valueOf=delta');

      assert.strictEqual(controller.filter, 'alpha', 'toString alias deserialized');
      assert.strictEqual(controller.kind, 'beta', 'constructor alias deserialized');
      assert.strictEqual(controller.check, 'gamma', 'hasOwnProperty alias deserialized');
      assert.strictEqual(controller.metric, 'delta', 'valueOf alias deserialized');
      assert.strictEqual(modelCalls, 2, 'refreshModel triggered when toString alias changed');
      assert.deepEqual(lastParams, {
        filter: 'alpha',
        kind: 'beta',
        check: 'gamma',
        metric: 'delta',
      });

      let routerService = this.applicationInstance.lookup('service:router');
      assert.true(
        routerService.isActive('index', {
          queryParams: {
            toString: 'alpha',
            constructor: 'beta',
            hasOwnProperty: 'gamma',
            valueOf: 'delta',
          },
        }),
        'routerService.isActive matches Object.prototype-aliased query params'
      );

      await routerService.transitionTo('index', {
        queryParams: { toString: 'next' },
      });

      assert.strictEqual(controller.filter, 'next', 'programmatic transition updated alias');
      assert.strictEqual(modelCalls, 3, 'refreshModel triggered on programmatic transition');

      await this.visit('/');

      assert.strictEqual(controller.filter, 'default-filter', 'reset back to default');
      assert.strictEqual(modelCalls, 4, 'refreshModel triggered when alias removed');
    }

    async ['@test aliased Object.prototype query param without route queryParams config updates cleanly'](
      assert
    ) {
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = [{ filter: { as: 'toString' } }];
          filter = 'init';
        }
      );

      this.add('template:index', precompileTemplate('{{this.filter}}'));

      await this.visit('/');

      let controller = this.getController('index');
      assert.strictEqual(controller.filter, 'init', 'starts with default value');

      let routerService = this.applicationInstance.lookup('service:router');
      await routerService.transitionTo('index', {
        queryParams: { toString: 'updated' },
      });

      assert.strictEqual(controller.filter, 'updated', 'updated via router service');

      await this.visit('/?toString=from-url');
      assert.strictEqual(controller.filter, 'from-url', 'updated via URL visit');
    }

    async ['@test route-only queryParams config with Object.prototype property name is preserved'](
      assert
    ) {
      let modelCalls = 0;
      let lastParams;

      this.add(
        'controller:index',
        class extends Controller {
          valueOf = 'default-val';
        }
      );

      this.add(
        'route:index',
        class extends Route {
          queryParams = {
            valueOf: { refreshModel: true },
          };

          model(params) {
            modelCalls++;
            lastParams = params;
          }
        }
      );

      this.add('template:index', precompileTemplate('ok'));

      await this.visit('/');

      let controller = this.getController('index');
      assert.strictEqual(controller.valueOf, 'default-val', 'default value preserved');
      assert.deepEqual(lastParams, { valueOf: 'default-val' }, 'paramsFor includes default value');
      assert.strictEqual(modelCalls, 1, 'model called initially');

      await this.visit('/?valueOf=custom');

      assert.strictEqual(controller.valueOf, 'custom', 'query param updated on controller');
      assert.deepEqual(lastParams, { valueOf: 'custom' }, 'paramsFor includes updated value');
      assert.strictEqual(modelCalls, 2, 'refreshModel preserved for Object.prototype property');
    }

    async ['@test LinkTo and routerService.isActive work with Object.prototype-aliased query params'](
      assert
    ) {
      this.add(
        'controller:index',
        class extends Controller {
          queryParams = [{ filter: { as: 'toString' } }, { check: { as: 'hasOwnProperty' } }];
          filter = 'a';
          check = 'b';
        }
      );

      this.add(
        'template:index',
        precompileTemplate(
          '<LinkTo @route="index" @query={{hash toString="x" hasOwnProperty="y"}} id="qp-link">Link</LinkTo>'
        )
      );

      await this.visit('/');

      let link = document.getElementById('qp-link');
      let routerService = this.applicationInstance.lookup('service:router');

      assert.strictEqual(
        link.getAttribute('href'),
        '/?hasOwnProperty=y&toString=x',
        'LinkTo generates expected href'
      );
      assert.false(
        link.classList.contains('active'),
        'link is inactive before visiting target QPs'
      );
      assert.false(
        routerService.isActive('index', { queryParams: { toString: 'x', hasOwnProperty: 'y' } }),
        'routerService.isActive is false before visiting target QPs'
      );

      await this.visit('/?hasOwnProperty=y&toString=x');

      assert.true(link.classList.contains('active'), 'link is active when target QPs match');
      assert.true(
        routerService.isActive('index', { queryParams: { toString: 'x', hasOwnProperty: 'y' } }),
        'routerService.isActive is true when target QPs match'
      );
      assert.false(
        routerService.isActive('index', {
          queryParams: { toString: 'other', hasOwnProperty: 'y' },
        }),
        'routerService.isActive is false when target QPs differ'
      );
    }

    async ['@test route named after an Object.prototype key resolves query params cleanly'](
      assert
    ) {
      let receivedParams;

      this.router.map(function () {
        this.route('toString');
      });

      this.add(
        'route:toString',
        class extends Route {
          model(params) {
            receivedParams = params;
          }
        }
      );

      this.add(
        'controller:toString',
        class extends Controller {
          queryParams = ['foo'];
          foo = 'default';
        }
      );

      this.add('template:toString', precompileTemplate('route:{{this.foo}}'));

      await this.visit('/toString?foo=bar');

      let controller = this.getController('toString');
      assert.deepEqual(
        receivedParams,
        { foo: 'bar' },
        'model hook receives query params for route named toString'
      );
      assert.strictEqual(controller.foo, 'bar', 'query param deserialized on route named toString');
      assert.strictEqual(this.element.textContent, 'route:bar', 'route rendered cleanly');
    }

    async ['@test redirecting during an active transition does not leak Object.prototype values via _fullyScopeQueryParams'](
      assert
    ) {
      this.router.map(function () {
        this.route('redirecting');
      });

      this.add(
        'route:redirecting',
        class extends Route {
          @service router;

          beforeModel() {
            this.router.transitionTo('index');
          }
        }
      );

      this.add(
        'controller:index',
        class extends Controller {
          queryParams = [{ filter: { as: 'toString' } }];
          filter = 'default-filter';
        }
      );

      this.add('template:index', precompileTemplate('index:{{this.filter}}'));

      await this.visit('/redirecting');

      let controller = this.getController('index');
      assert.strictEqual(
        controller.filter,
        'default-filter',
        'redirect into route with Object.prototype-aliased QP preserves default value'
      );
      this.assertCurrentPath('/');
    }
  }
);
