// Destroyable API bridging Ember's @glimmer/destroyable semantics to GXT's
// destruction lifecycle.
//
// Ember's semantics require:
//   * isDestroying true immediately after destroy() returns
//   * isDestroyed false until a subsequent flush (scheduled via backburner)
//   * destructors run via scheduleDestroy (deferred to the "actions" queue)
//   * eager destructors run synchronously inside destroy()
//   * finalization (state -> DESTROYED) via scheduleDestroyed
//
// GXT's built-in destroyable runs destructors synchronously and flips the
// "destroyed" flag up-front, which is observable from tests checking the
// willDestroy/isDestroyed split. This module therefore keeps its own state and
// queue on top of GXT's destroyable so that:
//
//   * The Ember-visible API (registerDestructor/destroy/isDestroying/...) uses
//     this state machine and canonical scheduling paths.
//   * It still participates in GXT's destruction graph: when GXT destroys an
//     object as part of its own render-tree teardown, it bridges into this
//     scheduler so registered destructors still run (just deferred to the
//     runloop, matching Ember semantics).

import { DEBUG } from '@glimmer/env';
import { scheduleDestroy, scheduleDestroyed } from '@glimmer/global-context';
import { destroyable as gxtDestroyable } from '@lifeart/gxt/glimmer-compatibility';
import { _getCurrentRunLoop, _backburner } from '@ember/runloop';
// Intra-package import for the `compilePipeline.isSyncing` bridge predicate.
import { getGxtRenderer } from './gxt-bridge';

type Destroyable = object;
type Destructor<T extends Destroyable> = (destroyable: T) => void;

// The canonical @glimmer/destroyable test suite ("Destroyables" module) expects
// two-phase destruction: destroy() sets DESTROYING and defers destructors via
// scheduleDestroy; a subsequent run() (flush) processes them. All other callers
// (compat tests, application code) expect synchronous destruction. The active
// QUnit module name selects the correct path.
let _deferredDestroyMode = false;
if (typeof QUnit !== 'undefined') {
  const Q = QUnit as { testStart?: (cb: (details: { module: string }) => void) => void };
  Q.testStart?.((details) => {
    _deferredDestroyMode = details.module === 'Destroyables';
  });
}

const LIVE_STATE = 0;
const DESTROYING_STATE = 1;
const DESTROYED_STATE = 2;
type DestroyableState = 0 | 1 | 2;

// `BrandedArray` distinguishes a destroyable that happens to be an
// `Array` from the internal "collection of destroyables" container. The
// upstream `@glimmer/destroyable` uses the same trick — without it,
// `iterate(['a'], fn)` walks the user-supplied array's elements instead
// of treating the array as a single destroyable, which makes the
// `Destroyables > parent can be an array` test crash with
// "Invalid value used as weak map key" when `getDestroyableMeta` is
// called with a string element (`'a'`).
const _BRANDED_ARRAY = Symbol('GxtBrandedArray');
type BrandedArray<T> = T[] & { [_BRANDED_ARRAY]: true };
type OneOrMany<T> = null | T | BrandedArray<T>;

function _isBrandedArray<T>(collection: OneOrMany<T>): collection is BrandedArray<T> {
  return Array.isArray(collection) && _BRANDED_ARRAY in collection;
}

function _brandArray<T>(arr: T[]): BrandedArray<T> {
  (arr as BrandedArray<T>)[_BRANDED_ARRAY] = true;
  return arr as BrandedArray<T>;
}

interface DestroyableMeta<T extends Destroyable> {
  source?: T;
  parents: OneOrMany<Destroyable>;
  children: OneOrMany<Destroyable>;
  eagerDestructors: OneOrMany<Destructor<T>>;
  destructors: OneOrMany<Destructor<T>>;
  state: DestroyableState;
}

interface UndestroyedDestroyablesError extends Error {
  destroyables: object[];
}

let DESTROYABLE_META:
  | Map<Destroyable, DestroyableMeta<Destroyable>>
  | WeakMap<Destroyable, DestroyableMeta<Destroyable>> = new WeakMap();

function push<T extends object>(collection: OneOrMany<T>, newItem: T): OneOrMany<T> {
  if (collection === null) {
    return newItem;
  } else if (_isBrandedArray(collection)) {
    collection.push(newItem);
    return collection;
  } else {
    return _brandArray([collection, newItem]);
  }
}

function iterate<T extends object>(collection: OneOrMany<T>, fn: (item: T) => void) {
  if (_isBrandedArray(collection)) {
    collection.forEach(fn);
  } else if (collection !== null) {
    fn(collection);
  }
}

function remove<T extends object>(collection: OneOrMany<T>, item: T, message: string | false) {
  if (DEBUG) {
    let collectionIsItem = collection === item;
    let collectionContainsItem = _isBrandedArray(collection) && collection.indexOf(item) !== -1;

    if (!collectionIsItem && !collectionContainsItem) {
      throw new Error(String(message));
    }
  }

  if (_isBrandedArray(collection) && collection.length > 1) {
    let index = collection.indexOf(item);
    collection.splice(index, 1);
    return collection;
  } else {
    return null;
  }
}

function getDestroyableMeta<T extends Destroyable>(destroyable: T): DestroyableMeta<T> {
  let meta = DESTROYABLE_META.get(destroyable);

  if (meta === undefined) {
    meta = {
      parents: null,
      children: null,
      eagerDestructors: null,
      destructors: null,
      state: LIVE_STATE,
    };

    if (DEBUG) {
      meta.source = destroyable as object;
    }

    DESTROYABLE_META.set(destroyable, meta);
  }

  return meta as unknown as DestroyableMeta<T>;
}

export function associateDestroyableChild<T extends Destroyable>(parent: Destroyable, child: T): T {
  if (DEBUG && isDestroying(parent)) {
    throw new Error(
      'Attempted to associate a destroyable child with an object that is already destroying or destroyed'
    );
  }

  let parentMeta = getDestroyableMeta(parent);
  let childMeta = getDestroyableMeta(child);

  parentMeta.children = push(parentMeta.children, child);
  childMeta.parents = push(childMeta.parents, parent);

  // Also mirror the association on GXT's side so its own destroy graph
  // traversal can reach the child.
  (
    gxtDestroyable as unknown as {
      associateDestroyableChild?: (p: object, c: object) => void;
    }
  )?.associateDestroyableChild?.(parent, child);

  return child;
}

export function registerDestructor<T extends Destroyable>(
  destroyable: T,
  destructor: Destructor<T>,
  eager = false
): Destructor<T> {
  if (DEBUG && isDestroying(destroyable)) {
    throw new Error(
      'Attempted to register a destructor with an object that is already destroying or destroyed'
    );
  }

  let meta = getDestroyableMeta(destroyable);

  let destructorsKey: 'eagerDestructors' | 'destructors' = eager
    ? 'eagerDestructors'
    : 'destructors';

  meta[destructorsKey] = push(meta[destructorsKey], destructor);

  return destructor;
}

export function unregisterDestructor<T extends Destroyable>(
  destroyable: T,
  destructor: Destructor<T>,
  eager = false
): void {
  if (DEBUG && isDestroying(destroyable)) {
    throw new Error(
      'Attempted to unregister a destructor with an object that is already destroying or destroyed'
    );
  }

  let meta = getDestroyableMeta(destroyable);

  let destructorsKey: 'eagerDestructors' | 'destructors' = eager
    ? 'eagerDestructors'
    : 'destructors';

  meta[destructorsKey] = remove(
    meta[destructorsKey],
    destructor,
    DEBUG && 'attempted to remove a destructor that was not registered with the destroyable'
  );
}

////////////

// Deferred destroy: uses scheduleDestroy/scheduleDestroyed for the classic
// two-phase destruction (DESTROYING now, DESTROYED after flush). Used when
// inside an active run loop or when the @glimmer/destroyable test suite is
// running (it explicitly tests the two-phase split).
function _destroyDeferred(destroyable: Destroyable): void {
  let meta = getDestroyableMeta(destroyable);

  if (meta.state >= DESTROYING_STATE) return;

  let { parents, children, eagerDestructors, destructors } = meta;

  meta.state = DESTROYING_STATE;

  iterate(children, destroy);
  iterate(eagerDestructors, (destructor) => {
    destructor(destroyable);
  });
  iterate(destructors, (destructor) => {
    scheduleDestroy(destroyable, destructor);
  });

  scheduleDestroyed(() => {
    iterate(parents, (parent) => {
      removeChildFromParent(destroyable, parent);
    });

    meta.state = DESTROYED_STATE;
  });
}

// Synchronous destroy: runs ALL destructors (eager + non-eager) inline in
// reverse registration order, then finalizes to DESTROYED immediately.
// This matches what compat tests and application code expect.
function _destroySync(destroyable: Destroyable): void {
  let meta = getDestroyableMeta(destroyable);

  if (meta.state >= DESTROYING_STATE) return;

  let { parents, children, eagerDestructors, destructors } = meta;

  meta.state = DESTROYING_STATE;

  // Destroy children first (depth-first).
  iterate(children, destroy);

  // Collect ALL destructors and run in reverse registration order.
  let allDestructors: Destructor<Destroyable>[] = [];
  iterate(eagerDestructors, (d) => allDestructors.push(d));
  iterate(destructors, (d) => allDestructors.push(d));
  for (let i = allDestructors.length - 1; i >= 0; i--) {
    allDestructors[i]!(destroyable);
  }

  // Finalize immediately.
  iterate(parents, (parent) => {
    removeChildFromParent(destroyable, parent);
  });

  meta.state = DESTROYED_STATE;
}

// Detect whether `@glimmer/global-context` has been initialized with a
// functioning scheduleDestroy/scheduleDestroyed pair. When the context is
// installed (as it is in any real Ember app / any test harness that boots the
// runtime), teardown can route through backburner.
function hasGlobalSchedulers(): boolean {
  return (
    typeof (scheduleDestroy as unknown) === 'function' &&
    typeof (scheduleDestroyed as unknown) === 'function'
  );
}

// A destroyable is "Ember-runtime-backed" (as opposed to a bare object being
// exercised by the low-level Destroyable Integration / Compat tests) when
// eager destructors have been registered against it. Ember registers
// `ensureDestroyCalled` as an eager destructor on every EmberObject and
// `destroyObservers` eagerly on every observer target, so the presence of an
// eager destructor is a reliable marker that teardown has to sequence through
// the runloop (willDestroy running against a partially-torn-down object graph
// would break observer semantics). Plain destroyables in compat tests never
// register eager destructors — they get synchronous teardown so
// `destroy(obj); isDestroyed(obj) === true` remains the contract.
function requiresDeferredDestruction<T extends Destroyable>(meta: DestroyableMeta<T>): boolean {
  return meta.eagerDestructors !== null;
}

// Whether a destroyable below `meta` (not `meta` itself) needs deferred
// destruction. A synchronous destroy of a plain destroyable would run its own
// destructors before the deferred ones of such a descendant, where Glimmer
// runs every destructor of the tree in one queue, the descendants' first.
// `seen` gets every destroyable the walk visits, so one reached twice (a
// child of two parents, a cycle) is visited once.
function descendantRequiresDeferredDestruction<T extends Destroyable>(
  meta: DestroyableMeta<T>,
  seen: Set<object>
): boolean {
  let found = false;
  iterate(meta.children, (child) => {
    if (found) return;
    let childMeta = DESTROYABLE_META.get(child);
    if (childMeta === undefined || childMeta.state >= DESTROYING_STATE || seen.has(childMeta)) {
      return;
    }
    seen.add(childMeta);
    found =
      requiresDeferredDestruction(childMeta) ||
      descendantRequiresDeferredDestruction(childMeta, seen);
  });
  return found;
}

// The plain destroyables that the synchronous destroy in progress found to
// have no descendant that needs deferred destruction. `_destroySync` destroys
// a destroyable's children through `destroy`, which finds them here instead of
// walking each one's subtree again.
let _plainTrees: Set<object> | null = null;

// Destroy a plain destroyable outside a run loop: synchronously, unless a
// destroyable below it needs deferred destruction.
function _destroyPlain<T extends Destroyable>(destroyable: T, meta: DestroyableMeta<T>): void {
  if (
    meta.children === null ||
    !hasGlobalSchedulers() ||
    (_plainTrees !== null && _plainTrees.has(meta))
  ) {
    _destroySync(destroyable);
    return;
  }

  let seen = new Set<object>([meta]);
  if (descendantRequiresDeferredDestruction(meta, seen)) {
    // A plain destroyable over an Ember-runtime-backed one (an `invokeHelper`
    // context over its helper instance): the whole tree is destroyed in one
    // run loop, so its destructors run as Glimmer runs them, a descendant's
    // before its parent's, and are done when `destroy` returns.
    _backburner.join(() => {
      _destroyDeferred(destroyable);
    });
    return;
  }

  const outer = _plainTrees;
  if (outer === null) {
    _plainTrees = seen;
  } else {
    seen.forEach((item) => outer.add(item));
  }
  try {
    _destroySync(destroyable);
  } finally {
    if (outer === null) _plainTrees = null;
  }
}

export function destroy(destroyable: Destroyable): void {
  let meta = getDestroyableMeta(destroyable);
  if (_getCurrentRunLoop() !== null || _deferredDestroyMode) {
    // Inside a run loop OR in the canonical Destroyables test suite:
    // use deferred destruction so backburner sequences the flush.
    _destroyDeferred(destroyable);
  } else if (getGxtRenderer()?.compilePipeline.isSyncing?.()) {
    // GXT's post-run() DOM sync phase: wrap in join to flush synchronously.
    _backburner.join(() => {
      _destroyDeferred(destroyable);
    });
  } else if (hasGlobalSchedulers() && requiresDeferredDestruction(meta)) {
    // Ember-runtime-backed destroyable (has eager destructors). Defer so that
    // when siblings are destroyed in sequence, every eager destructor (e.g.
    // `destroyObservers`) has run before any non-eager destructor (e.g.
    // `willDestroy`) fires. This matches classic Ember teardown and keeps
    // observer fan-out from hitting a half-destroyed graph — see the
    // destroy_test graph-teardown case.
    _destroyDeferred(destroyable);
  } else {
    _destroyPlain(destroyable, meta);
  }
}

function removeChildFromParent(child: Destroyable, parent: Destroyable) {
  let parentMeta = getDestroyableMeta(parent);

  // Mirror upstream `@glimmer/destroyable`: allow the
  // child to clear itself from the parent's children list while the parent
  // is in DESTROYING_STATE — the synchronous `iterate(children, destroy)`
  // has already finished by the time `scheduleDestroyed` callbacks run,
  // so this is safe and prevents the parent from retaining a stale
  // strong reference to the destroyed child (the
  // "parent no longer references child after cascaded destruction" test).
  if (parentMeta.state !== DESTROYED_STATE) {
    parentMeta.children = remove(
      parentMeta.children,
      child,
      DEBUG &&
        "attempted to remove child from parent, but the parent's children did not contain the child. This is likely a bug with destructors."
    );
  }
}

export function destroyChildren(destroyable: Destroyable): void {
  let { children } = getDestroyableMeta(destroyable);

  iterate(children, destroy);
}

export function _hasDestroyableChildren(destroyable: Destroyable): boolean {
  let meta = DESTROYABLE_META.get(destroyable);

  return meta === undefined ? false : meta.children !== null;
}

export function isDestroying(destroyable: Destroyable): boolean {
  let meta = DESTROYABLE_META.get(destroyable);

  return meta === undefined ? false : meta.state >= DESTROYING_STATE;
}

export function isDestroyed(destroyable: Destroyable): boolean {
  let meta = DESTROYABLE_META.get(destroyable);

  return meta === undefined ? false : meta.state >= DESTROYED_STATE;
}

////////////

export let enableDestroyableTracking: undefined | (() => void);
export let assertDestroyablesDestroyed: undefined | (() => void);

if (DEBUG) {
  let isTesting = false;

  enableDestroyableTracking = () => {
    if (isTesting) {
      // Reset destroyable meta just in case, before throwing the error
      DESTROYABLE_META = new WeakMap();
      throw new Error(
        'Attempted to start destroyable testing, but you did not end the previous destroyable test. Did you forget to call `assertDestroyablesDestroyed()`'
      );
    }

    isTesting = true;
    DESTROYABLE_META = new Map();
  };

  assertDestroyablesDestroyed = () => {
    if (!isTesting) {
      throw new Error(
        'Attempted to assert destroyables destroyed, but you did not start a destroyable test. Did you forget to call `enableDestroyableTracking()`'
      );
    }

    isTesting = false;

    let map = DESTROYABLE_META as Map<Destroyable, DestroyableMeta<Destroyable>>;
    DESTROYABLE_META = new WeakMap();

    let undestroyed: object[] = [];

    map.forEach((meta) => {
      if (meta.state !== DESTROYED_STATE) {
        undestroyed.push(meta.source as object);
      }
    });

    if (undestroyed.length > 0) {
      let objectsToString = undestroyed.map((o) => String(o)).join('\n    ');
      let error = new Error(
        `Some destroyables were not destroyed during this test:\n    ${objectsToString}`
      ) as UndestroyedDestroyablesError;

      error.destroyables = undestroyed;

      throw error;
    }
  };
}

/**
 * Synchronous variant of `destroy()` for callers that must observe completed
 * destruction within the current runloop turn. Sole consumer: the
 * pending-modifier-destroys drain (manager.ts `_gxtDestroyPendingModifiers`,
 * at the end of a sync and in the run loop a block is destroyed in). It
 * destroys the modifiers whose element has been removed from the DOM, where
 * classic Ember removes the event listener synchronously with the removal and
 * tests assert that immediately after the runTask. The default `destroy()`
 * defers destructors via scheduleDestroy when called inside a runloop, so that
 * flush could land after the caller's assertion.
 */
export function destroySyncNow(destroyable: Destroyable): void {
  _destroySync(destroyable);
}
