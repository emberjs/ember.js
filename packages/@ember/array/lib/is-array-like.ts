import { DEBUG } from '@glimmer/env';
import { PROXY_CONTENT } from '@ember/-internals/metal/lib/property_get';
import { isEmberArray } from '@ember/array/-internals';
import type EmberArray from '@ember/array';

/*
  The check behind `isArray`. Template truthiness (`{{#if}}`) uses it, so it
  must not report the `isArray` deprecation.
*/
export default function isArrayLike(obj: unknown): obj is ArrayLike<unknown> | EmberArray<unknown> {
  if (DEBUG && typeof obj === 'object' && obj !== null) {
    // SAFETY: Property read checks are safe if it's an object
    let possibleProxyContent = (obj as any)[PROXY_CONTENT];
    if (possibleProxyContent !== undefined) {
      obj = possibleProxyContent;
    }
  }

  // SAFETY: Property read checks are safe if it's an object
  if (!obj || (obj as any).setInterval) {
    return false;
  }

  // EmberArray's `init` brands every instance via `setEmberArray`; the only
  // unbranded EmberArray objects are native arrays upgraded by `A()`, which
  // `Array.isArray` catches. So this matches `EmberArray.detect` without
  // pulling in the mixin's module.
  if (Array.isArray(obj) || isEmberArray(obj)) {
    return true;
  }

  if (typeof obj !== 'object' || obj instanceof String) {
    return false;
  }

  // SAFETY: Property read checks are safe if it's an object
  let length = (obj as any).length;
  if (typeof length !== 'number' || length !== length) {
    return false;
  }

  return Object.prototype.toString.call(obj) !== '[object FileList]';
}
