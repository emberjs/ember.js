import Route from '@ember/routing/route';
import { action } from '@ember/object';
import { routeCapabilities, setRouteManager } from '@ember/routing';
import { setComponentTemplate } from '@ember/component';
import templateOnly from '@ember/component/template-only';
import { ClassicRouteManager } from '@ember/-internals/routing/route-managers/classic/manager';
import { getOnerror, setOnerror } from '@ember/-internals/error-handling';
import {
  moduleFor,
  ApplicationTestCase,
  ModuleBasedTestResolver,
  runDestroy,
  runLoopSettled,
  runTask,
} from 'internal-test-helpers';
import { registerDestructor } from '@ember/destroyable';
import { precompileTemplate } from '@ember/template-compilation';
import { getOwner } from '@ember/owner';
import Engine from '@ember/engine';
import { defer, reject, resolve } from 'rsvp';
import { array } from '@ember/helper';

const ContextOutlet = setComponentTemplate(
  precompileTemplate('<@Component @context={{@context}} @outlet={{@outlet}} />', {
    strictMode: true,
  }),
  templateOnly()
);

// A manager that delegates everything to the ClassicRouteManager so existing
// routing behaviour is preserved, but records every hook into a shared log so
// the tests can assert the routing pipeline goes through the manager.
class RecordingRouteManager extends ClassicRouteManager {
  constructor(owner, log) {
    super(owner);
    this.log = log;
  }

  createRoute(factory, args) {
    let bucket = super.createRoute(factory, args);
    this.log.push(['createRoute', bucket.route.routeName]);
    return bucket;
  }

  getInvokable(bucket) {
    this.log.push(['getInvokable', bucket.route.routeName]);
    return super.getInvokable(bucket);
  }

  willEnter(bucket, state) {
    this.log.push(['willEnter', bucket.route.routeName]);
    return super.willEnter(bucket, state);
  }

  enter(bucket, state) {
    this.log.push(['enter', bucket.route.routeName]);
    return super.enter(bucket, state);
  }

  didEnter(bucket, state) {
    this.log.push(['didEnter', bucket.route.routeName, state.enter]);
    return super.didEnter(bucket, state);
  }

  willExit(bucket, state) {
    this.log.push(['willExit', bucket.route.routeName, state.isExiting]);
    return super.willExit(bucket, state);
  }

  exit(bucket, state) {
    this.log.push(['exit', bucket.route.routeName]);
    return super.exit(bucket, state);
  }

  didExit(bucket, state) {
    this.log.push(['didExit', bucket.route.routeName]);
    return super.didExit(bucket, state);
  }

  getContext(bucket, params, transition) {
    this.log.push(['getContext', bucket.route.routeName, params]);
    return super.getContext(bucket, params, transition);
  }

  serializeContext(bucket, routeInfo, value) {
    this.log.push(['serializeContext', bucket.route.routeName, value]);
    return super.serializeContext(bucket, routeInfo, value);
  }

  redirect(bucket, routeInfo, context, transition) {
    this.log.push(['redirect', bucket.route.routeName]);
    return super.redirect(bucket, routeInfo, context, transition);
  }

  getRouteInfoMetadata(bucket) {
    this.log.push(['getRouteInfoMetadata', bucket.route.routeName]);
    return super.getRouteInfoMetadata(bucket);
  }
}

moduleFor(
  'Route manager - integration',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let TestRoute = class extends Route {};

      this.log = [];
      this.managers = [];
      let test = this;
      setRouteManager((owner) => {
        let manager = new RecordingRouteManager(owner, test.log);
        test.managers.push(manager);
        return manager;
      }, TestRoute);

      this.add('route:application', class extends TestRoute {});
      this.add('route:index', class extends TestRoute {});
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:index', precompileTemplate('index'));
    }

    async ['@test routes flow through their registered RouteManager'](assert) {
      await this.visit('/');

      assert.strictEqual(this.managers.length, 1, 'one manager instance per owner');
      let methods = this.log.map(([m]) => m);

      assert.ok(methods.includes('createRoute'), 'createRoute was called');
      assert.ok(methods.includes('getInvokable'), 'getInvokable was called');

      let createdRoutes = this.log
        .filter(([m]) => m === 'createRoute')
        .map(([, name]) => name)
        .sort();
      assert.deepEqual(
        createdRoutes,
        ['application', 'index'],
        'createRoute fired for application and index'
      );

      assert.strictEqual(this.element.textContent, 'app:index', 'route templates rendered');
    }
  }
);

moduleFor(
  'Route manager - getDestroyable wiring',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let TestRoute = class extends Route {};
      let test = this;
      this.destroyedBuckets = [];

      // Simulates a manager whose per-route state is not container-managed:
      // it returns the bucket as its destroyable, so the router is
      // responsible for tying it to the owner's lifetime.
      class DestroyableRouteManager extends ClassicRouteManager {
        createRoute(factory, args) {
          let bucket = super.createRoute(factory, args);
          registerDestructor(bucket, () => test.destroyedBuckets.push(args.name));
          return bucket;
        }

        getDestroyable(bucket) {
          return bucket;
        }
      }

      setRouteManager((owner) => new DestroyableRouteManager(owner), TestRoute);

      this.add('route:application', class extends TestRoute {});
      this.add('route:index', class extends TestRoute {});
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:index', precompileTemplate('index'));
    }

    async ['@test destroyables returned from getDestroyable are destroyed with the owner'](assert) {
      await this.visit('/');

      assert.deepEqual(this.destroyedBuckets, [], 'no buckets destroyed while the app is live');

      runDestroy(this.applicationInstance);

      assert.deepEqual(
        this.destroyedBuckets.sort(),
        ['application', 'index'],
        'bucket destructors ran at owner teardown'
      );
    }
  }
);

moduleFor(
  'Route manager - wrapper-less rendering',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let TestRoute = class extends Route {};

      // Classic wiring, `@context` contract.
      class WrapperlessRouteManager extends ClassicRouteManager {
        getRouteWrapper() {
          return ContextOutlet;
        }
      }

      setRouteManager((owner) => new WrapperlessRouteManager(owner), TestRoute);

      this.add('route:application', class extends TestRoute {});
      this.add(
        'route:index',
        class extends TestRoute {
          model() {
            return { msg: 'INDEX-CTX' };
          }
        }
      );
      this.add(
        'route:other',
        class extends TestRoute {
          model() {
            return { msg: 'OTHER-CTX' };
          }
        }
      );
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      // Wrapper-less invokables receive the live model as `@context`.
      this.add('template:index', precompileTemplate('index:{{@context.msg}}'));
      this.add('template:other', precompileTemplate('other:{{@context.msg}}'));

      this.router.map(function () {
        this.route('other');
      });
    }

    async ['@test a manager without a wrapper renders and tears down per route'](assert) {
      await this.visit('/');
      assert.strictEqual(
        this.element.textContent,
        'app:index:INDEX-CTX',
        'wrapper-less route rendered with @context'
      );

      await this.visit('/other');
      assert.strictEqual(
        this.element.textContent,
        'app:other:OTHER-CTX',
        'route change tore down and rendered the next invokable'
      );

      await this.visit('/');
      assert.strictEqual(
        this.element.textContent,
        'app:index:INDEX-CTX',
        'round-trip renders correctly'
      );
    }
  }
);

const SlimOutlet = setComponentTemplate(
  precompileTemplate('[{{@bucket.route.routeName}}:<@outlet />]', { strictMode: true }),
  templateOnly()
);

moduleFor(
  'Route manager - manager-provided outlet',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let SlimRoute = class extends Route {};

      class SlimRouteManager extends ClassicRouteManager {
        getRouteWrapper() {
          return SlimOutlet;
        }
      }

      setRouteManager((owner) => new SlimRouteManager(owner), SlimRoute);

      // One chain covers both nesting directions.
      this.add('route:application', class extends Route {});
      this.add('route:parent', class extends SlimRoute {});
      this.add(
        'route:parent.child',
        class extends Route {
          model() {
            return { msg: 'C' };
          }
        }
      );

      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      // Never rendered; the manager's outlet wins.
      this.add('template:parent', precompileTemplate('SHOULD-NOT-RENDER'));
      this.add('template:parent.child', precompileTemplate('child:{{@model.msg}}'));

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child');
        });
      });
    }

    async ['@test a manager-provided outlet owns its level and continues the chain'](assert) {
      await this.visit('/parent/child');
      assert.strictEqual(
        this.element.textContent,
        'app:[parent:child:C]',
        'the custom outlet replaced the level, and the classic child below it still rendered'
      );

      await this.visit('/parent');
      assert.strictEqual(
        this.element.textContent,
        'app:[parent:]',
        'the child level tore down; the custom level stayed'
      );

      await this.visit('/parent/child');
      assert.strictEqual(
        this.element.textContent,
        'app:[parent:child:C]',
        'round-trip renders correctly'
      );
    }
  }
);

// Decorates every level the manager owns.
const WrapOutlet = setComponentTemplate(
  precompileTemplate('wrap(<@Component @model={{@context}} @outlet={{@outlet}} />)', {
    strictMode: true,
  }),
  templateOnly()
);

moduleFor(
  'Route manager - outlet composition',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let TestRoute = class extends Route {};

      class WrapperRouteManager extends ClassicRouteManager {
        getRouteWrapper() {
          return WrapOutlet;
        }
      }

      setRouteManager((owner) => new WrapperRouteManager(owner), TestRoute);

      this.add('route:application', class extends TestRoute {});
      this.add(
        'route:parent',
        class extends TestRoute {
          model() {
            return { msg: 'P' };
          }
        }
      );
      this.add(
        'route:parent.child',
        class extends TestRoute {
          model() {
            return { msg: 'C' };
          }
        }
      );

      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:parent', precompileTemplate('parent:{{@model.msg}}:{{outlet}}'));
      this.add('template:parent.child', precompileTemplate('child:{{@model.msg}}'));

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child');
        });
      });
    }

    async ['@test a manager can wrap every level it invokes itself'](assert) {
      await this.visit('/parent/child');
      assert.strictEqual(
        this.element.textContent,
        'wrap(app:wrap(parent:P:wrap(child:C)))',
        'the manager rendered around every level it managed'
      );

      await this.visit('/parent');
      assert.strictEqual(
        this.element.textContent,
        'wrap(app:wrap(parent:P:))',
        'the child level tore down'
      );
    }
  }
);

// Real-world resolvers (ember-resolver, the strict resolver) normalize a
// dotted route name like `posts.show` to the slashed module path
// `posts/show`. The default test resolver does NOT, which is why this never
// surfaced in the rest of the suite: the router and a `route:` container
// lookup ended up with the same spelling, so the route manager's per-name
// bucket cache only ever held one instance.
//
// With a normalizing resolver the two callers disagree: router_js calls
// `getRoute('parent.child')` (dotted, straight from the recognizer) while a
// `paramsFor`/`modelFor` container lookup is intercepted and calls
// `getRoute('parent/child')` (slashed, post-normalize). If the bucket cache
// keys on the raw name those become two different route instances with
// different `fullRouteName`s, and `paramsFor` reads `state.params` under the
// wrong key, so a nested dynamic route resolves with empty params.
class NormalizingResolver extends ModuleBasedTestResolver {
  normalize(fullName) {
    let [type, name] = fullName.split(':');
    if (type === 'route') {
      return `route:${name.replace(/\./g, '/')}`;
    }
    return fullName;
  }

  add(specifier, factory) {
    return super.add(
      typeof specifier === 'string' ? this.normalize(specifier) : specifier,
      factory
    );
  }

  resolve(specifier) {
    return super.resolve(this.normalize(specifier));
  }
}

moduleFor(
  'Route manager - nested dynamic params with a normalizing resolver',
  class extends ApplicationTestCase {
    get applicationOptions() {
      return Object.assign(super.applicationOptions, {
        Resolver: NormalizingResolver,
      });
    }

    constructor() {
      super(...arguments);

      let test = this;
      this.childParams = undefined;

      this.add('route:application', class extends Route {});
      this.add('route:parent', class extends Route {});
      this.add(
        'route:parent.child',
        class extends Route {
          model(params) {
            test.childParams = params;
            return params;
          }
        }
      );

      this.add('template:application', precompileTemplate('{{outlet}}'));
      this.add('template:parent', precompileTemplate('{{outlet}}'));
      this.add('template:parent.child', precompileTemplate('child'));

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child', { path: '/:child_id' });
        });
      });
    }

    async ['@test a nested dynamic route receives its params when the resolver normalizes route names'](
      assert
    ) {
      await this.visit('/parent/42');

      assert.strictEqual(this.currentURL, '/parent/42', 'transitioned to the nested route');
      assert.ok(this.childParams, 'the nested route model hook ran');
      assert.strictEqual(
        this.childParams.child_id,
        '42',
        'the nested route received its dynamic segment param'
      );
    }
  }
);

// Lifecycle ordering. A single recording manager instance (one per
// owner) logs every hook in call order so the tests can assert the router
// drives willEnter -> enter -> didEnter on the way in and
// willExit -> exit -> didExit on the way out, plus the context-update and
// enter-gates-didEnter guarantees.
moduleFor(
  'Route manager - lifecycle ordering',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let test = this;
      this.log = [];

      let TestRoute = class extends Route {};
      setRouteManager((owner) => new RecordingRouteManager(owner, test.log), TestRoute);

      this.add('route:application', class extends TestRoute {});
      this.add('route:parent', class extends TestRoute {});
      this.add(
        'route:parent.child',
        class extends TestRoute {
          model(params) {
            // Mark when this route's async model work settles so the
            // enter-gates-didEnter test can assert ordering against it.
            return resolve().then(() => {
              test.log.push(['model-settled', 'parent.child']);
              return params;
            });
          }
        }
      );
      this.add('route:other', class extends TestRoute {});

      this.add('template:application', precompileTemplate('{{outlet}}'));
      this.add('template:parent', precompileTemplate('{{outlet}}'));
      this.add('template:parent.child', precompileTemplate('child'));
      this.add('template:other', precompileTemplate('other'));

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child', { path: '/:child_id' });
        });
        this.route('other');
      });
    }

    async ['@test entering routes fire willEnter -> enter -> didEnter in order'](assert) {
      await this.visit('/parent/1');

      for (let name of ['application', 'parent', 'parent.child']) {
        let willEnter = this.log.findIndex(([h, n]) => h === 'willEnter' && n === name);
        let enter = this.log.findIndex(([h, n]) => h === 'enter' && n === name);
        let didEnter = this.log.findIndex(([h, n]) => h === 'didEnter' && n === name);

        assert.notStrictEqual(willEnter, -1, `willEnter fired for ${name}`);
        assert.notStrictEqual(enter, -1, `enter fired for ${name}`);
        assert.notStrictEqual(didEnter, -1, `didEnter fired for ${name}`);
        assert.ok(willEnter < enter, `willEnter before enter for ${name}`);
        assert.ok(enter < didEnter, `enter before didEnter for ${name}`);
      }

      // The manager awaits every enter promise before running any didEnter,
      // so the last enter must precede the first didEnter across all routes.
      let lastEnter = this.log.findLastIndex(([h]) => h === 'enter');
      let firstDidEnter = this.log.findIndex(([h]) => h === 'didEnter');
      assert.ok(lastEnter < firstDidEnter, 'all enters resolve before any didEnter runs');
    }

    async ['@test exiting routes fire willExit -> exit -> didExit, leaf-first'](assert) {
      await this.visit('/parent/1');
      this.log.length = 0;
      await this.visit('/other');

      for (let name of ['parent.child', 'parent']) {
        let willExit = this.log.findIndex(([h, n]) => h === 'willExit' && n === name);
        let exit = this.log.findIndex(([h, n]) => h === 'exit' && n === name);
        let didExit = this.log.findIndex(([h, n]) => h === 'didExit' && n === name);

        assert.notStrictEqual(willExit, -1, `willExit fired for ${name}`);
        assert.notStrictEqual(exit, -1, `exit fired for ${name}`);
        assert.notStrictEqual(didExit, -1, `didExit fired for ${name}`);
        assert.ok(willExit < exit, `willExit before exit for ${name}`);
        assert.ok(exit < didExit, `exit before didExit for ${name}`);
      }

      // Leaf exits before its parent.
      let childExit = this.log.findIndex(([h, n]) => h === 'exit' && n === 'parent.child');
      let parentExit = this.log.findIndex(([h, n]) => h === 'exit' && n === 'parent');
      assert.ok(childExit < parentExit, 'child exits before parent');
    }

    async ['@test a context update fires didEnter(enter:false) and willExit(isExiting:false)'](
      assert
    ) {
      await this.visit('/parent/1');
      this.log.length = 0;
      await this.visit('/parent/2');

      let didEnter = this.log.find(([h, n]) => h === 'didEnter' && n === 'parent.child');
      assert.ok(didEnter, 'didEnter fired for the context-updated route');
      assert.strictEqual(didEnter[2], false, 'didEnter ran with enter=false');

      let willExit = this.log.find(([h, n]) => h === 'willExit' && n === 'parent.child');
      assert.ok(willExit, 'willExit fired for the context-updated route');
      assert.strictEqual(willExit[2], false, 'willExit ran with isExiting=false');

      let fullExit = this.log.find(([h, n]) => h === 'exit' && n === 'parent.child');
      assert.notOk(fullExit, 'the route did not fully exit on a context update');
    }

    async ['@test didEnter waits for the enter promise to settle'](assert) {
      await this.visit('/parent/1');

      let modelSettled = this.log.findIndex(([h]) => h === 'model-settled');
      let childDidEnter = this.log.findIndex(([h, n]) => h === 'didEnter' && n === 'parent.child');

      assert.notStrictEqual(modelSettled, -1, 'the async model settled');
      assert.ok(
        modelSettled < childDidEnter,
        'didEnter ran only after the async enter work settled'
      );
    }
  }
);

// Classic-interop surface. Asserts the router resolves models
// (getContext), serializes URLs (serializeContext), runs redirects, and
// surfaces metadata (getRouteInfoMetadata) through the manager boundary.
moduleFor(
  'Route manager - classic interop surface',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let test = this;
      this.log = [];

      let TestRoute = class extends Route {};
      setRouteManager((owner) => new RecordingRouteManager(owner, test.log), TestRoute);

      this.add('route:application', class extends TestRoute {});
      this.add(
        'route:post',
        class extends TestRoute {
          model(params) {
            test.postParams = params;
            // `id` drives the default `_id` serialize convention.
            return { id: params.post_id };
          }
          buildRouteInfoMetadata() {
            return { kind: 'post' };
          }
        }
      );
      this.add(
        'route:redirector',
        class extends TestRoute {
          redirect() {
            getOwner(this).lookup('service:router').transitionTo('target');
          }
        }
      );
      this.add('route:target', class extends TestRoute {});

      this.add('template:application', precompileTemplate('{{outlet}}'));
      this.add('template:post', precompileTemplate('post'));
      this.add('template:redirector', precompileTemplate('redirector'));
      this.add('template:target', precompileTemplate('target'));

      this.router.map(function () {
        this.route('post', { path: '/post/:post_id' });
        this.route('redirector');
        this.route('target');
      });
    }

    get routerService() {
      return this.applicationInstance.lookup('service:router');
    }

    async ['@test getContext resolves the model from URL params'](assert) {
      await this.visit('/post/42');

      let call = this.log.find(([h, n]) => h === 'getContext' && n === 'post');
      assert.ok(call, 'getContext was dispatched for the dynamic route');
      assert.strictEqual(call[2].post_id, '42', 'getContext received the dynamic segment param');
      assert.strictEqual(this.postParams.post_id, '42', 'the model hook ran with that param');
    }

    async ['@test serializeContext runs through the manager'](assert) {
      await this.visit('/');

      let url = this.routerService.urlFor('post', { id: 7 });

      assert.strictEqual(url, '/post/7', 'the model serialized into the dynamic segment');
      let call = this.log.find(([h, n]) => h === 'serializeContext' && n === 'post');
      assert.ok(call, 'serializeContext was dispatched');
      assert.deepEqual(call[2], { id: 7 }, 'serializeContext received the model');
    }

    async ['@test redirect runs through the manager'](assert) {
      await this.visit('/redirector');

      assert.strictEqual(this.currentURL, '/target', 'the redirect landed on the target route');
      let call = this.log.find(([h, n]) => h === 'redirect' && n === 'redirector');
      assert.ok(call, 'redirect was dispatched through the manager');
    }

    async ['@test getRouteInfoMetadata surfaces buildRouteInfoMetadata'](assert) {
      await this.visit('/post/42');

      assert.deepEqual(
        this.routerService.currentRoute.metadata,
        { kind: 'post' },
        'the RouteInfo carries the metadata the route built'
      );
      let call = this.log.find(([h, n]) => h === 'getRouteInfoMetadata' && n === 'post');
      assert.ok(call, 'getRouteInfoMetadata was dispatched');
    }
  }
);

// Substates. A pending model enters the loading substate and a
// rejected model enters the error substate. Both substate routes extend the
// tracked base class, so the recording manager proves the router drives them
// (via the intermediate transition) through the manager boundary.
moduleFor(
  'Route manager - substates',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let test = this;
      this.log = [];
      this.TestRoute = class extends Route {};
      setRouteManager((owner) => new RecordingRouteManager(owner, test.log), this.TestRoute);

      this.add('template:application', precompileTemplate('<div id="app">{{outlet}}</div>'));
    }

    // runTask lets the loading substate render synchronously while the model
    // promise is still pending, so the test can inspect the DOM mid-transition.
    visit(...args) {
      return runTask(() => super.visit(...args));
    }

    // The lifecycle hooks the manager has logged, in the order they ran, each
    // as `<hook> <route name>`.
    lifecycleHooks() {
      let lifecycle = ['willEnter', 'enter', 'didEnter', 'willExit', 'exit', 'didExit'];

      return this.log
        .filter(([hook]) => lifecycle.includes(hook))
        .map(([hook, routeName]) => `${hook} ${routeName}`);
    }

    ['@test a pending model enters the loading substate through the manager'](assert) {
      let TestRoute = this.TestRoute;
      let deferred = defer();

      this.router.map(function () {
        this.route('slow');
      });

      this.add(
        'route:slow',
        class extends TestRoute {
          model() {
            return deferred.promise;
          }
        }
      );
      this.add('route:loading', class extends TestRoute {});
      this.add('template:slow', precompileTemplate('SLOW'));
      this.add('template:loading', precompileTemplate('LOADING'));

      let promise = this.visit('/slow').then(() => {
        assert.equal(this.$('#app').text(), 'SLOW', 'the real route replaced the loading substate');
        let didExit = this.log.find(([h, n]) => h === 'didExit' && n === 'loading');
        assert.ok(didExit, 'the loading substate exited through the manager');
      });

      // While the model is pending, the loading substate is active.
      assert.equal(this.$('#app').text(), 'LOADING', 'the loading substate rendered');
      let didEnter = this.log.find(([h, n]) => h === 'didEnter' && n === 'loading');
      assert.ok(didEnter, 'the loading substate entered through the manager');

      deferred.resolve();
      return promise;
    }

    async ['@test a rejected model enters the error substate through the manager'](assert) {
      let TestRoute = this.TestRoute;

      this.router.map(function () {
        this.route('boom');
      });

      this.add(
        'route:boom',
        class extends TestRoute {
          model() {
            return reject({ msg: 'broke' });
          }
        }
      );
      this.add('route:error', class extends TestRoute {});
      this.add('template:error', precompileTemplate('<span id="err">ERROR: {{@model.msg}}</span>'));

      await this.visit('/boom');

      assert.equal(
        this.$('#err').text(),
        'ERROR: broke',
        'the error substate rendered with the error as its model'
      );
      let didEnter = this.log.find(([h, n]) => h === 'didEnter' && n === 'error');
      assert.ok(didEnter, 'the error substate entered through the manager');
    }

    async ['@test the routes a substate replaces exit through the manager'](assert) {
      let TestRoute = this.TestRoute;
      let deferred = defer();

      this.router.map(function () {
        this.route('fast');
        this.route('slow');
      });

      this.add('route:fast', class extends TestRoute {});
      this.add(
        'route:slow',
        class extends TestRoute {
          model() {
            return deferred.promise;
          }
        }
      );
      this.add('route:loading', class extends TestRoute {});
      this.add('template:slow', precompileTemplate('SLOW'));
      this.add('template:loading', precompileTemplate('LOADING'));

      await this.visit('/fast');
      this.log.length = 0;

      let promise = this.visit('/slow');

      assert.equal(this.$('#app').text(), 'LOADING', 'the loading substate rendered');
      assert.deepEqual(
        this.lifecycleHooks(),
        [
          'willEnter slow',
          'enter slow',
          'willExit fast',
          'exit fast',
          'didEnter loading',
          'didExit fast',
        ],
        'fast exited when the loading substate was entered'
      );

      this.log.length = 0;
      deferred.resolve();
      await promise;

      assert.equal(this.$('#app').text(), 'SLOW', 'the transition finished');
      assert.deepEqual(
        this.lifecycleHooks(),
        ['willExit loading', 'exit loading', 'didEnter slow', 'didExit loading'],
        'fast did not exit again when the transition finished'
      );
    }
  }
);

const StampOutlet = setComponentTemplate(
  precompileTemplate(
    'stamp[{{@bucket.route.routeName}}](<@Component @model={{@context}} @outlet={{@outlet}} />)',
    { strictMode: true }
  ),
  templateOnly()
);

class StampRouteManager extends ClassicRouteManager {
  getRouteWrapper() {
    return StampOutlet;
  }
}

moduleFor(
  'Route manager - outlet opacity',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let StampRoute = class extends Route {};
      setRouteManager((owner) => new StampRouteManager(owner), StampRoute);

      this.add('route:application', class extends Route {});
      this.add('route:parent', class extends Route {});
      this.add(
        'route:parent.child',
        class extends StampRoute {
          model() {
            return { msg: 'C' };
          }
        }
      );

      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add(
        'template:parent',
        precompileTemplate(
          'parent:<@outlet @Component="HACKED" @bucket="HACKED" @context="HACKED" @outlet="HACKED" />'
        )
      );
      this.add('template:parent.child', precompileTemplate('child:{{@model.msg}}'));

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child');
        });
      });
    }

    async ['@test a parent cannot parameterize the outlet it places'](assert) {
      await this.visit('/parent/child');

      assert.strictEqual(
        this.element.textContent,
        'app:parent:stamp[parent.child](child:C)',
        'the call site args were ignored; the framework supplied every argument'
      );
    }
  }
);

moduleFor(
  'Route manager - module-stable wrapper across owners',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let StampRoute = class extends Route {};
      setRouteManager((owner) => new StampRouteManager(owner), StampRoute);

      this.add('route:application', class extends Route {});
      this.add(
        'route:local',
        class extends StampRoute {
          model() {
            return { msg: 'L' };
          }
        }
      );

      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:local', precompileTemplate('local:{{@model.msg}}'));

      this.add(
        'engine:blog',
        class extends Engine {
          Resolver = ModuleBasedTestResolver;

          init() {
            super.init(...arguments);
            this.register('route:application', class extends Route {});
            this.register(
              'route:post',
              class extends StampRoute {
                model() {
                  return { msg: 'P' };
                }
              }
            );
            this.register('template:application', precompileTemplate('engine:{{outlet}}'));
            this.register('template:post', precompileTemplate('post:{{@model.msg}}'));
          }
        }
      );
      this.add('route-map:blog', function () {
        this.route('post');
      });

      this.router.map(function () {
        this.route('local');
        this.mount('blog');
      });
    }

    async ['@test the same wrapper renders under the application owner and an engine owner'](
      assert
    ) {
      await this.visit('/local');
      assert.strictEqual(
        this.element.textContent,
        'app:stamp[local](local:L)',
        'the wrapper rendered under the application owner'
      );

      await this.visit('/blog/post');
      assert.strictEqual(
        this.element.textContent,
        'app:engine:stamp[post](post:P)',
        'the same wrapper rendered under the engine owner, across the mount point'
      );

      await this.visit('/local');
      assert.strictEqual(
        this.element.textContent,
        'app:stamp[local](local:L)',
        'round-trip back to the application owner renders correctly'
      );
    }
  }
);

/**
  The smallest manager without classic interop.
  Each route renders the component that `invokables` maps its name to.

  @private
*/
class PlainRouteManager {
  capabilities = routeCapabilities('1.0', { classicInterop: false });

  constructor(invokables) {
    this.invokables = invokables;
  }

  createRoute(_factory, { name }) {
    return { name };
  }

  getDestroyable() {
    return null;
  }

  willEnter() {}

  enter() {
    return resolve(undefined);
  }

  didEnter() {}
  willExit() {}
  exit() {}
  didExit() {}

  getRouteWrapper() {
    return ContextOutlet;
  }

  getInvokable({ name }) {
    return resolve(this.invokables[name]);
  }
}

const Layout = setComponentTemplate(
  precompileTemplate('[layout:{{outlet}}]', { strictMode: true }),
  templateOnly()
);

moduleFor(
  'Route manager - {{outlet}} under a non-classic level',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      this.add(
        'component:child-layout',
        setComponentTemplate(precompileTemplate('[child-layout:{{outlet}}]'), templateOnly())
      );
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:parent.child', precompileTemplate('child:<ChildLayout />'));
      this.add('template:parent.child.leaf', precompileTemplate('leaf'));

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child', function () {
            this.route('leaf');
          });
        });
      });
    }

    /**
      Registers `parent` as a non-classic route that renders `Parent`.

      @private
    */
    addNonClassicParent(Parent) {
      class PlainRoute {}

      setRouteManager(() => new PlainRouteManager({ parent: Parent }), PlainRoute);

      this.add('route:parent', PlainRoute);
    }

    async ['@test {{outlet}} in the route template renders the child route'](assert) {
      this.addNonClassicParent(
        setComponentTemplate(
          precompileTemplate('parent:{{outlet}}', { strictMode: true }),
          templateOnly()
        )
      );

      await this.visit('/parent/child/leaf');

      assert.strictEqual(
        this.element.textContent,
        'app:parent:child:[child-layout:leaf]',
        'the non-classic invokable renders {{outlet}}, and so does a component below the classic child'
      );
    }

    async ['@test {{outlet}} in a component asserts'](assert) {
      this.addNonClassicParent(
        setComponentTemplate(
          precompileTemplate('parent:<Layout />', { strictMode: true, scope: () => ({ Layout }) }),
          templateOnly()
        )
      );

      await assert.rejectsAssertion(
        this.visit('/parent/child/leaf'),
        /\{\{outlet\}\} in a component works only under a classic route/
      );
    }

    async ['@test {{outlet}} in a component renders the @outlet it receives'](assert) {
      this.addNonClassicParent(
        setComponentTemplate(
          precompileTemplate('parent:<Layout @outlet={{@outlet}} />', {
            strictMode: true,
            scope: () => ({ Layout }),
          }),
          templateOnly()
        )
      );

      await this.visit('/parent/child/leaf');

      assert.strictEqual(
        this.element.textContent,
        'app:parent:[layout:child:[child-layout:leaf]]',
        'the component renders the child route through the @outlet it receives'
      );
    }
  }
);

const Shared = setComponentTemplate(
  precompileTemplate('<p>shared:{{@context.label}}</p>', { strictMode: true }),
  templateOnly()
);

const Other = setComponentTemplate(
  precompileTemplate('<p>other:{{@context.label}}</p>', { strictMode: true }),
  templateOnly()
);

// Renders the invokable again whenever `@context` changes.
const ContextKeyedOutlet = setComponentTemplate(
  precompileTemplate(
    '{{#each (array @context)}}<@Component @context={{@context}} @outlet={{@outlet}} />{{/each}}',
    { strictMode: true, scope: () => ({ array }) }
  ),
  templateOnly()
);

moduleFor(
  'Route manager - a level that renders the same invokable for the next route',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      this.add('template:application', precompileTemplate('app:{{outlet}}'));

      this.router.map(function () {
        this.route('one');
        this.route('two');
        this.route('three');
      });
    }

    /**
      Registers `one`, `two` and `three` as non-classic routes. `one` and `two`
      render `Shared`, and `three` renders `Other`. Each route's context is
      `{ label: <route name> }`.

      @private
    */
    addRoutes(wrapper = ContextOutlet) {
      class LabelledRouteManager extends PlainRouteManager {
        enter({ name }) {
          return resolve({ label: name });
        }

        getRouteWrapper() {
          return wrapper;
        }
      }

      class PlainRoute {}

      setRouteManager(
        () => new LabelledRouteManager({ one: Shared, two: Shared, three: Other }),
        PlainRoute
      );

      this.add('route:one', PlainRoute);
      this.add('route:two', PlainRoute);
      this.add('route:three', PlainRoute);
    }

    async ['@test the level keeps its DOM when the next route renders the same invokable'](assert) {
      this.addRoutes();

      await this.visit('/one');
      let element = this.element.querySelector('p');
      assert.strictEqual(element.textContent, 'shared:one');

      await this.visit('/two');
      assert.strictEqual(
        this.element.querySelector('p'),
        element,
        'the element of the first route is kept'
      );
      assert.strictEqual(element.textContent, 'shared:two', 'it renders the new context');
    }

    async ['@test the level is rebuilt when the next route renders a different invokable'](assert) {
      this.addRoutes();

      await this.visit('/one');
      let element = this.element.querySelector('p');

      await this.visit('/three');
      assert.false(element.isConnected, 'the element of the first route is removed');
      assert.strictEqual(this.element.textContent, 'app:other:three');
    }

    async ['@test a wrapper can rebuild the level when the context changes'](assert) {
      this.addRoutes(ContextKeyedOutlet);

      await this.visit('/one');
      let element = this.element.querySelector('p');
      assert.strictEqual(element.textContent, 'shared:one');

      await this.visit('/two');
      assert.false(element.isConnected, 'the element of the first route is removed');
      assert.strictEqual(this.element.textContent, 'app:shared:two');
    }
  }
);

moduleFor(
  'Route manager - non-classic route in an engine',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      let Post = setComponentTemplate(precompileTemplate('post'), templateOnly());
      let test = this;

      this.manage = (definition) =>
        setRouteManager(() => new PlainRouteManager({ post: Post }), definition);
      this.postRoute = this.manage(class PlainRoute {});

      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add(
        'engine:blog',
        class extends Engine {
          Resolver = ModuleBasedTestResolver;

          init() {
            super.init(...arguments);
            this.register('template:application', precompileTemplate('blog:{{outlet}}'));
            this.register('route:post', test.postRoute);
          }
        }
      );
      this.add('route-map:blog', function () {
        this.route('post', { path: '/post/:post_id' });
      });

      this.router.map(function () {
        this.mount('blog');
      });
    }

    async ['@test a route without serialize renders and generates URLs'](assert) {
      await this.visit('/blog/post/1');
      assert.strictEqual(this.element.textContent, 'app:blog:post', 'the engine route rendered');

      let router = this.applicationInstance.lookup('service:router');
      assert.strictEqual(
        router.urlFor('blog.post', { id: 2 }),
        '/blog/post/2',
        "the engine's serializer built the URL"
      );
    }

    async ['@test a route definition without a prototype renders'](assert) {
      this.postRoute = this.manage({});

      await this.visit('/blog/post/1');
      assert.strictEqual(this.element.textContent, 'app:blog:post', 'the engine route rendered');
    }
  }
);

// A non-classic `error` substate under a classic application, to control when
// and whether the substate's invokable loads.
class SubstateInvokableTestCase extends ApplicationTestCase {
  constructor() {
    super(...arguments);

    this.router.map(function () {
      this.route('broken');
      this.route('fine');
    });

    this.add('template:application', precompileTemplate('app:{{outlet}}'));
    this.add('template:fine', precompileTemplate('fine'));
    this.add(
      'route:broken',
      class extends Route {
        model() {
          return reject({ msg: 'broken' });
        }
      }
    );

    // The router waits for an invokable that is loading before it renders. A
    // mistake there can make it wait for ever, which hangs the whole test
    // run. This turns that into a failure.
    let Router = this.router;
    let setOutlets = Router.prototype._setOutlets;
    let calls = 0;
    Router.prototype._setOutlets = function () {
      calls++;
      if (calls > 50) {
        throw new Error('_setOutlets ran more than 50 times in one test');
      }
      return setOutlets.apply(this, arguments);
    };
  }

  // Registers the `error` substate. Its manager gets the invokable from
  // `getInvokable`.
  addErrorSubstate(getInvokable) {
    class SubstateRouteManager extends PlainRouteManager {
      getInvokable() {
        return getInvokable();
      }
    }
    class SubstateRoute {}
    setRouteManager(() => new SubstateRouteManager({}), SubstateRoute);

    this.add('route:error', SubstateRoute);
  }
}

const ErrorSubstate = setComponentTemplate(precompileTemplate('error'), templateOnly());

moduleFor(
  'Route manager - a substate that has not loaded its invokable',
  class extends SubstateInvokableTestCase {
    async ['@test nothing renders until the invokable has loaded'](assert) {
      let invokable = defer();
      this.addErrorSubstate(() => invokable.promise);

      await this.visit('/broken');

      assert.strictEqual(this.element.textContent, '', 'nothing rendered while it was loading');

      runTask(() => this.appRouter._setOutlets());

      assert.strictEqual(
        this.element.textContent,
        '',
        'another outlet update did not render early'
      );

      invokable.resolve(ErrorSubstate);
      await runLoopSettled();

      assert.strictEqual(this.element.textContent, 'app:error', 'every level rendered together');
    }
  }
);

moduleFor(
  'Route manager - an invokable that fails to load',
  class extends SubstateInvokableTestCase {
    constructor() {
      super(...arguments);

      this.errors = [];
      this.previousOnerror = getOnerror();
      setOnerror((error) => this.errors.push(error.message));

      // What the router logged, as `[message, error message]`.
      /* eslint-disable no-console */
      this.logged = [];
      this.previousConsoleError = console.error;
      console.error = (message, errorMessage) => this.logged.push([message, errorMessage]);
      /* eslint-enable no-console */
    }

    teardown() {
      setOnerror(this.previousOnerror);
      console.error = this.previousConsoleError; // eslint-disable-line no-console
      super.teardown();
    }

    async ['@test a route fails its transition, and loads the invokable again on the next visit'](
      assert
    ) {
      let attempts = 0;
      class FlakyRouteManager extends PlainRouteManager {
        getInvokable(bucket) {
          attempts++;
          return attempts === 1 ? reject(new Error('offline')) : super.getInvokable(bucket);
        }
      }
      class FlakyRoute {}
      setRouteManager(
        () =>
          new FlakyRouteManager({
            flaky: setComponentTemplate(precompileTemplate('flaky'), templateOnly()),
          }),
        FlakyRoute
      );

      this.router.map(function () {
        this.route('flaky');
      });
      this.add('route:flaky', FlakyRoute);

      await this.visit('/fine');

      let outcome = await this.applicationInstance
        .lookup('service:router')
        .transitionTo('flaky')
        .then(
          () => 'completed',
          (error) => error.message
        );
      await runLoopSettled();

      assert.strictEqual(outcome, 'offline', 'the transition failed with the load error');
      assert.strictEqual(this.element.textContent, 'app:fine', 'the route was not entered');

      await this.visit('/flaky');

      assert.strictEqual(attempts, 2, 'the invokable was loaded again');
      assert.strictEqual(this.element.textContent, 'app:flaky', 'the route rendered');
    }

    async ['@test a substate renders nothing, the routes above it render, and the error is reported'](
      assert
    ) {
      this.addErrorSubstate(() => reject(new Error('no invokable')));

      await this.visit('/broken');

      assert.strictEqual(this.element.textContent, 'app:', 'the application template rendered');
      assert.deepEqual(this.errors, ['no invokable'], 'the failed load was reported once');
      assert.deepEqual(
        this.logged,
        [
          ['Error while processing route: broken', undefined],
          ['Error while loading the invokable for route: error', 'no invokable'],
        ],
        'a message that names the substate route was logged'
      );
    }

    async ['@test a substate loads its invokable again the next time it is entered'](assert) {
      let attempts = 0;
      this.addErrorSubstate(() => {
        attempts++;
        return attempts === 1 ? reject(new Error('offline')) : resolve(ErrorSubstate);
      });

      await this.visit('/broken');

      assert.strictEqual(this.element.textContent, 'app:', 'the substate rendered nothing');

      runTask(() => this.appRouter._setOutlets());

      assert.strictEqual(attempts, 1, 'rendering again did not load it again');

      await this.visit('/fine');
      await this.visit('/broken');

      assert.strictEqual(attempts, 2, 'entering the substate again loaded it again');
      assert.strictEqual(this.element.textContent, 'app:error', 'the substate rendered');
      assert.deepEqual(this.errors, ['offline'], 'only the failed load was reported');
    }
  }
);

/**
  A manager without classic interop that records the hooks the router calls
  while a navigation settles. A test can give a hook something to do, under
  the key `'<hook> <route name>'`.

  @private
*/
class RecordingPlainRouteManager extends PlainRouteManager {
  constructor(invokables, log, behaviours) {
    super(invokables);
    this.log = log;
    this.behaviours = behaviours;
  }

  record(hook, bucket, state) {
    let key = `${hook} ${bucket.name}`;
    this.log.push(key);
    this.behaviours[key]?.(state);
  }

  didEnter(bucket, state) {
    this.record('didEnter', bucket, state);
  }

  willExit(bucket, state) {
    this.record('willExit', bucket, state);
  }

  exit(bucket, state) {
    this.record('exit', bucket, state);
  }

  didExit(bucket, state) {
    this.record('didExit', bucket, state);
  }

  // Not recorded, so that the logs show only the hooks of the settle phase.
  enter(bucket, state) {
    return this.behaviours[`enter ${bucket.name}`]?.(state) ?? super.enter(bucket, state);
  }
}

const SettleParent = setComponentTemplate(
  precompileTemplate('parent:{{outlet}}', { strictMode: true }),
  templateOnly()
);
const SettleChild = setComponentTemplate(precompileTemplate('child'), templateOnly());
const SettleOther = setComponentTemplate(precompileTemplate('other'), templateOnly());
const SettleThird = setComponentTemplate(precompileTemplate('third'), templateOnly());
const SettlePlain = setComponentTemplate(precompileTemplate('plain'), templateOnly());

// The application route is classic and the routes below it are not, so these
// navigations do not settle the way v7.4.2 did. They can be stopped only
// before the first route exits. After that they complete, and a hook that
// throws fires the classic `error` event once the router has finished. The
// transition rejects with the error unless an `error` action or an error
// substate handles it.
moduleFor(
  'Route manager - a navigation with a route that is not classic',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      this.log = [];
      this.behaviours = {};
      let test = this;

      class PlainRoute {}
      setRouteManager(
        () =>
          new RecordingPlainRouteManager(
            {
              parent: SettleParent,
              'parent.child': SettleChild,
              other: SettleOther,
              third: SettleThird,
              'holder.plain': SettlePlain,
            },
            test.log,
            test.behaviours
          ),
        PlainRoute
      );

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child');
        });
        this.route('other');
        this.route('third');
        this.route('classic');
        this.route('holder', function () {
          this.route('plain');
        });
      });

      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:classic', precompileTemplate('classic'));
      this.add('route:parent', PlainRoute);
      this.add('route:parent.child', PlainRoute);
      this.add('route:other', PlainRoute);
      this.add('route:third', PlainRoute);
      this.add('route:holder', Route);
      this.add('route:holder.plain', PlainRoute);
      this.add('template:holder', precompileTemplate('holder:{{outlet}}'));
      this.add(
        'route:classic',
        class extends Route {
          activate() {
            test.log.push('activate classic');
            test.behaviours['activate classic']?.();
          }

          setupController(_controller, _model, transition) {
            test.log.push('setupController classic');
            test.behaviours['setupController classic']?.(transition);
          }

          resetController() {
            test.log.push('resetController classic');
          }

          deactivate() {
            test.log.push('deactivate classic');
          }
        }
      );
    }

    get routerService() {
      return this.applicationInstance.lookup('service:router');
    }

    // The default `error` handler logs an error that nothing handled. The
    // tests keep it out of the console.
    beforeEach() {
      /* eslint-disable no-console */
      this.originalConsoleError = console.error;
      this.consoleErrors = [];
      console.error = (message) => this.consoleErrors.push(message);
      /* eslint-enable no-console */
      return super.beforeEach?.();
    }

    teardown() {
      // eslint-disable-next-line no-console
      console.error = this.originalConsoleError;
      super.teardown();
    }

    // Registers a classic `application` route whose `error` action logs the
    // error. It lets the error bubble on unless `respond` returns otherwise.
    addErrorAction(respond = () => true) {
      let test = this;
      this.add(
        'route:application',
        class extends Route {
          @action
          error(error) {
            test.log.push(`error application (${error.message})`);
            return respond();
          }
        }
      );
    }

    // Registers a top-level error substate that logs when it is entered and
    // left.
    addErrorSubstate() {
      let test = this;
      this.add(
        'route:error',
        class extends Route {
          activate() {
            test.log.push('activate error');
          }

          deactivate() {
            test.log.push('deactivate error');
          }
        }
      );
      this.add('template:error', precompileTemplate('error:{{@model.message}}'));
    }

    whereTheAppIs() {
      return {
        text: this.element.textContent,
        route: this.routerService.currentRouteName,
        url: this.routerService.currentURL,
      };
    }

    // Makes a hook throw the first time it runs.
    throwOnceIn(key) {
      this.behaviours[key] = () => {
        delete this.behaviours[key];
        throw new Error('boom');
      };
    }

    // Waits for a transition. Answers `'completed'`, or the message of the
    // error that the transition rejected with.
    async outcomeOf(transition) {
      let outcome = await transition.then(
        () => 'completed',
        (error) => error.message
      );
      await runLoopSettled();
      return outcome;
    }

    // Starts a transition and waits for it.
    outcomeOfTransitionTo(routeName) {
      return this.outcomeOf(this.routerService.transitionTo(routeName));
    }

    async ['@test cancel() in willExit stops the navigation before any route exits'](assert) {
      await this.visit('/parent/child');
      this.log.length = 0;
      this.behaviours['willExit parent'] = (state) => state.cancel();

      let outcome = await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        ['willExit parent.child', 'willExit parent'],
        'every route got willExit before any route exited, and none exited'
      );
      assert.strictEqual(outcome, 'TransitionAborted', 'the transition was aborted');
      assert.strictEqual(this.routerService.currentRouteName, 'parent.child', 'the route is kept');
      assert.strictEqual(this.element.textContent, 'app:parent:child', 'nothing was removed');
    }

    async ['@test a willExit that throws stops the navigation before any route exits'](assert) {
      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('willExit parent');

      let outcome = await this.outcomeOfTransitionTo('other');

      assert.deepEqual(this.log, ['willExit parent.child', 'willExit parent'], 'no route exited');
      assert.strictEqual(outcome, 'boom', 'the transition rejected with the error');
      assert.strictEqual(this.routerService.currentRouteName, 'parent.child', 'the route is kept');
      assert.strictEqual(this.element.textContent, 'app:parent:child', 'nothing was removed');

      assert.strictEqual(
        await this.outcomeOfTransitionTo('other'),
        'completed',
        'the next navigation is not held up'
      );
    }

    async ['@test a navigation started from willExit stops this one before any route exits'](
      assert
    ) {
      await this.visit('/parent/child');
      this.log.length = 0;
      this.behaviours['willExit parent'] = () => {
        delete this.behaviours['willExit parent'];
        this.routerService.transitionTo('third');
      };

      let outcome = await this.outcomeOfTransitionTo('other');
      await runLoopSettled();

      assert.strictEqual(outcome, 'TransitionAborted', 'the first navigation was replaced');
      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'didEnter third',
          'didExit parent.child',
          'didExit parent',
        ],
        'no route exited for the first navigation, and the routes exited once for the second'
      );
      assert.strictEqual(
        this.routerService.currentRouteName,
        'third',
        'the second route is current'
      );
      assert.strictEqual(this.routerService.currentURL, '/third', 'the URL is the second one');
      assert.strictEqual(this.element.textContent, 'app:third', 'the second route rendered');
    }

    async ['@test an exit that throws does not stop the navigation'](assert) {
      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('exit parent.child');

      let outcome = await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'didEnter other',
          'didExit parent.child',
          'didExit parent',
        ],
        'every hook ran'
      );
      assert.strictEqual(outcome, 'boom', 'the transition rejected with the error');
      assert.strictEqual(this.routerService.currentRouteName, 'other', 'the new route is current');
      assert.strictEqual(this.routerService.currentURL, '/other', 'the URL was updated');
      assert.strictEqual(this.element.textContent, 'app:other', 'the new route rendered');

      this.log.length = 0;
      await this.outcomeOfTransitionTo('third');

      assert.deepEqual(
        this.log,
        ['willExit other', 'exit other', 'didEnter third', 'didExit other'],
        'the routes that exited do not exit a second time'
      );
    }

    async ['@test a didEnter that throws does not stop the navigation'](assert) {
      await this.visit('/other');
      this.log.length = 0;
      this.throwOnceIn('didEnter parent');

      let outcome = await this.outcomeOfTransitionTo('parent.child');

      assert.deepEqual(
        this.log,
        [
          'willExit other',
          'exit other',
          'didEnter parent',
          'didEnter parent.child',
          'didExit other',
        ],
        'every hook ran'
      );
      assert.strictEqual(outcome, 'boom', 'the transition rejected with the error');
      assert.strictEqual(
        this.routerService.currentRouteName,
        'parent.child',
        'the new route is current'
      );
      assert.strictEqual(this.element.textContent, 'app:parent:child', 'the new routes rendered');

      this.log.length = 0;
      await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'didEnter other',
          'didExit parent.child',
          'didExit parent',
        ],
        'the route whose didEnter threw exits once, like any route that was entered'
      );
    }

    async ['@test a didExit that throws does not stop the navigation'](assert) {
      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('didExit parent.child');

      let outcome = await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'didEnter other',
          'didExit parent.child',
          'didExit parent',
        ],
        'every hook ran'
      );
      assert.strictEqual(outcome, 'boom', 'the transition rejected with the error');
      assert.strictEqual(this.routerService.currentRouteName, 'other', 'the new route is current');
      assert.strictEqual(this.routerService.currentURL, '/other', 'the URL was updated');
      assert.strictEqual(this.element.textContent, 'app:other', 'the new route rendered');
    }

    async ['@test a navigation started from didEnter waits for this one to run its hooks'](assert) {
      await this.visit('/third');
      this.log.length = 0;
      this.behaviours['didEnter parent'] = () => {
        delete this.behaviours['didEnter parent'];
        this.routerService.transitionTo('other');
      };

      let outcome = await this.outcomeOfTransitionTo('parent.child');

      assert.strictEqual(outcome, 'TransitionAborted', 'the first transition was aborted');
      assert.deepEqual(
        this.log,
        [
          'willExit third',
          'exit third',
          'didEnter parent',
          'didEnter parent.child',
          'didExit third',
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'didEnter other',
          'didExit parent.child',
          'didExit parent',
        ],
        'the first navigation entered its routes, and the second one exited them'
      );
      assert.strictEqual(
        this.routerService.currentRouteName,
        'other',
        'the second route is current'
      );
      assert.strictEqual(this.routerService.currentURL, '/other', 'the URL is the second one');
      assert.strictEqual(this.element.textContent, 'app:other', 'the second route rendered');
    }

    async ['@test a classic route whose setupController throws does not stop the navigation'](
      assert
    ) {
      this.addErrorAction();

      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('setupController classic');

      let outcome = await this.outcomeOfTransitionTo('classic');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'activate classic',
          'setupController classic',
          'didExit parent.child',
          'didExit parent',
          'error application (boom)',
        ],
        'the routes that were left exited once, then the error action was called'
      );
      assert.strictEqual(outcome, 'boom', 'nothing handled the error, so the transition rejected');
      assert.deepEqual(
        this.whereTheAppIs(),
        { text: 'app:', route: 'classic', url: '/classic' },
        'the classic route is current, where v7.4.2 would have gone back, and with no error substate it renders nothing'
      );

      this.log.length = 0;
      await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        ['resetController classic', 'deactivate classic', 'didEnter other'],
        'the classic route exits once'
      );
    }

    async ['@test a hook that throws after the first exit enters the error substate once the navigation has completed'](
      assert
    ) {
      this.addErrorAction();
      this.addErrorSubstate();

      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('setupController classic');

      let outcome = await this.outcomeOfTransitionTo('classic');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'activate classic',
          'setupController classic',
          'didExit parent.child',
          'didExit parent',
          'error application (boom)',
          'resetController classic',
          'deactivate classic',
          'activate error',
        ],
        'the navigation completed, then the error substate replaced the classic route'
      );
      assert.strictEqual(outcome, 'completed', 'the error substate handled the error');
      assert.deepEqual(
        this.whereTheAppIs(),
        { text: 'app:error:boom', route: 'error', url: '/classic' },
        'the error substate is shown under the new URL'
      );

      this.log.length = 0;
      await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        ['deactivate error', 'didEnter other'],
        'only the error substate exits when the app leaves'
      );
    }

    async ['@test the error event reaches the classic routes when the new route is not classic'](
      assert
    ) {
      this.addErrorAction();
      this.addErrorSubstate();

      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('exit parent');

      let outcome = await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'didEnter other',
          'didExit parent.child',
          'didExit parent',
          'error application (boom)',
          'willExit other',
          'exit other',
          'activate error',
          'didExit other',
        ],
        'the navigation completed, then the error substate replaced the new route'
      );
      assert.strictEqual(outcome, 'completed', 'the error substate handled the error');
      assert.deepEqual(
        this.whereTheAppIs(),
        { text: 'app:error:boom', route: 'error', url: '/other' },
        'the error substate is shown under the new URL'
      );

      this.log.length = 0;
      await this.outcomeOfTransitionTo('third');

      assert.deepEqual(
        this.log,
        ['deactivate error', 'didEnter third'],
        'the new route does not exit a second time'
      );
    }

    async ['@test an error action that redirects after a hook throws takes the app to its route'](
      assert
    ) {
      this.addErrorAction(() => {
        this.log.push('redirect to third');
        this.routerService.transitionTo('third');
        return false;
      });
      this.addErrorSubstate();

      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('setupController classic');

      let outcome = await this.outcomeOfTransitionTo('classic');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'activate classic',
          'setupController classic',
          'didExit parent.child',
          'didExit parent',
          'error application (boom)',
          'redirect to third',
          'resetController classic',
          'deactivate classic',
          'didEnter third',
        ],
        'the error substate was not entered, and the classic route exited once'
      );
      assert.strictEqual(outcome, 'completed', 'the error action handled the error');
      assert.deepEqual(
        this.whereTheAppIs(),
        { text: 'app:third', route: 'third', url: '/third' },
        'the app is on the route the action went to'
      );
    }

    async ['@test a route that is not classic whose enter rejects enters the classic error substate'](
      assert
    ) {
      this.addErrorAction();
      this.addErrorSubstate();

      await this.visit('/third');
      this.log.length = 0;
      this.behaviours['enter other'] = () => reject(new Error('boom'));

      let outcome = await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        [
          'error application (boom)',
          'willExit third',
          'exit third',
          'activate error',
          'didExit third',
        ],
        'the error action was called, and the error substate replaced the old route'
      );
      assert.strictEqual(outcome, 'completed', 'the error substate handled the error');
      assert.deepEqual(
        this.whereTheAppIs(),
        { text: 'app:error:boom', route: 'error', url: '/third' },
        'the error substate is shown under the old URL'
      );
    }

    async ['@test the error substate of the nearest classic route above a route that is not classic is used'](
      assert
    ) {
      this.addErrorAction();
      this.addErrorSubstate();
      this.add('template:holder.error', precompileTemplate('holder-error:{{@model.message}}'));

      await this.visit('/third');
      this.log.length = 0;
      this.behaviours['enter holder.plain'] = () => reject(new Error('boom'));

      let outcome = await this.outcomeOfTransitionTo('holder.plain');

      assert.deepEqual(
        this.log,
        ['error application (boom)', 'willExit third', 'exit third', 'didExit third'],
        'the error action was called, and the old route exited for the substate'
      );
      assert.strictEqual(outcome, 'completed', 'the error substate handled the error');
      assert.deepEqual(
        this.whereTheAppIs(),
        { text: 'app:holder:holder-error:boom', route: 'holder.error', url: '/third' },
        'the substate of the classic parent is shown'
      );
    }

    async ['@test a didTransition action that throws does not stop the navigation'](assert) {
      let test = this;
      this.add(
        'route:application',
        class extends Route {
          @action
          didTransition() {
            test.log.push('didTransition application');
            test.behaviours['didTransition application']?.();
            return true;
          }

          @action
          error(error) {
            test.log.push(`error application (${error.message})`);
            return true;
          }
        }
      );

      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('didTransition application');
      let changed = [];
      this.routerService.on('routeDidChange', (transition) => changed.push(transition.to?.name));

      let outcome = await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'didEnter other',
          'didExit parent.child',
          'didExit parent',
          'didTransition application',
          'error application (boom)',
        ],
        'every hook ran, then the error action was called'
      );
      assert.strictEqual(outcome, 'boom', 'the transition rejected with the error');
      assert.deepEqual(changed, ['other'], 'routeDidChange fired for the new route');
      assert.strictEqual(this.routerService.currentRouteName, 'other', 'the new route is current');
      assert.strictEqual(this.routerService.currentURL, '/other', 'the URL was updated');
      assert.strictEqual(this.element.textContent, 'app:other', 'the new route rendered');
    }

    async ['@test an abort after routes have exited does not stop the navigation'](assert) {
      await this.visit('/third');
      this.log.length = 0;

      let transition;
      this.behaviours['didEnter parent'] = () => {
        delete this.behaviours['didEnter parent'];
        transition.abort();
      };

      transition = this.routerService.transitionTo('parent.child');
      let outcome = await this.outcomeOf(transition);

      assert.deepEqual(
        this.log,
        [
          'willExit third',
          'exit third',
          'didEnter parent',
          'didEnter parent.child',
          'didExit third',
        ],
        'every hook ran'
      );
      assert.strictEqual(outcome, 'TransitionAborted', 'the transition rejected as aborted');
      assert.strictEqual(
        this.routerService.currentRouteName,
        'parent.child',
        'the new route is current'
      );
      assert.strictEqual(this.routerService.currentURL, '/parent/child', 'the URL was updated');
      assert.strictEqual(this.element.textContent, 'app:parent:child', 'the new routes rendered');

      this.log.length = 0;
      await this.outcomeOfTransitionTo('other');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'didEnter other',
          'didExit parent.child',
          'didExit parent',
        ],
        'the routes that were entered exit once'
      );
    }

    async ['@test a classic route that aborts in setupController does not stop the navigation'](
      assert
    ) {
      await this.visit('/parent/child');
      this.log.length = 0;
      this.behaviours['setupController classic'] = (transition) => {
        delete this.behaviours['setupController classic'];
        transition.abort();
      };

      let outcome = await this.outcomeOfTransitionTo('classic');

      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'activate classic',
          'setupController classic',
          'didExit parent.child',
          'didExit parent',
        ],
        'every hook ran'
      );
      assert.strictEqual(outcome, 'TransitionAborted', 'the transition rejected as aborted');
      assert.strictEqual(this.routerService.currentRouteName, 'classic', 'the route is current');
      assert.strictEqual(this.routerService.currentURL, '/classic', 'the URL was updated');
      assert.strictEqual(this.element.textContent, 'app:classic', 'the route rendered');
    }

    async ['@test a classic route that redirects from activate is still set up'](assert) {
      await this.visit('/parent/child');
      this.log.length = 0;
      this.behaviours['activate classic'] = () => {
        delete this.behaviours['activate classic'];
        this.routerService.transitionTo('other');
      };

      let outcome = await this.outcomeOfTransitionTo('classic');

      assert.strictEqual(outcome, 'TransitionAborted', 'the first transition was aborted');
      assert.deepEqual(
        this.log,
        [
          'willExit parent.child',
          'willExit parent',
          'exit parent.child',
          'exit parent',
          'activate classic',
          'setupController classic',
          'didExit parent.child',
          'didExit parent',
          'resetController classic',
          'deactivate classic',
          'didEnter other',
        ],
        'the route was set up, and exited once when the redirect left it'
      );
      assert.strictEqual(this.routerService.currentRouteName, 'other', 'the redirect completed');
      assert.strictEqual(this.element.textContent, 'app:other', 'its route rendered');
    }

    async ['@test a classic route whose activate threw can still be left'](assert) {
      await this.visit('/parent/child');
      this.log.length = 0;
      this.throwOnceIn('activate classic');

      let outcome = await this.outcomeOfTransitionTo('classic');

      assert.strictEqual(outcome, 'boom', 'the transition rejected with the error');
      assert.strictEqual(
        this.routerService.currentRouteName,
        'classic',
        'the route counts as entered'
      );

      this.log.length = 0;
      outcome = await this.outcomeOfTransitionTo('other');

      assert.strictEqual(outcome, 'completed', 'leaving the route does not throw');
      assert.deepEqual(
        this.log,
        ['deactivate classic', 'didEnter other'],
        'the route is deactivated, and not reset, because it was never set up'
      );
    }
  }
);
