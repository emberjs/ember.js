// gxt NATIVE layer — alias target for
// `@ember/-internals/routing/route-managers/root-outlet`.
//
// Upstream's router renders routes through route managers: `_setOutlets` builds
// a chain of `OutletState`s (route-managers/outlet-state.ts: `manager`,
// `bucket`, `routeInfo`, tracked `context` / `invokable`), keeps it in the
// `UpdatableOutletRootState` this module creates, and renders the `RootOutlet`
// component with `ApplicationInstance#renderRootComponent`. That component
// renders through Glimmer VM internal component managers, so native replaces
// the module: the root outlet is the native `OutletView` (native/outlet.ts),
// which renders the `{ render, outlets }` outlet-state chain the native
// `Outlet` component reads. Each level of that chain is a live view of one
// upstream `OutletState`:
//
//   render.owner       the route's owner (an engine instance below a mount)
//   render.name        the route name: a classic route's own `routeName`,
//                      which for a route of a routable engine is its name in
//                      the engine (`application`, `index`), as upstream names
//                      a classic route's template
//   render.controller  a classic route's controller (`bucket.controller`)
//   render.model       the state's tracked `context` (reading it subscribes)
//   render.template    a classic route's template, looked up once per route
//                      bucket (upstream builds a route's invokable once per
//                      bucket too): `template:<name>` called with the owner,
//                      a component as is, or the native `-outlet` template
//                      for a route without one; for a route of another route
//                      manager, the state's tracked `invokable`. None for a
//                      classic route without render state (the bucket's
//                      tracked `hasRenderState`): upstream's classic wrapper
//                      renders such a route, and the levels below it, as
//                      nothing (route-managers/classic/outlet-component.ts).
//   render.wrapper     the route manager's `getRouteWrapper()`, which renders
//                      the level, or `null` for the classic route manager's
//                      own wrapper (native renders a classic level itself).
//   render.bucket      the route's bucket, which a wrapper gets as `@bucket`.
//
// native/renderer.ts `renderComponent` renders a `RootOutlet` with
// `Renderer#appendOutletView`.
import { getOwner, type InternalOwner } from '@ember/-internals/owner';
import { assert } from '@ember/debug';
import { DEBUG } from '@glimmer/env';
import { hasInternalComponentManager } from './manager-api';
import OutletView, {
  markNonClassicLevel,
  outletTemplateFactory,
  type BootEnvironment,
} from './outlet';
import { CLASSIC_OUTLET } from './stubs/outlet-component';
import { templateFor } from './template-factory';

/** What native reads of upstream's `OutletState` (route-managers/outlet-state.ts). */
interface UpstreamOutletState {
  readonly name: string;
  readonly manager: {
    readonly capabilities: { readonly classicInterop?: boolean };
    getRouteWrapper(): object;
  };
  readonly bucket: object;
  readonly context: unknown;
  readonly invokable: object | undefined;
  readonly outlets: { main: UpstreamOutletState | undefined };
}

interface ClassicRouteLike {
  routeName: string;
  templateName?: string | null;
  controller?: unknown;
}

/** The `{ render, outlets }` level the native `Outlet` reads. */
interface LegacyOutletState {
  render: {
    owner: InternalOwner;
    name: string;
    controller: unknown;
    model: unknown;
    template: unknown;
    wrapper: object | null;
    bucket: object;
  };
  outlets: { main: LegacyOutletState | undefined };
}

/** classic route bucket → its route template (one lookup per bucket). */
const ROUTE_TEMPLATES = new WeakMap<object, object>();

/** route bucket → its manager's wrapper (`null`: the classic one), as upstream caches it. */
const WRAPPERS = new WeakMap<object, object | null>();

function wrapperOf(state: UpstreamOutletState): object | null {
  let wrapper = WRAPPERS.get(state.bucket);
  if (wrapper === undefined) {
    let found = state.manager.getRouteWrapper();
    wrapper = found === CLASSIC_OUTLET ? null : found;
    WRAPPERS.set(state.bucket, wrapper);
  }
  return wrapper;
}

function routeTemplate(route: ClassicRouteLike, owner: InternalOwner): object {
  let name = route.templateName || route.routeName;
  let found = owner.lookup(`template:${name}`) as unknown;

  if (found === undefined || found === null) {
    // default `{{outlet}}`
    return templateFor(outletTemplateFactory as never, owner) as object;
  }

  if (hasInternalComponentManager(found as object)) {
    return found as object;
  }

  if (DEBUG && typeof found !== 'function') {
    // A module namespace object (an invalid module export) has a null
    // prototype and no string form.
    const label =
      typeof (found as any).toString === 'function' ? `\`${String(found)}\`` : 'an unknown object';
    assert(
      `Failed to render the ${route.routeName} route, expected ` +
        `\`template:${name}\` to resolve into ` +
        `a component or a \`TemplateFactory\`, got: ${label}. ` +
        `Most likely an improperly defined class or an invalid module export.`
    );
  }

  return (found as (owner: InternalOwner) => object)(owner);
}

function legacyLevel(state: UpstreamOutletState, rootOwner: InternalOwner): LegacyOutletState {
  let bucket = state.bucket as {
    route?: ClassicRouteLike;
    controller?: unknown;
    hasRenderState?: boolean;
  };
  let route = bucket.route;
  let owner = (route !== undefined ? getOwner(route as object) : rootOwner) as InternalOwner;

  let template: () => unknown;
  if (route !== undefined) {
    let cached = ROUTE_TEMPLATES.get(bucket);
    if (cached === undefined) {
      cached = routeTemplate(route, owner);
      ROUTE_TEMPLATES.set(bucket, cached);
    }
    let found = cached;
    template = () => found;
  } else {
    template = () => state.invokable;
  }

  let wrapper = wrapperOf(state);

  // DEV: `{{outlet}}` in a component below a level whose route manager has no
  // classic interop (router_js `hasClassicInterop`) asserts (native/outlet.ts).
  if (DEBUG && state.manager.capabilities.classicInterop !== true) markNonClassicLevel(bucket);

  return {
    render: {
      owner,
      name: route === undefined ? state.name : route.routeName,
      wrapper,
      bucket,
      get controller() {
        return bucket.controller;
      },
      get model() {
        return state.context;
      },
      get template() {
        // A classic route renders only once it has been set up, and not after
        // it exits (ClassicRouteManager#exit).
        if (route !== undefined && bucket.hasRenderState === false) return undefined;
        return template();
      },
    },
    outlets: {
      get main() {
        let child = state.outlets.main;
        return child === undefined ? undefined : legacyLevel(child, rootOwner);
      },
    },
  };
}

/**
 * The router's root outlet state: upstream's `UpdatableOutletRootState`
 * surface (`state`, `set`), held for the native `OutletView` that renders it.
 */
export class NativeRootOutletState {
  #current: UpstreamOutletState;
  #view: OutletView | null = null;
  #owner: InternalOwner | null = null;

  constructor(initial: UpstreamOutletState) {
    this.#current = initial;
  }

  get state(): { outlets: { main: UpstreamOutletState } } {
    let current = this.#current;
    return { outlets: { main: current } };
  }

  set(root: UpstreamOutletState): void {
    this.#current = root;
    let view = this.#view;
    if (view !== null) view.setOutletState(legacyLevel(root, this.#owner!) as never);
  }

  /** The top-level view for `owner`, created on the first render. */
  viewFor(owner: InternalOwner): OutletView {
    let view = this.#view;
    if (view === null) {
      let environment = owner.lookup('-environment:main') as BootEnvironment;
      let application = owner.lookup('application:main');
      view = new OutletView(
        environment,
        owner,
        templateFor(outletTemplateFactory as never, owner) ?? outletTemplateFactory,
        application
      );
      this.#view = view;
      this.#owner = owner;
      view.setOutletState(legacyLevel(this.#current, owner) as never);
    }
    return view;
  }
}

export type UpdatableOutletRootState = NativeRootOutletState;

export function createRootOutletState(initial: UpstreamOutletState): NativeRootOutletState {
  return new NativeRootOutletState(initial);
}

/** The root outlet `renderRootComponent` renders (native/renderer.ts). */
export class RootOutlet {
  constructor(readonly state: NativeRootOutletState) {}
}
