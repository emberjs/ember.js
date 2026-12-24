import { createKeyed } from './keyed';
import { SET_METHODS } from './set';

/**
 * A `WeakSet` can't be passed in, because it can't be iterated to copy it.
 */
export function trackedWeakSet<Value extends WeakKey>(
  data?: readonly Value[],
  options?: { equals?: (a: Value, b: Value) => boolean; description?: string }
): WeakSet<Value> {
  const target = new WeakSet<Value>(data ?? []);

  return createKeyed(target, SET_METHODS, { weak: true, equals: options?.equals });
}
