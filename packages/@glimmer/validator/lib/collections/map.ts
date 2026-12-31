/* eslint-disable @typescript-eslint/no-explicit-any */
// Using a Proxy-based approach so that any new methods added to the Map
// interface (like getOrInsert, getOrInsertComputed, etc.) are automatically
// supported without needing to manually re-implement each one.

import type { UpdatableTag } from '@glimmer/interfaces';

import type { KeyTags } from './key-tags';

import { consumeTag } from '../tracking';
import { createUpdatableTag, DIRTY_TAG } from '../validators';
import { clearKeyTags, consumeKeyTag, deleteKeyTag, dirtyKeyTag, tagsFor } from './key-tags';

export function trackedMap<Key = any, Value = any>(
  data?:
    | Map<Key, Value>
    | Iterable<readonly [Key, Value]>
    | readonly (readonly [Key, Value])[]
    | null,
  options?: { equals?: (a: Value, b: Value) => boolean; description?: string }
): Map<Key, Value> {
  const equals = options?.equals ?? Object.is;
  // TypeScript doesn't correctly resolve the overloads for calling the `Map`
  // constructor for the no-value constructor. This resolves that.
  const target: Map<Key, Value> =
    data instanceof Map ? new Map(data.entries()) : new Map(data ?? []);
  const collection = createUpdatableTag();
  const objectTags: KeyTags = new WeakMap();
  const primitiveTags = new Map<unknown, UpdatableTag>();

  const proxy: Map<Key, Value> = new Proxy(target, {
    get(target, prop, receiver) {
      if (prop === 'set') {
        return function (key: Key, value: Value): Map<Key, Value> {
          const hasExisting = target.has(key);

          if (hasExisting) {
            // TS doesn't know about the relationship between has and get
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            const isUnchanged = equals(target.get(key)!, value);

            if (isUnchanged) return proxy;
          }

          dirtyKeyTag(tagsFor(objectTags, primitiveTags, key), key);
          DIRTY_TAG(collection);

          target.set(key, value);

          return proxy;
        };
      }

      if (prop === 'delete') {
        return function (key: Key): boolean {
          if (!target.has(key)) return false;

          deleteKeyTag(tagsFor(objectTags, primitiveTags, key), key);
          DIRTY_TAG(collection);

          return target.delete(key);
        };
      }

      if (prop === 'clear') {
        return function (): void {
          if (target.size === 0) return;

          clearKeyTags(objectTags, primitiveTags, target.keys());
          DIRTY_TAG(collection);

          target.clear();
        };
      }

      if (prop === 'get') {
        return function (key: Key): Value | undefined {
          consumeKeyTag(tagsFor(objectTags, primitiveTags, key), key);

          return target.get(key);
        };
      }

      if (prop === 'has') {
        return function (key: Key): boolean {
          consumeKeyTag(tagsFor(objectTags, primitiveTags, key), key);

          return target.has(key);
        };
      }

      // These can insert, so they must not fall through to the generic path
      // below, which only consumes the collection tag and would never dirty it.
      if (prop === 'getOrInsert') {
        return function (key: Key, value: Value): Value {
          if (!target.has(key)) proxy.set(key, value);

          return proxy.get(key) as Value;
        };
      }

      if (prop === 'getOrInsertComputed') {
        return function (key: Key, callbackfn: (key: Key) => Value): Value {
          if (!target.has(key)) proxy.set(key, callbackfn(key));

          return proxy.get(key) as Value;
        };
      }

      if (prop === 'size') {
        consumeTag(collection);

        return target.size;
      }

      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const value = Reflect.get(target, prop, receiver);

      if (typeof value === 'function') {
        return function (this: any, ...args: any[]) {
          consumeTag(collection);

          // eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call
          return value.apply(target, args);
        };
      }

      // eslint-disable-next-line @typescript-eslint/no-unsafe-return
      return value;
    },
  });

  return proxy;
}
