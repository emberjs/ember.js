import { invokableFor, type InternalRouteInfo, type RouteManager } from 'router_js';
import { tracked } from '@ember/-internals/metal/lib/tracked';

function isPromise(value: object): value is Promise<object> {
  return 'then' in value && typeof value.then === 'function';
}

/**
 * What the outlet walk descends from.
 */
export interface OutletParent {
  /**
   * Represents what, if any, should be rendered into the next {{outlet}} found
   * at this level.
   *
   * This used to be a dictionary of children outlets, including the {{outlet}}
   * "main" outlet any {{outlet "named"}} named outlets. Since named outlets
   * are not a thing anymore, this can now just be a single`child`.
   */
  outlets: {
    main: OutletState | undefined;
  };
}

/**
 * Represents one rendered instance of a route.
 * Maps to a `routeInfo`.
 */
export class OutletState implements OutletParent {
  @tracked context: unknown;

  /**
   * The loaded invokable. It is `undefined` when `pendingInvokable` is set.
   */
  invokable: object | undefined = undefined;

  /**
   * Set when the invokable has not loaded: the load is still running, or it
   * failed. The router waits for a running load before it renders, so that
   * this level renders in the same pass as the others.
   */
  pendingInvokable: Promise<object> | undefined = undefined;

  readonly outlets: {
    main: OutletState | undefined;
  } = {
    main: undefined,
  };

  get name() {
    return this.routeInfo.name;
  }

  constructor(
    readonly manager: RouteManager,
    readonly bucket: object,
    readonly routeInfo: InternalRouteInfo
  ) {
    this.context = routeInfo.context;

    let invokable = invokableFor(manager, bucket);
    if (isPromise(invokable)) {
      // Still loading, or failed to load. The router does not render while a
      // level is still loading, and a level that failed to load renders
      // nothing.
      this.pendingInvokable = invokable;
    } else {
      this.invokable = invokable;
    }

    routeInfo.enterPromise?.then(
      () => {
        this.context = routeInfo.context;
      },
      () => {
        // enter rejected; transition-level error handling reports it.
      }
    );
  }
}
