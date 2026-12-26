/**
  Classic Route Manager. Encapsulates Ember's existing classic `Route`
  behaviour behind the `RouteManager` API.
*/

import type { Template, TemplateFactory } from '@glimmer/interfaces';
import { hasInternalComponentManager } from '@glimmer/manager/lib/internal/api';
import { DEBUG } from '@glimmer/env';
import { assert, info } from '@ember/debug';
import { getOwner } from '@ember/-internals/owner';
import type { default as Owner } from '@ember/-internals/owner';
import { get } from '@ember/-internals/metal/lib/property_get';
import { sendEvent } from '@ember/-internals/metal/lib/events';
import { precompileTemplate } from '@ember/template-compilation';
import { CLASSIC_OUTLET } from './outlet-component';
import { makeRouteTemplate } from './route-template';
import { Promise as RSVPPromise } from 'rsvp';
import { cancel, scheduleOnce } from '@ember/runloop';
import type { InternalRouteInfo, RouteInfo, Transition } from 'router_js';
import { throwIfAborted } from 'router_js';
import type Route from '@ember/routing/route';
import type {
  ClassicDidEnterState,
  ClassicDidExitState,
  ClassicEnterState,
  ClassicExitState,
  ClassicWillEnterState,
  ClassicWillExitState,
  CreateRouteArgs,
  RouteCapabilities,
  RouteManagerWithClassicInterop,
  RouteStateBucket,
} from '../api';
import { routeCapabilities } from '../api';
import type { QueryParamMeta } from '@ember/routing/route';
import { ClassicRouteBucket } from './bucket';
import { associateRouteManagement } from '../management';
import {
  finalizeQueryParamChange as finalizeClassicQueryParamChange,
  queryParamsDidChange as classicQueryParamsDidChange,
} from './query-params';
import { type ActiveTransition, ancestorRouteInfos, findSubstateName } from './substates';

type TransitionLike = Transition & {
  isAborted?: boolean;
  error?: unknown;
  trigger?(ignoreFailure: boolean, name: string, ...args: unknown[]): void;
  resolvedModels?: Record<string, unknown>;
};

function isTransitionObject(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { isTransition?: boolean }).isTransition === true
  );
}

export class ClassicRouteManager implements RouteManagerWithClassicInterop<ClassicRouteBucket> {
  capabilities: RouteCapabilities = routeCapabilities('1.0', {
    classicInterop: true,
  });

  #owner: Owner;

  constructor(owner: Owner) {
    this.#owner = owner;
  }

  createRoute(_factory: object, args: CreateRouteArgs): ClassicRouteBucket {
    const route = this.#owner.lookup(`route:${args.name}`) as Route;
    route._setRouteName(args.name);

    const bucket = new ClassicRouteBucket(route);
    associateRouteManagement(route, this, bucket);

    return bucket;
  }

  isInaccessibleByURL(bucket: ClassicRouteBucket): boolean {
    return Boolean((bucket.route as { inaccessibleByURL?: boolean }).inaccessibleByURL);
  }

  getDestroyable(_bucket: ClassicRouteBucket): object | null {
    // Classic routes are container-managed (`owner.lookup('route:…')`), so
    // the owner already destroys them at teardown.
    return null;
  }

  getRouteWrapper(): object {
    return CLASSIC_OUTLET;
  }

  willEnter(bucket: ClassicRouteBucket, state: ClassicWillEnterState): void {
    const transition = state.transition as Transition & { isActive: boolean };
    if (!transition.isActive) {
      return;
    }
    // Schedule the classic `loading` event rather than entering the substate
    // directly: the event bubbles through `actions.loading` handlers first,
    // and only the router's default handler (dispatching back through
    // `handleLoadingEvent` below) enters the substate.
    bucket.loadingSubstateTimer = scheduleOnce(
      'routerTransitions',
      this,
      this.triggerLoadingEvent,
      bucket,
      transition
    );
  }

  enter(bucket: ClassicRouteBucket, state: ClassicEnterState): Promise<unknown> {
    // Classic model chain: beforeModel → getModel → afterModel. The routeInfo
    // (state.to) dispatches getModel polymorphically based on whether the
    // transition was initiated with a model object or URL params.
    const route = bucket.route;
    const transition = state.transition as TransitionLike;
    const routeInfo = state.internalRouteInfo;

    const ancestorPromises: unknown[] = [];
    ancestorRouteInfos(transition as ActiveTransition, bucket, (routeInfo) => {
      ancestorPromises.push(routeInfo.enterPromise);
      return false;
    });

    // This chain has the same links, in the same order, as `resolve` of a route
    // info had in v7.4.2: check, beforeModel, check, model, check, afterModel.
    // Each `then` is one turn of the promise queue. While two transitions are
    // under way, as after a redirect, their hooks take turns, so the number of
    // links decides which hook of one runs before which hook of the other. Do
    // not merge two links into one, or add one, without running
    // classic_lifecycle_test.js.
    //
    // A route whose manager loaded lazily is entered one turn after it loaded,
    // right after the router has checked for an abort
    // (`abortCheckedThisTurn`). That check is the first link, as the check
    // after a route loaded was in v7.4.2, so the chain starts at `beforeModel`.
    // If that check fails, the router lets as many turns go by as this chain
    // has links after the first (`resolveOnceLoaded` in router_js).
    let ancestorsResolved = RSVPPromise.all(ancestorPromises);
    let checked = state.abortCheckedThisTurn
      ? ancestorsResolved
      : ancestorsResolved.then(() => {
          throwIfAborted(transition);
        });
    return checked
      .then(() => {
        // Classic event, fired before beforeModel: observable via route
        // `actions.willResolveModel` handlers.
        transition.trigger?.(true, 'willResolveModel', transition, route);

        let result: unknown;
        if (route.beforeModel !== undefined) {
          result = route.beforeModel(transition);
        }
        if (isTransitionObject(result)) {
          return undefined;
        }
        return result;
      })
      .then(() => {
        throwIfAborted(transition);
      })
      .then(() => {
        // We use the `getModel` on the routeInfo, as the routeInfo will be the correct
        // subclass (e.g. ResolvedRouteInfo vs InternalRouteInfo).
        return routeInfo.getModel(transition);
      })
      .then((resolvedModel) => {
        throwIfAborted(transition);
        return resolvedModel;
      })
      .then((resolvedModel) => {
        transition.resolvedModels = transition.resolvedModels || {};
        transition.resolvedModels[routeInfo.name] = resolvedModel;

        let result: unknown;
        if (route.afterModel !== undefined) {
          result = route.afterModel(resolvedModel as never, transition);
        }
        if (isTransitionObject(result)) {
          result = undefined;
        }
        // Re-read the stash rather than closing over `resolvedModel`: classic
        // router.js lets afterModel swap the model out by writing into
        // `transition.resolvedModels`.
        return RSVPPromise.resolve(result).then(() => transition.resolvedModels![routeInfo.name]);
      });
  }

  didEnter(bucket: ClassicRouteBucket, state: ClassicDidEnterState): void {
    // Cancel a pending loading substate if `enter` resolved first.
    if (bucket.loadingSubstateTimer) {
      cancel(bucket.loadingSubstateTimer);
      bucket.loadingSubstateTimer = null;
    }

    const route = bucket.route;
    const transition = state.transition;
    const context = state.internalRouteInfo.context;

    if (state.enter) {
      bucket.hasRenderState = false;
      route.activate(transition);
      sendEvent(route, 'activate', [transition]);
    }

    // Stop if the transition has been aborted, which happens when a hook
    // starts another transition. That hook can be this route's `activate`,
    // which has just run, or an exit hook that ran before it. v7.4.2 checked
    // at this point too, so `setupController` does not run for a transition
    // that is already over.
    //
    // The router asks for this only when every route of the navigation is
    // classic. In a navigation with a route of another manager, a route that
    // is entered is always set up, so that it can be exited like any other.
    if (state.stopIfAborted) {
      throwIfAborted(transition);
    }

    route.context = context;
    if (route.contextDidChange !== undefined) {
      route.contextDidChange();
    }

    if (route.setup !== undefined) {
      route.setup(context, transition);
    }

    bucket.hasRenderState = true;
  }

  willExit(bucket: ClassicRouteBucket, state: ClassicWillExitState): void {
    // For a route that is being left, this does nothing. That route is reset
    // in `exit`, next to `deactivate`.
    //
    // The router also calls this hook, with `isExiting: false`, on a route
    // that is not being left: one that stays active and gets a new model. A
    // classic route calls `resetController` then, with `isExiting` false, and
    // `setupController` again afterwards. It does not call `deactivate`. That
    // is documented behaviour of `resetController`, not a bug kept for parity.
    //
    // The name does not fit that call. The route manager RFC has no hook for a
    // route that stays with new data, and leaves that to the manager. The
    // router is what works out which routes those are, so it tells a classic
    // manager through `willExit` and a classic-only flag.
    //
    // The reset cannot move into `didEnter`, which the router calls once per
    // route, parent first. When a parent and its child both get a new model,
    // every such route is reset first, leaf first, and only then is each one
    // set up, parent first.
    if (!state.isExiting) {
      bucket.route._internalReset(false, state.transition);
    }
  }

  exit(bucket: ClassicRouteBucket, state: ClassicExitState = {}): void {
    const route = bucket.route;
    const transition = state.transition;
    delete route.context;
    // There is no transition when the router is torn down, and a route is not
    // reset then.
    //
    // Nor is a route that has no controller, because it was never set up. That
    // can only be a route whose `activate` threw in a navigation with a route
    // of another manager, where a route counts as entered all the same. When
    // every route is classic, a route that was not set up is never exited.
    if (transition !== undefined && bucket.controller !== undefined) {
      route._internalReset(true, transition);
    }
    route.deactivate(transition);
    sendEvent(route, 'deactivate', [transition]);
    route.teardownViews();

    // V742-PARITY-BUG: a known bug, kept on purpose. A route that has exited
    // renders nothing until it is set up again, even while the router has it
    // as a current route.
    //
    // The router puts its previous routes back when a setup hook throws or
    // starts another transition, although those routes have exited (see
    // `settleRoutes` in router_js). In v7.4.2 an exited route had lost its
    // render state, so its template and the templates below it were removed
    // and the outlet above stayed empty. If nothing replaces the routes, for
    // example because `setupController` aborted the transition, the app shows
    // only the routes above them while the URL and the router service still
    // name the exited route.
    //
    // Not exiting routes that will stay current would be the correct
    // behaviour. It is not done because classic routing matches v7.4.2 bug for
    // bug until the router is replaced. The scenarios "abort from
    // setupController" and "setupController throws with no error substate" in
    // classic_lifecycle_test.js pin it.
    bucket.hasRenderState = false;
  }

  didExit(_bucket: ClassicRouteBucket, _state: ClassicDidExitState): void {
    // No-op for classic routes.
  }

  getInvokable(bucket: ClassicRouteBucket): Promise<object> {
    return RSVPPromise.resolve(buildClassicInvokable(bucket));
  }

  qp(bucket: ClassicRouteBucket): QueryParamMeta {
    return get(bucket.route, '_qp') as QueryParamMeta;
  }

  stashNames(
    bucket: ClassicRouteBucket,
    routeInfo: InternalRouteInfo,
    dynamicParent: InternalRouteInfo
  ): void {
    bucket.route._stashNames(
      routeInfo as Parameters<Route['_stashNames']>[0],
      dynamicParent as Parameters<Route['_stashNames']>[1]
    );
  }

  serializeQueryParam(
    bucket: ClassicRouteBucket,
    value: unknown,
    urlKey: string,
    defaultValueType: string
  ): unknown {
    return bucket.route.serializeQueryParam(value, urlKey, defaultValueType);
  }

  deserializeQueryParam(
    bucket: ClassicRouteBucket,
    value: unknown,
    urlKey: string,
    defaultValueType: string
  ): unknown {
    return bucket.route.deserializeQueryParam(value, urlKey, defaultValueType);
  }

  serializeContext(
    bucket: ClassicRouteBucket,
    routeInfo: InternalRouteInfo,
    value: unknown
  ): Record<string, unknown> | undefined {
    return bucket.route.serialize(value, routeInfo.paramNames) as
      | Record<string, unknown>
      | undefined;
  }

  queryParamsDidChange(
    bucket: ClassicRouteBucket,
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    changed: {},
    totalPresent: unknown,
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    removed: {}
  ): boolean | void {
    return classicQueryParamsDidChange(bucket, changed, totalPresent, removed);
  }

  finalizeQueryParamChange(
    bucket: ClassicRouteBucket,
    params: Record<string, string | null | undefined>,
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    finalParams: {}[],
    transition: Transition
  ): boolean | void {
    return finalizeClassicQueryParamChange(bucket, params, finalParams, transition);
  }

  getContext(
    bucket: ClassicRouteBucket,
    params: Record<string, unknown>,
    transition: Transition
  ): unknown {
    const route = bucket.route;
    // `deserialize` is the router-contract entry point: it scopes the full
    // params down to this route's own params (via `paramsFor`) before
    // delegating to the user's `model` hook. Calling `model` directly would
    // pass it the un-scoped params, so `deserialize` is preferred and `model`
    // is only a fallback for handlers that don't define `deserialize`.
    if (route.deserialize) {
      return route.deserialize(params, transition);
    }
    if (route.model) {
      return route.model(params, transition);
    }
    return undefined;
  }

  redirect(
    bucket: ClassicRouteBucket,
    _routeInfo: RouteInfo,
    context: unknown,
    transition: Transition
  ): void {
    bucket.route.redirect(context as never, transition);
  }

  invokeAction(bucket: ClassicRouteBucket, name: string, args: unknown[]): boolean | undefined {
    const route = bucket.route;
    const actionHandler = route.actions?.[name];

    if (!actionHandler) {
      return undefined;
    }

    if (actionHandler.apply(route, args) === true) {
      return true;
    }

    if (name === 'error') {
      route._router._markErrorAsHandled(args[0] as Error);
    }

    return false;
  }

  triggerLoadingEvent(bucket: ClassicRouteBucket, transition: Transition): void {
    const active = transition as ActiveTransition;

    // As in v7.4.2, the event fires only while the router has a transition
    // under way. `recognizeAndLoad` resolves models through a transition that
    // the router never makes its own, so it must not fire `loading`.
    if (!bucket.route._router._routerMicrolib.activeTransition) {
      return;
    }

    active.trigger?.(true, 'loading', active, bucket.route);
  }

  triggerErrorEvent(
    _bucket: ClassicRouteBucket,
    transition: Transition,
    error: unknown,
    originBucket: RouteStateBucket | undefined
  ): void {
    const active = transition as ActiveTransition;
    const originRoute = originBucket instanceof ClassicRouteBucket ? originBucket.route : undefined;

    active.trigger?.(false, 'error', error, active, originRoute);
  }

  handleLoadingEvent(
    bucket: ClassicRouteBucket,
    transition: Transition,
    originBucket: RouteStateBucket | undefined
  ): void {
    const active = transition as ActiveTransition;

    // V742-PARITY-BUG: a known bug, kept on purpose. Do not add a check here
    // that the transition is still active.
    //
    // This removes
    //
    // if (!active.isActive) {
    //  return;
    // }
    //
    // When a route's `loading` action calls `transition.abort()` and then
    // returns `true`, the event bubbles to this handler although the
    // transition is over. v7.4.2 entered the loading substate anyway. The
    // model that was loading no longer leads anywhere, so the app is stuck in
    // the substate until something starts another transition. The same happens
    // when the action redirects, except that the redirect's own transition
    // then leaves the substate.
    //
    // Skipping an inactive transition here would be the correct behaviour. It
    // is not done because classic routing matches v7.4.2 bug for bug until the
    // router is replaced. The scenarios "abort from the loading action" and
    // "redirect from the loading action" in classic_lifecycle_test.js pin it.
    const substateName = findSubstateName(originBucket, active, 'loading');
    if (substateName) {
      bucket.route._router.intermediateTransitionTo(substateName);
    }
  }

  handleErrorEvent(
    bucket: ClassicRouteBucket,
    transition: Transition,
    error: Error,
    originBucket: RouteStateBucket | undefined
  ): boolean {
    const active = transition as ActiveTransition;
    const substateName = findSubstateName(originBucket, active, 'error');
    if (!substateName) {
      return false;
    }

    bucket.route._router.intermediateTransitionTo(substateName, error);
    return true;
  }

  getRouteInfoMetadata(bucket: ClassicRouteBucket): unknown {
    return bucket.route.buildRouteInfoMetadata();
  }
}

function isTemplateFactory(value: object): value is TemplateFactory {
  return typeof value === 'function';
}

function describeValue(value: unknown) {
  try {
    return `\`${String(value)}\``;
  } catch {
    return 'an unknown object';
  }
}

/**
 *  Passthrough for a route with no template of its own.
 *  This is the auto-generated template
 */
const OutletTemplate = precompileTemplate(`<@outlet />`, {
  moduleName: 'packages/@ember/-internals/routing/route-managers/classic/manager.hbs',
  strictMode: true,
});

// owner -> template name -> the route template made for it
const ROUTE_TEMPLATES = new WeakMap<object, Map<string, object>>();

// `makeRouteTemplate` makes a new object on every call. Routes that render the
// same template get the same one from here, so the outlet keeps their level, and
// its DOM, when the app goes from one of these routes to another, as v7.4.2 did.
// A template that is a component needs no cache: the container returns the same
// object for every route that looks it up.
function cachedRouteTemplate(owner: object, name: string, makeTemplate: TemplateFactory): object {
  let routeTemplates = ROUTE_TEMPLATES.get(owner);
  if (routeTemplates === undefined) {
    routeTemplates = new Map();
    ROUTE_TEMPLATES.set(owner, routeTemplates);
  }

  let routeTemplate = routeTemplates.get(name);
  if (routeTemplate === undefined) {
    routeTemplate = makeRouteTemplate(name, makeTemplate(owner));
    routeTemplates.set(name, routeTemplate);
  }

  return routeTemplate;
}

// Build invokable for a classic route: look up `template:<name>`,
// upgrade a TemplateFactory into a Template, then wrap as a RouteTemplate. If the
// lookup returns a component definition, use it directly. Falls back to the
// shared top-level `{{outlet}}` template when no template is registered.
//
// The invokable belongs to no route. A route template's `this` is the
// controller the classic wrapper in `outlet-component.ts` renders it with.
function buildClassicInvokable(bucket: ClassicRouteBucket): object {
  const route = bucket.route;
  const owner = getOwner(route);
  assert('Route is unexpectedly missing an owner', owner);

  const name = route.templateName || route.routeName;
  const templateFactoryOrComponent = owner.lookup(`template:${name}`) as
    | object
    | TemplateFactory
    | undefined;

  if (!templateFactoryOrComponent) {
    if (DEBUG) {
      const LOG_VIEW_LOOKUPS = get(route._router, 'namespace.LOG_VIEW_LOOKUPS');
      if (LOG_VIEW_LOOKUPS) {
        info(`Could not find "${name}" template. Nothing will be rendered`, {
          fullName: `template:${name}`,
        });
      }
    }
    return cachedRouteTemplate(owner, name, OutletTemplate);
  }

  if (hasInternalComponentManager(templateFactoryOrComponent)) {
    return templateFactoryOrComponent;
  }

  if (!isTemplateFactory(templateFactoryOrComponent)) {
    assert(
      `Failed to render the ${name} route, expected ` +
        `\`template:${name}\` to resolve into ` +
        `a component or a \`TemplateFactory\`, got: ${describeValue(templateFactoryOrComponent)}. ` +
        `Most likely an improperly defined class or an invalid module export.`
    );
  }

  // GXT mode: a route template compiled at build time from a bare top-level
  // `<template>` in a `.gjs`/`.gts` file resolves to a raw GXT template
  // function. It is not an Ember `TemplateFactory` (no `asLayout`) and carries
  // none of the gxt wrapper brands (`__gxtCompiled` / `__gxtFactory`); calling
  // it as `factory(owner)` would crash because no GXT root context or args
  // exist yet. GXT renders route templates through its own outlet machinery
  // (gxt-backend/outlet.ts), which sets those up, so keep it uninvoked here.
  if (__GXT_MODE__ && isRawGxtTemplate(templateFactoryOrComponent)) {
    let rawTemplate = templateFactoryOrComponent as unknown as Template;
    return cachedRouteTemplate(owner, name, () => rawTemplate);
  }

  return cachedRouteTemplate(owner, name, templateFactoryOrComponent);
}

function isRawGxtTemplate(value: TemplateFactory): boolean {
  const candidate = value as unknown as Record<string, unknown>;
  return !('asLayout' in value) && !candidate['__gxtCompiled'] && !candidate['__gxtFactory'];
}
