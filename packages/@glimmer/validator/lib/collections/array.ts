/* eslint-disable @typescript-eslint/no-explicit-any */
// Unfortunately, TypeScript's ability to do inference *or* type-checking in a
// `Proxy`'s body is very limited, so we have to use a number of casts `as any`
// to make the internal accesses work. The type safety of these is guaranteed at
// the *call site* instead of within the body: you cannot do `Array.blah` in TS,
// and it will blow up in JS in exactly the same way, so it is safe to assume
// that properties within the getter have the correct type in TS.

import type { UpdatableTag } from '@glimmer/interfaces';

import { consumeTag } from '../tracking';
import { createUpdatableTag, DIRTY_TAG } from '../validators';
import { consumeKeyTag, deleteKeyTag, dirtyKeyTag } from './key-tags';

type Options<T> = {
  readonly equals: (a: T, b: T) => boolean;
  readonly description: string | undefined;
  readonly unsafeSkipMakingCopy: boolean;
};

const ARRAY_GETTER_METHODS = new Set<string | symbol | number>([
  Symbol.iterator,
  'concat',
  'entries',
  'every',
  'filter',
  'find',
  'findIndex',
  'flat',
  'flatMap',
  'forEach',
  'includes',
  'indexOf',
  'join',
  'keys',
  'lastIndexOf',
  'map',
  'reduce',
  'reduceRight',
  'slice',
  'some',
  'values',
]);

// For these methods, `Array` itself immediately gets the `.length` to return
// after invoking them.
const ARRAY_WRITE_THEN_READ_METHODS = new Set<string | symbol>(['fill', 'push', 'unshift']);

/**
 * The index that `prop` names, or `null` when it is not an array index.
 *
 * As on a native array, only the canonical form is an index: `'1'` is index 1,
 * while `'1.0'`, `'01'`, `' 1'`, `'-1'` and `''` are plain properties.
 */
function convertToInt(prop: string | symbol): number | null {
  if (typeof prop === 'symbol') return null;

  const index = Number(prop) >>> 0;

  return String(index) === prop ? index : null;
}

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
class TrackedArray<T = unknown> {
  public readonly [Symbol.isConcatSpreadable] = true;

  #options: Options<T>;

  constructor(arr: readonly T[] = this, options: Options<T>) {
    this.#options = options;

    const array = options.unsafeSkipMakingCopy ? arr : arr.slice();
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;

    const boundFns = new Map<string | symbol, (...args: any[]) => any>();

    // Set only while a write method runs. Reading the method without a call
    // must not skip the consumption of a later user read of `.length`.
    let inWriteThenReadMethod = false;

    const proxy = new Proxy(array, {
      get(target, prop /*, _receiver */) {
        const index = convertToInt(prop);

        if (index !== null) {
          consumeKeyTag(self.#storages, index);

          return target[index];
        }

        if (prop === 'length') {
          // A write method reads `.length` itself. Consuming the tag there
          // would trigger the mutation-after-consumption assertion.
          if (!inWriteThenReadMethod) {
            consumeTag(self.#collection);
          }

          return target[prop];
        }

        if (ARRAY_WRITE_THEN_READ_METHODS.has(prop)) {
          let fn = boundFns.get(prop);

          if (fn === undefined) {
            fn = (...args) => {
              inWriteThenReadMethod = true;

              try {
                // The proxy is the receiver, so the writes go through `set`.
                // eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument
                return Reflect.apply((target as any)[prop], proxy, args);
              } finally {
                inWriteThenReadMethod = false;
              }
            };

            boundFns.set(prop, fn);
          }

          return fn;
        }

        if (ARRAY_GETTER_METHODS.has(prop)) {
          let fn = boundFns.get(prop);

          if (fn === undefined) {
            fn = (...args) => {
              consumeTag(self.#collection);
              // eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
              return (target as any)[prop](...args);
            };

            boundFns.set(prop, fn);
          }

          return fn;
        }

        // eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access
        return (target as any)[prop];
      },

      set(target, prop, value /*, _receiver */) {
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument
        let isUnchanged = self.#options.equals((target as any)[prop], value);
        if (isUnchanged) return true;

        const length = target.length;

        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
        (target as any)[prop] = value;

        const index = convertToInt(prop);

        if (index !== null) {
          dirtyKeyTag(self.#storages, index);
          DIRTY_TAG(self.#collection);
        } else if (prop === 'length') {
          self.#dirtyRemovedIndexes(target.length, length);
          DIRTY_TAG(self.#collection);
        }

        return true;
      },

      deleteProperty(target, prop) {
        const index = convertToInt(prop);

        // Deleting a hole changes nothing.
        if (index === null || !(index in target)) {
          return Reflect.deleteProperty(target, prop);
        }

        const deleted = Reflect.deleteProperty(target, prop);

        if (deleted) {
          deleteKeyTag(self.#storages, index);
          DIRTY_TAG(self.#collection);
        }

        return deleted;
      },

      // `Object.values`, `for...in` and spread find the indexes through these
      // traps, so they must see an index that a write adds or removes.
      ownKeys(target) {
        consumeTag(self.#collection);

        return Reflect.ownKeys(target);
      },

      has(target, prop) {
        consumeTag(self.#collection);

        return Reflect.has(target, prop);
      },

      getPrototypeOf() {
        return Object.getPrototypeOf(self) as object | null;
      },
    });

    return proxy as unknown as TrackedArray<T>;
  }

  #collection = createUpdatableTag();

  #storages = new Map<number, UpdatableTag>();

  /**
   * A shorter `length` removes the indexes from `start` up to `end` without
   * a `set` or `deleteProperty` for each, so their tags are dirtied here.
   * Walks the removed indexes or the tags, whichever is fewer.
   */
  #dirtyRemovedIndexes(start: number, end: number) {
    const storages = this.#storages;

    if (end - start <= storages.size) {
      for (let index = start; index < end; index++) {
        deleteKeyTag(storages, index);
      }
    } else {
      storages.forEach((_tag, index) => {
        if (index >= start && index < end) {
          deleteKeyTag(storages, index);
        }
      });
    }
  }
}

// This rule is correct in the general case, but it doesn't understand
// declaration merging, which is how we're using the interface here. This says
// `TrackedArray` acts just like `Array<T>`, but also has the properties
// declared via the `class` declaration above -- but without the cost of a
// subclass, which is much slower that the proxied array behavior. That is: a
// `TrackedArray` *is* an `Array`, just with a proxy in front of accessors and
// setters, rather than a subclass of an `Array` which would be de-optimized by
// the browsers.
//

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface TrackedArray<T = unknown> extends Array<T> {}

// Ensure instanceof works correctly
Object.setPrototypeOf(TrackedArray.prototype, Array.prototype);

export { TrackedArray };

export function trackedArray<T = unknown>(data?: readonly T[], options?: Partial<Options<T>>): T[] {
  return new TrackedArray(data ?? [], {
    equals: options?.equals ?? Object.is,
    description: options?.description,
    unsafeSkipMakingCopy: options?.unsafeSkipMakingCopy ?? false,
  });
}
