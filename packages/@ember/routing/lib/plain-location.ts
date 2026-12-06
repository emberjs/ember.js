import type Owner from '@ember/-internals/owner';
import { getOwner, setOwner } from '@ember/-internals/owner';
import EmberObject from '@ember/object';

/**
  The base class of `HashLocation`, `HistoryLocation` and `NoneLocation` when
  the `EMBER_DROP_CLASSIC_FEATURES` build flag is set. It extends no other
  class.

  A location without an owner is allowed, as on the classic class. The
  container destroys the location with `@ember/destroyable`.
*/
class PlainLocation {
  /** The container creates instances only through `create`. */
  static create<T extends PlainLocation>(this: new (owner?: Owner) => T, props?: object): T {
    return new this(props === undefined ? undefined : getOwner(props));
  }

  constructor(owner?: Owner) {
    if (owner !== undefined) {
      setOwner(this, owner);
    }
  }
}

const LocationBase = (
  import.meta.env?.EMBER_DROP_CLASSIC_FEATURES ? PlainLocation : EmberObject
) as typeof EmberObject;

export default LocationBase;
