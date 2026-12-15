import type Controller from '@ember/controller';
import { getOwner } from '@ember/-internals/owner';
import type { InternalOwner } from '@ember/-internals/owner';
import { tracked } from '@ember/-internals/metal/lib/tracked';
import { assert } from '@ember/debug';
import type Route from '@ember/routing/route';
import type { scheduleOnce } from '@ember/runloop';

export class ClassicRouteBucket {
  // The route's controller, read through as a getter so there is a single
  // source of truth. An eagerly-copied field would go stale for substate
  // routes: they enter via intermediate transitions that skip `willEnter`,
  // so the copy would stay `undefined` while `route.controller` is set
  // later by `setup` — and their templates would render with no `{{this}}`.
  get controller(): Controller | undefined {
    return this.route.controller;
  }

  get owner(): InternalOwner {
    let owner = getOwner(this.route);
    assert('Route is unexpectedly missing an owner', owner);
    return owner;
  }

  // Whether the route's template may render. It stands in for the render state
  // that a route had up to v7.4.2, which the router checked when it built the
  // outlets. As there, it is set once the route has been set up, and cleared
  // when the route is entered and when it exits. The wrapper in
  // outlet-component.ts reads it. See the V742-PARITY-BUG note in
  // `ClassicRouteManager#exit` for why a current route can have none.
  @tracked hasRenderState = false;

  // Runloop timer for the pending loading-event dispatch scheduled during
  // willEnter. Per-bucket so concurrent routes track their own timers and
  // didEnter can cancel the right one.
  loadingSubstateTimer: ReturnType<typeof scheduleOnce> | null = null;

  constructor(public route: Route) {}
}
