/**
  Route Manager contract. Defines the interface the router uses to drive route
  base classes, plus the navigation-state shapes and capability helpers.

  This lives in `router_js` (rather than the `@ember` layer) because `router_js`
  is what calls this contract. Keeping it here means the dispatch types
  reference `router_js`'s own `RouteInfo`/`Transition` directly, with no upward
  dependency on `@ember/routing`.

  Apps and addons author managers against the public re-export from
  `@ember/routing`.
*/

import type { RouteInfo } from './route-info';
import type { default as InternalRouteInfo } from './route-info';
import type { PublicTransition as Transition } from './transition';

// -- RouteStateBucket ---------------------------------------------------------

/**
  Marker interface for the opaque state object a `RouteManager` returns from
  `createRoute`. Its shape and contents are defined entirely by the specific
  manager implementation, the router holds the bucket and passes it back to
  the manager without inspecting it.

  The bucket carries stable identity for a route definition. Per-navigation
  state (e.g. the resolved model, the in-flight enter promise) lives on the
  matching `RouteInfo`, keeping the bucket free to back multiple concurrent
  renders.
 */
export type RouteStateBucket = object;

// -- Capabilities -------------------------------------------------------------

/**
  Versioned capability schema for `RouteManager`. New versions can opt routes
  into new behaviour while keeping older managers working.
 */
export interface RouteCapabilitiesVersions {
  /**
    When `true`, the router will provide the per-navigation `Transition`
    to manager hooks via the `ClassicInteropArgs` mix-in, and the manager
    must implement the methods on `RouteManagerWithClassicInterop`.

    This capability exists to bridge the classic router to the new manager
    surface. It is not intended to be used by managers outside the
    framework-provided `ClassicRouteManager`.
   */
  '1.0': {
    classicInterop?: boolean;
  };
}

/**
  The capabilities object stored on a `RouteManager`. Always created
  via `routeCapabilities`.
 */
export interface RouteCapabilities {
  classicInterop: boolean;
}

/**
  Produces a `RouteCapabilities` object for a `RouteManager`. The result must
  be assigned to `manager.capabilities`.

  ```ts
  capabilities = routeCapabilities('1.0', { classicInterop: true });
  ```

  @param _managerAPI The version of the manager API the route manager targets.
  @param options Optional capability flags for that version.
 */
export function routeCapabilities<Version extends keyof RouteCapabilitiesVersions>(
  _managerAPI: Version,
  options: RouteCapabilitiesVersions[Version] = {}
): RouteCapabilities {
  return {
    classicInterop: Boolean(options.classicInterop),
  };
}

// -- Route-management association --------------------------------------------------

export interface RouteManagement {
  manager: RouteManager;
  bucket: RouteStateBucket;
}

type Invokable = globalThis.Promise<object> | object;

interface InvokableSource<B> {
  getInvokable(bucket: B): globalThis.Promise<object>;
}

// Marks a route whose invokable failed to load.
const FAILED = Symbol('FAILED');

const INVOKABLES = new WeakMap<object, Invokable | typeof FAILED>();

function startLoading<B extends object>(
  manager: InvokableSource<B>,
  bucket: B
): globalThis.Promise<object> {
  let promise = manager.getInvokable(bucket);
  INVOKABLES.set(bucket, promise);
  promise.then(
    (value) => INVOKABLES.set(bucket, value),
    () => INVOKABLES.set(bucket, FAILED)
  );
  return promise;
}

/**
  Loads a route's invokable when the route is entered. An invokable that is
  loading or loaded is used again. One that failed to load is loaded again.
 */
export function loadInvokable<B extends object>(manager: InvokableSource<B>, bucket: B): Invokable {
  let invokable = INVOKABLES.get(bucket);
  if (invokable === undefined || invokable === FAILED) {
    return startLoading(manager, bucket);
  }
  return invokable;
}

/**
  The invokable to render for a route: the loaded invokable, a promise while it
  is loading, or `undefined` if it failed to load.

  Rendering does not load a failed invokable again. Otherwise a route whose
  invokable keeps failing would be loaded on every render.
 */
export function invokableFor<B extends object>(
  manager: InvokableSource<B>,
  bucket: B
): Invokable | undefined {
  let invokable = INVOKABLES.get(bucket);
  if (invokable === FAILED) {
    return undefined;
  }
  return invokable ?? startLoading(manager, bucket);
}

// -- Navigation state ---------------------------------------------------------

/**
  Common navigation context passed to the manager lifecycle hooks, as
  specified by the RFC. Both route infos are transition-level: `from` is the
  leaf route info of the state being navigated away from (`undefined` on the
  initial transition) and `to` is the leaf route info of the destination.
  Both are populated from the transition before any lifecycle hook runs.
 */
export interface NavigationState {
  from?: RouteInfo;
  to: RouteInfo;
}

/**
  Actions the router lends to certain hooks. Currently only `cancel`, which
  aborts the active navigation.
 */
export interface NavigationActions {
  /** Cancels the current navigation. */
  cancel(): void;
}

/**
  Extra state available inside `enter`, used to coordinate asynchronous work
  with the active transition.
 */
export interface AsyncNavigationState {
  /**
    Aborts when the navigation is no longer the active one, e.g. because it
    was cancelled or superseded by a newer transition.
   */
  signal: AbortSignal;

  /**
    Returns a promise that resolves with an ancestor route's context once that
    ancestor's `enter` has settled. Resolves with `undefined` if the named
    route is not an ancestor in the active transition.

    A `RouteInfo` for the desired ancestor must always be passed explicitly.
   */
  getAncestorPromise(routeInfo: RouteInfo): Promise<unknown>;
}

/**
  Classic-interop additions on the navigation state, provided **only** when
  the manager declares the `classicInterop: true` capability. Holds the raw
  `router_js` `Transition` (so the manager can drive the legacy event system)
  and the internal route info the hook fires for (so the manager can reach
  internal operations such as `getModel` and the resolved `context`).
 */
export interface ClassicInteropArgs {
  transition: Transition;
  internalRouteInfo: InternalRouteInfo<any>;
  /**
    Set when the router checked that the transition was not aborted in the
    same turn of the promise queue in which it calls `enter`, right after the
    route's manager loaded. The manager can leave out its own first check.
   */
  abortCheckedThisTurn?: boolean;
}

// -- Hook argument shapes -----------------------------------------------------
//
// The base state interfaces match the RFC: `NavigationState` (+ actions/async
// where specified) and nothing else. Managers with the `classicInterop`
// capability receive the widened `Classic*` shapes below instead — the
// interop fields are genuinely capability-gated at every dispatch site.

export interface WillEnterState extends NavigationState, NavigationActions {}

export interface EnterState extends NavigationState, NavigationActions, AsyncNavigationState {}

export type DidEnterState = NavigationState;

export interface WillExitState extends NavigationState, NavigationActions {}

/**
  State for the `exit` hook. A normal exit happens during a navigation and
  provides `from`/`to`, but an exit can also happen during router teardown
  (`reset`), where there is no navigation at all — hence, unlike the RFC's
  `NavigationState`, everything here is optional.
 */
export interface ExitState {
  from?: RouteInfo;
  to?: RouteInfo;
}

export type DidExitState = NavigationState;

// -- Classic-interop hook argument shapes -------------------------------------
//
// What a `classicInterop: true` manager receives instead of the base shapes.
// Beyond `ClassicInteropArgs`, the enter/exit flags encode the classic
// "update" distinction (re-entering the route you are already on): the RFC
// treats that as a manager-internal concern, so it only exists on the
// interop side. Likewise, the router only dispatches the update-flavoured
// calls (`willExit` with `isExiting: false`, `didEnter` with `enter: false`,
// intermediate-transition `didEnter`) to interop managers at all.

export type ClassicWillEnterState = WillEnterState & ClassicInteropArgs;

export type ClassicEnterState = EnterState & ClassicInteropArgs;

export type ClassicDidEnterState = DidEnterState &
  ClassicInteropArgs & {
    /**
      `true` if this hook is firing for a fresh entry into the route, `false`
      if the route stayed mounted and only its context changed (a classic
      "update").
     */
    enter: boolean;
    /**
      `true` if the navigation follows the v7.4.2 rules, by which a route is
      not set up once its transition has been aborted. `false` if it follows
      the new rules, by which a route that is entered is always set up.
      See "Two sets of rules" in router.ts.
     */
    stopIfAborted: boolean;
  };

export type ClassicWillExitState = WillExitState &
  ClassicInteropArgs & {
    /**
      `true` if the route is leaving the hierarchy entirely, `false` if it is
      staying mounted but its context is being reset (the classic
      "context updated" path).
     */
    isExiting: boolean;
  };

export type ClassicExitState = ExitState & {
  /** Absent during router teardown (`reset`). */
  transition?: Transition;
};

export type ClassicDidExitState = DidExitState & ClassicInteropArgs;

/**
  Arguments object passed to `createRoute`. Wrapped in an object for symmetry
  with the other hooks.
 */
export interface CreateRouteArgs {
  /**
    The dot-separated route name (e.g. `posts.show`). Stable for the lifetime
    of the bucket.
   */
  name: string;
}

// -- RouteManager -------------------------------------------------------------

/**
  The contract every route base class implements via its manager. The router
  drives this interface; nothing else in user code should.


  @template Bucket The shape of the bucket the manager returns from
    `createRoute`. Defaults to the empty marker, override for a concrete
    manager implementation.
 */
export interface RouteManager<Bucket extends RouteStateBucket = RouteStateBucket> {
  /**
    Capability descriptor for this manager. Must be the result of calling
    `routeCapabilities`.
   */
  capabilities: RouteCapabilities;

  /**
    Returns a stable bucket the router will pass back to every other hook on
    this manager. Whether `factory` is instantiated now or later is up to the
    manager.
   */
  createRoute(factory: object, args: CreateRouteArgs): Bucket;

  /**
    Returns the destroyable (if any) associated with the bucket. When a
    manager creates route state that is not otherwise owner-managed, the
    framework associates the returned destroyable with the owner so it is
    destroyed at teardown. Return `null` when the state is already managed
    elsewhere (e.g. container-owned), to avoid double management.
   */
  getDestroyable(bucket: Bucket): object | null;

  /**
    Synchronous hook called when a route is about to be entered, before any
    asynchronous work begins.
   */
  willEnter(bucket: Bucket, state: WillEnterState): void;

  /**
    Asynchronous entry point. The returned promise resolves with the route's
    context. The router stores the promise on the matching `RouteInfo` so
    descendant routes can await it via `getAncestorPromise`.
   */
  enter(bucket: Bucket, state: EnterState): Promise<unknown>;

  /**
    Fires once every entering route in the transition has resolved. Classic
    routes use this to run `activate` and `setupController`.
   */
  didEnter(bucket: Bucket, state: DidEnterState): void;

  /**
    Synchronous hook called when the route is about to be exited. May be
    cancelled via `state.cancel()`.
   */
  willExit(bucket: Bucket, state: WillExitState): void;

  /**
    Called when the route is exited. Classic routes run `deactivate` and
    `resetController` here. `state` is omitted during router teardown
    (`reset`), where there is no destination or active transition.
   */
  exit(bucket: Bucket, state?: ExitState): void;

  /**
    Called once every exiting route in the transition has finished its `exit`
    phase. Used for cleanup that depends on the whole branch being gone.
   */
  didExit(bucket: Bucket, state: DidExitState): void;

  /**
    Module-stable: return the same component every call. The framework curries
    this level's state onto it as `@Component` (the invokable), `@context`,
    `@bucket` and `@outlet`
  */
  getRouteWrapper(): object;

  /**
    Returns the renderable for the route. Async to support lazily loaded modules
   */
  getInvokable(bucket: Bucket): Promise<object>;
}

/**
  Additional methods a manager must implement when `capabilities.classicInterop`
  is `true`. These cross the manager boundary in ways the new router will not
  need and exist solely to keep the classic router behaviour reachable. They
  will be deprecated together with classic interop.
 */
export interface RouteManagerWithClassicInterop<
  Bucket extends RouteStateBucket = RouteStateBucket,
> extends RouteManager<Bucket> {
  isInaccessibleByURL(bucket: Bucket): boolean;

  // Lifecycle hooks, widened with the capability-gated interop state. The
  // router narrows via `hasClassicInterop` before dispatching these shapes.
  willEnter(bucket: Bucket, state: ClassicWillEnterState): void;
  enter(bucket: Bucket, state: ClassicEnterState): Promise<unknown>;
  didEnter(bucket: Bucket, state: ClassicDidEnterState): void;
  willExit(bucket: Bucket, state: ClassicWillExitState): void;
  exit(bucket: Bucket, state?: ClassicExitState): void;
  didExit(bucket: Bucket, state: ClassicDidExitState): void;

  /**
    Returns the query-param meta for the route. Backs the classic protected
    `_qp` getter; the router reads it to assemble the query-param state for a
    route hierarchy. Typed as `unknown` here because the concrete
    `QueryParamMeta` shape is a classic-`@ember` concern that `router_js` never
    inspects; the `@ember` layer narrows the result.
   */
  qp(bucket: Bucket): unknown;

  /**
    Stashes the dynamic-segment names onto the route's query-param meta so
    `model`-scoped query params resolve to the right path. Called by the
    router while walking the active route hierarchy.
   */
  stashNames(
    bucket: Bucket,
    routeInfo: InternalRouteInfo<any>,
    dynamicParent: InternalRouteInfo<any>
  ): void;

  /**
    Serializes a single query-param value for the URL. Mirrors the classic
    `Route.serializeQueryParam`.
   */
  serializeQueryParam(
    bucket: Bucket,
    value: unknown,
    urlKey: string,
    defaultValueType: string
  ): unknown;

  /**
    Deserializes a single query-param value from the URL. Mirrors the classic
    `Route.deserializeQueryParam`.
   */
  deserializeQueryParam(
    bucket: Bucket,
    value: unknown,
    urlKey: string,
    defaultValueType: string
  ): unknown;

  /**
    Serializes the route's context (model) into the dynamic URL segments.
    Backs the classic `Route.serialize` hook.
   */
  serializeContext(
    bucket: Bucket,
    routeInfo: InternalRouteInfo<any>,
    value: unknown
  ): Record<string, unknown> | undefined;

  /**
    Classic `queryParamsDidChange` event handler. Returns `true` to let the
    event keep bubbling through the route hierarchy.
   */
  queryParamsDidChange(
    bucket: Bucket,
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    changed: {},
    totalPresent: unknown,
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    removed: {}
  ): boolean | void;

  /**
    Classic `finalizeQueryParamChange` event handler. Reconciles controller
    query-param state with the URL at the end of a transition.
   */
  finalizeQueryParamChange(
    bucket: Bucket,
    params: Record<string, string | null | undefined>,
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    finalParams: {}[],
    transition: Transition
  ): boolean | void;

  /**
    Resolves the route's context from URL params, backing the classic
    `model`/`deserialize` hooks. Called by the router for param-based
    transitions (not when a model object was supplied to the transition).
   */
  getContext(bucket: Bucket, params: Record<string, unknown>, transition: Transition): unknown;

  /**
    Classic `Route.redirect` hook. Called once the route's context has
    resolved.
   */
  redirect(bucket: Bucket, routeInfo: RouteInfo, context: unknown, transition: Transition): void;

  invokeAction(bucket: Bucket, name: string, args: unknown[]): boolean | undefined;

  triggerLoadingEvent(bucket: Bucket, transition: Transition): void;

  triggerErrorEvent(
    bucket: Bucket,
    transition: Transition,
    error: unknown,
    originBucket: RouteStateBucket | undefined
  ): void;

  handleLoadingEvent(
    bucket: Bucket,
    transition: Transition,
    originBucket: RouteStateBucket | undefined
  ): void;

  handleErrorEvent(
    bucket: Bucket,
    transition: Transition,
    error: Error,
    originBucket: RouteStateBucket | undefined
  ): boolean;

  /**
    Returns the route-provided `RouteInfo` metadata, backing the classic
    `Route.buildRouteInfoMetadata` hook.
   */
  getRouteInfoMetadata(bucket: Bucket): unknown;
}

/**
  Type guard for narrowing a `RouteManager` to its classic-interop shape.
 */
export function hasClassicInterop<Bucket extends RouteStateBucket>(
  manager: RouteManager<Bucket>
): manager is RouteManagerWithClassicInterop<Bucket> {
  return manager.capabilities.classicInterop === true;
}
