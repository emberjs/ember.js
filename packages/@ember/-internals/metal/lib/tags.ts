import lookupDescriptor from '@ember/-internals/utils/lib/lookup-descriptor';
import { isObject } from '@ember/-internals/utils/lib/spec';
import { setupMandatorySetter } from '@ember/-internals/utils/lib/mandatory-setter';
import toString from '@ember/-internals/utils/lib/to-string';
import { assert } from '@ember/debug';
import { isDestroyed } from '@glimmer/destroyable';
import { DEBUG } from '@glimmer/env';
import { getCustomTagFor } from '@glimmer/manager/lib/util/args-proxy';
import type { Tag } from '@glimmer/interfaces';
import type { TagMeta } from '@glimmer/validator/lib/meta';
import { CONSTANT_TAG } from '@glimmer/validator/lib/validators';
import { dirtyTagFor, tagFor } from '@glimmer/validator/lib/meta';

/////////

type CustomTagFnWithMandatorySetter = (
  obj: object,
  key: string | symbol,
  addMandatorySetter: boolean
) => Tag;

// This is exported for `@tracked`, but should otherwise be avoided. Use `tagForObject`.
export const SELF_TAG: string | symbol = Symbol('SELF_TAG');

export function tagForProperty(
  obj: object,
  propertyKey: string | symbol,
  addMandatorySetter = false,
  meta?: TagMeta
): Tag {
  let customTagFor = getCustomTagFor(obj);

  if (customTagFor !== undefined) {
    return (customTagFor as CustomTagFnWithMandatorySetter)(obj, propertyKey, addMandatorySetter);
  }

  let tag = tagFor(obj, propertyKey, meta);

  if (DEBUG && addMandatorySetter) {
    setupMandatorySetter!(tag, obj, propertyKey);
  }

  return tag;
}

export function tagForObject(obj: unknown | null): Tag {
  if (isObject(obj)) {
    if (DEBUG) {
      assert(
        isDestroyed(obj)
          ? `Cannot create a new tag for \`${toString(obj)}\` after it has been destroyed.`
          : '',
        !isDestroyed(obj)
      );
    }

    return tagFor(obj, SELF_TAG);
  }

  return CONSTANT_TAG;
}

/**
 * The setter of each `@tracked` field and accessor, mapped to a function that
 * notifies the readers of that property on one object.
 *
 * Those readers consume the tag of a `TrackedValue`, not the tag of the key
 * in the tag registry, so `notifyPropertyChange` must reach them here.
 */
export const TRACKED_INVALIDATORS = new WeakMap<Function, (obj: object) => void>();

export function markObjectAsDirty(obj: object, propertyKey: string): void {
  dirtyTagFor(obj, propertyKey);

  let setter = lookupDescriptor(obj, propertyKey)?.set;

  if (setter !== undefined) {
    TRACKED_INVALIDATORS.get(setter)?.(obj);
  }

  dirtyTagFor(obj, SELF_TAG);
}
