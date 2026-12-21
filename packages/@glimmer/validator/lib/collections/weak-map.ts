import { createKeyed } from './keyed';
import { MAP_METHODS } from './map';

export function trackedWeakMap<Key extends WeakKey, Value = unknown>(
  data?: WeakMap<Key, Value> | [Key, Value][] | Iterable<readonly [Key, Value]> | null,
  options?: { equals?: (a: Value, b: Value) => boolean; description?: string }
): WeakMap<Key, Value> {
  const existing = data ?? [];
  /**
   * SAFETY: note that when passing in an existing weak map, we can't
   *         clone it as it is not iterable and not a supported type of structuredClone
   */
  const target: WeakMap<Key, Value> =
    existing instanceof WeakMap ? existing : new WeakMap<Key, Value>(existing);

  return createKeyed(target, MAP_METHODS, { weak: true, equals: options?.equals });
}
