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
   * The loaded invokable. It is `undefined` while the invokable is loading,
   * and when it failed to load. A level without one renders nothing.
   */
  invokable: object | undefined = undefined;

  /**
   * Set while the invokable is loading. The router waits for it before it
   * renders, so that this level renders in the same pass as the others.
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
    if (invokable !== undefined && isPromise(invokable)) {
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
