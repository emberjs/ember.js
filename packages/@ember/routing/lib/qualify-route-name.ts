import RouterService from '@ember/routing/router-service';

import type { InternalOwner } from '@ember/-internals/owner';
import type EngineInstance from '@ember/engine/instance';

/**
  The router service of `owner`, if it is the owner's own and it chooses the
  owner's route names: a `RouterService` subclass that `owner` creates, and
  that overrides `qualifyRouteName`.

  An engine that is given its host's router service has none: that service is
  registered as an instance. Neither has an engine whose `service:router`
  doesn't extend `RouterService`, and this doesn't create that service.

  @private
*/
export function ownRouterService(owner: InternalOwner): RouterService | undefined {
  let factory: unknown = owner.factoryFor('service:router')?.class;

  if (typeof factory !== 'function' || !(factory.prototype instanceof RouterService)) {
    return undefined;
  }

  // The instance, not the class: a classic class gets its methods when it is
  // first created, and a class field is only on the instance.
  let router = owner.lookup('service:router');

  if (
    router instanceof RouterService &&
    router.qualifyRouteName !== RouterService.prototype.qualifyRouteName
  ) {
    return router;
  }

  return undefined;
}

/**
  A function that gives the router's name for a route name in code that
  `owner` owns, such as the `@route` of a `<LinkTo>`.

  The owner's own router service decides. Without one, a route name in a
  routable engine is relative to the mount point of the engine.

  @private
*/
export function routeNameQualifier(owner: InternalOwner): (routeName: string) => string {
  let router = ownRouterService(owner);

  if (router !== undefined) {
    return (routeName) => router.qualifyRouteName(routeName);
  }

  let { mountPoint } = owner as EngineInstance;

  return (routeName) => {
    if (mountPoint === undefined) {
      return routeName;
    } else if (routeName === 'application') {
      return mountPoint;
    } else {
      return `${mountPoint}.${routeName}`;
    }
  };
}
