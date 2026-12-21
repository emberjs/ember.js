import type { UpdatableTag } from '@glimmer/interfaces';

import { consumeTag, isTracking } from '../tracking';
import { createUpdatableTag, DIRTY_TAG } from '../validators';

/**
 * The per-key tags of a tracked collection.
 *
 * A `Map` has the same `get`, `set` and `delete` as a `WeakMap`,
 * so these helpers take either one.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type KeyTags = WeakMap<any, UpdatableTag>;

/**
 * Keys that a `WeakMap` can hold.
 *
 * A tag is created when a key is read, even when the collection doesn't have it.
 * Tags for these keys go in a `WeakMap`,
 * so that an object that was only looked up is not kept alive by the collection.
 *
 * Primitives can't be `WeakMap` keys, and they can't leak either.
 */
export function isWeakKey(key: unknown): key is object {
  return (typeof key === 'object' && key !== null) || typeof key === 'function';
}

/**
 * The only primitives that a `WeakMap` or `WeakSet` can hold.
 *
 * Not part of `isWeakKey`, because a `Map` can hold a symbol
 * in browsers where a `WeakMap` can't.
 */
function isUnregisteredSymbol(key: unknown): boolean {
  return typeof key === 'symbol' && Symbol.keyFor(key) === undefined;
}

export function consumeKeyTag(tags: KeyTags, key: unknown): void {
  /**
   * Outside of a tracking frame nothing can be notified,
   * so there is no reason to create a tag.
   */
  if (!isTracking()) return;

  let tag = tags.get(key);

  if (tag === undefined) {
    tag = createUpdatableTag();
    tags.set(key, tag);
  }

  consumeTag(tag);
}

export function dirtyKeyTag(tags: KeyTags, key: unknown): void {
  const tag = tags.get(key);

  if (tag !== undefined) {
    DIRTY_TAG(tag);
  }
}

export function deleteKeyTag(tags: KeyTags, key: unknown): void {
  dirtyKeyTag(tags, key);
  tags.delete(key);
}

/**
 * The tags of a `Map`, `Set`, `WeakMap` or `WeakSet`.
 *
 * - one tag per key, for `get` and `has`
 * - one collection tag, for `size` and iteration
 *
 * A weak collection has only the tags per key, in a `WeakMap`:
 *
 * - it can't be iterated and has no `size`
 * - it can't hold a key that a `WeakMap` can't hold
 */
export class CollectionTags {
  #collection: UpdatableTag | null;
  #objectTags: KeyTags = new WeakMap();
  #primitiveTags: Map<unknown, UpdatableTag> | null;

  constructor(weak: boolean) {
    this.#collection = weak ? null : createUpdatableTag();
    this.#primitiveTags = weak ? null : new Map();
  }

  /**
   * `null` for a key that a weak collection can never hold,
   * because there is nothing to track.
   */
  #tagsFor(key: unknown): KeyTags | null {
    if (isWeakKey(key)) return this.#objectTags;
    if (this.#primitiveTags !== null) return this.#primitiveTags;

    return isUnregisteredSymbol(key) ? this.#objectTags : null;
  }

  consume(key: unknown): void {
    const tags = this.#tagsFor(key);

    if (tags !== null) consumeKeyTag(tags, key);
  }

  dirty(key: unknown): void {
    const tags = this.#tagsFor(key);

    if (tags !== null) dirtyKeyTag(tags, key);
  }

  delete(key: unknown): void {
    const tags = this.#tagsFor(key);

    if (tags !== null) deleteKeyTag(tags, key);
  }

  consumeCollection(): void {
    if (this.#collection !== null) consumeTag(this.#collection);
  }

  dirtyCollection(): void {
    if (this.#collection !== null) DIRTY_TAG(this.#collection);
  }

  /**
   * Called with the keys of a `Set` or `Map` just before it is cleared.
   *
   * A `WeakMap` can't be enumerated,
   * so the tags of object keys are found through the keys being removed.
   */
  clear(keys: Iterable<unknown>): void {
    for (const key of keys) {
      if (isWeakKey(key)) {
        deleteKeyTag(this.#objectTags, key);
      }
    }

    this.#primitiveTags?.forEach((tag) => DIRTY_TAG(tag));
    this.#primitiveTags?.clear();
    this.dirtyCollection();
  }
}
