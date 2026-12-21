/* eslint-disable @typescript-eslint/no-explicit-any */
import type { KeyedState } from './keyed';

import { createKeyed } from './keyed';

type AnySet = Set<any> | WeakSet<any>;

/**
 * The methods that a `Set` and a `WeakSet` have in common.
 */
export const SET_METHODS = {
  has({ target, tags }: KeyedState<AnySet>, value: unknown): boolean {
    tags.consume(value);

    return target.has(value);
  },

  /**
   * A set has no `get`, so an `equals` that returns `false` for a value
   * that is already in the set dirties only that value.
   */
  add({ target, proxy, tags, equals }: KeyedState<AnySet>, value: unknown): AnySet {
    const isNew = !target.has(value);

    if (!isNew && equals(value, value)) return proxy;

    /**
     * Dirtying throws in development when the tag was already read in this render.
     * It goes first, so that the set is unchanged when that happens.
     */
    tags.dirty(value);
    if (isNew) tags.dirtyCollection();
    target.add(value);

    return proxy;
  },

  delete({ target, tags }: KeyedState<AnySet>, value: unknown): boolean {
    if (!target.has(value)) return false;

    tags.delete(value);
    tags.dirtyCollection();

    return target.delete(value);
  },
};

const METHODS = {
  ...SET_METHODS,

  clear({ target, tags }: KeyedState<Set<unknown>>): void {
    if (target.size === 0) return;

    tags.clear(target);
    target.clear();
  },
};

export function trackedSet<Value = unknown>(
  data?: Set<Value> | Value[] | Iterable<Value> | null,
  options?: { equals?: (a: Value, b: Value) => boolean; description?: string }
): Set<Value> {
  const target = new Set<Value>(data ?? []);

  return createKeyed(target, METHODS, { weak: false, equals: options?.equals });
}
