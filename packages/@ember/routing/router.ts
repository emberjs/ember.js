import { privatize as P } from '@ember/-internals/container/lib/registry';
import type { BootEnvironment } from '@ember/engine/instance';
import { OutletState } from '@ember/-internals/routing/route-managers/outlet-state';
import { notifyPropertyChange } from '@ember/-internals/metal/lib/property_events';
import { tracked } from '@ember/-internals/metal/lib/tracked';
import { consumeTag } from '@glimmer/validator/lib/tracking';
import { tagFor } from '@glimmer/validator/lib/meta';
import type Owner from '@ember/owner';
import { getOwner } from '@ember/owner';
import { setOwner } from '@ember/-internals/owner';
import { getRouteManager } from '@ember/-internals/routing/route-managers/registry';
import type { RouteManager } from '@ember/-internals/routing/route-managers/api';
import type { RouteManagement } from 'router_js';
import { hasClassicInterop } from '@ember/-internals/routing/route-managers/api';
import { default as BucketCache } from './lib/cache';
import { default as DSL, type DSLCallback } from './lib/dsl';
import RouterState from './lib/router_state';
import type { EngineInfo, EngineRouteInfo } from './lib/engines';
import {
  calculateCacheKey,
  extractRouteArgs,
  getActiveTargetName,
  queryParamType,
  resemblesURL,
} from './lib/utils';
import type { RouteArgs, RouteOptions } from './lib/utils';
import type {
  default as EmberLocation,
  Registry as LocationRegistry,
} from '@ember/routing/location';
import type RouterService from '@ember/routing/router-service';
import EmberObject from '@ember/object';
import Evented from '@ember/object/evented';
import { queryParamArray } from '@ember/-internals/routing/route-managers/classic/query-params';
import { assert, info } from '@ember/debug';
import { once, run, schedule } from '@ember/runloop';
import {
  associateDestroyableChild,
  isDestroyed,
  isDestroying,
  registerDestructor,
} from '@glimmer/destroyable';
import { DEBUG } from '@glimmer/env';
import {
  type default as Route,
  type QueryParam,
  type QueryParamMeta,
  type ModelFor,
  defaultSerialize,
  getFullQueryParams,
  hasDefaultSerialize,
} from '@ember/routing/route';
import type {
  InternalRouteInfo,
  RouteInfo,
  RouteInfoWithAttributes,
  Transition,
  TransitionError,
  TransitionState,
} from 'router_js';
import Router, { logAbort, STATE_SYMBOL } from 'router_js';
import EngineInstance from '@ember/engine/instance';
import type { QueryParams } from 'route-recognizer';
import type { AnyFn, MethodNamesOf, OmitFirst } from '@ember/-internals/utility-types';
import type ApplicationInstance from '@ember/application/instance';
import {
  RootOutlet,
  type UpdatableOutletRootState,
  createRootOutletState,
} from '@ember/-internals/routing/route-managers/root-outlet';
import { sendEvent } from '@ember/-internals/metal/lib/events';
import { meta as metaFor } from '@ember/-internals/meta/lib/meta';
import {
  eventedOn,
  eventedOne,
  eventedTrigger,
  eventedOff,
  eventedHas,
} from '@ember/-internals/metal/lib/evented-methods';

/**
@module @ember/routing/router
*/

function defaultDidTransition(this: EmberRouter, infos: InternalRouteInfo[]) {
  updatePaths(this);

  if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
    notifyPropertyChange(this, 'url');
  }
  this.currentState = this.targetState;

  if (DEBUG) {
    // @ts-expect-error namespace isn't public
    if (this.namespace.LOG_TRANSITIONS) {
      // eslint-disable-next-line no-console
      console.log(`Transitioned into '${EmberRouter._routePath(infos)}'`);
    }
  }
}

function defaultWillTransition(
  this: EmberRouter,
  oldInfos: InternalRouteInfo[],
  newInfos: InternalRouteInfo[]
) {
  if (DEBUG) {
    // @ts-expect-error namespace isn't public
    if (this.namespace.LOG_TRANSITIONS) {
      // eslint-disable-next-line no-console
      console.log(
        `Preparing to transition from '${EmberRouter._routePath(
          oldInfos
        )}' to '${EmberRouter._routePath(newInfos)}'`
      );
    }
  }
}

let freezeRouteInfo: Function;
if (DEBUG) {
  freezeRouteInfo = (transition: Transition) => {
    if (transition.from !== null && !Object.isFrozen(transition.from)) {
      Object.freeze(transition.from);
    }

    if (transition.to !== null && !Object.isFrozen(transition.to)) {
      Object.freeze(transition.to);
    }
  };
}

// `QueryParam` now lives in `@ember/routing/route`. It was historically
// exported from `@ember/routing/router`, so re-export it here to preserve that
// published deep-import path.
export type { QueryParam };

function K(this: Router) {
  return this;
}

const { slice } = Array.prototype;

function teardownRouter(router: EmberRouter) {
  router._updatableRootOutletState = null;

  router.reset();

  let instances = router._engineInstances;
  for (let name in instances) {
    let instanceMap = instances[name];
    assert('has instanceMap', instanceMap);
    for (let id in instanceMap) {
      let instance: EngineInstance | undefined = instanceMap[id];
      assert('has instance', instance);
      run(instance, 'destroy');
    }
  }
}

/** Prototype values, so that subclasses can override them. */
const ROUTER_DEFAULTS = {
  didTransition: defaultDidTransition,
  willTransition: defaultWillTransition,
  rootURL: '/',
  location: 'hash',
};

/** The plain `EmberRouter` of the `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` build has none of these. */
const CLASSIC_ROUTER_DEFAULTS = {
  willDestroy(this: EmberRouter) {
    teardownRouter(this);
  },
};

/**
  The base class of `EmberRouter` when the `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` build
  flag is set. It extends no other class.

  The container destroys the router with `@ember/destroyable`. Teardown in
  subclasses goes in a destructor that `registerDestructor` adds.
*/
class PlainRouterBase {
  /** The container creates instances only through `create`. */
  static create<T extends PlainRouterBase>(this: new (owner?: Owner) => T, props?: object): T {
    assert(
      `Router.create() ignores properties when UNSTABLE_EMBER_DROP_CLASSIC_FEATURES is set. Set ${props === undefined ? '' : Object.keys(props).join(', ')} in a subclass instead.`,
      props === undefined || Object.keys(props).length === 0
    );

    return new this(props === undefined ? undefined : getOwner(props));
  }

  constructor(owner?: Owner) {
    if (owner !== undefined) {
      setOwner(this, owner);
    }
  }
}

const RouterBase = (
  import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES ? PlainRouterBase : EmberObject
) as typeof EmberObject;

/**
  The `EmberRouter` class manages the application state and URLs. Refer to
  the [routing guide](https://guides.emberjs.com/release/routing/) for documentation.

  @class EmberRouter
  @extends EmberObject
  @uses Evented
  @public
*/
class EmberRouter extends RouterBase {
  static {
    if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
      Object.assign(this.prototype, ROUTER_DEFAULTS);
    } else {
      // The deprecated Evented mixin is no longer applied, but instances still
      // provide its methods, so `Evented.detect` must keep returning true.
      metaFor(this.prototype).addMixin(Evented);
      this.reopen(ROUTER_DEFAULTS, CLASSIC_ROUTER_DEFAULTS);
    }
  }

  /**
   Represents the URL of the root of the application, often '/'. This prefix is
    assumed on all routes defined on this router.

    @property rootURL
    @default '/'
    @public
  */
  // Set with reopen to allow overriding via extend
  declare rootURL: string;

  /**
   The `location` property determines the type of URL's that your
    application will use.

    The following location types are currently available:

    * `history` - use the browser's history API to make the URLs look just like any standard URL
    * `hash` - use `#` to separate the server part of the URL from the Ember part: `/blog/#/posts/new`
    * `none` - do not store the Ember URL in the actual browser URL (mainly used for testing)

    This value is defaulted to `history` by the `locationType` setting of `/config/environment.js`

    @property location
    @default 'hash'
    @see {Location}
    @public
  */
  // Set with reopen to allow overriding via extend
  declare location: (keyof LocationRegistry & string) | EmberLocation;

  /**
    The URL for the first transition. When it is not set, the router asks the
    location for the URL.
  */
  declare initialURL?: string;

  _routerMicrolib!: Router;
  _didSetupRouter = false;
  _initialTransitionStarted = false;

  // These three change only when they get a new value. A tracked property
  // otherwise counts as changed every time it is assigned, and the router
  // assigns them at the end of every transition. Up to v7.4.2 they were written
  // with `set`, which reports a change only for a new value. So a template that
  // reads the current route or URL does not render again when a transition ends
  // on the route and URL it started from.
  @tracked({ equals: Object.is }) currentURL: string | null = null;
  @tracked({ equals: Object.is }) currentRouteName: string | null = null;
  @tracked({ equals: Object.is }) currentPath: string | null = null;
  @tracked currentRoute: RouteInfo | RouteInfoWithAttributes | null = null;

  _qpCache: Record<string, { qps: QueryParam[]; map: QueryParamMeta['map'] }> = Object.create(null);

  // Set of QueryParam['urlKey']
  _qpUpdates: Set<string> = new Set();
  _queuedQPChanges: Record<string, unknown> = {};

  _bucketCache: BucketCache;
  _updatableRootOutletState: UpdatableOutletRootState | null = null;
  _handledErrors = new Set();
  _engineInstances: Record<string, Record<string, EngineInstance>> = Object.create(null);
  _engineInfoByRoute = Object.create(null);
  _routerService: RouterService;

  // Per-owner caches for the manager-driven route lookup path. Route
  // management ({manager, bucket} pairs) is keyed by owner first so that
  // engine routes (which can reuse local names) stay isolated; a cache hit
  // skips factory resolution entirely. Manager instances are similarly keyed first
  // by owner, then by the factory function that produced them, so that
  // routes sharing a factory share one manager within a given owner.
  #routeManagement = new WeakMap<Owner, Map<string, RouteManagement>>();
  #routeManagerInstances = new WeakMap<Owner, WeakMap<object, RouteManager>>();

  #inaccessibleByURL = new Map<string, boolean>();

  private namespace: any;

  // Begin Evented
  on<Target>(
    name: string,
    target: Target,
    method: string | ((this: Target, ...args: any[]) => void)
  ): this;
  on(name: string, method: ((...args: any[]) => void) | string): this;
  on(name: string, target: any, method?: any) {
    eventedOn(this, name, target, method);
    return this;
  }

  one<Target>(
    name: string,
    target: Target,
    method: string | ((this: Target, ...args: any[]) => void)
  ): this;
  one(name: string, method: string | ((...args: any[]) => void)): this;
  one(name: string, target: any, method?: any) {
    eventedOne(this, name, target, method);
    return this;
  }

  trigger(name: string, ...args: any[]): void {
    eventedTrigger(this, name, args);
  }

  off<Target>(
    name: string,
    target: Target,
    method: string | ((this: Target, ...args: any[]) => void)
  ): this;
  off(name: string, method: string | ((...args: any[]) => void)): this;
  off(name: string, target: any, method?: any) {
    eventedOff(this, name, target, method);
    return this;
  }

  has(name: string): boolean {
    return eventedHas(this, name);
  }
  // End Evented

  // Set with reopenClass
  private static dslCallbacks?: DSLCallback[];

  /**
    The `Router.map` function allows you to define mappings from URLs to routes
    in your application. These mappings are defined within the
    supplied callback function using `this.route`.

    The first parameter is the name of the route which is used by default as the
    path name as well.

    The second parameter is the optional options hash. Available options are:

      * `path`: allows you to provide your own path as well as mark dynamic
        segments.
      * `resetNamespace`: false by default; when nesting routes, ember will
        combine the route names to form the fully-qualified route name, which is
        used with `{{link-to}}` or manually transitioning to routes. Setting
        `resetNamespace: true` will cause the route not to inherit from its
        parent route's names. This is handy for preventing extremely long route names.
        Keep in mind that the actual URL path behavior is still retained.

    The third parameter is a function, which can be used to nest routes.
    Nested routes, by default, will have the parent route tree's route name and
    path prepended to it's own.

    ```app/router.js
    Router.map(function(){
      this.route('post', { path: '/post/:post_id' }, function() {
        this.route('edit');
        this.route('comments', { resetNamespace: true }, function() {
          this.route('new');
        });
      });
    });
    ```

    @method map
    @param callback
    @public
  */
  static map(callback: DSLCallback) {
    if (!this.dslCallbacks) {
      this.dslCallbacks = [];
      if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
        // FIXME: Can we remove this?
        this.reopenClass({ dslCallbacks: this.dslCallbacks });
      }
    }

    this.dslCallbacks.push(callback);

    return this;
  }

  static _routePath(routeInfos: InternalRouteInfo[]) {
    let path: string[] = [];

    // We have to handle coalescing resource names that
    // are prefixed with their parent's names, e.g.
    // ['foo', 'foo.bar.baz'] => 'foo.bar.baz', not 'foo.foo.bar.baz'

    function intersectionMatches(a1: string[], a2: string[]) {
      for (let i = 0; i < a1.length; ++i) {
        if (a1[i] !== a2[i]) {
          return false;
        }
      }
      return true;
    }

    let name, nameParts, oldNameParts;
    for (let i = 1; i < routeInfos.length; i++) {
      let routeInfo = routeInfos[i];
      assert('has routeInfo', routeInfo);
      name = routeInfo.name;
      nameParts = name.split('.');
      oldNameParts = slice.call(path);

      while (oldNameParts.length) {
        if (intersectionMatches(oldNameParts, nameParts)) {
          break;
        }
        oldNameParts.shift();
      }

      path.push(...nameParts.slice(oldNameParts.length));
    }

    return path.join('.');
  }

  // Note that owner is actually required in this scenario, but since it is strictly
  // optional in other contexts trying to make it required here confuses TS.
  constructor(owner?: Owner) {
    super(owner);

    assert('BUG: Missing owner', owner);

    this._resetQueuedQueryParameterChanges();
    this.namespace = owner.lookup('application:main');

    let bucketCache = owner.lookup(P`-bucket-cache:main`);
    assert('BUG: BucketCache should always be present', bucketCache instanceof BucketCache);
    this._bucketCache = bucketCache;

    let routerService = owner.lookup('service:router') as RouterService | undefined;
    assert('BUG: RouterService should always be present', routerService !== undefined);
    this._routerService = routerService;

    if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
      registerDestructor(this, () => teardownRouter(this));
    }
  }

  /**
    Returns the `Route` instance for `name`, creating it through the route
    manager registered against the route class on first access. Subsequent
    calls return the same instance without re-running factory resolution.

    Engine routes are resolved by their fully-qualified name via
    `_engineInfoByRoute`.

    @private
   */
  getRoute(name: string): RouteManagement | undefined {
    // Guard against a stringified `undefined` route name: without this, the
    // auto-generation path below would happily register and hand back a junk
    // `route:undefined`.
    if (name === 'undefined') {
      return undefined;
    }

    assert('Name should not start with "route:"', !name.startsWith('route:'));

    let mainOwner = getOwner(this);
    assert('Router is unexpectedly missing an owner', mainOwner);

    let routeOwner: Owner = mainOwner;
    let routeName = name;

    const engineInfo = this._engineInfoByRoute[routeName];
    if (engineInfo) {
      routeOwner = this._getEngineInstance(engineInfo);
      routeName = engineInfo.localFullName;
    }

    let ownerRouteManagement = this.#routeManagement.get(routeOwner);
    if (!ownerRouteManagement) {
      ownerRouteManagement = new Map();
      this.#routeManagement.set(routeOwner, ownerRouteManagement);
    }

    let managed = ownerRouteManagement.get(routeName);

    if (managed === undefined) {
      const fullRouteName = `route:${routeName}` as const;
      let factoryManager = routeOwner.factoryFor(fullRouteName);
      if (!factoryManager) {
        // Auto-generate a default route if none is registered.
        // SAFETY: configured in commonSetupRegistry in @ember/application/lib.
        let DefaultRoute: any = routeOwner.factoryFor('route:basic')!.class;
        routeOwner.register(fullRouteName, class extends DefaultRoute {});
        factoryManager = routeOwner.factoryFor(fullRouteName);

        if (DEBUG) {
          if (this.namespace.LOG_ACTIVE_GENERATION) {
            info(`generated -> ${fullRouteName}`, { fullName: fullRouteName });
          }
        }
      }

      assert('BUG: Missing factory for route', factoryManager);
      const RouteClass = factoryManager.class as object;

      // Engine routes serialize with the engine's `serializeMethod`, so a route's
      // own `serialize` would be ignored. A route from another manager may not
      // have one at all.
      const prototype = (RouteClass as any).prototype;
      if (
        routeOwner !== mainOwner &&
        prototype?.serialize !== undefined &&
        !hasDefaultSerialize(prototype)
      ) {
        throw new Error('Defining a custom serialize method on an Engine route is not supported.');
      }

      const managerFactory = getRouteManager(RouteClass);
      assert(
        `No route manager is registered for route '${routeName}'. ` +
          `Use \`setRouteManager\` to associate a manager with the route class.`,
        managerFactory !== undefined
      );

      let ownerManagers = this.#routeManagerInstances.get(routeOwner);
      if (!ownerManagers) {
        ownerManagers = new WeakMap();
        this.#routeManagerInstances.set(routeOwner, ownerManagers);
      }
      let manager = ownerManagers.get(managerFactory);
      if (manager === undefined) {
        manager = managerFactory(routeOwner);
        ownerManagers.set(managerFactory, manager);
      }

      const bucket = manager.createRoute(RouteClass, { name: routeName });

      const destroyable = manager.getDestroyable(bucket);
      if (destroyable !== null) {
        associateDestroyableChild(routeOwner, destroyable);
      }

      managed = { manager, bucket };
      ownerRouteManagement.set(routeName, managed);
    }

    if (hasClassicInterop(managed.manager)) {
      this.#inaccessibleByURL.set(name, managed.manager.isInaccessibleByURL(managed.bucket));
    }

    return managed;
  }

  isRouteInaccessibleByURL(name: string): boolean {
    return this.#inaccessibleByURL.get(name) ?? false;
  }

  _initRouterJs(): void {
    let location = this.location as EmberLocation;
    let router = this;
    const owner = getOwner(this);
    assert('Router is unexpectedly missing an owner', owner);

    class PrivateRouter extends Router {
      getRoute(name: string) {
        // All route instantiation, manager dispatch, and engine-owner
        // resolution lives on EmberRouter.getRoute. This wrapper just
        // delegates.
        const management = router.getRoute(name);
        assert(`Expected to find route '${name}'`, management !== undefined);
        return management;
      }

      isRouteInaccessibleByURL(name: string) {
        return router.isRouteInaccessibleByURL(name);
      }

      getSerializer(name: string) {
        let engineInfo = router._engineInfoByRoute[name];

        // If this is not an Engine route, we fall back to the handler for serialization
        if (!engineInfo) {
          return;
        }

        return engineInfo.serializeMethod || defaultSerialize;
      }

      updateURL(path: string) {
        once(() => {
          location.setURL(path);
          router.currentURL = path;
        });
      }

      // TODO: merge into routeDidChange
      didTransition(infos: InternalRouteInfo[]) {
        assert(
          'You attempted to override the "didTransition" method which has been deprecated. Please inject the router service and listen to the "routeDidChange" event.',
          router.didTransition === defaultDidTransition
        );
        router.didTransition(infos);
      }

      // TODO: merge into routeWillChange
      willTransition(oldInfos: InternalRouteInfo[], newInfos: InternalRouteInfo[]) {
        assert(
          'You attempted to override the "willTransition" method which has been deprecated. Please inject the router service and listen to the "routeWillChange" event.',
          router.willTransition === defaultWillTransition
        );
        router.willTransition(oldInfos, newInfos);
      }

      triggerEvent<N extends MethodNamesOf<typeof defaultActionHandlers>>(
        routeInfos: InternalRouteInfo[],
        ignoreFailure: boolean,
        name: N,
        args: OmitFirst<Parameters<(typeof defaultActionHandlers)[N]>>
      ) {
        return triggerEvent.bind(router)(routeInfos, ignoreFailure, name, args);
      }

      routeWillChange(transition: Transition) {
        sendEvent(router, 'routeWillChange', [transition]);

        if (DEBUG) {
          freezeRouteInfo(transition);
        }
        router._routerService.trigger('routeWillChange', transition);

        // in case of intermediate transition we update the current route
        // to make router.currentRoute.name consistent with router.currentRouteName
        // see https://github.com/emberjs/ember.js/issues/19449
        if (transition.isIntermediate) {
          router.currentRoute = transition.to!;
        }
      }

      routeDidChange(transition: Transition) {
        router.currentRoute = transition.to!;
        once(() => {
          sendEvent(router, 'routeDidChange', [transition]);

          if (DEBUG) {
            freezeRouteInfo(transition);
          }
          router._routerService.trigger('routeDidChange', transition);
        });
      }

      transitionDidError(error: TransitionError, transition: Transition) {
        if (error.wasAborted || transition.isAborted) {
          // If the error was a transition error or the transition aborted
          // log the abort.
          return logAbort(transition);
        } else {
          // Otherwise trigger the "error" event to attempt an intermediate
          // transition into an error substate
          triggerClassicErrorEvent(transition, error.error, error.bucket);
          if (router._isErrorHandled(error.error)) {
            // If we handled the error with a substate just roll the state back on
            // the transition and send the "routeDidChange" event for landing on
            // the error substate and return the error.
            transition.rollback();
            this.routeDidChange(transition);
            return error.error;
          } else {
            // If it was not handled, abort the transition completely and return
            // the error.
            transition.abort();
            return error.error;
          }
        }
      }

      replaceURL(url: string) {
        if (location.replaceURL) {
          let doReplaceURL = () => {
            location.replaceURL!(url);
            router.currentURL = url;
          };
          once(doReplaceURL);
        } else {
          this.updateURL(url);
        }
      }

      // The manager-driven transition lifecycle (onTransitionSettled and
      // friends) is inherited from the base router_js Router; only the
      // Ember-specific hooks are provided here.

      protected override isRouterDestroyed(): boolean {
        return isDestroying(router) || isDestroyed(router);
      }

      protected override scheduleOutletUpdate(): void {
        once(router as any, '_setOutlets');
      }

      // As in v7.4.2, a hook that throws while classic routes are exited and
      // set up fires the `error` event, with the transition's leaf route as
      // the route the error came from, and the transition is then aborted.
      protected override settleDidError(error: unknown, transition: Transition): void {
        let routeInfos = transition[STATE_SYMBOL]?.routeInfos;
        triggerClassicErrorEvent(transition, error, routeInfos?.[routeInfos.length - 1]?.bucket);
        transition.abort();
      }

      // By the new rules the navigation has completed, so the `error`
      // event fires from the new routes and nothing is aborted.
      protected override completedNavigationDidError(error: unknown, transition: Transition): void {
        let routeInfos = transition[STATE_SYMBOL]?.routeInfos;
        triggerClassicErrorEvent(transition, error, routeInfos?.[routeInfos.length - 1]?.bucket);
      }

      protected override reportSubstateInvokableError(
        routeInfo: InternalRouteInfo,
        error: unknown
      ): void {
        logError(error, `Error while loading the invokable for route: ${routeInfo.name}`);
      }
    }

    let routerMicrolib = (this._routerMicrolib = new PrivateRouter());

    let dslCallbacks = (this.constructor as any).dslCallbacks || [K];
    let dsl = this._buildDSL();

    dsl.route(
      'application',
      { path: '/', resetNamespace: true, overrideNameAssertion: true },
      function () {
        for (let i = 0; i < dslCallbacks.length; i++) {
          dslCallbacks[i].call(this);
        }
      }
    );

    if (DEBUG) {
      if (this.namespace.LOG_TRANSITIONS_INTERNAL) {
        routerMicrolib.log = console.log.bind(console); // eslint-disable-line no-console
      }
    }

    routerMicrolib.map(dsl.generate());
  }

  _buildDSL(): DSL {
    let enableLoadingSubstates = this._hasModuleBasedResolver();
    let router = this;
    const owner = getOwner(this);
    assert('Router is unexpectedly missing an owner', owner);
    let options = {
      enableLoadingSubstates,
      resolveRouteMap(name: string) {
        return owner.factoryFor(`route-map:${name}`)!;
      },
      addRouteForEngine(name: string, engineInfo: EngineRouteInfo) {
        if (!router._engineInfoByRoute[name]) {
          router._engineInfoByRoute[name] = engineInfo;
        }
      },
    };

    return new DSL(null, options);
  }

  /*
    Resets all pending query parameter changes.
    Called after transitioning to a new route
    based on query parameter changes.
  */
  _resetQueuedQueryParameterChanges() {
    this._queuedQPChanges = {};
  }

  _hasModuleBasedResolver() {
    let owner = getOwner(this);
    assert('Router is unexpectedly missing an owner', owner);
    let application = (owner as { application?: any }).application;
    return Boolean(application?.__registry__?.resolver?.moduleBasedResolver);
  }

  /**
    Initializes the current router instance and sets up the change handling
    event listeners used by the instances `location` implementation.

    A property named `initialURL` will be used to determine the initial URL.
    If no value is found `/` will be used.

    @method startRouting
    @private
  */
  startRouting() {
    if (this.setupRouter()) {
      let initialURL = this.initialURL;
      if (initialURL === undefined) {
        initialURL = (this.location as EmberLocation).getURL();
      }
      let initialTransition = this.handleURL(initialURL);
      if (initialTransition && initialTransition.error) {
        throw initialTransition.error;
      }
    }
  }

  setupRouter() {
    if (this._didSetupRouter) {
      return false;
    }
    this._didSetupRouter = true;
    this._setupLocation();

    let location = this.location as EmberLocation;

    // Allow the Location class to cancel the router setup while it refreshes
    // the page
    if (location.cancelRouterSetup) {
      return false;
    }

    this._initRouterJs();

    location.onUpdateURL((url: string) => {
      this.handleURL(url);
    });

    return true;
  }

  _setOutlets() {
    // This is triggered async during Route#willDestroy.
    // If the router is also being destroyed we do not want to
    // render another root outlet (and leak the renderer)
    if (isDestroying(this) || isDestroyed(this)) {
      return;
    }

    // Skip rendering when the application instance was booted with
    // `shouldRender: false`. The full transition lifecycle still runs
    // (resolve, controllers, models) but no DOM is created. Used by
    // `application.visit()` in non-rendering scenarios such as fastboot
    // prefetching or route-only unit tests. This is the single
    // `shouldRender` gate for the render path. (`environment` is also
    // reused by the toplevel-view creation below.)
    let environment = getOwner(this)?.lookup('-environment:main') as BootEnvironment | undefined;
    if (environment?.options?.shouldRender === false) {
      return;
    }

    // A route destroyed before its router is set up (one looked up in a unit
    // test, say) still schedules this.
    let routeInfos = this._routerMicrolib?.currentRouteInfos;
    if (!routeInfos) {
      return;
    }

    let root: OutletState | null = null;
    let parent: OutletState | null = null;
    let stillLoading: Promise<object>[] = [];

    for (let routeInfo of routeInfos) {
      let { manager, bucket } = routeInfo;
      assert('Expected active route to have a manager and bucket', manager && bucket);

      let state = new OutletState(manager, bucket, routeInfo);

      // A route's invokable is loaded when the route begins to enter, so it
      // is ready by now. A substate is put in place directly, so its invokable
      // may still be loading.
      let pending = state.pendingInvokable;
      if (pending !== undefined) {
        stillLoading.push(pending);
      }

      if (parent) {
        parent.outlets.main = state;
      } else {
        root = state;
      }

      parent = state;
    }

    // when a transitionTo happens after the validation phase
    // during the initial transition _setOutlets is called
    // when no routes are active. However, it will get called
    // again with the correct values during the next turn of
    // the runloop
    if (root === null) {
      return;
    }

    // Render once every level is ready, so that no level is missing from the
    // pass. Each promise's own `then` is used: the classic manager returns
    // RSVP promises, whose callbacks run inside the current run loop, so a
    // loading template still renders right away.
    if (stillLoading.length > 0) {
      let remaining = stillLoading.length;
      let settled = () => {
        remaining--;
        if (remaining === 0) {
          once(this, this._setOutlets);
        }
      };
      for (let pending of stillLoading) {
        pending.then(settled, settled);
      }
      return;
    }

    if (this._updatableRootOutletState) {
      this._updatableRootOutletState.set(root);
    } else {
      let owner = getOwner(this);
      assert('Router is unexpectedly missing an owner', owner);

      let application = owner.lookup('application:main') as Owner | undefined;
      assert('[BUG] unexpectedly missing `application:-main`', application !== undefined);

      assert('[BUG] unexpectedly missing `-environment:main`', environment !== undefined);

      let instance = owner.lookup('-application-instance:main') as ApplicationInstance;
      assert('[BUG] unexpectedly missing `-application-instance:main`', instance !== undefined);

      this._updatableRootOutletState = createRootOutletState(root);
      let rootOutlet = new RootOutlet(this._updatableRootOutletState);

      // The first render waits for the render queue, as every later render
      // does and as it did in v7.4.2. So on a first visit `routeDidChange` has
      // fired, and a redirect has replaced the URL, before anything renders.
      schedule('render', () => {
        if (this.isDestroying || this.isDestroyed) {
          return;
        }
        instance.renderRootComponent(rootOutlet);
      });
    }
  }

  handleURL(url: string) {
    // Until we have an ember-idiomatic way of accessing #hashes, we need to
    // remove it because router.js doesn't know how to handle it.
    let _url = url.split(/#(.+)?/)[0]!;
    return this._doURLTransition('handleURL', _url);
  }

  _doURLTransition<M extends 'handleURL' | 'transitionTo'>(routerJsMethod: M, url: string) {
    this._initialTransitionStarted = true;
    let transition = this._routerMicrolib[routerJsMethod](url || '/');
    didBeginTransition(transition, this);
    return transition;
  }

  /**
    Transition the application into another route. The route may
    be either a single route or route path:

    @method transitionTo
    @param {String} [name] the name of the route or a URL
    @param {...Object} models the model(s) or identifier(s) to be used while
      transitioning to the route.
    @param {Object} [options] optional hash with a queryParams property
      containing a mapping of query parameters
    @return {Transition} the transition object associated with this
      attempted transition
    @public
  */
  transitionTo(...args: RouteArgs): Transition {
    if (resemblesURL(args[0])) {
      assert(
        `A transition was attempted from '${this.currentRouteName}' to '${args[0]}' but the application instance has already been destroyed.`,
        !isDestroying(this) && !isDestroyed(this)
      );
      return this._doURLTransition('transitionTo', args[0]);
    }
    let { routeName, models, queryParams } = extractRouteArgs(args);
    assert(
      `A transition was attempted from '${this.currentRouteName}' to '${routeName}' but the application instance has already been destroyed.`,
      !isDestroying(this) && !isDestroyed(this)
    );
    return this._doTransition(routeName, models, queryParams);
  }

  intermediateTransitionTo(name: string, ...args: any[]) {
    this._routerMicrolib.intermediateTransitionTo(name, ...args);

    updatePaths(this);

    if (DEBUG) {
      let infos = this._routerMicrolib.currentRouteInfos;
      if (this.namespace.LOG_TRANSITIONS) {
        assert('expected infos to be set', infos);
        // eslint-disable-next-line no-console
        console.log(`Intermediate-transitioned into '${EmberRouter._routePath(infos)}'`);
      }
    }
  }

  /**
    Similar to `transitionTo`, but instead of adding the destination to the browser's URL history,
    it replaces the entry for the current route.
    When the user clicks the "back" button in the browser, there will be fewer steps.
    This is most commonly used to manage redirects in a way that does not cause confusing additions
    to the user's browsing history.

    @method replaceWith
    @param {String} [name] the name of the route or a URL
    @param {...Object} models the model(s) or identifier(s) to be used while
      transitioning to the route.
    @param {Object} [options] optional hash with a queryParams property
      containing a mapping of query parameters
    @return {Transition} the transition object associated with this
      attempted transition
    @public
  */
  replaceWith(...args: RouteArgs): Transition {
    return this.transitionTo(...args).method('replace');
  }

  generate(name: string, ...args: ModelFor<Route>[] | [...ModelFor<Route>[], RouteOptions]) {
    let url = this._routerMicrolib.generate(name, ...args);
    assert('expected non-string location', typeof this.location !== 'string');
    return this.location.formatURL(url);
  }

  /**
    Determines if the supplied route is currently active.

    @method isActive
    @param routeName
    @return {Boolean}
    @private
  */
  isActive(routeName: string) {
    return this._routerMicrolib.isActive(routeName);
  }

  /**
    An alternative form of `isActive` that doesn't require
    manual concatenation of the arguments into a single
    array.

    @method isActiveIntent
    @param routeName
    @param models
    @param queryParams
    @return {Boolean}
    @private
    @since 1.7.0
  */
  isActiveIntent(
    routeName: string,
    models: ModelFor<Route>[],
    queryParams: Record<string, unknown>
  ) {
    return this.currentState!.isActiveIntent(routeName, models, queryParams);
  }

  send(name: string, ...args: any[]) {
    /*name, context*/
    this._routerMicrolib.trigger(name, ...args);
  }

  /**
    Does this router instance have the given route.

    @method hasRoute
    @return {Boolean}
    @private
  */
  hasRoute(route: string) {
    return this._routerMicrolib.hasRoute(route);
  }

  /**
    Resets the state of the router by clearing the current route
    handlers and deactivating them.

    @private
    @method reset
   */
  reset() {
    this._didSetupRouter = false;
    this._initialTransitionStarted = false;
    if (this._routerMicrolib) {
      this._routerMicrolib.reset();
    }
  }

  /*
    Called when an active route's query parameter has changed.
    These changes are batched into a runloop run and trigger
    a single transition.
  */
  _activeQPChanged(queryParameterName: string, newValue: unknown) {
    this._queuedQPChanges[queryParameterName] = newValue;
    once(this, this._fireQueryParamTransition);
  }

  // The queryParameterName is QueryParam['urlKey']
  _updatingQPChanged(queryParameterName: string) {
    this._qpUpdates.add(queryParameterName);
  }

  /*
    Triggers a transition to a route based on query parameter changes.
    This is called once per runloop, to batch changes.

    e.g.

    if these methods are called in succession:
    this._activeQPChanged('foo', '10');
      // results in _queuedQPChanges = { foo: '10' }
    this._activeQPChanged('bar', false);
      // results in _queuedQPChanges = { foo: '10', bar: false }

    _queuedQPChanges will represent both of these changes
    and the transition using `transitionTo` will be triggered
    once.
  */
  _fireQueryParamTransition() {
    this.transitionTo({ queryParams: this._queuedQPChanges });
    this._resetQueuedQueryParameterChanges();
  }

  _setupLocation() {
    let location = this.location;
    let rootURL = this.rootURL;
    let owner = getOwner(this);
    assert('Router is unexpectedly missing an owner', owner);

    if ('string' === typeof location) {
      let resolvedLocation = owner.lookup(`location:${location}`);

      assert(`Could not resolve a location class at 'location:${location}'`, resolvedLocation);
      location = this.location = resolvedLocation;
    }

    if (location !== null && typeof location === 'object') {
      if (rootURL) {
        (location as { rootURL?: string }).rootURL = rootURL;
      }

      // ensure that initState is called AFTER the rootURL is set on
      // the location instance
      if (typeof location.initState === 'function') {
        location.initState();
      }
    }
  }

  /**
    Serializes the given query params according to their QP meta information.

    @private
    @method _serializeQueryParams
    @param {Arrray<RouteInfo>} routeInfos
    @param {Object} queryParams
    @return {Void}
  */
  _serializeQueryParams(
    routeInfos: InternalRouteInfo[],
    queryParams: Record<string, unknown>
  ): asserts queryParams is Record<string, string | null | undefined> {
    forEachQueryParam(
      this,
      routeInfos,
      queryParams,
      (key: string, value: unknown, qp: QueryParam | undefined) => {
        if (qp) {
          delete queryParams[key];
          let { manager, bucket } = managementForQueryParam(this, qp);
          queryParams[qp.urlKey] = manager.serializeQueryParam(bucket, value, qp.urlKey, qp.type);
        } else if (value === undefined) {
          return; // We don't serialize undefined values
        } else {
          queryParams[key] = this._serializeQueryParam(value, queryParamType(value));
        }
      }
    );
  }

  /**
    Serializes the value of a query parameter based on a type

    @private
    @method _serializeQueryParam
    @param {Object} value
    @param {String} type
  */
  _serializeQueryParam(value: unknown, type: string) {
    if (value === null || value === undefined) {
      return value;
    } else if (type === 'array') {
      return JSON.stringify(value);
    }

    return `${value}`;
  }

  /**
    Deserializes the given query params according to their QP meta information.

    @private
    @method _deserializeQueryParams
    @param {Array<RouteInfo>} routeInfos
    @param {Object} queryParams
    @return {Void}
  */
  _deserializeQueryParams(routeInfos: InternalRouteInfo[], queryParams: Record<string, unknown>) {
    forEachQueryParam(
      this,
      routeInfos,
      queryParams,
      (key: string, value: unknown, qp: QueryParam | undefined) => {
        // If we don't have QP meta info for a given key, then we do nothing
        // because all values will be treated as strings
        if (qp) {
          delete queryParams[key];
          let { manager, bucket } = managementForQueryParam(this, qp);
          queryParams[qp.prop] = manager.deserializeQueryParam(bucket, value, qp.urlKey, qp.type);
        }
      }
    );
  }

  /**
    Deserializes the value of a query parameter based on a default type

    @private
    @method _deserializeQueryParam
    @param {Object} value
    @param {String} defaultType
  */
  _deserializeQueryParam(value: unknown, defaultType: string) {
    if (value === null || value === undefined) {
      return value;
    } else if (defaultType === 'boolean') {
      return value === 'true';
    } else if (defaultType === 'number') {
      return Number(value).valueOf();
    } else if (defaultType === 'array') {
      return queryParamArray(deserializeArrayQueryParam(value));
    }
    return value;
  }

  /**
    Removes (prunes) any query params with default values from the given QP
    object. Default values are determined from the QP meta information per key.

    @private
    @method _pruneDefaultQueryParamValues
    @param {Array<RouteInfo>} routeInfos
    @param {Object} queryParams
    @return {Void}
  */
  _pruneDefaultQueryParamValues(
    routeInfos: InternalRouteInfo[],
    queryParams: Record<string, string | null | undefined>
  ) {
    let qps = this._queryParamsFor(routeInfos);
    for (let key in queryParams) {
      let qp = qps.map[key];
      if (qp && qp.serializedDefaultValue === queryParams[key]) {
        delete queryParams[key];
      }
    }
  }

  _doTransition(
    _targetRouteName: string | undefined,
    models: ModelFor<Route>[],
    _queryParams: Record<string, unknown>,
    _fromRouterService?: boolean
  ): Transition {
    let targetRouteName = _targetRouteName || getActiveTargetName(this._routerMicrolib);
    assert(
      `The route ${targetRouteName} was not found`,
      Boolean(targetRouteName) && this._routerMicrolib.hasRoute(targetRouteName)
    );

    this._initialTransitionStarted = true;

    let queryParams: Record<string, unknown> = {};

    this._processActiveTransitionQueryParams(targetRouteName, models, queryParams, _queryParams);

    Object.assign(queryParams, _queryParams);

    this._prepareQueryParams(targetRouteName, models, queryParams, Boolean(_fromRouterService));

    let transition = this._routerMicrolib.transitionTo(targetRouteName, ...models, { queryParams });

    didBeginTransition(transition, this);

    return transition;
  }

  _processActiveTransitionQueryParams(
    targetRouteName: string,
    models: ModelFor<Route>[],
    queryParams: Record<string, unknown>,
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    _queryParams: {}
  ) {
    // merge in any queryParams from the active transition which could include
    // queryParams from the url on initial load.
    if (!this._routerMicrolib.activeTransition) {
      return;
    }

    let unchangedQPs: Record<string, unknown> = {};
    let qpUpdates = this._qpUpdates;
    let params = getFullQueryParams(this, this._routerMicrolib.activeTransition[STATE_SYMBOL]);
    for (let key in params) {
      if (!qpUpdates.has(key)) {
        unchangedQPs[key] = params[key];
      }
    }

    // We need to fully scope queryParams so that we can create one object
    // that represents both passed-in queryParams and ones that aren't changed
    // from the active transition.
    this._fullyScopeQueryParams(targetRouteName, models, _queryParams);
    this._fullyScopeQueryParams(targetRouteName, models, unchangedQPs);
    Object.assign(queryParams, unchangedQPs);
  }

  /**
    Prepares the query params for a URL or Transition. Restores any undefined QP
    keys/values, serializes all values, and then prunes any default values.

    @private
    @method _prepareQueryParams
    @param {String} targetRouteName
    @param {Array<Object>} models
    @param {Object} queryParams
    @param {boolean} keepDefaultQueryParamValues
    @return {Void}
  */
  _prepareQueryParams(
    targetRouteName: string,
    models: ModelFor<Route>[],
    queryParams: Record<string, unknown>,
    _fromRouterService?: boolean
  ) {
    let state = calculatePostTransitionState(this, targetRouteName, models);
    this._hydrateUnsuppliedQueryParams(state, queryParams, Boolean(_fromRouterService));
    this._serializeQueryParams(state.routeInfos, queryParams);

    if (!_fromRouterService) {
      this._pruneDefaultQueryParamValues(state.routeInfos, queryParams);
    }
  }

  /**
    Returns the meta information for the query params of a given route. This
    will be overridden to allow support for lazy routes.

    @private
    @method _getQPMeta
    @param {RouteInfo} routeInfo
    @return {Object}
  */
  _getQPMeta(routeInfo: InternalRouteInfo) {
    let { manager, bucket } = routeInfo;
    if (manager === undefined || bucket === undefined || !hasClassicInterop(manager)) {
      return undefined;
    }
    // The manager contract types `qp()` as `unknown`. Having
    // confirmed classic interop, narrow it to the concrete type.
    return manager.qp(bucket) as QueryParamMeta;
  }

  /**
    Returns a merged query params meta object for a given set of routeInfos.
    Useful for knowing what query params are available for a given route hierarchy.

    @private
    @method _queryParamsFor
    @param {Array<RouteInfo>} routeInfos
    @return {Object}
   */
  _queryParamsFor(routeInfos: InternalRouteInfo[]) {
    let routeInfoLength = routeInfos.length;
    let leafRouteName = routeInfos[routeInfoLength - 1]!.name;
    let cached = this._qpCache[leafRouteName];
    if (cached !== undefined) {
      return cached;
    }

    let shouldCache = true;
    let map: QueryParamMeta['map'] = {};
    let qps = [];
    let qpsByUrlKey: Record<string, QueryParam> | null = DEBUG ? {} : null;
    let qpMeta;
    let urlKey;
    let qpOther;

    for (let routeInfo of routeInfos) {
      qpMeta = this._getQPMeta(routeInfo);

      if (!qpMeta) {
        shouldCache = false;
        continue;
      }

      // Loop over each QP to make sure we don't have any collisions by urlKey
      for (let qp of qpMeta.qps) {
        if (DEBUG) {
          urlKey = qp.urlKey;
          qpOther = qpsByUrlKey![urlKey];
          if (qpOther && qpOther.controllerName !== qp.controllerName) {
            assert(
              `You're not allowed to have more than one controller property map to the same query param key, but both \`${qpOther.scopedPropertyName}\` and \`${qp.scopedPropertyName}\` map to \`${urlKey}\`. You can fix this by mapping one of the controller properties to a different query param key via the \`as\` config option, e.g. \`${qpOther.prop}: { as: 'other-${qpOther.prop}' }\``,
              false
            );
          }
          qpsByUrlKey![urlKey] = qp;
        }

        qps.push(qp);
      }

      Object.assign(map, qpMeta.map);
    }

    let finalQPMeta = { qps, map };

    if (shouldCache) {
      this._qpCache[leafRouteName] = finalQPMeta;
    }

    return finalQPMeta;
  }

  /**
    Maps all query param keys to their fully scoped property name of the form
    `controllerName:propName`.

    @private
    @method _fullyScopeQueryParams
    @param {String} leafRouteName
    @param {Array<Object>} contexts
    @param {Object} queryParams
    @return {Void}
  */
  _fullyScopeQueryParams(
    leafRouteName: string,
    contexts: ModelFor<Route>[],
    queryParams: QueryParams
  ) {
    let state = calculatePostTransitionState(this, leafRouteName, contexts);
    let routeInfos = state.routeInfos;
    let qpMeta;
    for (let routeInfo of routeInfos) {
      qpMeta = this._getQPMeta(routeInfo);

      if (!qpMeta) {
        continue;
      }

      for (let qp of qpMeta.qps) {
        let presentProp =
          (qp.prop in queryParams && qp.prop) ||
          (qp.scopedPropertyName in queryParams && qp.scopedPropertyName) ||
          (qp.urlKey in queryParams && qp.urlKey);

        if (presentProp) {
          if (presentProp !== qp.scopedPropertyName) {
            queryParams[qp.scopedPropertyName] = queryParams[presentProp];
            delete queryParams[presentProp];
          }
        }
      }
    }
  }

  /**
    Hydrates (adds/restores) any query params that have pre-existing values into
    the given queryParams hash. This is what allows query params to be "sticky"
    and restore their last known values for their scope.

    @private
    @method _hydrateUnsuppliedQueryParams
    @param {TransitionState} state
    @param {Object} queryParams
    @return {Void}
  */
  _hydrateUnsuppliedQueryParams(
    state: TransitionState,
    queryParams: QueryParams,
    _fromRouterService: boolean
  ): void {
    let routeInfos = state.routeInfos;
    let appCache = this._bucketCache;
    let qpMeta;
    let qp;
    let presentProp;

    for (let routeInfo of routeInfos) {
      qpMeta = this._getQPMeta(routeInfo);

      if (!qpMeta) {
        continue;
      }

      // Needs to stay for index loop to avoid throwIfClosureRequired
      for (let j = 0, qpLen = qpMeta.qps.length; j < qpLen; ++j) {
        qp = qpMeta.qps[j];
        assert('expected qp', qp);

        presentProp =
          (qp.prop in queryParams && qp.prop) ||
          (qp.scopedPropertyName in queryParams && qp.scopedPropertyName) ||
          (qp.urlKey in queryParams && qp.urlKey);

        assert(
          `You passed the \`${presentProp}\` query parameter during a transition into ${qp.fullRouteName}, please update to ${qp.urlKey}`,
          (function () {
            if (qp.urlKey === presentProp || qp.scopedPropertyName === presentProp) {
              return true;
            }

            if (_fromRouterService && presentProp !== false && qp.urlKey !== qp.prop) {
              // assumptions (mainly from current transitionTo_test):
              // - this is only supposed to be run when there is an alias to a query param and the alias is used to set the param
              // - when there is no alias: qp.urlKey == qp.prop
              return false;
            }

            return true;
          })()
        );

        if (presentProp) {
          if (presentProp !== qp.scopedPropertyName) {
            queryParams[qp.scopedPropertyName] = queryParams[presentProp];
            delete queryParams[presentProp];
          }
        } else {
          let cacheKey = calculateCacheKey(qp.fullRouteName, qp.parts, state.params);

          assert(
            'ROUTER BUG: expected appCache to be defined. This is an internal bug, please open an issue on Github if you see this message!',
            appCache
          );

          queryParams[qp.scopedPropertyName] = appCache.lookup(cacheKey, qp.prop, qp.defaultValue);
        }
      }
    }
  }

  @tracked currentState: null | RouterState = null;
  @tracked targetState: null | RouterState = null;

  // These three helper functions are used to ensure errors aren't
  // re-raised if they're handled in a route's error action.
  _markErrorAsHandled(error: Error) {
    this._handledErrors.add(error);
  }

  _isErrorHandled(error: Error) {
    return this._handledErrors.has(error);
  }

  _clearHandledError(error: Error) {
    this._handledErrors.delete(error);
  }

  _getEngineInstance({ name, instanceId, mountPoint, parent }: EngineInfo): EngineInstance {
    let engineInstances = this._engineInstances;
    let namedInstances = engineInstances[name];

    if (!namedInstances) {
      namedInstances = Object.create(null);
      engineInstances[name] = namedInstances!;
    }

    // We just set these!
    assert('has namedInstances', namedInstances);

    let engineInstance = namedInstances[instanceId];

    if (!engineInstance) {
      // A nested engine is built by the engine that mounts it if that engine is
      // built and registers it, and otherwise by the application, as before.
      // Routes resolve outermost first, but a lazy loader may resolve this one
      // before its parent's bundle has loaded, so don't build the parent here.
      let owner: Owner | undefined = getOwner(this);
      let parentInstance = parent && engineInstances[parent.name]?.[parent.instanceId];
      if (parentInstance?.hasRegistration(`engine:${name}`)) {
        owner = parentInstance;
      }
      assert('Expected router to have EngineInstance as owner', owner instanceof EngineInstance);

      assert(
        `You attempted to mount the engine '${name}' in your router map, but the engine can not be found.`,
        owner.hasRegistration(`engine:${name}`)
      );

      engineInstance = owner.buildChildEngineInstance(name, {
        routable: true,
        mountPoint,
      });

      engineInstance.boot();

      namedInstances[instanceId] = engineInstance;
    }

    return engineInstance;
  }

  /**
    Handles updating the paths and notifying any listeners of the URL
    change.

    Triggers the router level `didTransition` hook.

    For example, to notify google analytics when the route changes,
    you could use this hook.  (Note: requires also including GA scripts, etc.)

    ```javascript
    import config from './config/environment';
    import EmberRouter from '@ember/routing/router';
    import { service } from '@ember/service';

    export default class Router extends EmberRouter {
      location = config.locationType;

      @service()
      router;

      didTransition() {
        super.didTransition(...arguments);

        ga('send', 'pageview', {
          page: this.router.currentURL,
          title: this.router.currentRouteName,
        });
      }
    }
    ```

    @method didTransition
    @private
    @since 1.2.0
  */
  // Set with reopen to allow overriding via extend
  declare didTransition: typeof defaultDidTransition;

  /**
    Handles notifying any listeners of an impending URL
    change.

    Triggers the router level `willTransition` hook.

    @method willTransition
    @private
    @since 1.11.0
  */
  // Set with reopen to allow overriding via extend
  declare willTransition: typeof defaultWillTransition;

  /**
   Represents the current URL.

    @property url
    @type {String}
    @private
  */
  get url(): string | undefined {
    /**
      The location is not reactive. The router sets the tracked `currentURL`
      when the location URL changes. The classic build also reports a change
      of `url` in `didTransition`.
    */
    if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
      consumeTag(tagFor(this, 'currentURL'));
    } else {
      consumeTag(tagFor(this, 'url'));
    }

    let location = this.location;

    if (typeof location === 'string') {
      return undefined;
    }

    return location.getURL();
  }
}

// These get invoked when an action bubbles above ApplicationRoute
// and are not meant to be overridable.
let defaultActionHandlers = {
  // Attempt to find an appropriate loading route or substate to enter. Like
  // `error` below, this only forwards through the classic-interop contract;
  // the manager owns substate entry.
  loading(this: EmberRouter, routeInfos: InternalRouteInfo[], transition: Transition) {
    let originBucket = routeInfos[routeInfos.length - 1]?.bucket;
    let dispatch = dispatchRouteInfoFor(routeInfos);
    let manager = dispatch?.manager;
    let bucket = dispatch?.bucket;

    if (manager && bucket && hasClassicInterop(manager)) {
      manager.handleLoadingEvent(bucket, transition, originBucket);
    }
  },

  // Attempt to find an appropriate error route or substate to enter.
  error(this: EmberRouter, routeInfos: InternalRouteInfo[], error: Error, transition: Transition) {
    // Error substates are classic machinery; the router only forwards the
    // unhandled error through the classic-interop contract. The event's
    // routeInfos are sliced to end at the route that errored, so its leaf
    // is the origin of the substate walk. That route may never have been
    // created (e.g. across an engine's async boundary) — dispatch then
    // falls to the deepest route with a classic manager, and the manager
    // walks from the transition's leaf.
    let originBucket = routeInfos[routeInfos.length - 1]?.bucket;
    let dispatch = findDeepestClassicRouteInfo(routeInfos);
    let manager = dispatch?.manager;
    let bucket = dispatch?.bucket;

    if (manager && bucket && hasClassicInterop(manager)) {
      if (manager.handleErrorEvent(bucket, transition, error, originBucket)) {
        this._markErrorAsHandled(error);
      }
    }

    logError(error, `Error while processing route: ${transition.targetName}`);
  },
};

function dispatchRouteInfoFor(
  routeInfos: InternalRouteInfo[] | undefined
): InternalRouteInfo | undefined {
  if (routeInfos === undefined) {
    return undefined;
  }

  let i = routeInfos.length - 1;
  while (i >= 0 && !routeInfos[i]?.hasResolvedManagement) {
    i--;
  }

  return routeInfos[i];
}

// The deepest route whose manager has loaded and is classic. The classic
// `error` event skips a route of another manager here, as its bubbling does in
// `triggerEvent`, so that an error in a mixed hierarchy reaches the classic
// routes above it and their error substates.
function findDeepestClassicRouteInfo(
  routeInfos: InternalRouteInfo[] | undefined
): InternalRouteInfo | undefined {
  if (routeInfos === undefined) {
    return undefined;
  }

  for (let i = routeInfos.length - 1; i >= 0; i--) {
    let routeInfo = routeInfos[i];
    if (
      routeInfo?.hasResolvedManagement &&
      routeInfo.manager !== undefined &&
      hasClassicInterop(routeInfo.manager)
    ) {
      return routeInfo;
    }
  }

  return undefined;
}

// Fires the classic `error` event for a transition. Error substates are
// classic machinery, so the event goes through the classic-interop contract.
function triggerClassicErrorEvent(
  transition: Transition,
  error: unknown,
  originBucket: object | undefined
) {
  let dispatch = findDeepestClassicRouteInfo(transition[STATE_SYMBOL]?.routeInfos);
  let manager = dispatch?.manager;
  let bucket = dispatch?.bucket;

  if (manager && bucket && hasClassicInterop(manager)) {
    manager.triggerErrorEvent(bucket, transition, error, originBucket);
  }
}

function logError(_error: any, initialMessage: string) {
  let errorArgs = [];
  let error;
  if (_error && typeof _error === 'object' && typeof _error.errorThrown === 'object') {
    error = _error.errorThrown;
  } else {
    error = _error;
  }

  if (initialMessage) {
    errorArgs.push(initialMessage);
  }

  if (error) {
    if (error.message) {
      errorArgs.push(error.message);
    }
    if (error.stack) {
      errorArgs.push(error.stack);
    }

    if (typeof error === 'string') {
      errorArgs.push(error);
    }
  }

  console.error(...errorArgs); //eslint-disable-line no-console
}

export function triggerEvent<N extends MethodNamesOf<typeof defaultActionHandlers>>(
  this: EmberRouter,
  routeInfos: InternalRouteInfo[],
  ignoreFailure: boolean,
  name: N,
  args: OmitFirst<Parameters<(typeof defaultActionHandlers)[N]>>
): void {
  if (!routeInfos) {
    if (ignoreFailure) {
      return;
    }
    // TODO: update?
    throw new Error(
      `Can't trigger action '${name}' because your app hasn't finished transitioning into its first route. To trigger an action on destination routes during a transition, you can call \`.send()\` on the \`Transition\` object passed to the \`model/beforeModel/afterModel\` hooks.`
    );
  }

  let eventWasHandled = false;

  for (let i = routeInfos.length - 1; i >= 0; i--) {
    let routeInfo = routeInfos[i];
    assert('[BUG] Missing routeInfo', routeInfo);

    let { manager, bucket } = routeInfo;
    if (manager === undefined || bucket === undefined || !hasClassicInterop(manager)) {
      continue;
    }

    let bubbled = manager.invokeAction(bucket, name, args);
    if (bubbled === undefined) {
      continue;
    }

    if (bubbled) {
      eventWasHandled = true;
    } else {
      return;
    }
  }

  let defaultHandler = defaultActionHandlers[name];
  if (defaultHandler) {
    (defaultHandler as AnyFn).call(this, routeInfos, ...args);
    return;
  }

  if (!eventWasHandled && !ignoreFailure) {
    throw new Error(
      `Nothing handled the action '${name}'. If you did handle the action, this error can be caused by returning true from an action handler in a controller, causing the action to bubble.`
    );
  }
}

function calculatePostTransitionState<R extends Route>(
  emberRouter: EmberRouter,
  leafRouteName: string,
  contexts: ModelFor<R>[]
) {
  let state = emberRouter._routerMicrolib.applyIntent(leafRouteName, contexts);
  let { routeInfos, params } = state;

  for (let routeInfo of routeInfos) {
    // If the routeInfo is not resolved, we serialize the context into params
    if (!routeInfo.isResolved) {
      params[routeInfo.name] = routeInfo.serialize(routeInfo.context as ModelFor<R> | undefined);
    } else {
      params[routeInfo.name] = routeInfo.params;
    }
  }
  return state;
}

function updatePaths(router: EmberRouter) {
  let infos = router._routerMicrolib.currentRouteInfos!;
  if (infos.length === 0) {
    return;
  }

  let path = EmberRouter._routePath(infos);
  let info = infos[infos.length - 1];
  assert('expected info', info);
  let currentRouteName = info.name;
  let location = router.location;
  assert('expected location to not be a string', typeof location !== 'string');
  let currentURL = location.getURL();

  router.currentPath = path;
  router.currentRouteName = currentRouteName;
  router.currentURL = currentURL;
}

function didBeginTransition(transition: Transition, router: EmberRouter) {
  let routerState = new RouterState(router, router._routerMicrolib, transition[STATE_SYMBOL]!);

  if (!router.currentState) {
    router.currentState = routerState;
  }
  router.targetState = routerState;

  transition.promise = transition.catch((error: any) => {
    if (router._isErrorHandled(error)) {
      router._clearHandledError(error);
    } else {
      throw error;
    }
  }, 'Transition Error');
}

function managementForQueryParam(router: EmberRouter, qp: QueryParam) {
  let management = router.getRoute(qp.fullRouteName);

  assert(`expected management for query param route ${qp.fullRouteName}`, management !== undefined);

  let { manager, bucket } = management;

  assert(
    `expected classic-interop manager for query param route ${qp.fullRouteName}`,
    hasClassicInterop(manager)
  );

  return { manager, bucket };
}

/**
  `_serializeQueryParam` writes an array query param as a JSON array, but the
  URL is editable, so the value read back can be anything. Assert in
  development, where a value that is not a serialized array points at a link or
  a `queryParams` default that needs fixing, and fall back to an empty array in
  production, where the value is usually one a user typed or edited and
  throwing would take down the whole transition.

  @private
*/
function deserializeArrayQueryParam(value: unknown): unknown[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(value as string);
  } catch {
    // Not JSON at all, handled below along with JSON that is not an array.
  }

  let isSerializedArray = Array.isArray(parsed);

  assert(
    `Expected the array query param to be a serialized array, got \`${value}\`. ` +
      `Deserializing it as an empty array instead.`,
    isSerializedArray
  );

  return isSerializedArray ? (parsed as unknown[]) : [];
}

function forEachQueryParam(
  router: EmberRouter,
  routeInfos: InternalRouteInfo[],
  queryParams: Record<string, unknown>,
  callback: (key: string, value: unknown, qp: QueryParam | undefined) => void
) {
  let qpCache = router._queryParamsFor(routeInfos);

  for (let key in queryParams) {
    if (!Object.prototype.hasOwnProperty.call(queryParams, key)) {
      continue;
    }
    let value = queryParams[key];
    let qp = qpCache.map[key];

    callback(key, value, qp);
  }
}

export default EmberRouter;
