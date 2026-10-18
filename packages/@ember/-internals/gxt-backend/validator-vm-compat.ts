// @glimmer/validator — VM-compat (test-only) surface.
//
// This module holds the classic `@glimmer/validator` exports that no live
// GXT-mode runtime path reaches (@ember/application, @ember/component,
// @ember/routing and @ember/-internals/glimmer import none of them). They exist
// for the ported `@glimmer/validator` test suite, the
// `@glimmer-workspace/integration-tests` collection suites, and the standalone
// `@ember/reactive/collections` public-API entry.
//
// Keeping them in a separate module keeps them out of the prod app closure: the
// runtime shim (`./validator`) is what the app's bare/deep-path
// `@glimmer/validator` imports resolve to in the rollup GXT build, so it lands
// in the shared chunk every app entry pulls. This module is rooted only by the
// `@glimmer/validator` package-entry facade (`./validator-entry`, a separate
// entry chunk), the `@ember/reactive/collections` entry, and the vite test
// tree. See `scripts/gxt-alias-map.mjs` (GXT_SUBPATH_REDIRECTS) for how the
// `/lib/collections/*` deep paths route here while the bare specifier routes
// to the runtime shim.
//
// Everything here only calls the runtime tag primitives (imported from
// `./validator`); none of it reassigns the runtime module's shared tracking
// state, which is why the split is safe.

import type { UpdatableTag } from '@glimmer/interfaces';
import { createUpdatableTagNative, consumeTag, _scheduleNativeCollectionFlush } from './validator';
import {
  consumeKeyTag,
  deleteKeyTag,
  dirtyKeyTag,
} from '../../../@glimmer/validator/lib/collections/key-tags';

// `@glimmer/validator`'s own tracked collections, but trackedArray: in GXT
// builds, their `../tracking` and `../validators` imports (key-tags.ts's too)
// resolve to this backend's tag primitives (`./validator`; rollup.config.mjs
// gxtCollectionsOnCompatTags, which vite.config.mjs uses too), so they run on
// gxt cells as they are, and `main`'s changes to them need no port.
export { trackedMap } from '../../../@glimmer/validator/lib/collections/map';
export { trackedSet } from '../../../@glimmer/validator/lib/collections/set';
export { trackedWeakMap } from '../../../@glimmer/validator/lib/collections/weak-map';
export { trackedWeakSet } from '../../../@glimmer/validator/lib/collections/weak-set';
export { trackedObject } from '../../../@glimmer/validator/lib/collections/object';

// A volatile tag that always needs recomputation.
// Marked with _isVolatile so validateTag can detect it and report as invalid.
export const VOLATILE_TAG: any = {
  _isVolatile: true,
  _isNonDirtyable: true,
  _isNonUpdatable: true,
  get value() {
    return Date.now() + Math.random();
  },
};

// Revision counter for tag invalidation
let $REVISION = 1;

// Bump the global revision counter
export function bump() {
  $REVISION++;
  return $REVISION;
}

// --- trackedArray ----------------------------------------------------------
//
// GXT's own trackedArray: its structural `collection` tag is a native gxt cell
// that a `{{#each}}` over the array subscribes to (GXT_COLLECTION_TAG), and a
// mutation schedules one coalesced DOM sync. Otherwise it is
// `@glimmer/validator`'s: a read of an index consumes that index's tag only
// (`./key-tags`, on this backend's tag primitives), a write dirties the tag of
// the index it writes, a shorter `length` and `delete` dirty the tags of the
// indexes they remove, and only a canonical index string is an index.
//
// Supports the second `options` argument with an `equals` function (defaults
// to Object.is) so `{ equals: () => false }` always-dirty tests pass.

interface ReactiveOptions<V> {
  equals: (a: V, b: V) => boolean;
  description?: string;
}

function resolveReactiveOptions<V>(options?: {
  equals?: (a: V, b: V) => boolean;
  description?: string;
}): ReactiveOptions<V> {
  return {
    equals: options?.equals ?? Object.is,
    description: options?.description,
  };
}

// Hidden accessor symbol: a reactive-collection proxy returns its internal
// `collection` tag (the native-GXT-cell-backed `createUpdatableTagNative`) when
// read with this key. The each-source formula uses it to entangle directly with
// the collection's GXT cell (compile.ts `_gxtSubscribeBackingArray` for
// `$_eachSync`; glimmer-next list.ts `subscribeReactiveCollection` for
// `$_each`). A registered Symbol so the SAME key works across the ember-source
// bundle and the glimmer-next bundle without a cross-package import. Shared by
// any reactive collection wanting fine-grained each re-render on structural
// mutation. (compile.ts re-derives the SAME registered symbol independently via
// Symbol.for, so it carries no import dependency on this module.)
export const GXT_COLLECTION_TAG: unique symbol = Symbol.for('@ember/reactive:gxt-collection-tag');

const ARRAY_GETTER_METHODS = new Set<string | symbol>([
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

// Methods where Array itself immediately reads `.length` after invocation.
const ARRAY_WRITE_THEN_READ_METHODS = new Set<string | symbol>(['fill', 'push', 'unshift']);

// The index that `prop` names, or `null` when it is not an array index. As on
// a native array, only the canonical form is an index: `'1'` is index 1, while
// `'1.0'`, `'01'`, `' 1'`, `'-1'` and `''` are plain properties.
function convertArrayIndexKey(prop: string | symbol): number | null {
  if (typeof prop === 'symbol') return null;
  const index = Number(prop) >>> 0;
  return String(index) === prop ? index : null;
}

export function trackedArray<T = unknown>(
  data?: T[],
  options?: { equals?: (a: T, b: T) => boolean; description?: string }
): T[] {
  const resolved = resolveReactiveOptions<T>(options);
  const arr: T[] = Array.isArray(data) ? data.slice() : [];
  // Native-cell-backed (entangles with the GXT formula tracker) so the
  // gxt-backend each-source formula can subscribe to structural mutation via
  // the `GXT_COLLECTION_TAG` accessor. The storage-wrapped `createUpdatableTag`
  // does not entangle (see `createUpdatableTagNative` doc), so with it a
  // `{{#each trackedArray}}` would not re-render on in-place push/splice/swap.
  const collection = createUpdatableTagNative();
  const storages = new Map<number, UpdatableTag>();
  const boundFns = new Map<string | symbol, (...args: any[]) => any>();
  // Set only while a write method runs. Reading the method without a call must
  // not skip the consumption of a later read of `.length`.
  let inWriteThenReadMethod = false;

  const dirtyCollection = () => {
    // Invalidate the collection's native GXT cell directly (NOT via `dirtyTag`,
    // which force-flushes `syncDomNow()` on EVERY call — catastrophic when a
    // single `push(...thousand)` fires this trap 1000×). `dirty()` marks the
    // cell stale → the each-source-formula/list opcode entangled with it
    // (compile.ts `_gxtSubscribeBackingArray` for `$_eachSync`, list.ts
    // `subscribeReactiveCollection` for `$_each`) is enqueued. The actual DOM
    // sync is COALESCED: the change is recorded for the runloop's DOM sync and
    // ONE GXT `syncDom()` microtask is scheduled (see
    // `_scheduleNativeCollectionFlush`) — so a `push(...N)` re-renders the
    // keyed list ONCE, not N times.
    collection.dirty();
    _scheduleNativeCollectionFlush();
  };

  // A shorter `length` removes the indexes from `start` up to `end` without a
  // `set` or `deleteProperty` for each, so their tags are dirtied here. Walks
  // the removed indexes or the tags, whichever is fewer.
  const dirtyRemovedIndexes = (start: number, end: number) => {
    if (end - start <= storages.size) {
      for (let index = start; index < end; index++) deleteKeyTag(storages, index);
    } else {
      storages.forEach((_tag, index) => {
        if (index >= start && index < end) deleteKeyTag(storages, index);
      });
    }
  };

  const proxy: T[] = new Proxy(arr, {
    get(target, prop) {
      const index = convertArrayIndexKey(prop);
      if (index !== null) {
        consumeKeyTag(storages, index);
        return (target as any)[index];
      }

      if (prop === 'length') {
        // A write method reads `.length` itself. Consuming the tag there would
        // make the write after it a write of a consumed tag.
        if (!inWriteThenReadMethod) consumeTag(collection);
        return (target as any).length;
      }

      if (ARRAY_WRITE_THEN_READ_METHODS.has(prop)) {
        let fn = boundFns.get(prop);
        if (!fn) {
          fn = (...args: any[]) => {
            inWriteThenReadMethod = true;
            try {
              // The proxy is the receiver, so the writes go through `set`.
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
        if (!fn) {
          fn = (...args: any[]) => {
            consumeTag(collection);
            return (target as any)[prop](...args);
          };
          boundFns.set(prop, fn);
        }
        return fn;
      }

      // GXT fine-grained each-source subscription hook (gated, GXT-backend only).
      // The gxt-backend each-source formula (`compile.ts` `_gxtSubscribeBackingArray`)
      // needs to ENTANGLE the formula with this collection's reactive `collection`
      // tag so an in-place mutation (push/splice/swap/length=0) re-fires the keyed
      // list opcode. Going through `consumeTag(collection)` only re-reads the tag's
      // `value` getter — which does NOT reliably register the underlying GXT cell
      // with the active formula tracker (the wrapper getter loses the `qt.add(cell)`
      // entanglement). Exposing the `collection` tag here lets the formula read the
      // backing GXT cell DIRECTLY (`tag._innerCell.value`), which DOES entangle.
      // Symbol-keyed so it never collides with a real array property and stays
      // invisible to enumeration / `JSON.stringify` / template reads.
      if (prop === GXT_COLLECTION_TAG) {
        return collection;
      }

      return (target as any)[prop];
    },
    set(target, prop, value) {
      const isUnchanged = resolved.equals((target as any)[prop], value);
      if (isUnchanged) return true;

      const length = target.length;
      (target as any)[prop] = value;

      const index = convertArrayIndexKey(prop);
      if (index !== null) {
        dirtyKeyTag(storages, index);
        dirtyCollection();
      } else if (prop === 'length') {
        dirtyRemovedIndexes(target.length, length);
        dirtyCollection();
      }
      return true;
    },
    deleteProperty(target, prop) {
      const index = convertArrayIndexKey(prop);
      // Deleting a hole changes nothing.
      if (index === null || !(index in target)) {
        return Reflect.deleteProperty(target, prop);
      }
      const deleted = Reflect.deleteProperty(target, prop);
      if (deleted) {
        deleteKeyTag(storages, index);
        dirtyCollection();
      }
      return deleted;
    },
    // `Object.values`, `for...in` and spread find the indexes through these
    // traps, so they must see an index that a write adds or removes.
    ownKeys(target) {
      consumeTag(collection);
      return Reflect.ownKeys(target);
    },
    has(target, prop) {
      consumeTag(collection);
      return Reflect.has(target, prop);
    },
    getPrototypeOf() {
      return Array.prototype;
    },
  });
  return proxy;
}
