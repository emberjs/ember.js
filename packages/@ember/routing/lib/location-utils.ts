import type Owner from '@ember/-internals/owner';
import { getOwner, setOwner } from '@ember/-internals/owner';
import EmberObject from '@ember/object/lib/ember-object';

/**
  @private

  Escapes any regular-expression metacharacters in `str` so it can be safely
  interpolated into a `RegExp` and matched as a literal.

  TODO: delete this in favor of `RegExp.escape` once our minimum supported
  browsers all include it (https://caniuse.com/mdn-javascript_builtins_regexp_escape).
*/
export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
  @private

  Returns the current `location.pathname`, ensuring it has a leading slash.
*/
export function getPath(location: Location): string {
  let pathname = location.pathname;
  if (pathname[0] !== '/') {
    pathname = `/${pathname}`;
  }

  return pathname;
}

/**
  @private

  Returns the current `location.search`.
*/
export function getQuery(location: Location): string {
  return location.search;
}

/**
  @private

  Returns the hash or empty string
*/
export function getHash(location: Location): string {
  if (location.hash !== undefined) {
    return location.hash.substring(0);
  }

  return '';
}

export function getFullPath(location: Location): string {
  return getPath(location) + getQuery(location) + getHash(location);
}

/**
  The base class of `HashLocation`, `HistoryLocation` and `NoneLocation` when
  the `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` build flag is set. It extends no other
  class.

  A location without an owner is allowed, as on the classic class. The
  container destroys the location with `@ember/destroyable`.
*/
class PlainLocation {
  /** The container creates instances only through `create`. */
  static create<T extends PlainLocation>(this: new (owner?: Owner) => T, props?: object): T {
    return Object.assign(new this(props === undefined ? undefined : getOwner(props)), props);
  }

  constructor(owner?: Owner) {
    if (owner !== undefined) {
      setOwner(this, owner);
    }
  }
}

const LocationBase = (
  import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES ? PlainLocation : EmberObject
) as typeof EmberObject;

export { LocationBase };
