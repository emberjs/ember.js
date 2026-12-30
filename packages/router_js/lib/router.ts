/* eslint-disable no-prototype-builtins */
import type { MatchCallback, Params, QueryParams } from 'route-recognizer';
import RouteRecognizer from 'route-recognizer';
import { Promise } from 'rsvp';
import type { Dict, Maybe, Option } from './core';
import type { RouteInfo, RouteInfoWithAttributes } from './route-info';
import type InternalRouteInfo from './route-info';
import { toReadOnlyRouteInfo } from './route-info';
import type { OpaqueTransition, PublicTransition as Transition } from './transition';
import InternalTransition, { logAbort, QUERY_PARAMS_SYMBOL, STATE_SYMBOL } from './transition';
import type { RouteManagement } from './route-manager';
import { hasClassicInterop, loadInvokable } from './route-manager';
import { isTransitionAborted, throwIfAborted } from './transition-aborted-error';
import type { TransitionIntent } from './transition-intent';
import NamedTransitionIntent from './transition-intent/named-transition-intent';
import URLTransitionIntent from './transition-intent/url-transition-intent';
import type { TransitionError } from './transition-state';
import TransitionState from './transition-state';
import type { ChangeList, ModelsAndQueryParams } from './utils';
import {
  extractQueryParams,
  forEach,
  getChangelist,
  isPromise,
  log,
  merge,
  promiseLabel,
} from './utils';

export interface SerializerFunc<T> {
  (model: T, params: string[]): Dict<unknown>;
}

export interface ParsedHandler {
  handler: string;
  names: string[];
}

export default abstract class Router<R = unknown> {
  private _lastQueryParams = {};
  log?: (message: string) => void;
  state?: TransitionState<R> = undefined;
  oldState: Maybe<TransitionState<R>> = undefined;
  activeTransition?: InternalTransition<R> = undefined;
  currentRouteInfos?: InternalRouteInfo<R>[] = undefined;
  _changedQueryParams?: Dict<unknown> = undefined;
  currentSequence = 0;
  recognizer: RouteRecognizer;

  constructor(logger?: (message: string) => void) {
    this.log = logger;
    this.recognizer = new RouteRecognizer();
    this.reset();
  }

  abstract getRoute(name: string): RouteManagement | Promise<RouteManagement>;
  abstract getSerializer(name: string): SerializerFunc<R> | undefined;
  abstract updateURL(url: string): void;
  abstract replaceURL(url: string): void;
  abstract willTransition(
    oldRouteInfos: InternalRouteInfo<R>[],
    newRouteInfos: InternalRouteInfo<R>[],
    transition: Transition
  ): void;
  abstract didTransition(routeInfos: InternalRouteInfo<R>[]): void;
  abstract triggerEvent(
    routeInfos: InternalRouteInfo<R>[],
    ignoreFailure: boolean,
    name: string,
    args: unknown[]
  ): void;

  abstract routeWillChange(transition: Transition): void;
  abstract routeDidChange(transition: Transition): void;
  abstract transitionDidError(error: TransitionError, transition: Transition): Transition | Error;

  isRouteInaccessibleByURL(_routeName: string): boolean {
    return false;
  }

  // -- Manager-driven transition lifecycle -------------------------------------
  //
  // The three `on*` methods below drive the RouteManager lifecycle for every
  // router. Host routers (EmberRouter's microlib, the test router) customize
  // behaviour through the small protected hooks rather than re-implementing
  // the orchestration.

  /**
    Whether the host application is tearing down. A destroyed router skips
    the post-settle lifecycle (didEnter/didExit, URL update, events).
   */
  protected isRouterDestroyed(): boolean {
    return false;
  }

  /**
    Host hook: schedule a render-tree update because `currentRouteInfos`
    changed. EmberRouter renders by scheduling `_setOutlets`; the default is
    a no-op for hosts that don't render.

    Routes render when their transition settles, or when a loading or error
    substate is entered. Nothing renders while a transition is resolving.
   */
  protected scheduleOutletUpdate(): void {}

  /**
    Host hook: a hook threw while the classic routes of a transition were
    exited and set up. EmberRouter fires the classic `error` event before it
    aborts. The router throws the error again afterwards, so the transition's
    promise rejects.

    Called only for a transition that settles by the v7.4.2 rules. See
    `settleRoutes`.
   */
  protected settleDidError(_error: unknown, transition: InternalTransition<R>): void {
    transition.abort();
  }

  /**
    Host hook: a hook threw in a navigation that settled by the new rules,
    and the navigation has completed. EmberRouter fires the classic `error`
    event from the new routes, so that an error substate can replace them.
    Nothing is aborted, because the router's state and the URL are already
    the new ones. The router throws the error again afterwards.
   */
  protected completedNavigationDidError(
    _error: unknown,
    _transition: InternalTransition<R>
  ): void {}

  /**
    Host hook: the invokable of a route that was entered as a substate failed
    to load. The default is a no-op for hosts that have nowhere to report it.
   */
  protected reportSubstateInvokableError(_routeInfo: InternalRouteInfo<R>, _error: unknown): void {}

  // -- The settle phase --------------------------------------------------------
  //
  // Once every route of a navigation has resolved, the router exits the routes
  // that are left and enters the new ones. `settleRoutes` does this for a
  // completed transition and for a loading or error substate. It calls four
  // of a manager's hooks: `willExit` on every exiting route, then `exit` on
  // each, then `didEnter` on every entering route, then `didExit` on every
  // exited route. That is their order in the Route Manager RFC's diagram,
  // except that the diagram calls `willExit` when the navigation starts,
  // before any `willEnter`. Here it runs once every route has resolved.
  //
  // The other hooks are called elsewhere:
  //
  // - `willEnter`, `enter` and `getInvokable` are called while the routes
  //   resolve, which is before the settle phase, from `startEntering` in
  //   route-info.ts. A substate is put in place without resolving. It gets no
  //   `willEnter` and no `enter`, and its `getInvokable` is called from
  //   `loadSubstateInvokables` below.
  // - `createRoute` and `getDestroyable` are called when a route is first
  //   needed, from the host's `getRoute`.
  // - `getRouteWrapper` is called by the host when a route renders.
  //
  // Two sets of rules
  //
  // The order of the hooks is always the same. What differs is what the router
  // does when a hook throws or starts another navigation. There are two sets
  // of rules for that, and `everyRouteIsClassic` picks one per navigation.
  //
  // The new rules are for a navigation in which any route of the old
  // state or of the new state has a manager that is not classic, including
  // routes that the navigation keeps:
  //
  // - The navigation can be stopped only before the first `exit`: by
  //   `cancel()` in `willExit`, by a `willExit` that throws, or because
  //   another navigation has replaced it. Nothing has changed at that point.
  // - After the first `exit` it always completes. Every remaining hook runs,
  //   and the router's state moves to the new routes.
  // - A hook that throws after the first `exit` does not stop it. The first
  //   error is kept and handed to the caller when the routine has finished.
  // - So a route that gets `didEnter` gets `exit` exactly once, when it is
  //   left, and no route gets `exit` without a `didEnter` before it.
  //
  // The v7.4.2 rules are for a navigation in which every route is classic.
  // They are what the router did up to v7.4.2, before there were route
  // managers:
  //
  // - Nothing checks whether the transition is still wanted before the exit
  //   hooks or between them. The first check comes after `activate` of the
  //   first route that is entered.
  // - A throw from an exit hook ends the routine at once, with nothing put
  //   back.
  // - A throw, or a redirect, while routes are set up ends the routine too.
  //   The router's old state is put back, although the old routes have exited
  //   and some of the new ones have been set up.
  //
  // Why there are two
  //
  // The v7.4.2 rules can call a route's hooks in an order that makes no
  // sense: a route can exit twice, or be set up and never exit. Those are
  // bugs. They are kept because classic routing has to behave exactly as it
  // did in v7.4.2, bugs included, until the router is replaced: an app can
  // depend on any of it.
  //
  // A manager that is not classic has no such history. It needs every route
  // that got `didEnter` to get `exit` exactly once, when it is left, so that
  // it can undo in `exit` what it set up in `didEnter`. The two cannot be had
  // at once, because an exit cannot be undone. When something fails after the
  // old routes have exited, the router has three choices:
  //
  // - Make the old routes current again without entering them. That is what
  //   v7.4.2 did. The router then has routes as current that have been
  //   deactivated and whose templates are gone.
  // - Enter the old routes again. That is a second navigation, back to where
  //   the app came from. Its hooks can fail in their turn, and `enter` is
  //   asynchronous, so it cannot happen inside the settle phase.
  // - Finish the navigation that is under way. That needs nothing new, and
  //   every route that got `didEnter` gets `exit` exactly once.
  //
  // The new rules take the third. So each navigation follows one set of
  // rules for all of its routes, and one that mixes classic routes with others
  // follows the new rules.
  //
  // Why the v7.4.2 rules are in the router and not in the classic manager
  //
  // A classic manager can reach the router through its route, and it could set
  // the router's state from inside a hook. What it cannot do is steer the
  // routine that called it. After a hook throws or aborts, it is this routine
  // that decides whether the next hook runs, whether the URL is updated and
  // whether the final events fire, and the v7.4.2 rules differ from the
  // new rules in exactly those decisions:
  //
  // - After a setup hook fails, no further route is set up, the URL is not
  //   updated and the final events do not fire. The old state is put back at
  //   the same point, from the copy that this routine holds.
  // - A throw from an exit hook has left the manager by the time anything is
  //   decided. Whether the routine stops or goes on is up to its caller.
  // - The `didTransition` action is fired by the router, after its own work
  //   on the URL and the query params, and a throw from it lands in the
  //   router's `catch`.
  //
  // What a classic route can do by itself is in the classic manager: the abort
  // check between `activate` and `setup`, and rendering nothing once it has
  // exited.
  //
  // Each place where the v7.4.2 rules reproduce a bug is marked
  // V742-PARITY-BUG. They go when classic interop goes.

  // Picks the rules for a navigation between these two states: true for the
  // v7.4.2 rules, false for the new rules. A route whose manager has not
  // loaded yet does not count either way.
  private everyRouteIsClassic(oldState: TransitionState<R>, newState: TransitionState<R>): boolean {
    for (const routeInfos of [oldState.routeInfos, newState.routeInfos]) {
      for (const routeInfo of routeInfos) {
        const manager = routeInfo.manager;
        if (manager !== undefined && !hasClassicInterop(manager)) {
          return false;
        }
      }
    }
    return true;
  }

  private settleRoutes(
    newState: TransitionState<R>,
    transition: InternalTransition<R>,
    cancel: () => void,
    asV742: boolean
  ): { partition: RoutePartition<R>; failure: { error: unknown } | undefined } {
    const partition = this.partitionRoutes(this.state!, newState);
    const from = (transition.from ?? undefined) as RouteInfo | undefined;
    const to = transition.to as RouteInfo;

    // Calls a manager hook. By the v7.4.2 rules a hook that throws ends the
    // routine. By the new rules the first error is kept in `failure` and
    // the routine goes on. See "Two sets of rules" above. The error is
    // wrapped, because a hook can throw `undefined`.
    let failure: { error: unknown } | undefined;
    const callHookOrKeepError = (hook: () => void) => {
      if (asV742) {
        hook();
        return;
      }
      try {
        hook();
      } catch (error) {
        failure ??= { error };
      }
    };

    let cancelled = false;
    const cancelNavigation = () => {
      cancelled = true;
      cancel();
    };

    // The two loops that follow, `willExit` and `exit`, run before `this.state`
    // is set to the new routes further down. A hook that asks the router where
    // it is, through the router service or by starting another transition, is
    // therefore still told the old routes, as in v7.4.2. Keep the loops above
    // the swap.
    try {
      for (const routeInfo of partition.exited) {
        this.callWillExit(routeInfo, transition, from, to, cancelNavigation);
      }
    } catch (error) {
      // A `willExit` hook that throws stops the navigation as a cancel does,
      // and the error is thrown on to the caller.
      //
      // This only matters by the new rules. The loop above calls
      // `willExit` for routes that are being left, and for those the classic
      // manager's `willExit` has nothing to do, because it resets them in
      // `exit`. So nothing here can throw when every route is classic, and
      // v7.4.2 has no behaviour to match.
      if (!asV742) {
        cancelNavigation();
      }
      throw error;
    }

    // Stop here if a `willExit` hook cancelled the navigation, or if another
    // navigation has replaced it. No route has exited yet, so nothing has
    // changed.
    //
    // The v7.4.2 rules do not stop here, which is what `!asV742` is for.
    // v7.4.2 never checked whether a transition was still wanted before it
    // exited the old routes. The notes on the exit loop below say what that
    // leads to.
    if (!asV742 && (cancelled || transition.isAborted)) {
      throw logAbort(transition);
    }

    if (asV742) {
      // The exit hooks run with nothing around them by the v7.4.2 rules. Two
      // known bugs follow. "Two sets of rules" above says why they are kept,
      // and the scenarios named here are in classic_lifecycle_test.js.
      //
      // V742-PARITY-BUG: a known bug, kept on purpose. A redirect from an exit
      // hook is not noticed until a route has been activated.
      //
      // When `resetController` or `deactivate` of a classic route starts
      // another transition, this one is aborted. v7.4.2 exited the remaining
      // routes anyway, swapped its state, called `activate` on the first
      // route to be entered, and only then noticed the abort and put the old
      // state back. So a route is activated for a transition that is over,
      // and it is never deactivated. By the new rules the rest of this
      // navigation's hooks run before the new one starts. Pinned by "redirect
      // from resetController" and "redirect from deactivate".
      //
      // V742-PARITY-BUG: a known bug, kept on purpose. A throw from an exit
      // hook ends the routine here, with nothing put back and nothing moved
      // on.
      //
      // The routes below the one that threw have exited, and that route has
      // partly exited, but the router still has them as its current routes.
      // The `error` event then tries to enter the error substate, which exits
      // the same routes again. If the hook throws again, the substate is
      // never entered and the app stays on a route that has been deactivated.
      // By the new rules the error is kept and the next route exits.
      // Pinned by "resetController throws on a route that is left" and
      // "deactivate throws on a route that is left".
      for (const routeInfo of partition.exited) {
        this.callExit(routeInfo, transition, from, to);
      }
    } else {
      // By the new rules every route exits, and the first error is kept
      // for the caller.
      for (const routeInfo of partition.exited) {
        callHookOrKeepError(() => this.callExit(routeInfo, transition, from, to));
      }
    }

    // From here on the new routes are the router's state.
    const oldState = this.state!;
    this.oldState = oldState;
    this.state = newState;

    // A route joins the current routes once it has been set up.
    const current = partition.unchanged.slice();
    this.currentRouteInfos = current;

    const enterRoute = (routeInfo: InternalRouteInfo<R>, enter: boolean) => {
      callHookOrKeepError(() => this.callDidEnter(routeInfo, transition, from, to, enter, asV742));
      if (asV742) {
        throwIfAborted(transition);
      }
      current.push(routeInfo);
    };

    const enterRoutes = () => {
      // A classic route that stays with a new context is reset here and set
      // up again below. The RFC leaves a route that stays to its manager, so
      // no other manager is called for it. The check is made for each route,
      // because a navigation can mix classic routes with others.
      for (const routeInfo of partition.reset) {
        const { manager, bucket } = routeInfo;
        if (manager !== undefined && bucket !== undefined && hasClassicInterop(manager)) {
          callHookOrKeepError(() =>
            manager.willExit(bucket, {
              from,
              to,
              cancel: cancelNavigation,
              transition,
              internalRouteInfo: routeInfo,
              isExiting: false,
            })
          );
        }
      }

      for (const routeInfo of partition.updatedContext) {
        enterRoute(routeInfo, false);
      }

      for (const routeInfo of partition.entered) {
        if (routeInfo.hasResolvedManagement) {
          enterRoute(routeInfo, true);
        } else {
          // A substate can be a route that is still loading, for example
          // across an engine boundary. It is entered once it has loaded.
          void routeInfo.managementPromise.then(() => enterRoute(routeInfo, true));
        }
      }
    };

    if (asV742) {
      try {
        enterRoutes();
      } catch (error) {
        // V742-PARITY-BUG: a known bug, kept on purpose. The old state is put
        // back when a route cannot be set up.
        //
        // When `activate` or `setupController` of a classic route throws, or
        // starts another transition, the routes that were left have already
        // exited and the routes above the failing one have been set up.
        // v7.4.2 made the old routes current again without entering them, and
        // dropped the new ones without exiting them. Whatever comes next, an
        // error substate or the redirect, therefore exits the old routes a
        // second time and never exits the routes that had been set up. By the
        // new rules the navigation completes.
        //
        // "Two sets of rules" above says why it is kept. Pinned by
        // "setupController throws once, then the route is entered again" and
        // "redirect from setupController" in classic_lifecycle_test.js.
        this.state = oldState;
        this.currentRouteInfos = oldState.routeInfos;
        throw error;
      }
    } else {
      enterRoutes();
    }

    for (const routeInfo of partition.exited) {
      callHookOrKeepError(() => this.callDidExit(routeInfo, transition, from, to));
    }

    this.state.queryParams = this.finalizeQueryParamChange(
      current,
      newState.queryParams,
      transition
    );

    return { partition, failure };
  }

  private callWillExit(
    routeInfo: InternalRouteInfo<R>,
    transition: InternalTransition<R>,
    from: RouteInfo | undefined,
    to: RouteInfo,
    cancel: () => void
  ): void {
    const { manager, bucket } = routeInfo;
    if (manager === undefined || bucket === undefined) {
      return;
    }

    if (hasClassicInterop(manager)) {
      manager.willExit(bucket, {
        from,
        to,
        cancel,
        transition,
        internalRouteInfo: routeInfo,
        isExiting: true,
      });
    } else {
      manager.willExit(bucket, { from, to, cancel });
    }
  }

  private callExit(
    routeInfo: InternalRouteInfo<R>,
    transition: InternalTransition<R>,
    from: RouteInfo | undefined,
    to: RouteInfo
  ): void {
    const { manager, bucket } = routeInfo;
    if (manager === undefined || bucket === undefined) {
      return;
    }

    if (hasClassicInterop(manager)) {
      manager.exit(bucket, { from, to, transition });
    } else {
      manager.exit(bucket, { from, to });
    }
  }

  private callDidEnter(
    routeInfo: InternalRouteInfo<R>,
    transition: InternalTransition<R>,
    from: RouteInfo | undefined,
    to: RouteInfo,
    enter: boolean,
    asV742: boolean
  ): void {
    const { manager, bucket } = routeInfo;
    if (manager === undefined || bucket === undefined) {
      return;
    }

    // A classic manager gets `didEnter` every time: for a route that is
    // entered, for a route that stays with a new context, and for a substate.
    // It is told which rules the navigation follows, because by the new rules
    // a route that is entered is always set up.
    if (hasClassicInterop(manager)) {
      manager.didEnter(bucket, {
        from,
        to,
        transition,
        internalRouteInfo: routeInfo,
        enter,
        stopIfAborted: asV742,
      });
      return;
    }

    // Any other manager gets `didEnter` only for a route that a navigation
    // enters. A route that stays with a new context is the manager's own
    // concern, and a route put in place as a substate has had no `willEnter`
    // and no `enter`.
    if (enter && !transition.isIntermediate) {
      manager.didEnter(bucket, { from, to });
    }
  }

  private callDidExit(
    routeInfo: InternalRouteInfo<R>,
    transition: InternalTransition<R>,
    from: RouteInfo | undefined,
    to: RouteInfo
  ): void {
    const { manager, bucket } = routeInfo;
    if (manager === undefined || bucket === undefined) {
      return;
    }

    if (hasClassicInterop(manager)) {
      manager.didExit(bucket, { from, to, transition, internalRouteInfo: routeInfo });
    } else {
      manager.didExit(bucket, { from, to });
    }
  }

  // Called when `intermediateTransitionTo` fires (a classic loading or error
  // substate). The routes the substate replaces exit here, and the substate is
  // set up, by the same routine as at the end of a transition.
  //
  // A hook that throws leaves through the `catch` in `transitionByIntent`.
  onIntermediateTransition(newState: TransitionState<R>, transition: InternalTransition<R>): void {
    const asV742 = this.everyRouteIsClassic(this.state!, newState);

    // `transition` is the substate's own; cancelling an exit stops the
    // navigation that is still in flight, if any.
    const inFlight = this.activeTransition;
    const cancel = () => inFlight?.abort();

    const { partition, failure } = this.settleRoutes(newState, transition, cancel, asV742);

    this.scheduleOutletUpdate();
    this.loadSubstateInvokables([...partition.updatedContext, ...partition.entered]);

    if (failure !== undefined) {
      throw failure.error;
    }
  }

  // A route's invokable is loaded when the route begins to enter. A substate
  // is put in place directly, so its invokable is loaded here. There is no
  // transition to fail if the load fails, so the host reports the error, and
  // it is thrown again to reach the host as an unhandled rejection.
  private loadSubstateInvokables(routeInfos: InternalRouteInfo<R>[]): void {
    for (const routeInfo of routeInfos) {
      if (!routeInfo.hasResolvedManagement) {
        continue;
      }

      const { manager, bucket } = routeInfo;
      if (manager === undefined || bucket === undefined) {
        continue;
      }

      const invokable = loadInvokable(manager, bucket);
      if (isPromise<object>(invokable)) {
        void invokable.then(undefined, (error: unknown) => {
          this.reportSubstateInvokableError(routeInfo, error);
          throw error;
        });
      }
    }
  }

  // Called once every route in the transition has resolved. Exits and enters
  // the routes, then updates the URL and fires the events that end a
  // transition.
  onTransitionSettled(
    activeTransition: InternalTransition<R>,
    newState: TransitionState<R>
  ): Promise<unknown> | undefined {
    if (this.isRouterDestroyed()) {
      return undefined;
    }

    const asV742 = this.everyRouteIsClassic(this.state!, newState);
    const cancel = () => activeTransition.abort();

    try {
      let { failure } = this.settleRoutes(newState, activeTransition, cancel, asV742);

      // A hook has aborted the transition, without a throw to say so.
      if (activeTransition.isAborted) {
        if (asV742) {
          // V742-PARITY-BUG: a known bug, kept on purpose. A transition that is
          // aborted after its routes have exited and been set up, for example
          // from a route's `serializeQueryParam` while query params are
          // finalised, rejects here without updating the URL or firing the
          // final events. The router service then still reports the old route
          // while the new one is on screen. v7.4.2 did the same. By the new
          // rules the navigation completes. Pinned by "a transition aborted
          // while its query params are finalised keeps the old route, as in
          // v7.4.2" in query_params_test.js.
          return Promise.reject(logAbort(activeTransition));
        }

        // By the new rules the hooks have all run and the new routes are
        // the router's state. What is left depends on why it was aborted.
        const replaced =
          this.activeTransition !== undefined && this.activeTransition !== activeTransition;

        if (replaced) {
          // A hook started another navigation. That one will update the URL
          // and fire the final events. The outlets are updated now, so that
          // routes that have exited do not stay on screen while it loads.
          this.scheduleOutletUpdate();
          return Promise.reject(failure !== undefined ? failure.error : logAbort(activeTransition));
        }

        // Nothing has replaced it. Routes have exited, so it is too late to
        // stop: the navigation finishes like any other, and its promise
        // rejects at the end.
        if (failure === undefined) {
          failure = { error: logAbort(activeTransition) };
        }
      }

      this._updateURL(activeTransition, newState);

      activeTransition.isActive = false;
      // Only clear `activeTransition` if it's still us; a newer transition
      // may already have replaced it.
      if (this.activeTransition === activeTransition) {
        this.activeTransition = undefined;
      }

      this.scheduleOutletUpdate();

      const routeInfos = this.currentRouteInfos!;

      if (asV742) {
        // V742-PARITY-BUG: a known bug, kept on purpose. A throw from the
        // `didTransition` action is handled like a throw from a setup hook,
        // although the transition is complete by then.
        //
        // When a classic route's `didTransition` action throws, the `catch`
        // below fires the `error` event and aborts. The new routes are
        // current and the URL has been updated, so the app enters the error
        // substate from the new routes while the transition is reported as
        // aborted, from the old route to itself. `routeDidChange` never fires
        // for the route the URL shows. By the new rules the error is kept
        // and the transition ends as usual.
        //
        // "Two sets of rules" above `settleRoutes` says why it is kept. Pinned
        // by "the didTransition action throws" in classic_lifecycle_test.js.
        this.triggerEvent(routeInfos, true, 'didTransition', []);
      } else {
        try {
          this.triggerEvent(routeInfos, true, 'didTransition', []);
        } catch (error) {
          if (failure === undefined) {
            failure = { error };
          }
        }
      }

      this.didTransition(routeInfos);
      this.toInfos(activeTransition, newState.routeInfos, true);
      this.routeDidChange(activeTransition);

      if (failure !== undefined) {
        if (!isTransitionAborted(failure.error)) {
          this.completedNavigationDidError(failure.error, activeTransition);
        }
        throw failure.error;
      }

      return undefined;
    } catch (error) {
      if (asV742 && !isTransitionAborted(error)) {
        this.settleDidError(error, activeTransition);
      }

      throw error;
    }
  }

  /**
    The main entry point into the router. The API is essentially
    the same as the `map` method in `route-recognizer`.

    This method extracts the String handler at the last `.to()`
    call and uses it as the name of the whole route.

    @param {Function} callback
  */
  map(callback: MatchCallback) {
    this.recognizer.map(callback, function (recognizer, routes) {
      for (let i = routes.length - 1, proceed = true; i >= 0 && proceed; --i) {
        let route = routes[i]!;
        let handler = route.handler as string;
        recognizer.add(routes, { as: handler });
        proceed = route.path === '/' || route.path === '' || handler.slice(-6) === '.index';
      }
    });
  }

  hasRoute(route: string) {
    return this.recognizer.hasRoute(route);
  }

  queryParamsTransition(
    changelist: ChangeList,
    wasTransitioning: boolean,
    oldState: TransitionState<R>,
    newState: TransitionState<R>
  ): OpaqueTransition {
    this.fireQueryParamDidChange(newState, changelist);

    if (!wasTransitioning && this.activeTransition) {
      // One of the routes in queryParamsDidChange
      // caused a transition. Just return that transition.
      return this.activeTransition;
    } else {
      // Running queryParamsDidChange didn't change anything.
      // Just update query params and be on our way.

      // We have to return a noop transition that will
      // perform a URL update at the end. This gives
      // the user the ability to set the url update
      // method (default is replaceState).
      let newTransition = new InternalTransition<R>(this, undefined, undefined);
      newTransition.queryParamsOnly = true;

      oldState.queryParams = this.finalizeQueryParamChange(
        newState.routeInfos,
        newState.queryParams,
        newTransition
      );

      newTransition[QUERY_PARAMS_SYMBOL] = newState.queryParams;

      this.toReadOnlyInfos(newTransition, newState);

      this.routeWillChange(newTransition);

      newTransition.promise = newTransition.promise!.then(
        (result: TransitionState<R> | object | Error | undefined) => {
          if (!newTransition.isAborted) {
            this._updateURL(newTransition, oldState);
            this.didTransition(this.currentRouteInfos!);
            this.toInfos(newTransition, newState.routeInfos, true);
            this.routeDidChange(newTransition);
          }
          return result;
        },
        null,
        promiseLabel('Transition complete')
      );

      return newTransition;
    }
  }

  transitionByIntent(intent: TransitionIntent<R>, isIntermediate: boolean): InternalTransition<R> {
    try {
      return this.getTransitionByIntent(intent, isIntermediate);
    } catch (e) {
      return new InternalTransition<R>(this, intent, undefined, e, undefined);
    }
  }

  recognize(url: string): Option<RouteInfo> {
    let intent = new URLTransitionIntent<R>(this, url);
    let newState = this.generateNewState(intent);

    if (newState === null) {
      return newState;
    }

    let readonlyInfos = toReadOnlyRouteInfo(newState.routeInfos, newState.queryParams, {
      includeAttributes: false,
      localizeMapUpdates: true,
    });
    return readonlyInfos[readonlyInfos.length - 1] as RouteInfo;
  }

  recognizeAndLoad(url: string): Promise<RouteInfoWithAttributes> {
    let intent = new URLTransitionIntent<R>(this, url);
    let newState = this.generateNewState(intent);

    if (newState === null) {
      return Promise.reject(`URL ${url} was not recognized`);
    }

    let newTransition: OpaqueTransition = new InternalTransition<R>(
      this,
      intent,
      newState,
      undefined
    );
    return newTransition.then(() => {
      let routeInfosWithAttributes = toReadOnlyRouteInfo(
        newState!.routeInfos,
        newTransition[QUERY_PARAMS_SYMBOL],
        {
          includeAttributes: true,
          localizeMapUpdates: false,
        }
      ) as RouteInfoWithAttributes[];
      return routeInfosWithAttributes[routeInfosWithAttributes.length - 1]!;
    });
  }

  private generateNewState(intent: TransitionIntent<R>): Option<TransitionState<R>> {
    try {
      return intent.applyToState(this.state!, false);
    } catch (_e) {
      return null;
    }
  }

  private getTransitionByIntent(
    intent: TransitionIntent<R>,
    isIntermediate: boolean
  ): InternalTransition<R> {
    let wasTransitioning = Boolean(this.activeTransition);
    let oldState = wasTransitioning ? this.activeTransition![STATE_SYMBOL] : this.state;
    let newTransition: InternalTransition<R>;

    let newState = intent.applyToState(oldState!, isIntermediate);
    let queryParamChangelist = getChangelist(oldState!.queryParams, newState.queryParams);

    if (routeInfosEqual(newState.routeInfos, oldState!.routeInfos)) {
      // This is a no-op transition. See if query params changed.
      if (queryParamChangelist) {
        if (!wasTransitioning) {
          // Not in an active transition — use the QP-only fast path
          // which updates the URL without re-resolving route hooks.
          let newTransition = this.queryParamsTransition(
            queryParamChangelist,
            wasTransitioning,
            oldState!,
            newState
          );
          newTransition.queryParamsOnly = true;
          // SAFETY: The returned OpaqueTransition should actually be this.
          return newTransition as InternalTransition<R>;
        }
        // When a query-param-only transition is started during an active
        // transition (for example, from beforeModel/afterModel), avoid the
        // QP-only fast path and intentionally fall through to the normal
        // transition path so it can abort and replace the active transition.
      } else {
        // No-op. No need to create a new transition.
        return this.activeTransition || new InternalTransition<R>(this, undefined, undefined);
      }
    }

    if (isIntermediate) {
      let transition = new InternalTransition<R>(this, undefined, newState);
      transition.isIntermediate = true;
      this.toReadOnlyInfos(transition, newState);
      this.onIntermediateTransition(newState, transition);

      this.routeWillChange(transition);
      return this.activeTransition!;
    }

    // Create a new transition to the destination route.
    newTransition = new InternalTransition<R>(
      this,
      intent,
      newState,
      undefined,
      this.activeTransition
    );

    // transition is to same route with same params, only query params differ.
    // not caught above probably because refresh() has been used
    if (routeInfosSameExceptQueryParams(newState.routeInfos, oldState!.routeInfos)) {
      newTransition.queryParamsOnly = true;
    }

    this.toReadOnlyInfos(newTransition, newState);
    // Abort and usurp any previously active transition.
    if (this.activeTransition) {
      this.activeTransition.redirect(newTransition);
    }
    this.activeTransition = newTransition;

    // Transition promises by default resolve with resolved state.
    // For our purposes, swap out the promise to resolve
    // after the transition has been finalized.
    newTransition.promise = newTransition.promise!.then(
      (result: TransitionState<R>) => {
        return this.onTransitionSettled(newTransition, result);
      },
      null,
      promiseLabel('Settle transition promise when transition is finalized')
    );

    if (!wasTransitioning) {
      this.notifyExistingHandlers(newState, newTransition);
    }

    this.fireQueryParamDidChange(newState, queryParamChangelist!);

    return newTransition;
  }

  /**
  @private

  Begins and returns a Transition based on the provided
  arguments. Accepts arguments in the form of both URL
  transitions and named transitions.

  @param {Router} router
  @param {Array[Object]} args arguments passed to transitionTo,
    replaceWith, or handleURL
*/
  private doTransition(
    name?: string,
    modelsArray: [...R[]] | [...R[], { queryParams: QueryParams }] = [],
    isIntermediate = false
  ): InternalTransition<R> {
    let lastArg = modelsArray[modelsArray.length - 1];
    let queryParams: Dict<unknown> = {};

    if (lastArg && Object.prototype.hasOwnProperty.call(lastArg, 'queryParams')) {
      // We just checked this.
      // TODO: Use an assertion?
      queryParams = (modelsArray.pop() as { queryParams: QueryParams })
        .queryParams as Dict<unknown>;
    }

    let intent;
    if (name === undefined) {
      log(this, 'Updating query params');

      // A query param update is really just a transition
      // into the route you're already on.
      let { routeInfos } = this.state!;
      intent = new NamedTransitionIntent<R>(
        this,
        routeInfos[routeInfos.length - 1]!.name,
        undefined,
        [],
        queryParams
      );
    } else if (name.charAt(0) === '/') {
      log(this, 'Attempting URL transition to ' + name);
      intent = new URLTransitionIntent<R>(this, name);
    } else {
      log(this, 'Attempting transition to ' + name);
      intent = new NamedTransitionIntent<R>(
        this,
        name,
        undefined,
        // SAFETY: We know this to be the case since we removed the last item if it was QPs
        modelsArray as R[],
        queryParams
      );
    }

    return this.transitionByIntent(intent, isIntermediate);
  }

  /**
  @private

  Fires queryParamsDidChange event
*/
  private fireQueryParamDidChange(newState: TransitionState<R>, queryParamChangelist: ChangeList) {
    // If queryParams changed trigger event
    if (queryParamChangelist) {
      // This is a little hacky but we need some way of storing
      // changed query params given that no activeTransition
      // is guaranteed to have occurred.
      this._changedQueryParams = queryParamChangelist.all;
      this.triggerEvent(newState.routeInfos, true, 'queryParamsDidChange', [
        queryParamChangelist.changed,
        queryParamChangelist.all,
        queryParamChangelist.removed,
      ]);
      this._changedQueryParams = undefined;
    }
  }

  /**
  @private

  This function is called when transitioning from one URL to
  another to determine which routes are no longer active,
  which routes are newly active, and which routes remain
  active but have their context changed.

  Take a list of old routes and new routes and partition
  them into four buckets:

  * unchanged: the route was active in both the old and
    new URL, and its context remains the same
  * updated context: the route was active in both the
    old and new URL, but its context changed. The route's
    `setup` method, if any, will be called with the new
    context.
  * exited: the route was active in the old URL, but is
    no longer active.
  * entered: the route was not active in the old URL, but
    is now active.

  The PartitionedRoutes structure has four fields:

  * `updatedContext`: a list of `RouteInfo` objects that
    represent routes that remain active but have a changed
    context
  * `entered`: a list of `RouteInfo` objects that represent
    routes that are newly active
  * `exited`: a list of `RouteInfo` objects that are no
    longer active.
  * `unchanged`: a list of `RouteInfo` objects that remain active.

  @param {Array[InternalRouteInfo<R>]} oldRoutes a list of the route
    information for the previous URL (or `[]` if this is the
    first handled transition)
  @param {Array[InternalRouteInfo<R>]} newRoutes a list of the route
    information for the new URL

  @return {Partition}
*/
  // Exposed so manager-driven routers (e.g. EmberRouter) can compute
  // partitions when orchestrating their own lifecycle.
  partitionRoutes(oldState: TransitionState<R>, newState: TransitionState<R>) {
    let oldRouteInfos = oldState.routeInfos;
    let newRouteInfos = newState.routeInfos;

    let routes: RoutePartition<R> = {
      updatedContext: [],
      exited: [],
      entered: [],
      unchanged: [],
      reset: [],
    };

    let routeChanged,
      contextChanged = false,
      i,
      l;

    for (i = 0, l = newRouteInfos.length; i < l; i++) {
      let oldRouteInfo = oldRouteInfos[i]!,
        newRouteInfo = newRouteInfos[i]!;

      if (!oldRouteInfo || oldRouteInfo.bucket !== newRouteInfo.bucket) {
        routeChanged = true;
      }

      if (routeChanged) {
        routes.entered.push(newRouteInfo);
        if (oldRouteInfo) {
          routes.exited.unshift(oldRouteInfo);
        }
      } else if (contextChanged || oldRouteInfo.context !== newRouteInfo.context) {
        contextChanged = true;
        routes.updatedContext.push(newRouteInfo);
      } else {
        routes.unchanged.push(oldRouteInfo);
      }
    }

    for (i = newRouteInfos.length, l = oldRouteInfos.length; i < l; i++) {
      routes.exited.unshift(oldRouteInfos[i]!);
    }

    routes.reset = routes.updatedContext.slice();
    routes.reset.reverse();

    return routes;
  }

  // Exposed so manager-driven routers can update the URL after awaiting
  // their async lifecycle.
  _updateURL(transition: OpaqueTransition, state: TransitionState<R>) {
    let urlMethod: string | null = transition.urlMethod;

    if (!urlMethod) {
      return;
    }

    let { routeInfos } = state;
    let { name: routeName } = routeInfos[routeInfos.length - 1]!;
    let params: Dict<unknown> = {};

    for (let i = routeInfos.length - 1; i >= 0; --i) {
      let routeInfo = routeInfos[i]!;
      merge(params, routeInfo.params);
      if (routeInfo.inaccessibleByURL) {
        urlMethod = null;
      }
    }

    if (urlMethod) {
      params['queryParams'] = transition._visibleQueryParams || state.queryParams;
      let url = pathRelativeURL(this.recognizer.generate(routeName, params as Params));

      // transitions during the initial transition must always use replaceURL.
      // When the app boots, you are at a url, e.g. /foo. If some route
      // redirects to bar as part of the initial transition, you don't want to
      // add a history entry for /foo. If you do, pressing back will immediately
      // hit the redirect again and take you back to /bar, thus killing the back
      // button
      let initial = transition.isCausedByInitialTransition;

      // say you are at / and you click a link to route /foo. In /foo's
      // route, the transition is aborted using replaceWith('/bar').
      // Because the current url is still /, the history entry for / is
      // removed from the history. Clicking back will take you to the page
      // you were on before /, which is often not even the app, thus killing
      // the back button. That's why updateURL is always correct for an
      // aborting transition that's not the initial transition
      let replaceAndNotAborting =
        urlMethod === 'replace' && !transition.isCausedByAbortingTransition;

      // because calling refresh causes an aborted transition, this needs to be
      // special cased - if the initial transition is a replace transition, the
      // urlMethod should be honored here.
      let isQueryParamsRefreshTransition = transition.queryParamsOnly && urlMethod === 'replace';

      // say you are at / and you a `replaceWith(/foo)` is called. Then, that
      // transition is aborted with `replaceWith(/bar)`. At the end, we should
      // end up with /bar replacing /. We are replacing the replace. We only
      // will replace the initial route if all subsequent aborts are also
      // replaces. However, there is some ambiguity around the correct behavior
      // here.
      let replacingReplace =
        urlMethod === 'replace' && transition.isCausedByAbortingReplaceTransition;

      if (initial || replaceAndNotAborting || isQueryParamsRefreshTransition || replacingReplace) {
        this.replaceURL!(url);
      } else {
        this.updateURL(url);
      }
    }
  }

  // Exposed so manager-driven routers can finalize QPs as part of their
  // own transition settlement.
  finalizeQueryParamChange(
    resolvedHandlers: InternalRouteInfo<R>[],
    newQueryParams: Dict<unknown>,
    transition: OpaqueTransition
  ) {
    // We fire a finalizeQueryParamChange event which
    // gives the new route hierarchy a chance to tell
    // us which query params it's consuming and what
    // their final values are. If a query param is
    // no longer consumed in the final route hierarchy,
    // its serialized segment will be removed
    // from the URL.

    for (let k in newQueryParams) {
      if (newQueryParams.hasOwnProperty(k) && newQueryParams[k] === null) {
        delete newQueryParams[k];
      }
    }

    let finalQueryParamsArray: {
      key: string;
      value: string;
      visible: boolean;
    }[] = [];

    this.triggerEvent(resolvedHandlers, true, 'finalizeQueryParamChange', [
      newQueryParams,
      finalQueryParamsArray,
      transition,
    ]);

    if (transition) {
      transition._visibleQueryParams = {};
    }

    let finalQueryParams: Dict<unknown> = {};
    for (let i = 0, len = finalQueryParamsArray.length; i < len; ++i) {
      let qp = finalQueryParamsArray[i]!;
      finalQueryParams[qp.key] = qp.value;
      if (transition && qp.visible !== false) {
        transition._visibleQueryParams[qp.key] = qp.value;
      }
    }
    return finalQueryParams;
  }

  private toReadOnlyInfos(newTransition: OpaqueTransition, newState: TransitionState<R>) {
    let oldRouteInfos = this.state!.routeInfos;
    this.fromInfos(newTransition, oldRouteInfos);
    this.toInfos(newTransition, newState.routeInfos);
    this._lastQueryParams = newState.queryParams;
  }

  private fromInfos(newTransition: OpaqueTransition, oldRouteInfos: InternalRouteInfo<R>[]) {
    if (newTransition !== undefined && oldRouteInfos.length > 0) {
      let fromInfos = toReadOnlyRouteInfo(oldRouteInfos, Object.assign({}, this._lastQueryParams), {
        includeAttributes: true,
        localizeMapUpdates: false,
      }) as RouteInfoWithAttributes[];
      newTransition!.from = fromInfos[fromInfos.length - 1] || null;
    }
  }

  public toInfos(
    newTransition: OpaqueTransition,
    newRouteInfos: InternalRouteInfo<R>[],
    includeAttributes = false
  ) {
    if (newTransition !== undefined && newRouteInfos.length > 0) {
      let toInfos = toReadOnlyRouteInfo(
        newRouteInfos,
        Object.assign({}, newTransition[QUERY_PARAMS_SYMBOL]),
        { includeAttributes, localizeMapUpdates: false }
      );
      newTransition!.to = toInfos[toInfos.length - 1]! || null;
    }
  }

  private notifyExistingHandlers(
    newState: TransitionState<R>,
    newTransition: InternalTransition<R>
  ) {
    let oldRouteInfos = this.state!.routeInfos,
      changing = [],
      i,
      oldRouteInfoLen,
      oldHandler,
      newRouteInfo;

    oldRouteInfoLen = oldRouteInfos.length;
    for (i = 0; i < oldRouteInfoLen; i++) {
      oldHandler = oldRouteInfos[i]!;
      newRouteInfo = newState.routeInfos[i];

      if (!newRouteInfo || oldHandler.name !== newRouteInfo.name) {
        break;
      }

      if (!newRouteInfo.isResolved) {
        changing.push(oldHandler);
      }
    }

    this.triggerEvent(oldRouteInfos, true, 'willTransition', [newTransition]);
    this.routeWillChange(newTransition);
    this.willTransition(oldRouteInfos, newState.routeInfos, newTransition);
  }

  /**
    Clears the current and target route routes and triggers exit
    on each of them starting at the leaf and traversing up through
    its ancestors.
  */
  reset() {
    if (this.state) {
      forEach<InternalRouteInfo<R>>(this.state.routeInfos.slice().reverse(), function (routeInfo) {
        let { manager, bucket } = routeInfo;
        if (manager !== undefined && bucket !== undefined) {
          manager.exit(bucket);
        }
        return true;
      });
    }

    this.oldState = undefined;
    this.state = new TransitionState<R>();
    this.currentRouteInfos = undefined;
  }

  /**
    let handler = routeInfo.handler;
    The entry point for handling a change to the URL (usually
    via the back and forward button).

    Returns an Array of handlers and the parameters associated
    with those parameters.

    @param {String} url a URL to process

    @return {Array} an Array of `[handler, parameter]` tuples
  */
  handleURL(url: string) {
    // Perform a URL-based transition, but don't change
    // the URL afterward, since it already happened.
    if (url.charAt(0) !== '/') {
      url = '/' + url;
    }

    return this.doTransition(url)!.method(null);
  }

  /**
    Transition into the specified named route.

    If necessary, trigger the exit callback on any routes
    that are no longer represented by the target route.

    @param {String} name the name of the route
  */
  transitionTo(name: string | { queryParams: Dict<unknown> }, ...contexts: any[]) {
    if (typeof name === 'object') {
      contexts.push(name);
      return this.doTransition(undefined, contexts, false);
    }

    return this.doTransition(name, contexts);
  }

  intermediateTransitionTo(name: string, ...args: any[]) {
    return this.doTransition(name, args, true);
  }

  refresh(pivot?: object | string) {
    let previousTransition = this.activeTransition;
    let state = previousTransition ? previousTransition[STATE_SYMBOL] : this.state;
    let routeInfos = state!.routeInfos;

    let pivotRouteName: string | undefined;
    if (pivot === undefined) {
      pivotRouteName = routeInfos[0]!.name;
    } else if (typeof pivot === 'string') {
      pivotRouteName = pivot;
    } else {
      pivotRouteName = routeInfos.find((routeInfo) => routeInfo.bucket === pivot)?.name;
    }

    log(this, 'Starting a refresh transition');
    let name = routeInfos[routeInfos.length - 1]!.name;
    let intent = new NamedTransitionIntent<R>(
      this,
      name,
      pivotRouteName,
      [],
      this._changedQueryParams || state!.queryParams
    );

    let newTransition = this.transitionByIntent(intent, false);

    // if the previous transition is a replace transition, that needs to be preserved
    if (previousTransition && previousTransition.urlMethod === 'replace') {
      newTransition.method(previousTransition.urlMethod);
    }

    return newTransition;
  }

  /**
    Identical to `transitionTo` except that the current URL will be replaced
    if possible.

    This method is intended primarily for use with `replaceState`.

    @param {String} name the name of the route
  */
  replaceWith(name: string) {
    return this.doTransition(name).method('replace');
  }

  /**
    Take a named route and context objects and generate a
    URL.

    @param {String} name the name of the route to generate
      a URL for
    @param {...Object} objects a list of objects to serialize

    @return {String} a URL
  */
  generate(routeName: string, ...args: ModelsAndQueryParams<R>) {
    let partitionedArgs = extractQueryParams(args),
      suppliedParams = partitionedArgs[0],
      queryParams = partitionedArgs[1];

    // Construct a TransitionIntent with the provided params
    // and apply it to the present state of the router.
    let intent = new NamedTransitionIntent<R>(this, routeName, undefined, suppliedParams);
    let state = intent.applyToState(this.state!, false);

    let params: Params = {};
    for (let i = 0, len = state.routeInfos.length; i < len; ++i) {
      let routeInfo = state.routeInfos[i]!;
      let routeParams = routeInfo.serialize();
      merge(params, routeParams);
    }
    params.queryParams = queryParams;

    return pathRelativeURL(this.recognizer.generate(routeName, params));
  }

  applyIntent(routeName: string, contexts: R[]): TransitionState<R> {
    let intent = new NamedTransitionIntent<R>(this, routeName, undefined, contexts);

    let state = (this.activeTransition && this.activeTransition[STATE_SYMBOL]) || this.state!;

    return intent.applyToState(state, false);
  }

  isActiveIntent(
    routeName: string,
    contexts: R[],
    queryParams?: Dict<unknown> | null,
    _state?: TransitionState<R>
  ) {
    let state = _state || this.state!,
      targetRouteInfos = state.routeInfos,
      routeInfo,
      len;

    if (!targetRouteInfos.length) {
      return false;
    }

    let targetHandler = targetRouteInfos[targetRouteInfos.length - 1]!.name;
    let recognizerHandlers: ParsedHandler[] = this.recognizer.handlersFor(targetHandler);

    let index = 0;
    for (len = recognizerHandlers.length; index < len; ++index) {
      routeInfo = targetRouteInfos[index]!;
      if (routeInfo.name === routeName) {
        break;
      }
    }

    if (index === recognizerHandlers.length) {
      // The provided route name isn't even in the route hierarchy.
      return false;
    }

    let testState = new TransitionState<R>();
    testState.routeInfos = targetRouteInfos.slice(0, index + 1);
    recognizerHandlers = recognizerHandlers.slice(0, index + 1);

    let intent = new NamedTransitionIntent<R>(this, targetHandler, undefined, contexts);

    let newState = intent.applyToHandlers(testState, recognizerHandlers, targetHandler, true, true);

    let routesEqual = routeInfosEqual(newState.routeInfos, testState.routeInfos);
    if (!queryParams || !routesEqual) {
      return routesEqual;
    }

    // Get a hash of QPs that will still be active on new route
    let activeQPsOnNewHandler: Dict<unknown> = {};
    merge(activeQPsOnNewHandler, queryParams);

    let activeQueryParams = state.queryParams;
    for (let key in activeQueryParams) {
      if (activeQueryParams.hasOwnProperty(key) && activeQPsOnNewHandler.hasOwnProperty(key)) {
        activeQPsOnNewHandler[key] = activeQueryParams[key];
      }
    }

    return routesEqual && !getChangelist(activeQPsOnNewHandler, queryParams);
  }

  isActive(routeName: string, ...args: ModelsAndQueryParams<R>) {
    let [contexts, queryParams] = extractQueryParams(args);
    return this.isActiveIntent(routeName, contexts, queryParams);
  }

  trigger(name: string, ...args: any[]) {
    this.triggerEvent(this.currentRouteInfos!, false, name, args);
  }
}

function routeInfosEqual<R>(
  routeInfos: InternalRouteInfo<R>[],
  otherRouteInfos: InternalRouteInfo<R>[]
) {
  if (routeInfos.length !== otherRouteInfos.length) {
    return false;
  }

  for (let i = 0, len = routeInfos.length; i < len; ++i) {
    // SAFETY: Just casting for comparison
    if (routeInfos[i] !== (otherRouteInfos[i] as unknown as InternalRouteInfo)) {
      return false;
    }
  }
  return true;
}

function routeInfosSameExceptQueryParams<R>(
  routeInfos: InternalRouteInfo<R>[],
  otherRouteInfos: InternalRouteInfo<R>[]
) {
  if (routeInfos.length !== otherRouteInfos.length) {
    return false;
  }

  for (let i = 0, len = routeInfos.length; i < len; ++i) {
    if (routeInfos[i]!.name !== otherRouteInfos[i]!.name) {
      return false;
    }

    if (!paramsEqual(routeInfos[i]!.params, otherRouteInfos[i]!.params)) {
      return false;
    }
  }
  return true;
}

/**
  @private

  A `*wildcard` segment is written into the generated URL as-is, so a value that
  starts with a separator makes the URL start with `//`, which a browser reads as
  the start of a host instead of a path: `/*slug` generated with the slug
  `/example.com` gives `//example.com`, and an `href` of that points at another
  origin. Collapse those leading separators so a generated URL stays a path
  inside the application, the way reading the URL back already collapses them.
  The URL parser removes tab, LF and CR anywhere, so they separate too.
**/
function pathRelativeURL(url: string): string {
  return url.replace(/^\/[/\\\t\n\r]+/, '/');
}

function paramsEqual(params: Dict<unknown> | undefined, otherParams: Dict<unknown> | undefined) {
  if (params === otherParams) {
    // Both identical or both undefined
    return true;
  }

  if (!params || !otherParams) {
    // One is falsy but other is not
    return false;
  }

  let keys = Object.keys(params);
  let otherKeys = Object.keys(otherParams);

  if (keys.length !== otherKeys.length) {
    return false;
  }

  for (let i = 0, len = keys.length; i < len; ++i) {
    let key = keys[i]!;

    if (params[key] !== otherParams[key]) {
      return false;
    }
  }

  return true;
}

export interface RoutePartition<R = unknown> {
  updatedContext: InternalRouteInfo<R>[];
  exited: InternalRouteInfo<R>[];
  entered: InternalRouteInfo<R>[];
  unchanged: InternalRouteInfo<R>[];
  reset: InternalRouteInfo<R>[];
}
