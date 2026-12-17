/* eslint-disable no-prototype-builtins */
import { Promise } from 'rsvp';
import type { Dict, Option } from './core';
import type { SerializerFunc } from './router';
import type Router from './router';
import type InternalTransition from './transition';
import { isTransition, PARAMS_SYMBOL, QUERY_PARAMS_SYMBOL, STATE_SYMBOL } from './transition';
import { isParam, isPromise, merge } from './utils';
import { throwIfAborted } from './transition-aborted-error';
import type { EnterState, RouteManagement, RouteManager, RouteStateBucket } from './route-manager';
import { hasClassicInterop, loadInvokable } from './route-manager';

export type IModel = {} & {
  id?: string | number;
};

export interface RouteInfo {
  readonly name: string;
  readonly parent: RouteInfo | RouteInfoWithAttributes | null;
  readonly child: RouteInfo | RouteInfoWithAttributes | null;
  readonly localName: string;
  readonly params: Dict<unknown> | undefined;
  readonly paramNames: string[];
  readonly queryParams: Dict<unknown>;
  readonly metadata: unknown;
  find(
    predicate: (this: any, routeInfo: RouteInfo, i: number) => boolean,
    thisArg?: any
  ): RouteInfo | undefined;
}

export interface RouteInfoWithAttributes extends RouteInfo {
  attributes: any;
}

type RouteInfosKey = InternalRouteInfo;

let ROUTE_INFOS = new WeakMap<RouteInfosKey, RouteInfo | RouteInfoWithAttributes>();

export function toReadOnlyRouteInfo<R = unknown>(
  routeInfos: InternalRouteInfo<R>[],
  queryParams: Dict<unknown> = {},
  options: {
    includeAttributes?: boolean;
    localizeMapUpdates?: boolean;
  } = { includeAttributes: false, localizeMapUpdates: false }
): RouteInfoWithAttributes[] | RouteInfo[] {
  const LOCAL_ROUTE_INFOS = new WeakMap<RouteInfosKey, RouteInfo | RouteInfoWithAttributes>();

  return routeInfos.map((info, i) => {
    let { name, params, paramNames, context } = info;
    // SAFETY: This should be safe since it is just for use as a key
    let key = info as unknown as RouteInfosKey;
    if (ROUTE_INFOS.has(key) && options.includeAttributes) {
      let routeInfo = ROUTE_INFOS.get(key)!;
      routeInfo = attachMetadata(info, routeInfo);
      let routeInfoWithAttribute = createRouteInfoWithAttributes(routeInfo, context);
      LOCAL_ROUTE_INFOS.set(key, routeInfo);
      if (!options.localizeMapUpdates) {
        ROUTE_INFOS.set(key, routeInfoWithAttribute);
      }
      return routeInfoWithAttribute as RouteInfoWithAttributes;
    }

    const routeInfosRef = options.localizeMapUpdates ? LOCAL_ROUTE_INFOS : ROUTE_INFOS;

    let routeInfo: RouteInfo = {
      find(
        predicate: (this: any, routeInfo: RouteInfo, i: number, arr?: RouteInfo[]) => boolean,
        thisArg: any
      ) {
        let publicInfo;
        let arr: RouteInfo[] = [];

        if (predicate.length === 3) {
          arr = routeInfos.map(
            // SAFETY: This should be safe since it is just for use as a key
            (info) => routeInfosRef.get(info as unknown as RouteInfosKey)!
          );
        }

        for (let i = 0; routeInfos.length > i; i++) {
          // SAFETY: This should be safe since it is just for use as a key
          publicInfo = routeInfosRef.get(routeInfos[i] as unknown as RouteInfosKey)!;
          if (predicate.call(thisArg, publicInfo, i, arr)) {
            return publicInfo;
          }
        }

        return undefined;
      },

      get name() {
        return name;
      },

      get paramNames() {
        return paramNames;
      },

      get metadata() {
        return buildRouteInfoMetadata(info);
      },

      get parent() {
        let parent = routeInfos[i - 1];

        if (parent === undefined) {
          return null;
        }

        // SAFETY: This should be safe since it is just for use as a key
        return routeInfosRef.get(parent as unknown as RouteInfosKey)!;
      },

      get child() {
        let child = routeInfos[i + 1];

        if (child === undefined) {
          return null;
        }

        // SAFETY: This should be safe since it is just for use as a key
        return routeInfosRef.get(child as unknown as RouteInfosKey)!;
      },

      get localName() {
        let parts = this.name.split('.');
        return parts[parts.length - 1]!;
      },

      get params() {
        return params;
      },

      get queryParams() {
        return queryParams;
      },
    };

    if (options.includeAttributes) {
      routeInfo = createRouteInfoWithAttributes(routeInfo, context);
    }

    // SAFETY: This should be safe since it is just for use as a key
    LOCAL_ROUTE_INFOS.set(info as unknown as RouteInfosKey, routeInfo);

    if (!options.localizeMapUpdates) {
      // SAFETY: This should be safe since it is just for use as a key
      ROUTE_INFOS.set(info as unknown as RouteInfosKey, routeInfo);
    }

    return routeInfo;
  });
}

function createRouteInfoWithAttributes(
  routeInfo: RouteInfo,
  context: any
): RouteInfoWithAttributes {
  let attributes = {
    get attributes() {
      return context;
    },
  };

  if (!Object.isExtensible(routeInfo) || routeInfo.hasOwnProperty('attributes')) {
    return Object.freeze(Object.assign({}, routeInfo, attributes));
  }

  return Object.assign(routeInfo, attributes);
}

function buildRouteInfoMetadata<R>(info: InternalRouteInfo<R>) {
  let { manager, bucket } = info;
  if (manager !== undefined && hasClassicInterop(manager) && bucket !== undefined) {
    return manager.getRouteInfoMetadata(bucket);
  }

  return null;
}

function attachMetadata<R>(info: InternalRouteInfo<R>, routeInfo: RouteInfo) {
  let metadata = {
    get metadata() {
      return buildRouteInfoMetadata(info);
    },
  };

  if (!Object.isExtensible(routeInfo) || routeInfo.hasOwnProperty('metadata')) {
    return Object.freeze(Object.assign({}, routeInfo, metadata));
  }

  return Object.assign(routeInfo, metadata);
}

export default class InternalRouteInfo<R = unknown> {
  private _managementPromise?: Promise<RouteManagement> = undefined;
  private _management?: Option<RouteManagement> = null;
  protected router: Router<R>;
  declare paramNames: string[];
  declare name: string;
  params: Dict<unknown> | undefined = {};
  declare queryParams?: Dict<unknown>;
  declare context?: R | PromiseLike<R> | undefined;
  isResolved = false;
  enterPromise?: globalThis.Promise<unknown> = undefined;
  private beginPromise?: Promise<unknown> = undefined;
  private beginTransition?: InternalTransition<R> = undefined;
  private loadingInvokable?: { promise: PromiseLike<unknown>; settled: boolean } = undefined;
  private managementWasSynchronous = false;
  // The transition whose eager start waits for this route's manager to load.
  private transitionWaitingForLoad?: InternalTransition<R> = undefined;

  constructor(router: Router<R>, name: string, paramNames: string[], management?: RouteManagement) {
    this.name = name;
    this.paramNames = paramNames;
    this.router = router;
    if (management) {
      this._processManagement(management);
    }
  }

  getModel(_transition: InternalTransition<R>): Promise<R | undefined> {
    return Promise.resolve(this.context);
  }

  serialize(_context?: R | null): Dict<unknown> | undefined {
    return this.params || {};
  }

  /**
    Called on every route when a transition starts, before the walk. Starts a
    route that is not classic, so that such routes load in parallel. A classic
    route is left to the walk, so that its timings stay those of v7.4.2.
   */
  beginEnterEagerly(transition: InternalTransition<R>): void {
    if (this.isResolved) {
      return;
    }

    // `manager` is a getter that reads `this.management`, which has the side
    // effect of calling `getRoute` the first time it is read, and for a route
    // of an engine that has not loaded, that call starts the load. So this read
    // makes every route of the transition start loading now, as in v7.4.2, and
    // not when the walk reaches it.
    const manager = this.manager;

    if (manager === undefined) {
      // The route is still loading, and it starts once it has loaded, unless
      // it turns out to be classic (see `startAfterLoad`).
      //
      // This does not wait on `managementPromise`. v7.4.2 waited on a route's
      // promise only once the walk reached the route, so when a route below
      // that one failed to load, nothing handled the rejection and the host
      // heard of it as an unhandled rejection, once for each such route.
      // Waiting here would handle it. The scenarios "an engine fails to load"
      // in classic_lifecycle_test.js pin the reports.
      this.transitionWaitingForLoad = transition;
      return;
    }

    if (!hasClassicInterop(manager)) {
      this.beginEnter(transition, true).catch(() => {
        // Surfaced when the walk reaches the route.
      });
    }
  }

  beginEnter(
    transition: InternalTransition<R>,
    eager = false,
    abortCheckedThisTurn = false
  ): Promise<unknown> {
    if (this.beginPromise !== undefined && this.beginTransition === transition) {
      return this.beginPromise;
    }

    this.beginTransition = transition;

    // A route whose manager was there from the start, and which
    // `beginEnterEagerly` did not start, starts here without waiting a turn of
    // the promise queue. In a transition that is a classic route: the eager
    // call starts every other route. Its promise is the manager's own, with no
    // link of ours in front of it or after it, so a classic route resolves in
    // exactly as many turns as it did in v7.4.2. See the note in
    // `ClassicRouteManager#enter` on why the turns are counted.
    //
    // A classic route whose manager had to load starts here too, once
    // `resolveOnceLoaded` has waited for `managementPromise` and checked for an
    // abort (`abortCheckedThisTurn`). A URL transition chains its check that
    // the route may be reached by URL onto that promise.
    let manager = this.manager;
    if (
      !eager &&
      manager !== undefined &&
      (this.managementWasSynchronous || (abortCheckedThisTurn && hasClassicInterop(manager))) &&
      !transition.isAborted
    ) {
      try {
        this.beginPromise = Promise.resolve(
          this.startEntering(transition, false, abortCheckedThisTurn)
        );
      } catch (error) {
        this.beginPromise = Promise.reject(error);
      }
      return this.beginPromise;
    }

    // Otherwise the route starts once its manager has loaded. A route that the
    // eager call starts, which is one of any kind but classic, waits for its
    // invokable as part of this promise. One of those that was lazily loaded
    // leaves that wait to `resolve`.
    this.beginPromise = Promise.resolve(this.managementPromise)
      .then((management: RouteManagement) => {
        throwIfAborted(transition);
        return management;
      })
      .then(() => this.startEntering(transition, eager));

    return this.beginPromise;
  }

  /**
    Calls `willEnter` and `enter` on the route's manager and starts to load its
    invokable.

    With `joinInvokable` the returned promise also waits for the invokable.
    Without it the returned promise is the manager's enter promise itself, and
    `resolve` waits for the invokable only if it is still loading by then.
   */
  private startEntering(
    transition: InternalTransition<R>,
    joinInvokable: boolean,
    abortCheckedThisTurn = false
  ): globalThis.Promise<unknown> {
    const { manager, bucket } = this;
    if (manager === undefined || bucket === undefined) {
      throw new Error(
        `Route '${this.name}' has no RouteManager attached. Use \`setRouteManager\` to associate one with the route class.`
      );
    }

    // RFC NavigationState: transition-level from/to, populated by
    // routeWillChange before any lifecycle hook runs. Hand-built
    // transitions in unit tests may lack `to`; fall back to this route's
    // own public info.
    const to =
      (transition.to as RouteInfo | undefined) ??
      (ROUTE_INFOS.get(this as unknown as RouteInfosKey) as RouteInfo | undefined) ??
      (this as unknown as RouteInfo);
    const from = (transition.from ?? undefined) as RouteInfo | undefined;

    const navigationArgs: EnterState = {
      from,
      to,
      cancel: () => transition.abort(),
      signal: transition.signal,
      getAncestorPromise: (ancestor: RouteInfo) => {
        const routeInfos = transition[STATE_SYMBOL]?.routeInfos ?? [];
        // Only true ancestors count: searching the whole hierarchy would
        // hand a route its own (or a descendant's) pending enter promise —
        // an easy deadlock for a manager that awaits it. When this info
        // isn't in the transition state (hand-built test transitions),
        // fall back to searching the full list.
        const selfIndex = routeInfos.indexOf(this);
        const ancestors = selfIndex === -1 ? routeInfos : routeInfos.slice(0, selfIndex);
        const matched = ancestors.find((ri) => ri?.name === ancestor.name);
        return matched?.enterPromise ?? Promise.resolve(undefined);
      },
    };

    // The raw transition and the internal route info are classic-interop
    // concerns; only provide them when the manager opts in.
    if (hasClassicInterop(manager)) {
      Object.assign(navigationArgs, { transition, internalRouteInfo: this, abortCheckedThisTurn });
    }

    manager.willEnter(bucket, navigationArgs);

    const enterPromise = manager.enter(bucket, navigationArgs);
    this.enterPromise = enterPromise;

    const invokable = loadInvokable(manager, bucket);

    if (joinInvokable) {
      return Promise.all([enterPromise, Promise.resolve(invokable)]).then(([enteredContext]) => {
        return enteredContext;
      });
    }

    if (isPromise(invokable)) {
      let loading = { promise: invokable, settled: false };
      this.loadingInvokable = loading;
      // A failed load stays unsettled here, so that `resolve` waits for the
      // promise and fails with its reason.
      invokable.then(
        () => {
          loading.settled = true;
        },
        () => {}
      );
    }

    return enterPromise;
  }

  resolve(transition: InternalTransition<R>): Promise<ResolvedRouteInfo<R>> {
    // V742-PARITY-BUG: a known bug, kept on purpose. Do not check here whether
    // the transition was aborted.
    //
    // When a route's `afterModel` aborts the transition or redirects, v7.4.2
    // still marked the route as resolved and called its `redirect` hook, and
    // only then noticed the abort. So `redirect` runs for a transition that is
    // already over, and a `transitionTo` in it replaces the one `afterModel`
    // started. Checking here would be the correct behaviour. It is not done
    // because classic routing matches v7.4.2 bug for bug until the router is
    // replaced. The scenarios "redirect from afterModel" and "abort from
    // afterModel" in classic_lifecycle_test.js pin it.
    //
    // Reading `manager` fetches the route.
    if (this.manager === undefined || !this.managementWasSynchronous) {
      return this.resolveOnceLoaded(transition);
    }

    return this.beginEnter(transition).then((enteredContext) =>
      this.resolveEntered(transition, enteredContext)
    );
  }

  /**
    Resolves a route whose manager came from a promise, in as many turns of the
    promise queue as v7.4.2 took.

    v7.4.2 built a route's whole chain when the walk reached the route, on the
    promise that loaded it: a check for an abort, then the model hooks. Here
    the model hooks are the manager's chain, which exists only once the manager
    has loaded. So:

    - For a classic route the check is made here, one turn after
      `managementPromise` fulfils, and the route starts in that same turn. The
      manager is told (`abortCheckedThisTurn`), so that its chain starts at
      `beforeModel`.
    - The promise returned here is made now and settled by hand, in the
      callback that v7.4.2's last link ran in. Returning the manager's chain
      from a callback of `managementPromise` would cost one more turn at the
      end, because a promise takes a turn to take on another.
    - When the route fails to load, or the transition was aborted while a
      classic route loaded, the route never starts, so there is no chain.
      After a failed load there is no manager to ask for one either, which is
      why this is done here. v7.4.2 passed that rejection down the six links
      that came after the check. The six links at the end of this method stand
      in for them.

    The scenarios with "loads lazily" and "is loading" in
    classic_lifecycle_test.js pin the order of the hooks that this gives.
   */
  private resolveOnceLoaded(transition: InternalTransition<R>): Promise<ResolvedRouteInfo<R>> {
    return new Promise((resolve, reject) => {
      let started: Promise<unknown> = Promise.resolve(this.managementPromise).then(() => {
        let manager = this.manager;
        if (manager !== undefined && hasClassicInterop(manager)) {
          throwIfAborted(transition);
        }
        this.beginEnter(transition, false, true)
          .then((enteredContext) => {
            resolve(this.resolveEntered(transition, enteredContext));
          }, reject)
          .then(undefined, reject);
      });

      // THIS IS PURE NONSENSE, BUT IT MATCHES V7.4.2.
      // Stands in for the links of v7.4.2's chain that came after its first check,
      // so that a failed load, or an abort while a classic route loaded, rejects
      // this promise in as many turns as it did then. See the note above.
      // It is built for every route whose manager comes from a promise, because
      // after a failed load there is no manager to build it. When the route starts,
      // these links fulfil and do nothing.
      started
        .then() // beforeModel
        .then() // check
        .then() // model
        .then() // check
        .then() // afterModel
        .then(undefined, reject); // the route is marked as resolved
    });
  }

  private resolveEntered(
    transition: InternalTransition<R>,
    enteredContext: unknown
  ): ResolvedRouteInfo<R> | Promise<ResolvedRouteInfo<R>> {
    let loading = this.loadingInvokable;
    if (loading !== undefined && !loading.settled) {
      return Promise.resolve(loading.promise).then(() =>
        this.becomeResolved(transition, enteredContext as R | undefined)
      );
    }

    return this.becomeResolved(transition, enteredContext as R | undefined);
  }

  becomeResolved(
    transition: InternalTransition<R> | null,
    resolvedContext: R | undefined
  ): ResolvedRouteInfo<R> {
    let params = this.serialize(resolvedContext);

    if (transition) {
      this.stashResolvedModel(transition, resolvedContext);
      transition[PARAMS_SYMBOL] = transition[PARAMS_SYMBOL] || {};
      transition[PARAMS_SYMBOL][this.name] = params;
    }

    let context;
    let contextsMatch = resolvedContext === this.context;

    if ('context' in this || !contextsMatch) {
      context = resolvedContext;
    }

    // SAFETY: Since this is just for lookup, it should be safe
    let cached = ROUTE_INFOS.get(this as unknown as InternalRouteInfo);
    let resolved = new ResolvedRouteInfo<R>(
      this.router,
      this.name,
      this.paramNames,
      params,
      this.management!,
      context,
      this.enterPromise
    );

    if (cached !== undefined) {
      // SAFETY: This is potentially a bit risker, but for what we're doing, it should be ok.
      ROUTE_INFOS.set(resolved as unknown as InternalRouteInfo, cached);
    }

    return resolved;
  }

  shouldSupersede(routeInfo?: InternalRouteInfo<R>) {
    // Prefer this newer routeInfo over `other` if:
    // 1) The other one doesn't exist
    // 2) The names don't match
    // 3) This route has a context that doesn't match
    //    the other one (or the other one doesn't have one).
    // 4) This route has parameters that don't match the other.
    if (!routeInfo) {
      return true;
    }

    let contextsMatch = routeInfo.context === this.context;
    return (
      routeInfo.name !== this.name ||
      ('context' in this && !contextsMatch) ||
      (this.hasOwnProperty('params') && !paramsMatch(this.params, routeInfo.params))
    );
  }

  get management(): RouteManagement | undefined {
    // _management could be set to either a management pair or undefined, so we
    // compare against null to know when it's been set
    if (this._management !== null) {
      return this._management;
    }

    return this.fetchManagement();
  }

  set management(management: RouteManagement | undefined) {
    this._management = management;
  }

  get hasResolvedManagement(): boolean {
    return this._management !== null && this._management !== undefined;
  }

  get manager(): RouteManager | undefined {
    return this.management?.manager;
  }

  get bucket(): RouteStateBucket | undefined {
    return this.management?.bucket;
  }

  get inaccessibleByURL(): boolean {
    return this.router.isRouteInaccessibleByURL(this.name);
  }

  get managementPromise(): Promise<RouteManagement> {
    if (this._managementPromise) {
      return this._managementPromise;
    }

    this.fetchManagement();

    return this._managementPromise!;
  }

  set managementPromise(managementPromise: Promise<RouteManagement>) {
    this._managementPromise = managementPromise;
  }

  protected log(transition: InternalTransition<R>, message: string) {
    if (transition.log) {
      transition.log(this.name + ': ' + message);
    }
  }

  private stashResolvedModel(transition: InternalTransition<R>, resolvedModel: R | undefined) {
    transition.resolvedModels = transition.resolvedModels || {};
    // SAFETY: It's unfortunate that we have to do this cast. It should be safe though.
    transition.resolvedModels[this.name] = resolvedModel;
  }

  // Starts a route whose manager has just loaded, for the transition whose
  // eager start found it still loading. A classic route is left to the walk.
  private startAfterLoad(management: RouteManagement) {
    let transition = this.transitionWaitingForLoad;
    this.transitionWaitingForLoad = undefined;

    if (transition !== undefined && !hasClassicInterop(management.manager)) {
      this.beginEnter(transition).catch(() => {
        // Surfaced when the walk reaches the route.
      });
    }
  }

  private fetchManagement() {
    let management = this.router.getRoute(this.name);
    return this._processManagement(management);
  }

  private _processManagement(management: RouteManagement | Promise<RouteManagement>) {
    // Setup a managementPromise so that we can wait for asynchronously loaded routes
    this.managementPromise = Promise.resolve(management);

    // Wait until the 'management' property has been updated when chaining to a
    // route that is a promise
    if (isPromise(management)) {
      this.managementPromise = this.managementPromise.then((m) => {
        this.management = m;
        this.startAfterLoad(m);
        return m;
      });
      // set to undefined to avoid recursive loop in the management getter
      this.management = undefined;
      return undefined;
    } else if (management) {
      this.management = management;
      this.managementWasSynchronous = true;
      return management;
    }

    return undefined;
  }
}

export class ResolvedRouteInfo<R = unknown> extends InternalRouteInfo<R> {
  isResolved: boolean;
  context: R | undefined;
  constructor(
    router: Router<R>,
    name: string,
    paramNames: string[],
    params: Dict<unknown> | undefined,
    management: RouteManagement,
    context?: R,
    enterPromise?: globalThis.Promise<unknown>
  ) {
    super(router, name, paramNames, management);
    this.params = params;
    this.isResolved = true;
    this.context = context;
    this.enterPromise = enterPromise;
  }

  resolve(transition: InternalTransition<R>): Promise<this> {
    // A ResolvedRouteInfo just resolved with itself.
    if (transition && transition.resolvedModels) {
      transition.resolvedModels[this.name] = this.context;
    }
    return Promise.resolve(this);
  }
}

export class UnresolvedRouteInfoByParam<R = unknown> extends InternalRouteInfo<R> {
  params: Dict<unknown> = {};
  constructor(
    router: Router<R>,
    name: string,
    paramNames: string[],
    params: Dict<unknown> | undefined,
    management?: RouteManagement
  ) {
    super(router, name, paramNames, management);
    if (params) {
      this.params = params;
    }
  }

  getModel(transition: InternalTransition<R>): Promise<R | undefined> {
    let fullParams = this.params;
    if (transition && transition[QUERY_PARAMS_SYMBOL]) {
      fullParams = {};
      merge(fullParams, this.params);
      fullParams['queryParams'] = transition[QUERY_PARAMS_SYMBOL];
    }

    let result: R | PromiseLike<R> | undefined;

    let { manager, bucket } = this;
    if (manager !== undefined && hasClassicInterop(manager) && bucket !== undefined) {
      result = manager.getContext(bucket, fullParams, transition) as R | PromiseLike<R> | undefined;
    }

    if (result && isTransition(result)) {
      result = undefined;
    }

    return Promise.resolve(result);
  }
}

export class UnresolvedRouteInfoByObject<R = unknown> extends InternalRouteInfo<R> {
  serializer?: SerializerFunc<R>;
  constructor(
    router: Router<R>,
    name: string,
    paramNames: string[],
    context: R | PromiseLike<R> | undefined
  ) {
    super(router, name, paramNames);
    this.context = context;
    this.serializer = this.router.getSerializer(name);
  }

  getModel(transition: InternalTransition<R>) {
    if (this.router.log !== undefined) {
      this.router.log(this.name + ': resolving provided model');
    }
    return super.getModel(transition);
  }

  /**
    @private

    Serializes a route using its custom `serialize` method or
    by a default that looks up the expected property name from
    the dynamic segment.

    @param {Object} model the model to be serialized for this route
  */
  serialize(model?: R): Dict<unknown> | undefined {
    let { paramNames, context } = this;

    if (!model) {
      // SAFETY: By the time we serialize, we expect to be resolved.
      // This may not be an entirely safe assumption though no tests fail.
      model = context as R;
    }

    let object: Dict<unknown> = {};
    if (isParam(model)) {
      object[paramNames[0]!] = model;
      return object;
    }

    // Use custom serialize if it exists.
    if (this.serializer) {
      // invoke this.serializer unbound (getSerializer returns a stateless function)
      return this.serializer.call(null, model, paramNames);
    } else {
      let { manager, bucket } = this;
      if (manager !== undefined && hasClassicInterop(manager) && bucket !== undefined) {
        return manager.serializeContext(bucket, this, model) as Dict<unknown> | undefined;
      }
    }

    if (paramNames.length !== 1) {
      return;
    }

    let name = paramNames[0]!;

    if (/_id$/.test(name)) {
      // SAFETY: Model is supposed to extend IModel already
      object[name] = (model as IModel).id;
    } else {
      object[name] = model;
    }
    return object;
  }
}

function paramsMatch(a: Dict<unknown> | undefined, b: Dict<unknown> | undefined) {
  if (a === b) {
    // Both are identical, may both be undefined
    return true;
  }

  if (!a || !b) {
    // Only one is undefined, already checked they aren't identical
    return false;
  }

  // Note: this assumes that both params have the same
  // number of keys, but since we're comparing the
  // same routes, they should.
  for (let k in a) {
    if (a.hasOwnProperty(k) && a[k] !== b[k]) {
      return false;
    }
  }
  return true;
}
