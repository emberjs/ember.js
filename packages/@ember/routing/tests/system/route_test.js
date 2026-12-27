import { setOwner } from '@ember/-internals/owner';
import {
  runDestroy,
  buildOwner,
  moduleFor,
  AbstractTestCase,
  expectDeprecation,
  testUnless,
} from 'internal-test-helpers';
import Service, { service } from '@ember/service';
import EmberRoute from '@ember/routing/route';
import EmberRouter from '@ember/routing/router';
import { isDestroyed } from '@ember/destroyable';
import ObjectProxy from '@ember/object/proxy';
import { getDebugFunction, setDebugFunction } from '@ember/debug';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import EmberObject, { get } from '@ember/object';

let route, routeOne, routeTwo, lookupHash;

function createRoute(properties) {
  let route = EmberRoute.create();
  Object.assign(route, properties);
  return route;
}

moduleFor(
  'Route',
  class extends AbstractTestCase {
    constructor() {
      super();
      route = EmberRoute.create();
    }

    teardown() {
      super.teardown();
      runDestroy(route);
      route = routeOne = routeTwo = lookupHash = undefined;
    }

    ['@test a route can be destroyed before its router is set up'](assert) {
      let owner = buildOwner();
      owner.register('router:main', EmberRouter);
      owner.register('route:index', EmberRoute);
      let indexRoute = owner.lookup('route:index');

      runDestroy(indexRoute);
      assert.true(isDestroyed(indexRoute));

      runDestroy(owner);
    }

    ['@test default store can be overridden'](assert) {
      runDestroy(route);

      let calledFind = false;
      route = class extends EmberRoute {
        store = {
          find() {
            calledFind = true;
          },
        };
      }.create();

      route.store.find();
      assert.true(calledFind, 'store.find was called');
    }

    ["@test modelFor doesn't require the router"](assert) {
      let owner = buildOwner();
      setOwner(route, owner);

      let foo = { name: 'foo' };

      let FooRoute = class extends EmberRoute {
        currentModel = foo;
      };

      owner.register('route:foo', FooRoute);

      assert.strictEqual(route.modelFor('foo'), foo);

      runDestroy(owner);
    }

    ['@test _optionsForQueryParam should work with nested properties'](assert) {
      let route = class extends EmberRoute {
        queryParams = {
          'nested.foo': {
            // By default, controller query param properties don't
            // cause a full transition when they are changed, but
            // rather only cause the URL to update. Setting
            // `refreshModel` to true will cause an "in-place"
            // transition to occur, whereby the model hooks for
            // this route (and any child routes) will re-fire, allowing
            // you to reload models (e.g., from the server) using the
            // updated query param values.
            refreshModel: true,

            // By default, the query param URL key is the same name as
            // the controller property name. Use `as` to specify a
            // different URL key.
            as: 'foobar',
          },
        };
      }.create();

      assert.strictEqual(
        route._optionsForQueryParam({
          prop: 'nested.foo',
          urlKey: 'foobar',
        }),
        route.queryParams['nested.foo']
      );
    }

    ['@test _optionsForQueryParam does not return inherited Object.prototype properties'](assert) {
      let route = class extends EmberRoute {}.create();

      assert.deepEqual(
        route._optionsForQueryParam({
          prop: 'filter',
          urlKey: 'toString',
        }),
        {},
        'returns empty options object instead of Object.prototype.toString'
      );

      assert.deepEqual(
        route._optionsForQueryParam({
          prop: 'constructor',
          urlKey: 'valueOf',
        }),
        {},
        'returns empty options object instead of Object.prototype properties'
      );

      assert.deepEqual(
        route._optionsForQueryParam({
          prop: 'filter',
          urlKey: '__proto__',
        }),
        {},
        'returns empty options object instead of Object.prototype.__proto__'
      );

      let configuredRoute = class extends EmberRoute {
        queryParams = {
          toString: { refreshModel: true },
        };
      }.create();

      assert.strictEqual(
        configuredRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: 'toString',
        }),
        configuredRoute.queryParams.toString,
        'returns own configured options when explicitly defined'
      );

      let baseQP = {
        toString: { refreshModel: true },
        'nested.foo': { replace: true },
      };
      let protoInheritedRoute = class extends EmberRoute {
        queryParams = Object.create(baseQP);
      }.create();

      assert.strictEqual(
        protoInheritedRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: 'toString',
        }),
        baseQP.toString,
        'returns options inherited from a custom prototype for Object.prototype-named keys'
      );
      assert.strictEqual(
        protoInheritedRoute._optionsForQueryParam({
          prop: 'nested.foo',
          urlKey: 'foobar',
        }),
        baseQP['nested.foo'],
        'returns dotted flat key options inherited from a custom prototype'
      );
      assert.deepEqual(
        protoInheritedRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: 'valueOf',
        }),
        {},
        'still ignores Object.prototype properties not overridden on custom prototype'
      );

      let EmberObjectQP = EmberObject.extend({
        toString: { refreshModel: true },
      });
      let emberObjectRoute = class extends EmberRoute {
        queryParams = EmberObjectQP.create();
      }.create();

      assert.deepEqual(
        emberObjectRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: 'toString',
        }),
        { refreshModel: true },
        'returns options defined on an EmberObject.extend prototype'
      );
      assert.deepEqual(
        emberObjectRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: '__proto__',
        }),
        {},
        'does not leak EmberObject prototype via __proto__'
      );

      class GetterQueryParams {
        get toString() {
          return { refreshModel: true };
        }
      }
      let getterRoute = class extends EmberRoute {
        queryParams = new GetterQueryParams();
      }.create();

      assert.deepEqual(
        getterRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: 'toString',
        }),
        { refreshModel: true },
        'returns options defined via a class prototype getter'
      );

      let unknownPropertyRoute = class extends EmberRoute {
        queryParams = EmberObject.create({
          unknownProperty(key) {
            return { refreshModel: true, key };
          },
        });
      }.create();

      assert.deepEqual(
        unknownPropertyRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: 'toString',
        }),
        { refreshModel: true, key: 'filter' },
        'falls back past CoreObject.prototype.toString to unknownProperty for qp.prop'
      );
      assert.deepEqual(
        unknownPropertyRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: '__proto__',
        }),
        { refreshModel: true, key: 'filter' },
        'falls back past __proto__ to unknownProperty for qp.prop'
      );
      assert.deepEqual(
        unknownPropertyRoute._optionsForQueryParam({
          prop: '__proto__',
          urlKey: '__proto__',
        }),
        {},
        'never resolves __proto__ even with unknownProperty'
      );

      let nullProtoUnknownPropertyRoute = class extends EmberRoute {
        queryParams = Object.assign(Object.create(null), {
          unknownProperty(key) {
            if (key === 'toString') {
              return { refreshModel: true };
            }
          },
        });
      }.create();

      assert.deepEqual(
        nullProtoUnknownPropertyRoute._optionsForQueryParam({
          prop: 'toString',
          urlKey: 'toString',
        }),
        { refreshModel: true },
        'allows unknownProperty on null-prototype queryParams to resolve toString'
      );

      let plainEmberObjectRoute = class extends EmberRoute {
        queryParams = EmberObject.create();
      }.create();

      assert.deepEqual(
        plainEmberObjectRoute._optionsForQueryParam({
          prop: 'filter',
          urlKey: '__proto__',
        }),
        {},
        'plain EmberObject queryParams does not leak prototype via __proto__'
      );

      let secretProto = { refreshModel: true };
      let nestedProtoRoute = class extends EmberRoute {
        queryParams = {
          nested: Object.create(secretProto),
        };
      }.create();

      assert.deepEqual(
        nestedProtoRoute._optionsForQueryParam({
          prop: 'nested.__proto__',
          urlKey: 'foo',
        }),
        {},
        'rejects nested __proto__ path segments instead of returning prototype objects'
      );
    }

    ["@test modelFor doesn't require the routerMicrolib"](assert) {
      let route = createRoute({
        _router: { _routerMicrolib: null },
      });

      let owner = buildOwner();
      setOwner(route, owner);

      let foo = { name: 'foo' };

      let FooRoute = class extends EmberRoute {
        currentModel = foo;
      };

      owner.register('route:foo', FooRoute);

      assert.strictEqual(route.modelFor('foo'), foo);

      runDestroy(owner);
    }
  }
);

moduleFor(
  'Route serialize',
  class extends AbstractTestCase {
    constructor() {
      super();
      route = EmberRoute.create();
    }

    teardown() {
      runDestroy(route);
    }

    ['@test returns the models properties if params does not include *_id'](assert) {
      let model = { id: 2, firstName: 'Ned', lastName: 'Ryerson' };

      assert.deepEqual(
        route.serialize(model, ['firstName', 'lastName']),
        { firstName: 'Ned', lastName: 'Ryerson' },
        'serialized correctly'
      );
    }

    ['@test returns model.id if params include *_id'](assert) {
      let model = { id: 2 };

      assert.deepEqual(route.serialize(model, ['post_id']), { post_id: 2 }, 'serialized correctly');
    }

    ['@test returns checks for existence of model.post_id before trying model.id'](assert) {
      let model = { post_id: 3 };

      assert.deepEqual(route.serialize(model, ['post_id']), { post_id: 3 }, 'serialized correctly');
    }

    [`${testUnless(
      DEPRECATIONS.DEPRECATE_OBJECT_PROXY.isRemoved
    )} @test returns model.id if model is a Proxy`](assert) {
      expectDeprecation(
        /`ObjectProxy` is deprecated/,
        DEPRECATIONS.DEPRECATE_OBJECT_PROXY.isEnabled
      );

      let model = ObjectProxy.create({ content: { id: 3 } });

      assert.deepEqual(route.serialize(model, ['id']), { id: 3 }, 'serialized Proxy correctly');
    }

    ['@test returns undefined if model is not set'](assert) {
      assert.equal(route.serialize(undefined, ['post_id']), undefined, 'serialized correctly');
    }
  }
);

moduleFor(
  'Route interaction',
  class extends AbstractTestCase {
    constructor() {
      super();

      // Disable assertions for these tests so we can use fake controllers
      this.originalAssert = getDebugFunction('assert');
      setDebugFunction('assert', () => {});

      let owner = {
        lookup(fullName) {
          return lookupHash[fullName];
        },
      };

      routeOne = createRoute({ routeName: 'one' });
      routeTwo = createRoute({ routeName: 'two' });

      setOwner(routeOne, owner);
      setOwner(routeTwo, owner);

      lookupHash = {
        'route:one': routeOne,
        'route:two': routeTwo,
      };
    }

    teardown() {
      runDestroy(routeOne);
      runDestroy(routeTwo);
      setDebugFunction('assert', this.originalAssert);
    }

    ['@test route._qp does not crash if the controller has no QP, or setProperties'](assert) {
      lookupHash['controller:test'] = {};

      routeOne.controllerName = 'test';
      let qp = get(routeOne, '_qp');

      assert.deepEqual(qp.map, {}, 'map should be empty');
      assert.deepEqual(qp.propertyNames, [], 'property names should be empty');
      assert.deepEqual(qp.qps, [], 'qps is should be empty');
    }

    ["@test controllerFor uses route's controllerName if specified"](assert) {
      let testController = {};
      lookupHash['controller:test'] = testController;

      routeOne.controllerName = 'test';

      assert.equal(routeTwo.controllerFor('one'), testController);
    }
  }
);

moduleFor(
  'Route injected properties',
  class extends AbstractTestCase {
    ['@test services can be injected into routes'](assert) {
      let owner = buildOwner();

      owner.register(
        'route:application',
        class extends EmberRoute {
          @service('auth')
          authService;
        }
      );

      owner.register('service:auth', class extends Service {});

      let appRoute = owner.lookup('route:application');
      let authService = owner.lookup('service:auth');

      assert.equal(authService, get(appRoute, 'authService'), 'service.auth is injected');

      runDestroy(owner);
    }
  }
);

moduleFor(
  'Route with engines',
  class extends AbstractTestCase {
    ["@test paramsFor considers an engine's mountPoint"](assert) {
      let router = {
        _deserializeQueryParams() {},
        _routerMicrolib: {
          state: {
            routeInfos: [{ name: 'posts' }],
            params: {
              'foo.bar': { a: 'b' },
              'foo.bar.posts': { c: 'd' },
            },
          },
        },
      };

      let engineInstance = buildOwner({
        ownerOptions: {
          routable: true,

          mountPoint: 'foo.bar',
        },
      });

      let applicationRoute = createRoute({
        _router: router,
        routeName: 'application',
        fullRouteName: 'foo.bar',
      });
      let postsRoute = createRoute({
        _router: router,
        routeName: 'posts',
        fullRouteName: 'foo.bar.posts',
      });
      let route = createRoute({ _router: router });

      setOwner(applicationRoute, engineInstance);
      setOwner(postsRoute, engineInstance);
      setOwner(route, engineInstance);
      engineInstance.register('route:application', applicationRoute, { instantiate: false });
      engineInstance.register('route:posts', postsRoute, { instantiate: false });

      assert.deepEqual(
        route.paramsFor('application'),
        { a: 'b' },
        'params match for root `application` route in engine'
      );
      assert.deepEqual(
        route.paramsFor('posts'),
        { c: 'd' },
        'params match for `posts` route in engine'
      );

      runDestroy(engineInstance);
    }

    ["@test modelFor considers an engine's mountPoint"](assert) {
      let applicationModel = { id: '1' };
      let postsModel = { id: '2' };

      let router = {
        _routerMicrolib: {
          activeTransition: {
            resolvedModels: {
              'foo.bar': applicationModel,
              'foo.bar.posts': postsModel,
            },
          },
        },
      };

      let engineInstance = buildOwner({
        ownerOptions: {
          routable: true,

          mountPoint: 'foo.bar',
        },
      });

      let applicationRoute = createRoute({
        _router: router,
        routeName: 'application',
      });
      let postsRoute = createRoute({
        _router: router,
        routeName: 'posts',
      });
      let route = createRoute({ _router: router });

      setOwner(applicationRoute, engineInstance);
      setOwner(postsRoute, engineInstance);
      setOwner(route, engineInstance);
      engineInstance.register('route:application', applicationRoute, { instantiate: false });
      engineInstance.register('route:posts', postsRoute, { instantiate: false });

      assert.strictEqual(route.modelFor('application'), applicationModel);
      assert.strictEqual(route.modelFor('posts'), postsModel);

      runDestroy(engineInstance);
    }

    ["@test intermediateTransitionTo considers an engine's mountPoint"](assert) {
      let lastRoute;
      let router = {
        intermediateTransitionTo(route) {
          lastRoute = route;
        },
      };

      let engineInstance = buildOwner({
        ownerOptions: {
          routable: true,
          mountPoint: 'foo.bar',
        },
      });

      let route = createRoute({ _router: router });
      setOwner(route, engineInstance);

      route.intermediateTransitionTo('application');
      assert.strictEqual(lastRoute, 'foo.bar.application', 'properly prefixes application route');

      route.intermediateTransitionTo('posts');
      assert.strictEqual(lastRoute, 'foo.bar.posts', 'properly prefixes child routes');

      assert.throws(
        () => route.intermediateTransitionTo('/posts'),
        'throws when trying to use a url'
      );

      let queryParams = {};
      route.intermediateTransitionTo(queryParams);
      assert.strictEqual(lastRoute, queryParams, 'passes query param only transitions through');

      runDestroy(engineInstance);
    }
  }
);
