/**
  Classic query-param event handling, lifted out of the classic `Route`'s
  `actions` hash so the logic lives behind the `RouteManager` boundary. The
  router reaches these via `ClassicRouteManager.queryParamsDidChange` and
  `ClassicRouteManager.finalizeQueryParamChange`, which forward to the
  functions below.
*/

import { reportingA } from '@ember/array/index-internal';
import { DEPRECATIONS, deprecateUntil } from '@ember/-internals/deprecations';
import { assert } from '@ember/debug';
import { flushChanges } from '@ember/-internals/metal/lib/watchers';
import { get } from '@ember/-internals/metal/lib/property_get';
import { set } from '@ember/-internals/metal/lib/property_set';
import { stashParamNames } from '@ember/routing/lib/utils';
import type Route from '@ember/routing/route';
import type { QueryParam } from '@ember/routing/router';
import type { InternalRouteInfo, Transition } from 'router_js';
import { hasClassicInterop, STATE_SYMBOL } from 'router_js';
import { ClassicRouteBucket } from './bucket';

function reportEmberArrayUse(name: string) {
  deprecateUntil(
    `\`${name}\` was used on the array value of a query param. This value becomes a native array. Use native array methods, and assign a new array to the property to change the query param.`,
    DEPRECATIONS.DEPRECATE_QUERY_PARAM_EMBER_ARRAY
  );
}

/**
  Makes the array that a controller gets as the value of a query param.
 */
export function queryParamArray<T>(value: T[]): T[] {
  return reportingA(value, reportEmberArrayUse);
}

// Returns a fresh array when the value is an array so callers cannot
// mutate the shared default. Also used by `@ember/routing/route`'s QP meta
// building.
export function copyDefaultValue<T>(value: T): T {
  if (Array.isArray(value)) {
    // SAFETY: We lost the type data about the array if we don't cast.
    return queryParamArray(value.slice()) as unknown as T;
  }
  return value;
}

/**
  Classic `queryParamsDidChange`. Triggers a model refresh when a changed query
  param opts into `refreshModel`. Returns `true` so the event keeps bubbling.
 */
export function queryParamsDidChange(
  bucket: ClassicRouteBucket,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  changed: {},
  _totalPresent: unknown,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  removed: {}
): boolean {
  let { route } = bucket;
  // SAFETY: Since `_qp` is protected we can't infer the type
  let qpMap = (get(route, '_qp') as Route['_qp']).map;

  let totalChanged = Object.keys(changed).concat(Object.keys(removed));
  for (let change of totalChanged) {
    let qp = Object.prototype.hasOwnProperty.call(qpMap, change) ? qpMap[change] : undefined;
    if (qp) {
      let options = route._optionsForQueryParam(qp);
      assert('options exists', options && typeof options === 'object');
      if ((get(options, 'refreshModel') as boolean) && route._router.currentState) {
        if (Object.prototype.hasOwnProperty.call(changed, change)) {
          let newSerializedValue = (changed as Record<string, unknown>)[change];
          if (newSerializedValue === qp.serializedValue) {
            continue;
          }
        }
        route.refresh();
        break;
      }
    }
  }

  return true;
}

function managementForQp(routeInfos: InternalRouteInfo[], qp: QueryParam) {
  let routeInfo = routeInfos.find((candidate) => candidate.name === qp.fullRouteName);
  let manager = routeInfo?.manager;
  let bucket = routeInfo?.bucket;

  assert(
    `expected classic-interop manager for query param route ${qp.fullRouteName}`,
    manager && hasClassicInterop(manager) && bucket instanceof ClassicRouteBucket
  );

  return { manager, bucket };
}

/**
  Classic `finalizeQueryParamChange`. Only the `application` route does the
  work: it reconciles every controller's query-param values with the URL and
  collects the final serialized params.
 */
export function finalizeQueryParamChange(
  bucket: ClassicRouteBucket,
  params: Record<string, string | null | undefined>,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  finalParams: {}[],
  transition: Transition
): boolean | void {
  let { route } = bucket;
  if (route.fullRouteName !== 'application') {
    return true;
  }

  // Transition object is absent for intermediate transitions.
  if (!transition) {
    return;
  }

  let routeInfos = transition[STATE_SYMBOL]!.routeInfos;
  let router = route._router;
  let qpMeta = router._queryParamsFor(routeInfos);
  let changes = router._qpUpdates;
  let qpUpdated = false;
  let replaceUrl;

  stashParamNames(router, routeInfos);

  for (let qp of qpMeta.qps) {
    let { manager: qpManager, bucket: qpBucket } = managementForQp(routeInfos, qp);
    let controller = qpBucket.route.controller;
    let presentKey = Object.prototype.hasOwnProperty.call(params, qp.urlKey) && qp.urlKey;

    // Do a reverse lookup to see if the changed query
    // param URL key corresponds to a QP property on
    // this controller.
    let value;
    let svalue: string | null | undefined;
    if (changes.has(qp.urlKey)) {
      // Value updated in/before setupController
      value = get(controller, qp.prop);
      svalue = qpManager.serializeQueryParam(qpBucket, value, qp.urlKey, qp.type) as
        | string
        | null
        | undefined;
    } else {
      if (presentKey) {
        svalue = params[presentKey];

        if (svalue !== undefined) {
          value = qpManager.deserializeQueryParam(qpBucket, svalue, qp.urlKey, qp.type);
        }
      } else {
        // No QP provided; use default value.
        svalue = qp.serializedDefaultValue;
        value = copyDefaultValue(qp.defaultValue);
      }
    }

    controller._qpDelegate = (qpManager.qp(qpBucket) as Route['_qp']).states.inactive;

    let thisQueryParamChanged = svalue !== qp.serializedValue;
    if (thisQueryParamChanged) {
      if (transition.queryParamsOnly && replaceUrl !== false) {
        let options = qpBucket.route._optionsForQueryParam(qp);
        let replaceConfigValue = get(options, 'replace');
        if (replaceConfigValue) {
          replaceUrl = true;
        } else if (replaceConfigValue === false) {
          // Explicit pushState wins over any other replaceStates.
          replaceUrl = false;
        }
      }

      set(controller, qp.prop, value);

      qpUpdated = true;
    }

    // Stash current serialized value of controller.
    qp.serializedValue = svalue;

    let thisQueryParamHasDefaultValue = qp.serializedDefaultValue === svalue;
    if (!thisQueryParamHasDefaultValue) {
      finalParams.push({
        value: svalue,
        visible: true,
        key: presentKey || qp.urlKey,
      });
    }
  }

  // Some QPs have been updated, and those changes need to be propogated
  // immediately. Eventually, we should work on making this async somehow.
  if (qpUpdated === true) {
    flushChanges(false);
  }

  if (replaceUrl) {
    transition.method('replace');
  }

  qpMeta.qps.forEach((qp: QueryParam) => {
    let { manager: qpManager, bucket: qpBucket } = managementForQp(routeInfos, qp);
    let routeQpMeta = qpManager.qp(qpBucket) as Route['_qp'];
    qpBucket.route.controller['_qpDelegate'] = get(routeQpMeta, 'states.active');
  });

  router._qpUpdates.clear();
  return;
}
