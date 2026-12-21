/* eslint-disable @typescript-eslint/no-explicit-any */
import type { KeyedState } from './keyed';

import { createKeyed } from './keyed';

type AnyMap = Map<any, any> | WeakMap<any, any>;

/**
 * The methods that a `Map` and a `WeakMap` have in common.
 */
export const MAP_METHODS = {
  get({ target, tags }: KeyedState<AnyMap>, key: unknown): unknown {
    tags.consume(key);

    return target.get(key);
  },

  has({ target, tags }: KeyedState<AnyMap>, key: unknown): boolean {
    tags.consume(key);

    return target.has(key);
  },

  set({ target, proxy, tags, equals }: KeyedState<AnyMap>, key: unknown, value: unknown): AnyMap {
    if (target.has(key) && equals(target.get(key), value)) return proxy;

    /**
     * Dirtying throws in development when the tag was already read in this render.
     * It goes first, so that the map is unchanged when that happens.
     */
    tags.dirty(key);
    tags.dirtyCollection();
    target.set(key, value);

    return proxy;
  },

  delete({ target, tags }: KeyedState<AnyMap>, key: unknown): boolean {
    if (!target.has(key)) return false;

    tags.delete(key);
    tags.dirtyCollection();

    return target.delete(key);
  },

  /**
   * These can insert, so they go through `set` to dirty the tags.
   *
   * The pass-through for other methods only consumes the collection tag.
   */
  getOrInsert(state: KeyedState<AnyMap>, key: unknown, value: unknown): unknown {
    if (!state.target.has(key)) MAP_METHODS.set(state, key, value);

    return MAP_METHODS.get(state, key);
  },

  getOrInsertComputed(
    state: KeyedState<AnyMap>,
    key: unknown,
    callbackfn: (key: unknown) => unknown
  ): unknown {
    if (!state.target.has(key)) MAP_METHODS.set(state, key, callbackfn(key));

    return MAP_METHODS.get(state, key);
  },
};

const METHODS = {
  ...MAP_METHODS,

  clear({ target, tags }: KeyedState<Map<unknown, unknown>>): void {
    if (target.size === 0) return;

    tags.clear(target.keys());
    target.clear();
  },
};

export function trackedMap<Key = any, Value = any>(
  data?:
    | Map<Key, Value>
    | Iterable<readonly [Key, Value]>
    | readonly (readonly [Key, Value])[]
    | null,
  options?: { equals?: (a: Value, b: Value) => boolean; description?: string }
): Map<Key, Value> {
  /**
   * TypeScript doesn't resolve the `Map` constructor overloads for a missing value.
   */
  const target: Map<Key, Value> =
    data instanceof Map ? new Map(data.entries()) : new Map(data ?? []);

  return createKeyed(target, METHODS, { weak: false, equals: options?.equals });
}
