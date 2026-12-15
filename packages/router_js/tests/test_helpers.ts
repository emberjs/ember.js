import type { RouteManagement, RouteManager, RouteStateBucket, Transition } from '../index';
import Router from '../index';
import type { Dict } from '../lib/core';
import type { IModel } from '../lib/route-info';
import RouteInfo, { UnresolvedRouteInfoByParam } from '../lib/route-info';
import type { PublicTransition } from '../lib/transition';
import { logAbort } from '../lib/transition';
import type { TransitionError } from '../lib/transition-state';
import type { UnrecognizedURLError } from '../lib/unrecognized-url-error';
import { isTransitionAborted, throwIfAborted } from '../lib/transition-aborted-error';
import { Promise } from 'rsvp';

export interface ClassicRoute<T = unknown> {
  context?: T | undefined;
  routeName: string;
  inaccessibleByURL?: boolean;
  events?: Dict<(...args: unknown[]) => unknown>;
  model?(params: Dict<unknown>, transition: Transition): PromiseLike<T> | undefined | T;
  deserialize?(params: Dict<unknown>, transition: Transition): T | PromiseLike<T> | undefined;
  serialize?(model: T | undefined, params: string[]): Dict<unknown> | undefined;
  beforeModel?(transition: Transition): PromiseLike<any> | any;
  afterModel?(resolvedModel: T | undefined, transition: Transition): PromiseLike<any> | any;
  setup?(context: T | undefined, transition: Transition): void;
  enter?(transition: Transition): void;
  exit?(transition?: Transition): void;
  _internalReset?(wasReset: boolean, transition?: Transition): void;
  contextDidChange?(): void;
  redirect?(context: T | undefined, transition: Transition): void;
  buildRouteInfoMetadata?(): unknown;
}

// A useful function to allow you to ignore transition errors in a testing context
export async function ignoreTransitionError(transition: Transition) {
  try {
    await transition;
  } catch {
    // if it errors we don't do anything
  }
}

function assertAbort(assert: Assert) {
  return function _assertAbort(e: Error) {
    assert.ok(isTransitionAborted(e), 'transition was redirected/aborted');
  };
}

function transitionToWithAbort(assert: Assert, router: Router, path: string) {
  return router.transitionTo(path).then(shouldNotHappen(assert), assertAbort(assert));
}

function replaceWith(router: Router, path: string) {
  return router.transitionTo.apply(router, [path]).method('replace');
}

function shouldNotHappen(assert: Assert, _message?: string) {
  let message = _message || 'this .then handler should not be called';
  return function _shouldNotHappen(error: any) {
    console.error(error.stack); // eslint-disable-line
    assert.ok(false, message);
    return error;
  };
}

const ROUTE_MANAGEMENT = new WeakMap<object, RouteManagement>();

export function associateManagement(
  route: object,
  manager: RouteManager,
  bucket: RouteStateBucket
): void {
  ROUTE_MANAGEMENT.set(route, { manager, bucket });
}

export function managementFor(route: object): RouteManagement {
  let management = ROUTE_MANAGEMENT.get(route);
  if (management === undefined) {
    throw new Error('Expected the test route to have associated management');
  }
  return management;
}

export function routeOfManagement(management: RouteManagement): ClassicRoute {
  return (management.bucket as { route: ClassicRoute }).route;
}

export function routeOf(routeInfo: RouteInfo): ClassicRoute | undefined {
  return (routeInfo.bucket as { route?: ClassicRoute } | undefined)?.route;
}

export function isExiting(route: ClassicRoute | string, routeInfos: RouteInfo[]) {
  for (let i = 0, len = routeInfos.length; i < len; ++i) {
    let routeInfo = routeInfos[i];
    if (routeInfo!.name === route || routeOf(routeInfo!) === route) {
      return false;
    }
  }
  return true;
}

function stubbedHandlerInfoFactory(name: string, props: Dict<unknown>) {
  let obj = Object.create(props);
  obj._handlerInfoType = name;
  return obj;
}

export {
  transitionToWithAbort,
  replaceWith,
  shouldNotHappen,
  stubbedHandlerInfoFactory,
  assertAbort,
};

// Minimal structural copies of the route manager types. The real interfaces
// live in `@ember/-internals/routing/route-managers/api`; router_js stays
// independent so we redeclare just the surface this manager satisfies.

interface RouteCapabilities {
  classicInterop: boolean;
}

interface NavigationArgs {
  transition: any;
  to: any;
  internalRouteInfo?: any;
  cancel: () => void;
  signal?: AbortSignal;
  getAncestorPromise: (routeInfo: any) => Promise<unknown>;
}

interface RouteManagerLike {
  capabilities: RouteCapabilities;
  createRoute(definition: any, args: { name: string }): TestRouteBucket;
  willEnter(bucket: TestRouteBucket, args: NavigationArgs): void;
  enter(bucket: TestRouteBucket, args: NavigationArgs): Promise<unknown>;
  didEnter(bucket: TestRouteBucket, args: NavigationArgs & { enter?: boolean }): void;
  willExit(bucket: TestRouteBucket, args: NavigationArgs & { isExiting?: boolean }): void;
  exit(bucket: TestRouteBucket, args?: NavigationArgs): void;
  didExit(bucket: TestRouteBucket, args: NavigationArgs): void;
  getInvokable(
    bucket: TestRouteBucket,
    enterPromise: Promise<unknown>
  ): Promise<object | undefined>;
  serializeContext(
    bucket: TestRouteBucket,
    routeInfo: any,
    value: unknown
  ): Dict<unknown> | undefined;
  getContext(bucket: TestRouteBucket, params: Dict<unknown>, transition: any): unknown;
  redirect(bucket: TestRouteBucket, routeInfo: any, context: unknown, transition: any): void;
  getRouteInfoMetadata(bucket: TestRouteBucket): unknown;
}

// Stable per-route state. Per-render data (context, enterPromise) lives on
// the routeInfo, not here.
class TestRouteBucket {
  route: ClassicRoute;
  args: { name: string };
  invokable: object | undefined = undefined;

  constructor(route: ClassicRoute, args: { name: string }) {
    this.route = route;
    this.args = args;
  }
}

const isTransitionLike = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  (value as { isTransition?: boolean }).isTransition === true;

/**
  Lightweight route manager used by `router_js`'s own tests. Routes in these
  tests are plain object literals with `model`/`setup`/`enter`/`exit` hooks
  (no EmberObject, no DI container) so the manager dispatches directly.
 */
class TestRouteManager implements RouteManagerLike {
  capabilities: RouteCapabilities = { classicInterop: true };

  createRoute(handler: ClassicRoute, args: { name: string }): TestRouteBucket {
    const bucket = new TestRouteBucket(handler, args);
    associateManagement(
      handler,
      this as unknown as RouteManager,
      bucket as unknown as RouteStateBucket
    );
    return bucket;
  }

  willEnter(_bucket: TestRouteBucket, _args: NavigationArgs): void {}

  enter(bucket: TestRouteBucket, args: NavigationArgs): Promise<unknown> {
    const transition = args.transition;
    // `to` is the public RouteInfo, which has no getModel. Classic-interop
    // managers dispatch internal operations through internalRouteInfo.
    const routeInfo = args.internalRouteInfo ?? args.to;
    const route = bucket.route;

    const name: string = routeInfo?.name ?? bucket.args.name;

    // The same links, in the same order, as `ClassicRouteManager#enter`, so
    // that these tests see the hooks of two transitions take turns the way an
    // app does.
    return Promise.resolve()
      .then(() => {
        throwIfAborted(transition);
      })
      .then(() => {
        if (transition && typeof transition.trigger === 'function') {
          transition.trigger(true, 'willResolveModel', transition, route);
        }

        const beforeModelResult = route?.beforeModel?.(transition);
        return isTransitionLike(beforeModelResult) ? null : beforeModelResult;
      })
      .then(() => {
        throwIfAborted(transition);
      })
      .then(() => routeInfo.getModel(transition))
      .then((model: unknown) => {
        throwIfAborted(transition);
        return model;
      })
      .then((model: unknown) => {
        // Stash the model BEFORE afterModel so afterModel can swap it out.
        if (transition) {
          transition.resolvedModels = transition.resolvedModels || {};
          transition.resolvedModels[name] = model;
        }
        const afterModelResult = route?.afterModel?.(model as never, transition);
        const safeAfterModel = isTransitionLike(afterModelResult) ? null : afterModelResult;
        return Promise.resolve(safeAfterModel).then(() => {
          // afterModel may have swapped the model; pick up the new value.
          return transition?.resolvedModels?.[name] ?? model;
        });
      });
  }

  didEnter(bucket: TestRouteBucket, args: NavigationArgs & { enter?: boolean }): void {
    const transition = args.transition;
    const routeInfo = args.internalRouteInfo;
    const route = routeInfo?.route ?? bucket.route;
    const context = routeInfo?.context;

    if (!route) return;

    // Fire route.enter() on fresh entries (not context updates), mirroring
    // the classic setupContexts gating.
    if (args.enter !== false && route.enter) {
      route.enter(transition);
    }
    // If enter triggered a redirect, the transition is now aborted; bail
    // before calling setup so the outer loop stops too.
    throwIfAborted(transition);
    route.context = context as never;
    if (route.setup) {
      route.setup(context as never, transition);
    }
    throwIfAborted(transition);
  }

  willExit(_bucket: TestRouteBucket, _args: NavigationArgs & { isExiting?: boolean }): void {}

  exit(bucket: TestRouteBucket, args?: NavigationArgs): void {
    const route = bucket.route;
    if (!route) return;
    delete route.context;
    if (route.exit) {
      route.exit(args?.transition);
    }
  }

  didExit(_bucket: TestRouteBucket, _args: NavigationArgs): void {}

  // Classic-interop: serialize the model into the dynamic URL segments. The
  // manager owns serialization, so this reproduces what route-info's default
  // serialize would otherwise do once dispatch crosses the manager boundary:
  // defer to the handler's own `serialize` when present, otherwise fall back
  // to the single dynamic-segment default (the `_id` convention). Param-style
  // models (string/number) are handled upstream before this is reached.
  serializeContext(
    bucket: TestRouteBucket,
    routeInfo: any,
    value: unknown
  ): Dict<unknown> | undefined {
    const route = bucket.route;
    const paramNames: string[] = routeInfo?.paramNames ?? [];

    if (route && typeof route.serialize === 'function') {
      return route.serialize(value, paramNames);
    }

    if (paramNames.length !== 1) {
      return undefined;
    }

    const object: Dict<unknown> = {};
    const name = paramNames[0]!;
    if (/_id$/.test(name)) {
      object[name] = (value as IModel)?.id;
    } else {
      object[name] = value;
    }
    return object;
  }

  // Classic-interop: resolve the handler's context from URL params via its
  // deserialize/model hook.
  getContext(bucket: TestRouteBucket, params: Dict<unknown>, transition: any): unknown {
    const route = bucket.route;
    if (route.deserialize) {
      return route.deserialize(params, transition);
    }
    if (route.model) {
      return route.model(params, transition);
    }
    return undefined;
  }

  // Classic-interop: run the handler's redirect hook after its model resolves.
  redirect(bucket: TestRouteBucket, _routeInfo: any, context: unknown, transition: any): void {
    const route = bucket.route;
    route.redirect?.(context, transition);
  }

  // Classic-interop: surface the handler's route-info metadata.
  getRouteInfoMetadata(bucket: TestRouteBucket): unknown {
    const route = bucket.route;
    return route.buildRouteInfoMetadata ? route.buildRouteInfoMetadata() : null;
  }

  getInvokable(_bucket: TestRouteBucket): Promise<object | undefined> {
    return Promise.resolve(undefined);
  }
}

const SHARED_TEST_MANAGER = new TestRouteManager();

export function createHandler<T extends IModel>(
  name: string,
  options?: Dict<unknown>
): ClassicRoute<T> {
  const handler = Object.assign(
    { name, routeName: name, context: {}, names: [], handler: name },
    options
  ) as unknown as ClassicRoute<T>;
  // Attach the shared test manager + bucket so the resolve path has something
  // to dispatch through.
  SHARED_TEST_MANAGER.createRoute(handler as unknown as ClassicRoute, { name });
  return handler;
}

export class TestRouter extends Router {
  didTransition(_routeInfos?: RouteInfo[]) {}
  willTransition() {}
  updateURL(_url: string): void {}
  replaceURL(_url: string): void {}
  triggerEvent(_handlerInfos: RouteInfo[], _ignoreFailure: boolean, _name: string, _args: any[]) {}
  routeDidChange(_transition?: PublicTransition) {}
  routeWillChange() {}
  transitionDidError(error: TransitionError, transition: PublicTransition) {
    if (error.wasAborted || transition.isAborted) {
      return logAbort(transition);
    } else {
      transition.trigger(false, 'error', error.error, this, error.bucket);
      transition.abort();
      return error.error;
    }
  }
  getRoute(name: string): RouteManagement | Promise<RouteManagement> {
    return managementFor(createHandler(name));
  }
  getSerializer(_name: string): any {
    return () => {};
  }

  // The manager-driven lifecycle (onTransitionSettled and friends) is
  // inherited from the base Router. The tests want one extra behaviour: when
  // a didEnter hook throws, roll back to the pre-transition state so the
  // next transition sees these routes as unentered and re-fires their enter
  // hooks.
  protected override handleDidEnterError(
    error: unknown,
    activeTransition: any,
    newState: any,
    preTransitionState: any
  ): never {
    this.state = preTransitionState;
    // Copy routeInfos (don't alias) so later mutations don't corrupt the
    // baseline used by partitionRoutes.
    this.currentRouteInfos = preTransitionState
      ? (preTransitionState.routeInfos.slice() as any)
      : undefined;
    return super.handleDidEnterError(error, activeTransition, newState, preTransitionState);
  }
}

export function createHandlerInfo(name: string, options: Dict<unknown> = {}): RouteInfo {
  class Stub extends RouteInfo {
    constructor(name: string, router: Router, management?: RouteManagement) {
      super(router, name, [], management);
    }
    getModel(_transition: Transition) {
      return {} as any;
    }
    getUnresolved() {
      return new UnresolvedRouteInfoByParam(this.router, 'empty', [], {});
    }
  }

  let handler = (options['handler'] as ClassicRoute) || createHandler('foo');
  delete options['handler'];

  Object.assign(Stub.prototype, options);
  let stub = new Stub(name, new TestRouter(), managementFor(handler));
  return stub;
}

export function trigger(
  handlerInfos: RouteInfo[],
  ignoreFailure: boolean,
  name: string,
  ...args: any[]
) {
  if (!handlerInfos) {
    if (ignoreFailure) {
      return;
    }
    throw new Error("Could not trigger event '" + name + "'. There are no active handlers");
  }

  let eventWasHandled = false;

  for (let i = handlerInfos.length - 1; i >= 0; i--) {
    let currentHandlerInfo = handlerInfos[i]!,
      currentHandler = routeOf(currentHandlerInfo);

    // If there is no handler, it means the handler hasn't resolved yet which
    // means that we should trigger the event later when the handler is available
    if (!currentHandler) {
      currentHandlerInfo.managementPromise!.then(function (management: RouteManagement) {
        let resolvedHandler = routeOfManagement(management);
        if (resolvedHandler.events?.[name]) {
          resolvedHandler.events[name].apply(resolvedHandler, args);
        }
      });
      continue;
    }

    if (currentHandler.events && currentHandler.events[name]) {
      if (currentHandler.events[name].apply(currentHandler, args) === true) {
        eventWasHandled = true;
      } else {
        return;
      }
    }
  }

  // In the case that we got an UnrecognizedURLError as an event with no handler,
  // let it bubble up
  if (name === 'error' && (args[0] as UnrecognizedURLError)!.name === 'UnrecognizedURLError') {
    throw args[0];
  } else if (!eventWasHandled && !ignoreFailure) {
    throw new Error("Nothing handled the event '" + name + "'.");
  }
}
