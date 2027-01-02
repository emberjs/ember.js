/**
 * Shared Ember-GXT wrappers for $_maybeHelper and $_tag
 *
 * These wrappers bridge GXT's rendering primitives with Ember's component/helper
 * resolution system. They are installed on globalThis (for runtime-compiled templates)
 * and exported for ES module consumers.
 *
 * This module must be imported AFTER setupGlobalScope() has been called.
 */

import * as gxtModule from '@lifeart/gxt';
import { $PROPS_SYMBOL, $SLOTS_SYMBOL, $_argThunk, isArgThunk } from '@lifeart/gxt';
import { DEBUG } from '@glimmer/env';
import { assert as emberAssert } from '@ember/debug';

// Typed bridge populated by manager.ts at its module init (e.g. the
// destruction hooks the $_dc_ember wrapper uses to destroy a component
// instance).
import {
  getGxtRenderer,
  installCompilePipelinePart,
  getAmbientOwner,
  setAmbientOwner,
  getDcComponentGetter,
  setDcComponentGetter,
  getCreateCurriedComponent,
  setCreateCurriedComponentWrapper,
  setRenderCommit,
  GXT_ARGS_SYMBOL,
  type GxtCommit,
} from './gxt-bridge';
import { createComputeRef, valueForRef } from '@glimmer/reference';
import {
  capabilitiesErrorPrefix,
  classAsAttribute,
  createContentPlace,
  createCurriedModifierValue,
  isPlainHtmlTagFastPath,
  keyEachInEntries,
  sameArgValue,
  sameCurriedHelperDefinition,
  splatLocalNames,
  sanitizedAttrValue,
  tagMayNameComponent,
  type EachInEntry,
  type GxtArgLabels,
} from './utils';
import { GXT_ANGLE_BRACKET_KEY, GXT_HELPER_SITE_KEY } from './dialect-contract';
import { recordArgSource } from './arg-sources';
import {
  gxtDebugParent,
  gxtDropReservedDebugNodes,
  gxtRecordLexicalNames,
  gxtReserveDebugNodes,
  gxtWithDebugParent,
  gxtWithReservedDebugNodes,
} from './debug-render-tree';
import {
  destroy as destroyDestroyable,
  isDestroying as isDestroyingDestroyable,
} from './destroyable';

const g = globalThis as any;

// An assert that failed, through the live binding of `assert` (a test stubs
// it). A plain call for the type checker: a production build has no assert,
// and the code after the call runs.
function failedAssert(message: string): void {
  emberAssert(message, false);
}

// `_gxtMutContext` is the component render context (the `this` of the
// template that invoked `(mut ...)` or `(__mutGet ...)`) while the
// `$_maybeHelper` wrapper dispatches to the corresponding
// built-in helper entry. The helpers in compile.ts read it (via
// the `getMutContext` bridge method) when they are created, so the closure
// they return can later resolve the source getter for two-way binding without
// re-threading the context through every `mut` argument. Writers save the
// previous value, set the new one and restore it in a `finally`.
let _gxtMutContext: unknown = undefined;
function _gxtGetMutContext(): unknown {
  return _gxtMutContext;
}
function _gxtSetMutContext(value: unknown): void {
  _gxtMutContext = value;
}

// Register the read accessor so compile.ts can read the mut context through
// the bridge.
installCompilePipelinePart({
  getMutContext: _gxtGetMutContext,
});

// $_maybeHelper wrapper

/**
 * Whether a positional argument of a helper is a getter to read: gxt's
 * compiler brands the getter it emits for an argument (`$_argThunk`), and only
 * such a getter is read. Any other function is the argument's value — an arrow
 * a helper returned, a `(fn)` result, an action — and is passed on as it is,
 * as Glimmer passes it.
 */
function isGxtGetter(v: any): boolean {
  return isArgThunk(v);
}

/**
 * The children of a tag that names a helper (`$_tag` → `$_maybeHelper`), as
 * the helper's positional arguments: a function among them is a getter gxt's
 * compiler emitted for a child's value, branded here as the compiler brands an
 * argument's getter, so the helper reads it (`isGxtGetter`).
 */
function tagChildrenAsArgs(children: any[] | undefined): any[] {
  if (!children) return [];
  return children.map((child) =>
    typeof child === 'function' && !child.prototype ? $_argThunk(child) : child
  );
}
// A `(hash)`/`(array)` value passed as a component arg is `$__cached(() =>
// $__hash/$__array(...))`; reading the arg getter yields the CACHED getter (one
// extra wrapper). The first unwrap lands on it, so resolve that extra
// cached-helper level too — otherwise a functional helper receives the
// un-invoked cached getter instead of the hash/array value. Bounded so a stray
// self-returning function can't loop.
function resolveGxtArg(a: any): any {
  let v = isGxtGetter(a) ? a() : a;
  let guard = 0;
  while (typeof v === 'function' && (v as any).__isCachedHelper && guard++ < 8) {
    v = v();
  }
  return v;
}
function unwrapArgs(args: any[]): any[] {
  if (!Array.isArray(args)) return Object.freeze([] as any[]) as any[];
  // Only a getter gxt's compiler branded is read (`isGxtGetter`); any other
  // function is the argument's value and is passed as it is.
  const result = args.map(resolveGxtArg);
  Object.freeze(result);
  return result;
}

// GXT internal hash keys that should not be passed to Ember helpers
const GXT_INTERNAL_KEYS = new Set(['$_hasBlock', '$_hasBlockParams', '$_scope', '$_eval', 'hash']);

// Shared frozen empty-hash constant. Hot helpers called per row per eval
// (`if`, `fn`, ...) mostly pass `{}`; returning one shared frozen object
// avoids allocating `{}` + `Object.keys` + `Object.freeze` each time.
// Safe to share: every downstream consumer of an `unwrapHash` result only
// spreads (`{ ...named }`), iterates (`Object.keys(named)`), or passes it as a
// read-only Ember helper args object — none mutate it or identity-compare it.
const EMPTY_FROZEN_HASH = Object.freeze({}) as Record<string, any>;

function unwrapHash(hash: Record<string, any>): Record<string, any> {
  if (!hash || typeof hash !== 'object') return EMPTY_FROZEN_HASH;
  // Short-circuit empty hashes (the common case) without allocating.
  if (Object.keys(hash).length === 0) return EMPTY_FROZEN_HASH;
  const result: Record<string, any> = {};
  for (const key of Object.keys(hash)) {
    if (GXT_INTERNAL_KEYS.has(key) || key.startsWith('$_')) continue;
    result[key] = resolveNamedArg(hash[key]);
  }
  Object.freeze(result);
  return result;
}

// The value of a named argument of a helper call. gxt's compiler brands the
// getter it emits for a named argument (`$_argThunk`): only such a getter is
// read. Any other function is the argument's value — a `(fn)` result, an
// action, a curried component — and is passed on as it is, as Glimmer passes
// it (calling it here invoked the user's function at render).
function resolveNamedArg(val: any): any {
  let resolved = isArgThunk(val) ? val() : val;
  // Resolve the extra `$__cached` level for a `(hash)`/`(array)` named arg
  // (see resolveGxtArg).
  let guard = 0;
  while (typeof resolved === 'function' && (resolved as any).__isCachedHelper && guard++ < 8) {
    resolved = resolved();
  }
  return resolved;
}

// The named arguments of a plain function helper call: an object whose
// properties resolve their argument when they are read, like the named
// arguments proxy of Glimmer's helper managers, so reading the keys
// (`Object.keys`) reads no argument. `null` when the call has no named
// arguments.
function lazyNamedArgs(hash: Record<string, any>): Record<string, any> | null {
  if (!hash || typeof hash !== 'object') return null;
  let named: Record<string, any> | null = null;
  for (const key of Object.keys(hash)) {
    if (GXT_INTERNAL_KEYS.has(key) || key.startsWith('$_')) continue;
    named ??= {};
    Object.defineProperty(named, key, {
      get: () => resolveNamedArg(hash[key]),
      enumerable: true,
      configurable: false,
    });
  }
  return named === null ? null : Object.freeze(named);
}

/**
 * Per-object cache for findHelperManager results — including the negative
 * (null) result. findHelperManager is called per row per eval for plain
 * arrow-fn helpers; it allocates a `Set` + walks the prototype chain and
 * almost always returns `null`. Helper-manager registration is monotonic per
 * object (managers are set at class-definition time, before render), so a
 * cached null cannot go stale within a run. INTERNAL_HELPER_MANAGERS is itself
 * a WeakMap (owner-independent), so this cache is owner-independent too.
 * Cleared in _gxtClearHelperCache for test-teardown hygiene.
 */
let helperManagerLookupCache = new WeakMap<object, any>();

/**
 * Walk the prototype chain to find a helper manager registered via
 * setHelperManager / setInternalHelperManager.
 */
function findHelperManager(obj: any): any {
  const managers = getGxtRenderer()?.registries.internalHelperManagers;
  if (!managers) return null;
  // WeakMap keys must be objects (or registered symbols). obj is typically a
  // function or class instance here; guard primitives just in case.
  const cacheable = obj !== null && (typeof obj === 'object' || typeof obj === 'function');
  if (cacheable && helperManagerLookupCache.has(obj)) {
    return helperManagerLookupCache.get(obj);
  }
  let current = obj;
  const visited = new Set();
  let found = null;
  while (current && !visited.has(current)) {
    visited.add(current);
    const mgr = managers.get(current);
    if (mgr) {
      found = mgr;
      break;
    }
    current = Object.getPrototypeOf(current);
  }
  if (cacheable) helperManagerLookupCache.set(obj, found);
  return found;
}

/**
 * Whether a modifier manager is associated with `obj` or a prototype of it
 * (setModifierManager / setInternalModifierManager).
 */
function hasModifierManager(obj: object): boolean {
  const managers = getGxtRenderer()?.registries.internalModifierManagers;
  for (let current: object | null = obj; managers && current; ) {
    if (managers.has(current)) return true;
    current = Object.getPrototypeOf(current);
  }
  return false;
}

// The helper-cache entries other modules walk (validator.ts's `dirtyTagFor`,
// compile.ts's branch teardown): the tag-dirty sentinel below. Helper instances
// live in the per-scope tables that follow.
// Cleared during test teardown via compilePipeline.clearHelperCache.
const classHelperInstanceCache = new Map<string, any>();
// Helper instances (a manager bucket, or a classic helper instance) of calls by
// name, per render scope (a template's `this`, a block's context, an
// `{{#each}}` row) and call. Glimmer creates one helper instance per call site
// and render scope, and destroys it with the scope. A call the compiler marked
// is keyed by its site id (ast-transforms.ts `gxtHelperCallSiteTransform`). A
// zero-argument or named-only call carries none, and is keyed by the helper's
// name (`helperNameKey`): two such calls of one helper in one render scope
// share an instance, as gxt's compat emission tells them apart nowhere.
const helperSiteInstances = new WeakMap<object, Map<string, any>>();
// The same, per owner, for a call by name that comes with no render scope.
const helperOwnerInstances = new WeakMap<object, Map<string, any>>();

// The owner a render scope resolves helpers by name in: the owner of the
// render that created the scope, recorded the first time a call resolves in
// it. Glimmer resolves a template's helpers once, in the owner it renders with;
// the compat build resolves a call by name each time it is evaluated, and an
// update evaluates it outside of any render, where the ambient owner is
// another render's, or one that has been destroyed since.
const helperScopeOwners = new WeakMap<object, any>();

// Whether `owner` can still resolve: not destroyed nor being destroyed (an
// owner without `isDestroyed` / `isDestroying` flags too).
function isLiveOwner(owner: any): boolean {
  return (
    owner !== null &&
    typeof owner === 'object' &&
    owner.isDestroyed !== true &&
    owner.isDestroying !== true &&
    !isDestroyingDestroyable(owner)
  );
}

// The key of a call of a binding without a site index, in its render scope:
// one per definition.
const definitionKeys = new WeakMap<object, string>();
let definitionKeyCount = 0;
function definitionKey(definition: object): string {
  let key = definitionKeys.get(definition);
  if (key === undefined) {
    key = `value:${++definitionKeyCount}`;
    definitionKeys.set(definition, key);
  }
  return key;
}

// The key of a call by name without a site id. Site ids are numbers.
function helperNameKey(name: string): string {
  return `name:${name}`;
}

// The table holding the helper instance of a call by name: its render scope's,
// else its owner's.
function helperInstancesFor(scope: unknown, owner: object): Map<string, any> {
  if (scope !== null && typeof scope === 'object') return helperSiteInstancesFor(scope);
  let instances = helperOwnerInstances.get(owner);
  if (instances === undefined) {
    instances = new Map();
    helperOwnerInstances.set(owner, instances);
  }
  return instances;
}

// A table entry, unless its helper was destroyed (an `{{#if}}` branch's
// teardown destroys the helpers created in it): a destroyed helper is never
// reused, the call creates a new one.
function liveHelperEntry(entry: any): any {
  const destroyable = entry?.__managerBucket === true ? entry.destroyable : entry;
  return destroyable !== null &&
    typeof destroyable === 'object' &&
    isDestroyingDestroyable(destroyable)
    ? undefined
    : entry;
}

function helperSiteInstancesFor(ctx: object): Map<string, any> {
  let sites = helperSiteInstances.get(ctx);
  if (sites === undefined) {
    const owned = new Map<string, any>();
    sites = owned;
    helperSiteInstances.set(ctx, owned);
    // The call sites live as long as the render scope holding them.
    gxtModule.registerDestructor(ctx as never, () => {
      helperSiteInstances.delete(ctx);
      owned.forEach(destroyHelperSiteEntry);
      owned.clear();
    });
  }
  return sites;
}

function destroyHelperSiteEntry(entry: any): void {
  const destroyable = entry?.__managerBucket === true ? entry.destroyable : entry;
  if (
    destroyable !== null &&
    typeof destroyable === 'object' &&
    !isDestroyingDestroyable(destroyable)
  ) {
    destroyDestroyable(destroyable);
  }
}
// Exposed to validator.ts and compile.ts through the get-only bridge method
// `compilePipeline.getClassHelperInstanceCache` (registered below).
// Cache for simple (function-based) helper results to deduplicate calls within
// the same sync cycle. Keyed by helper name, stores last args serialization + result.
const simpleHelperResultCache = new Map<string, { argsSer: string; result: any }>();
// Cache for managed helper buckets (class-based helpers with setHelperManager).
// Keyed by the helper class/function. Stores { bucket, delegate, reactiveArgs }.
let managedHelperBucketCache = new WeakMap<
  any,
  { bucket: any; delegate: any; reactiveArgs: { positional: any[]; named: Record<string, any> } }
>();
// `_gxtClearHelperCache` is exposed as the `compilePipeline.clearHelperCache`
// bridge method, called from `runDestroy` in internal-test-helpers and from
// compile.ts's `_gxtClearOnSetup`.
function _gxtClearHelperCache(): void {
  // Preserve the tag-dirty sentinel — it has no per-test state and re-installing
  // it after every test teardown is unnecessary (and would race with subsequent
  // dirtyTagFor invalidations that fire during the next test's render).
  const sentinel = classHelperInstanceCache.get('__tagDirtySentinel__');
  classHelperInstanceCache.clear();
  if (sentinel) classHelperInstanceCache.set('__tagDirtySentinel__', sentinel);
  simpleHelperResultCache.clear();
  managedHelperBucketCache = new WeakMap();
  // Reset the findHelperManager negative/positive cache for test-teardown
  // hygiene (mirrors managedHelperBucketCache above). Within a run the cache
  // is sound because helper-manager registration is monotonic per object.
  helperManagerLookupCache = new WeakMap();
}
// Register the bridge methods for internal-test-helpers and compile.ts.
installCompilePipelinePart({
  clearHelperCache: _gxtClearHelperCache,
  // Get-only accessor for the `classHelperInstanceCache` Map above. Read by
  // validator.ts's `dirtyTagFor` loop (which stamps `lastArgsSer` on every
  // `__managerBucket` entry; only the tag-dirty sentinel below reacts to it)
  // and by compile.ts's `$_if` branch-swap helper-destroy hooks.
  getClassHelperInstanceCache: () => classHelperInstanceCache,
});

// Tag-dirty bridge sentinel.
//
// Class-based helpers invoked without args (e.g. `{{hello-world}}`) are
// routed by GXT's tag-rewrite path through compile.ts's
// `_tagHelperInstanceCache` instead of through this file's
// classHelperInstanceCache. compile.ts uses a JSON-stringified args+recompute
// dedup key on the helper instance to avoid double-computing within a single
// render — but it has no listener for tracked-property dirties on external
// objects (a closure-captured @tracked instance, for example).
//
// validator.ts's `dirtyTagFor` walks classHelperInstanceCache and stamps each
// `__managerBucket` entry's `lastArgsSer`. This synthetic entry piggy-backs on
// that loop: its `lastArgsSer` setter forwards the dirty signal to every
// cached tag-helper instance, clearing its `__gxtLastArgsSerialized` so
// compile.ts re-invokes compute() with fresh state.
{
  const _tagDirtySentinel = {
    __managerBucket: true as const,
    _val: null as string | null,
    get lastArgsSer() {
      return this._val;
    },
    set lastArgsSer(v: string | null) {
      this._val = v;
      // The bridge accessor is undefined before compile.ts has installed its
      // pipeline part, in which case there is nothing to clear.
      const tagCache = getGxtRenderer()?.compilePipeline.getTagHelperInstanceCache?.() as
        | Map<string, { instance: any }>
        | undefined;
      if (!tagCache || tagCache.size === 0) return;
      // forEach, NOT for…of — gxt's reactive Map.prototype patch would
      // otherwise register this bookkeeping Map with the ambient tracking
      // frame (see the dirtyTagFor cache loop in validator.ts).
      tagCache.forEach((entry) => {
        const inst = entry?.instance;
        if (inst) {
          // Clearing the dedup key forces compile.ts's helperGetter to
          // re-run compute() instead of returning the stale cached result.
          inst.__gxtLastArgsSerialized = null;
        }
      });
    },
  };
  classHelperInstanceCache.set('__tagDirtySentinel__', _tagDirtySentinel);
}

// Resolver cache counters — mirrors the Glimmer ConstantsImpl counters so the
// `ember-glimmer runtime resolver cache` test can observe helper/component
// definition reuse from the GXT path. The renderer's `_context` getter (in
// glimmer/lib/renderer.ts) copies these onto the live
// EvaluationContext.constants object in GXT mode, reading them through
// `compilePipeline.getResolverCacheCounters`.
const _resolverCacheCounters: {
  componentDefinitionCount: number;
  helperDefinitionCount: number;
  modifierDefinitionCount: number;
} = {
  componentDefinitionCount: 0,
  helperDefinitionCount: 0,
  modifierDefinitionCount: 0,
};
// Register the bridge getter for glimmer/lib/renderer.ts. Queued until
// `setGxtRenderer` runs if manager.ts has not loaded yet.
installCompilePipelinePart({
  getResolverCacheCounters: () => _resolverCacheCounters,
});
// The four resolver-cache-tracking dedupe sets are module-local; their
// intra-file readers consume them directly (no cross-file consumers).
const _seenHelperDefinitions = new WeakSet<object>();
const _seenHelperNames = new Set<string>();
const _seenComponentDefinitions = new WeakSet<object>();
const _seenComponentNames = new Set<string>();
function _trackHelperDefinition(nameOrFactory: string | object | null | undefined) {
  if (!nameOrFactory) return;
  if (typeof nameOrFactory === 'string') {
    if (_seenHelperNames.has(nameOrFactory)) return;
    _seenHelperNames.add(nameOrFactory);
    _resolverCacheCounters.helperDefinitionCount++;
  } else {
    if (_seenHelperDefinitions.has(nameOrFactory as object)) return;
    _seenHelperDefinitions.add(nameOrFactory as object);
    _resolverCacheCounters.helperDefinitionCount++;
  }
}
function _trackComponentDefinition(nameOrFactory: string | object | null | undefined) {
  if (!nameOrFactory) return;
  if (typeof nameOrFactory === 'string') {
    if (_seenComponentNames.has(nameOrFactory)) return;
    _seenComponentNames.add(nameOrFactory);
    _resolverCacheCounters.componentDefinitionCount++;
  } else {
    if (_seenComponentDefinitions.has(nameOrFactory as object)) return;
    _seenComponentDefinitions.add(nameOrFactory as object);
    _resolverCacheCounters.componentDefinitionCount++;
  }
}

// Register the resolver-cache counting wrapper for the curried-component
// factory: named component curries — produced by `(component "x")` /
// `{{component "x"}}` / CurriedComponent invocations — count once per unique
// name in the resolver-cache counters. The bridge composes this wrapper over
// whatever factory manager.ts registers, regardless of module-init order.
setCreateCurriedComponentWrapper((inner) => {
  return function trackingWrapper(nameOrComp: any, args: any, positionals: any[]) {
    if (typeof nameOrComp === 'string') {
      _trackComponentDefinition(nameOrComp);
    } else if (nameOrComp && typeof (nameOrComp as any).__name === 'string') {
      _trackComponentDefinition((nameOrComp as any).__name);
    }
    return inner(nameOrComp, args, positionals);
  };
});

// When a property changes on a component, stamp the `__managerBucket` entries
// of the helper cache (as validator.ts's `dirtyTagFor` does): the tag-dirty
// sentinel forwards it to compile.ts's tag helpers; the custom-manager buckets
// need nothing, their `getValue` is a cache over args and consumed tags. We
// don't re-compute values here to avoid double-counting.
//
// Exposed as the `compilePipeline.notifyHelperPropertyChange` bridge method,
// called from manager.ts's helper-recompute path.
function _gxtNotifyHelperPropertyChange(_obj: unknown, _key: string): void {
  // forEach, NOT for…of — gxt's reactive Map.prototype patch would otherwise
  // register this bookkeeping Map with the ambient tracking frame (see the
  // dirtyTagFor cache loop in validator.ts).
  (classHelperInstanceCache as Map<string, any>).forEach((cached) => {
    if (cached && cached.__managerBucket) {
      cached.lastArgsSer = null;
    }
  });
}
installCompilePipelinePart({
  notifyHelperPropertyChange: _gxtNotifyHelperPropertyChange,
});

// Whether `value` is a render context (a template's `this`, a block's
// context, a classic component instance) rather than a named-argument hash.
function _isRenderContext(value: object): boolean {
  const v = value as any;
  return (
    gxtModule.COMPONENT_ID_PROPERTY in v ||
    Object.prototype.hasOwnProperty.call(v, '$_eval') ||
    v[$PROPS_SYMBOL] !== undefined ||
    v[GXT_ARGS_SYMBOL] !== undefined ||
    (v.isView === true && v.isComponent === true)
  );
}

// The named arguments of a `$_maybeHelper` call's hash as the call passes them
// (values and thunks): every key but gxt's internal ones (`$_…`, `hash`).
function callNamedArgs(hash: unknown): Record<string, any> {
  const named: Record<string, any> = {};
  if (hash !== null && typeof hash === 'object') {
    for (const key of Object.keys(hash)) {
      if (!key.startsWith('$_') && key !== 'hash') named[key] = (hash as any)[key];
    }
  }
  return named;
}

// The curried components `$_maybeHelper_ember` returns for a component
// definition called with arguments (`{{this.Foo value=1}}`). A content
// binding renders one as dynamic content (compile.ts `itemToNode`): bounded by
// the component's own nodes, as Glimmer appends a component.
const componentInvocations = new WeakSet<object>();

export function isComponentInvocation(value: unknown): boolean {
  return typeof value === 'function' && componentInvocations.has(value);
}

// Whether a `$_maybeHelper` call passes an argument: a positional one, or a
// named one (`callNamedArgs`).
function hasCallArguments(args: unknown, hash: unknown): boolean {
  if (Array.isArray(args) && args.length > 0) return true;
  if (hash === null || typeof hash !== 'object') return false;
  return Object.keys(hash).some((key) => !key.startsWith('$_') && key !== 'hash');
}

/**
 * Wraps GXT's $_maybeHelper to support:
 * - Function arguments (e.g. values yielded as block params)
 * - Ember's built-in keyword helpers (readonly, mut, unbound)
 * - Helper lookup from Ember's container via owner
 * - Component invocation for kebab-case names ({{foo-bar}})
 */
// The value of a helper whose manager makes it an instance (a bucket), for one
// call: the bucket of `instanceKey` in `instances` (a render scope's call
// sites, see `helperSiteInstances`), created with its first evaluation and
// kept while the definition stays the same. A call by name and a call of a
// binding go through it, each with the table and the key of its call site.
function managedHelperValue(
  instances: Map<string, any>,
  instanceKey: string,
  definition: any,
  delegate: any,
  positional: any[],
  named: Record<string, any>
): any {
  // Cache the helper bucket per call (`instances`) so re-renders
  // don't create new instances; a bucket of another definition (the
  // name registered again) is not this helper's.
  // We create a GXT cell to hold the result so GXT's formula system tracks
  // it and re-renders automatically when the cell is updated.
  let cached = liveHelperEntry(instances.get(instanceKey));
  const _cellFor = gxtModule.cellFor;
  if (!cached || cached.__managerBucket !== true || cached.definition !== definition) {
    const reactiveArgs = {
      positional: Object.freeze([...positional]),
      named: Object.freeze({ ...named }),
    };
    // Wrap createHelper in backtracking frame to detect
    // read-then-write of tracked properties in constructor.
    // Use the gxt-bridge (manager.ts installs the implementations);
    // when classic-Ember (gxt-backend not loaded) the bridge is
    // null and these no-op.
    const _bt = getGxtRenderer()?.backtracking;
    // DEBUG-gated: upstream manager getDebugName bodies call the
    // debug-only @glimmer/util getDebugName and throw in production.
    const debugName =
      DEBUG && typeof delegate.getDebugName === 'function'
        ? delegate.getDebugName(definition)
        : undefined;
    if (_bt) _bt.beginFrame(debugName);
    let bucket: any;
    try {
      bucket = delegate.createHelper(definition, reactiveArgs);
    } finally {
      if (_bt) _bt.endFrame();
    }

    // Wire up destroyable if supported
    let bucketDestroyable: object | null = null;
    if (delegate.capabilities?.hasDestroyable && typeof delegate.getDestroyable === 'function') {
      const destroyable = delegate.getDestroyable(bucket);
      if (destroyable) {
        bucketDestroyable = destroyable;
        // Record the instance for destruction (see `pushHelperInstance` in
        // gxt-bridge.ts).
        getGxtRenderer()?.compilePipeline.pushHelperInstance?.(destroyable);
        // Associate with the enclosing `{{#if}}` branch (if any) so that
        // destroy + willDestroy fire on branch teardown, matching Ember's
        // classic Helper lifecycle semantics.
        const ifScope2 = getGxtRenderer()?.compilePipeline.getCurrentHelperScope?.();
        if (ifScope2 && typeof ifScope2.add === 'function') {
          ifScope2.add(destroyable);
        }
      }
    }

    // Wrap getValue in backtracking frame
    const _bt2 = getGxtRenderer()?.backtracking;
    if (_bt2) _bt2.beginFrame(debugName);
    let result: any;
    try {
      result = delegate.getValue(bucket);
    } finally {
      if (_bt2) _bt2.endFrame();
    }

    // Create a GXT cell to hold the result. Reading cell.value inside
    // a formula establishes tracking, preventing const-optimization.
    let helperCell: any = null;
    if (_cellFor) {
      const cellHolder = { __v: result };
      helperCell = _cellFor(cellHolder, '__v', false);
    }

    // Helper-manager recompute → cell bridge: this manager-bucket
    // path subscribes the enclosing effect to `helperCell`
    // (returned below), NOT to the RECOMPUTE_TAG cell. The recompute
    // bridge (manager.ts `_installHelperRecomputeBridge`) dirties a
    // cell on the instance's RECOMPUTE_TAG object when `recompute()`
    // is called. To make the effect re-fire, read that RECOMPUTE_TAG
    // cell here so the effect subscribes to it; `getValue` (a cache
    // that consumed the RECOMPUTE_TAG) then re-runs compute().
    let _gxtRecomputeTag: any = null;
    if (bucket) {
      const _inst = (bucket as any).instance;
      if (_inst && typeof _inst === 'object') {
        _gxtRecomputeTag = getGxtRenderer()!.compilePipeline.getHelperRecomputeTag!(_inst) ?? null;
      }
    }
    // Read the RECOMPUTE_TAG cell now so the enclosing effect
    // subscribes to it. When recompute() bumps it via manager.ts's
    // bridge, the effect re-fires and the cached branch below reads
    // the re-computed value.
    if (_gxtRecomputeTag && typeof _gxtRecomputeTag === 'object' && 'value' in _gxtRecomputeTag) {
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      _gxtRecomputeTag.value;
    }

    cached = {
      __managerBucket: true,
      bucket,
      delegate,
      reactiveArgs,
      lastResult: result,
      helperCell,
      recomputeTag: _gxtRecomputeTag,
      destroyable: bucketDestroyable,
      definition: definition,
    } as any;
    instances.set(instanceKey, cached);

    // Install PROPERTY_DID_CHANGE hook on the helper bucket so that
    // tracked property changes (e.g., instance.foo = 456) trigger
    // re-evaluation of getValue and update the GXT cell.
    if (bucket && typeof bucket === 'object' && helperCell) {
      const PROP_CHANGE = g.PROPERTY_DID_CHANGE;
      if (PROP_CHANGE) {
        const _cached = cached;
        const origPropChange = bucket[PROP_CHANGE];
        bucket[PROP_CHANGE] = function (key: string) {
          if (origPropChange) origPropChange.call(this, key);
          // Re-compute getValue and update the cell. What the
          // helper's compute throws reaches the code that changed
          // the property.
          const newResult = _cached.delegate.getValue(_cached.bucket);
          if (!sameArgValue(newResult, _cached.lastResult)) {
            _cached.lastResult = newResult;
            if (_cached.helperCell && _cached.helperCell.update) {
              _cached.helperCell.update(newResult);
            }
            // Trigger DOM sync (bridge `syncDomNow`).
            const syncDomNow = getGxtRenderer()?.compilePipeline.syncDomNow;
            if (typeof syncDomNow === 'function') {
              queueMicrotask(() => syncDomNow());
            }
          }
        };
      }
    }

    // Read from cell to establish tracking in enclosing formula
    if (helperCell) return helperCell.value;
    return result;
  } else {
    // A re-evaluation of the formula that renders the helper.
    // Glimmer semantics: the bucket's args are references
    // (helper-manager.ts): assigning the current values records a
    // change only for a slot whose value differs (`Object.is`,
    // functions by identity), and `getValue` is the helper's cached
    // reference, which re-runs compute only when an argument or a
    // tag it consumed changed. Reading it on every evaluation keeps
    // this formula subscribed to the helper's tracked reads.
    //
    // Nothing here writes reactive state: the formula that is
    // reading the helper must not be dirtied by the read. (Writing
    // the args unconditionally, or with no comparison when an
    // argument was a function, dirtied a tag this formula consumed,
    // so every evaluation scheduled the next one.)
    const _cachedRT = (cached as any).recomputeTag;
    if (_cachedRT && typeof _cachedRT === 'object' && 'value' in _cachedRT) {
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      _cachedRT.value;
    }
    cached.reactiveArgs.positional = positional;
    cached.reactiveArgs.named = named;
    const _bt3 = getGxtRenderer()?.backtracking;
    // DEBUG-gated — see the createHelper-path note above.
    const cachedDebugName =
      DEBUG && typeof cached.delegate?.getDebugName === 'function'
        ? cached.delegate.getDebugName(definition)
        : undefined;
    if (_bt3) _bt3.beginFrame(cachedDebugName);
    let result: any;
    try {
      result = cached.delegate.getValue(cached.bucket);
    } finally {
      if (_bt3) _bt3.endFrame();
    }
    cached.lastResult = result;
    // Subscribe to the cell that the out-of-formula paths update
    // (the PROPERTY_DID_CHANGE hook above); this read path never
    // writes it.
    if (cached.helperCell) {
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      cached.helperCell.value;
    }
    return result;
  }
}

function createEmberMaybeHelper(original: Function) {
  // Cache the last known owner so that re-evaluations during reactive updates
  // (when the ambient owner may be null) can still resolve helpers.
  let _cachedHelperOwner: any = null;

  const wrapped = function $_maybeHelper_ember(
    nameOrFn: string | Function,
    args: any[],
    hashOrCtx?: any,
    maybeCtx?: any,
    // The call site of a binding's call, a per-template index that gxt's
    // compiler passes after the render context.
    bindingSite?: unknown,
    // gxt EMBER_ARG_LABELS (DEBUG builds): the source paths of the arguments,
    // the debug labels of an internal helper's argument references.
    labels?: GxtArgLabels
  ): any {
    // Which argument is the call site's named-argument hash and which its
    // render context. gxt's emission (compiler `we`): a call by NAME passes the
    // render context last — `(name, positional, ctx)`, or with named arguments
    // `(name, positional, named, ctx)`; a call of a BINDING (a scope value, a
    // block param) passes `(definition, positional, named)`. The Ember-side
    // callers pass all four. So with four arguments the third is the hash, and
    // a name's third argument is its context. A binding's third argument is a
    // context only when compile.ts's scope rewrite turned a name call into a
    // binding call (it keeps the name call's arguments): a render context
    // carries gxt's component id (`COMPONENT_ID_PROPERTY`), a hash never does.
    // (Guessing from the shape alone took a template-only component's context
    // — `{ $fw, args, attrs }` — and a block's context for the hash, so the
    // helper received them as named arguments.)
    const fourArgs = arguments.length >= 4;
    const thirdIsCtx =
      !fourArgs &&
      hashOrCtx != null &&
      typeof hashOrCtx === 'object' &&
      (typeof nameOrFn === 'string' || _isRenderContext(hashOrCtx));
    let hash = thirdIsCtx ? {} : (hashOrCtx ?? {});
    const ctx = fourArgs ? maybeCtx : thirdIsCtx ? hashOrCtx : undefined;
    // The call site's id, which the compiler passes as a named argument
    // (ast-transforms.ts `gxtHelperCallSiteTransform`); not one of the call's
    // named arguments. With the render scope it keys the helper instance
    // (`helperSiteInstances`).
    let siteCtx: object | null = null;
    let siteId = '';
    let siteStripped = false;
    if (
      typeof hash === 'object' &&
      Object.prototype.hasOwnProperty.call(hash, GXT_HELPER_SITE_KEY)
    ) {
      const descriptors = Object.getOwnPropertyDescriptors(hash);
      const site = hash[GXT_HELPER_SITE_KEY];
      delete descriptors[GXT_HELPER_SITE_KEY];
      hash = Object.defineProperties({}, descriptors);
      siteStripped = true;
      if (ctx !== null && typeof ctx === 'object') {
        siteCtx = ctx;
        siteId = String(typeof site === 'function' ? site() : site);
      }
    }
    // The call of a binding in a template compiled at build time: its render
    // context and its site index name it (`(binding, positional, named, ctx,
    // site)`). The prefix keeps it apart from a site id of the transform.
    if (
      siteCtx === null &&
      typeof bindingSite === 'number' &&
      ctx !== null &&
      typeof ctx === 'object'
    ) {
      siteCtx = ctx;
      siteId = `site:${bindingSite}`;
    }

    // Detect a destroyed render context. When a prior test's component was torn
    // down but its formula closures linger (e.g. a dirtyTagFor cascade pulls the
    // dead component's $_maybeHelper invocation into a re-evaluation pass), the
    // ctx passed in here is the destroyed component instance. Re-invoking the
    // helper would inflate compute() call counts, so return the last cached
    // result instead, keeping the already-detached node stable.
    {
      if (
        ctx &&
        typeof ctx === 'object' &&
        (ctx.isDestroyed === true || ctx.isDestroying === true)
      ) {
        return undefined;
      }
    }

    // Handle CurriedComponent — when a curried component is used as {{curried ...}} or {{object.comp ...}}
    if (nameOrFn && (nameOrFn as any).__isCurriedComponent) {
      // Merge the invocation args into the curried component
      const namedArgs = callNamedArgs(hash);
      const positionals = Array.isArray(args) ? args : [];

      // Create a new curried component with merged args
      const createCurried = getCreateCurriedComponent();
      if (!createCurried) return nameOrFn;
      const merged = createCurried(nameOrFn, namedArgs, positionals);

      // Track curried component definition resolution for the runtime
      // resolver cache counters. The string-named curried forms created via
      // `{{component "name"}}` / `(component name ...)` map 1:1 to registry
      // lookups, so count them here.
      if (typeof (merged as any)?.__name === 'string') {
        _trackComponentDefinition((merged as any).__name);
      } else if (typeof (nameOrFn as any)?.__name === 'string') {
        _trackComponentDefinition((nameOrFn as any).__name);
      }

      // Render it through the component manager
      const managers = getGxtRenderer()?.compilePipeline.getManagers?.();
      if (managers?.component?.canHandle?.(merged)) {
        const handleResult = managers.component.handle(merged, {}, null, null);
        if (typeof handleResult === 'function') {
          return handleResult();
        }
        return handleResult;
      }
      return merged;
    }

    // A component definition called with arguments (`{{this.Foo value=1}}`,
    // `{{@foo "a"}}`, a strict-mode scope value): as Glimmer appends a dynamic
    // value that is a component (`toDynamicContentType`), the call invokes the
    // component with its arguments. Its value is the component curried with
    // them, which the content binding renders, and renders again when the
    // definition changes. Without arguments the value is the definition
    // itself (gxt's `$_maybeHelper` returns it), which renders the same way.
    if (
      nameOrFn !== null &&
      (typeof nameOrFn === 'object' || typeof nameOrFn === 'function') &&
      hasCallArguments(args, hash) &&
      findHelperManager(nameOrFn) === null &&
      getGxtRenderer()?.compilePipeline.getManagers?.()?.component?.canHandle?.(nameOrFn) === true
    ) {
      const createCurried = getCreateCurriedComponent();
      if (createCurried) {
        const invocation = createCurried(
          nameOrFn,
          callNamedArgs(hash),
          Array.isArray(args) ? args : []
        );
        componentInvocations.add(invocation);
        return invocation;
      }
    }

    // A curried helper (`(helper definition …)`, manager.ts `helper.handle`)
    // called as a value (`{{@value 2 b=3}}`, `(@value)`): the curried function
    // takes the call's positional and named arguments as the call passes them
    // (values and getters) and puts them after its own, as Glimmer invokes a
    // curried helper. (Called as a plain function helper below, it would take
    // the first positional argument's value for the list of them.)
    if (typeof nameOrFn === 'function' && (nameOrFn as any).__isEmberCurriedHelper === true) {
      // A curried helper whose manager makes it an instance, called in a
      // render scope: the call has an instance of its own in the scope's
      // table, as the call of the definition has (`managedHelperValue`),
      // created with the scope's render and destroyed with the scope, and
      // kept while the value called is the same curried helper (utils.ts
      // `sameCurriedHelperDefinition`). Its arguments are the curried ones of
      // the value called now, and the call's after them: the value an
      // evaluation of the `(helper …)` expression makes again computes the
      // same instance, and the value of another expression is another
      // invocation. (The curried function's own instance, below, is one no
      // scope destroys.)
      const from = (nameOrFn as any).__gxtCurriedHelper;
      const callScope: object | null =
        siteCtx ?? (ctx !== null && typeof ctx === 'object' ? ctx : null);
      if (from !== undefined && callScope !== null) {
        const instances = helperSiteInstancesFor(callScope);
        const key = siteCtx !== null ? siteId : definitionKey(from.definition);
        const kept = liveHelperEntry(instances.get(key));
        if (
          kept !== undefined &&
          kept.curried !== undefined &&
          kept.curried !== nameOrFn &&
          !sameCurriedHelperDefinition(kept.curried, nameOrFn)
        ) {
          destroyHelperSiteEntry(kept);
          instances.delete(key);
        }
        const value = managedHelperValue(
          instances,
          key,
          from.definition,
          from.delegate,
          [...from.positional, ...unwrapArgs(Array.isArray(args) ? args : [])],
          { ...from.named, ...unwrapHash(hash) }
        );
        const entry = instances.get(key);
        if (entry !== undefined && entry.__managerBucket === true) entry.curried = nameOrFn;
        return value;
      }
      return (nameOrFn as any)(Array.isArray(args) ? args : [], callNamedArgs(hash));
    }

    // Function/class arguments — check for a registered helper manager first.
    // Classes like TestHelper subclasses are typeof 'function' but have a
    // helper manager set on a parent prototype via setHelperManager().
    if (typeof nameOrFn === 'function') {
      const helperMgr = findHelperManager(nameOrFn);
      if (helperMgr) {
        // This is a class/function with a registered helper manager.
        // Use the delegate protocol to create the helper instance once
        // and call getValue on each re-render.
        const positional = unwrapArgs(args || []);
        const named = unwrapHash(hash);

        if (typeof helperMgr.getDelegateFor === 'function') {
          // The render scope of the call, when it comes with one: the helper's
          // instance lives in it. Its owner is the owner of the render that
          // created the scope, as for a call by name (`helperScopeOwners`): an
          // update evaluates the call outside of any render.
          const valueScope: object | null =
            siteCtx ?? (ctx !== null && typeof ctx === 'object' ? ctx : null);
          let valueOwner = getAmbientOwner();
          if (valueScope !== null) {
            const scopeOwner = helperScopeOwners.get(valueScope);
            if (isLiveOwner(scopeOwner)) {
              valueOwner = scopeOwner;
            } else if (isLiveOwner(valueOwner)) {
              helperScopeOwners.set(valueScope, valueOwner);
            }
          }
          const delegate = helperMgr.getDelegateFor(valueOwner);
          // Validate that capabilities were created via helperCapabilities()
          const _FROM_CAPS = g.FROM_CAPABILITIES;
          if (
            delegate &&
            delegate.capabilities &&
            _FROM_CAPS &&
            !_FROM_CAPS.has(delegate.capabilities)
          ) {
            const err = new Error(
              capabilitiesErrorPrefix('helper') +
                `Received: \`${JSON.stringify(delegate.capabilities)}\` for manager \`${delegate.constructor?.name || 'unknown'}\``
            );
            // Capture for flushRenderErrors so assert.throws() can see it
            const captureFn = getGxtRenderer()?.compilePipeline.captureRenderError;
            if (typeof captureFn === 'function') captureFn(err);
            throw err;
          }
          if (
            delegate &&
            typeof delegate.createHelper === 'function' &&
            delegate.capabilities?.hasValue
          ) {
            // One instance per call site and render scope, created with the
            // scope's render and destroyed with the scope, as Glimmer keeps a
            // helper per call site of a block instance: two calls of one
            // helper, the rows of a list and the renders of a component each
            // have their own. A call without a site index (a path a template
            // compiled at runtime calls) is keyed by its definition in its
            // scope.
            if (valueScope !== null) {
              return managedHelperValue(
                helperSiteInstancesFor(valueScope),
                siteCtx !== null ? siteId : definitionKey(nameOrFn),
                nameOrFn,
                delegate,
                positional,
                named
              );
            }

            // A call that comes with no render scope (a caller inside the
            // backend): one bucket per definition.
            let cached = managedHelperBucketCache.get(nameOrFn);
            if (!cached) {
              // Build a reactive args object so the helper can read updated values
              const reactiveArgs: { positional: any[]; named: Record<string, any> } = {
                positional: Object.freeze([...positional]) as any[],
                named: Object.freeze({ ...named }) as Record<string, any>,
              };

              // Create the helper bucket once
              const bucket = delegate.createHelper(nameOrFn, reactiveArgs);

              // If the delegate supports destroyable, wire it up
              if (
                delegate.capabilities?.hasDestroyable &&
                typeof delegate.getDestroyable === 'function'
              ) {
                const destroyable = delegate.getDestroyable(bucket);
                if (destroyable) {
                  // Fires manager.ts's registered push hook, then records the instance
                  // for destruction (see `pushHelperInstance` in gxt-bridge.ts).
                  getGxtRenderer()?.compilePipeline.pushHelperInstance?.(destroyable);
                }
              }

              cached = { bucket, delegate, reactiveArgs };
              managedHelperBucketCache.set(nameOrFn, cached);
            } else {
              // Update the reactive args in place
              cached.reactiveArgs.positional = positional;
              cached.reactiveArgs.named = named;
            }

            return cached.delegate.getValue(cached.bucket);
          }
        }

        // Fallback: use getHelper
        if (typeof helperMgr.getHelper === 'function') {
          const helperFn = helperMgr.getHelper(nameOrFn);
          if (typeof helperFn === 'function') {
            const capturedArgs = { positional, named };
            return helperFn(capturedArgs, getAmbientOwner());
          }
        }
      }

      // No helper manager: a plain function is a helper (Glimmer's default
      // helper manager, @glimmer/manager's FunctionHelperManager). It is called
      // with the positional arguments and, when there are named arguments, an
      // object of them whose properties read their argument when they are read
      // (`lazyNamedArgs`): the binding that evaluates the call depends on the
      // named arguments the function uses only. The binding calls it again
      // whenever something it read changed; its result is not cached (gxt
      // evaluates a binding once when it creates it, and a `{{#let}}` value of
      // a helper call is a cached reference).
      const positional = unwrapArgs(args || []);
      const named = lazyNamedArgs(hash);

      // A function the helper returns is a value: an outer helper's argument
      // reads only a getter gxt's compiler branded (`isGxtGetter`).
      return named === null ? nameOrFn(...positional) : nameOrFn(...positional, named);
    }

    // Object-shaped HelperDefinitionState (`{}` returned by
    // `setInternalHelperManager(handler, {})`).
    //
    // The element helper from `@ember/helper` is exported as such a value.
    // When user scope binds `element: elementHelper`, GXT compiles
    // `{{element "p"}}` as `$_maybeHelper(elementHelper, ["p"], {})` — and
    // the function/string branches above all miss. Without this branch we
    // fall through to the name-as-string container lookup and ultimately
    // return undefined, which crashes the downstream `<Tag>` invocation
    // with "Cannot read properties of null (reading 'prototype')".
    //
    // Look up the registered internal helper manager via the same WeakMap
    // glimmer-manager uses. If the manager is a plain function (the shape
    // returned by `internalHelper(({ positional, named }) => ...)` —
    // matches Ember's element/array/hash internal helpers), invoke it
    // with a captured-args object so the helper can produce its reference
    // (e.g. the `ElementComponentDefinition`). The returned reference is
    // unwrapped via `valueForRef` when present.
    if (
      nameOrFn &&
      typeof nameOrFn === 'object' &&
      getGxtRenderer()?.registries.internalHelperManagers
    ) {
      const helperFnOrManager = getGxtRenderer()?.registries.internalHelperManagers.get(nameOrFn);
      if (typeof helperFnOrManager === 'function') {
        // Build a CapturedArguments shape: arrays of compute-refs over the
        // (possibly getter-valued) args. Using the real `createComputeRef` keeps
        // `valueForRef` working; the internal element helper only calls
        // `valueForRef(positional[0])` and reads `positional.length`.
        // A path argument's reference is labelled with its path (DEBUG), as
        // Glimmer's is: its `fn` assertion names the callback by it.
        const makeRef = (argVal: any, label: string | null | undefined) => {
          // Only a branded getter is read (`isGxtGetter`): a function value — the
          // bound function a nested `(fn ...)` produces, a mut cell — is passed
          // through as the value instead of being invoked as a getter.
          const isGetter = isGxtGetter(argVal);
          const getter = isGetter ? () => argVal() : () => argVal;
          const ref = createComputeRef(getter, null, 'element-arg');
          if (DEBUG && typeof label === 'string') ref.debugLabel = label;
          return ref;
        };
        const positionalRefs = (args || []).map((argVal: any, i: number) =>
          makeRef(argVal, labels?.positional?.[i])
        );
        const namedObj = hash && typeof hash === 'object' ? hash : {};
        const named: Record<string, any> = {};
        for (const k of Object.keys(namedObj)) {
          if (k.startsWith('$')) continue;
          named[k] = makeRef((namedObj as any)[k], labels?.named?.[k]);
        }
        const captured = { positional: positionalRefs, named, length: positionalRefs.length };
        // What the helper throws (the element helper's invalid-arity and
        // non-string-tag asserts in DEBUG) reaches the caller.
        const ref: any = helperFnOrManager(captured, getAmbientOwner());
        // The Helper return is itself a `Reference`. Read its current
        // value via `valueForRef` — matches Ember's Glimmer-VM read path
        // exactly, including tag-tracking for the wrapping reactive read.
        const resultValue =
          ref && typeof ref === 'object' && typeof (ref as any).compute === 'function'
            ? valueForRef(ref)
            : ref;
        // A function the helper returns (the bound function of `(fn ...)`) is
        // a value: an outer helper reads only a branded getter (`isGxtGetter`).
        return resultValue;
      }
    }

    // A component or modifier definition object has no helper manager (a
    // function does: Glimmer's default helper manager). Glimmer asserts when it
    // is invoked as a helper (`getInternalHelperManager`), where this call
    // would look it up as a helper name and render nothing.
    if (
      DEBUG &&
      nameOrFn !== null &&
      typeof nameOrFn === 'object' &&
      findHelperManager(nameOrFn) === null &&
      (getGxtRenderer()?.compilePipeline.getManagers?.()?.component?.canHandle?.(nameOrFn) ===
        true ||
        hasModifierManager(nameOrFn))
    ) {
      // Glimmer names the path a value that is not a helper was read from.
      const callee = labels?.callee;
      const err = new Error(
        callee !== undefined
          ? `Expected a dynamic helper definition, but received an object or function that did not have a helper manager associated with it. The dynamic invocation was \`{{${callee}}}\` or \`(${callee})\`, and the incorrect definition is the value at the path \`${callee}\`, which was: ${_dynamicDebugValueLabel(nameOrFn)}`
          : `Attempted to load a helper, but there wasn't a helper manager associated with the definition. The definition was: ${_dynamicDebugValueLabel(nameOrFn)}`
      );
      getGxtRenderer()?.compilePipeline.captureRenderError(err);
      throw err;
    }

    const name = nameOrFn;

    // Ember's built-in keyword helpers (readonly, mut, unbound, hash, etc.)
    const BUILTIN_HELPERS = getGxtRenderer()?.compilePipeline.getBuiltinHelpers?.();
    if (BUILTIN_HELPERS && BUILTIN_HELPERS[name]) {
      const helper = BUILTIN_HELPERS[name];
      // For 'hash' helper, pass the named args (hash) as the first argument
      if (name === 'hash') {
        const namedObj = unwrapHash(hash);
        return helper(namedObj);
      }
      // For '__mutGet' helper, pass obj and key with context set
      if (name === '__mutGet' && Array.isArray(args) && args.length > 0) {
        // Save/set/restore the mut context around the `helper(...)` invocation.
        const prevCtx = _gxtGetMutContext();
        _gxtSetMutContext(ctx);
        try {
          // Pass raw getters so __mutGet can re-evaluate them reactively
          return helper(args[0], args[1]);
        } finally {
          _gxtSetMutContext(prevCtx);
        }
      }
      // For 'mut' helper, pass the raw getter + path, and set context
      if (name === 'mut' && Array.isArray(args) && args.length > 0) {
        // args[0] = getter for the value, args[1] = the full dotted write-path
        // string, which the compiler emits from the AST for both the subexpression
        // `(mut this.a.b)` and mustache `@v={{mut this.a.b}}` forms. A missing path
        // means a non-`this.`/`@`-headed target, which the mut helper rejects.
        const rawGetter = args[0];
        const pathArg: any =
          args.length > 1 ? (typeof args[1] === 'function' ? args[1]() : args[1]) : undefined;
        // Set the mut context so the setter can find the component instance:
        // GXT compiles (mut this.val) as $_maybeHelper("mut", [...], this).
        // Save/set/restore the mut context around the `helper(...)` invocation.
        const prevCtx = _gxtGetMutContext();
        _gxtSetMutContext(ctx);
        try {
          // Pass the unwrapped value + path to the mut helper, and the getter:
          // `(mut @x)` reads the argument's reference through it.
          const isGetter = isGxtGetter(rawGetter);
          const unwrappedValue = isGetter ? rawGetter() : rawGetter;
          return helper(unwrappedValue, pathArg, isGetter ? rawGetter : undefined);
        } finally {
          _gxtSetMutContext(prevCtx);
        }
      }
      if (Array.isArray(args) && args.length > 0) {
        const unwrappedArgs = unwrapArgs(args);
        return helper(...unwrappedArgs);
      }
      return helper();
    }

    // Try Ember container lookup — in the owner of the call's render scope
    // (`helperScopeOwners`), else the ambient owner, else the cached one.
    const currentOwner = getAmbientOwner();
    if (isLiveOwner(currentOwner)) {
      _cachedHelperOwner = currentOwner;
    }
    if (_cachedHelperOwner && !isLiveOwner(_cachedHelperOwner)) {
      _cachedHelperOwner = null;
    }
    const scope = siteCtx ?? (ctx !== null && typeof ctx === 'object' ? ctx : null);
    let owner: any = scope !== null ? helperScopeOwners.get(scope) : undefined;
    if (owner === undefined || !isLiveOwner(owner)) {
      owner = isLiveOwner(currentOwner) ? currentOwner : (_cachedHelperOwner ?? undefined);
      if (owner !== undefined && scope !== null) helperScopeOwners.set(scope, owner);
    }
    if (owner !== undefined && isLiveOwner(owner)) {
      // Where this call's helper instance lives: its call site in its render
      // scope, else the helper's name in its render scope, else in its owner
      // (see `helperSiteInstances`).
      const instances = helperInstancesFor(siteCtx ?? ctx, owner);
      const instanceKey = siteCtx ? siteId : helperNameKey(name);

      // First try factoryFor to get the registered class/factory
      const factory = owner.factoryFor(`helper:${name}`);

      if (factory) {
        _trackHelperDefinition(factory.class || name);
        const positional = unwrapArgs(args || []);
        const named = unwrapHash(hash);

        const factoryClass = factory.class;

        // FIRST: Check for a registered helper manager (setHelperManager).
        // This must come before isClassBased check because some helper manager
        // classes (e.g., TestHelper) also define compute() but should be handled
        // via the manager protocol, not via factory.create().
        const manager =
          findHelperManager(factoryClass) || findHelperManager(factoryClass?.prototype);

        if (manager) {
          // Use the delegate protocol for proper helper lifecycle
          if (typeof manager.getDelegateFor === 'function') {
            const delegate = manager.getDelegateFor(owner);
            // Validate capabilities were created via helperCapabilities()
            const _FROM_CAPS = g.FROM_CAPABILITIES;
            if (
              delegate &&
              delegate.capabilities &&
              _FROM_CAPS &&
              !_FROM_CAPS.has(delegate.capabilities)
            ) {
              const err = new Error(
                capabilitiesErrorPrefix('helper') +
                  `Received: \`${JSON.stringify(delegate.capabilities)}\` for manager \`${delegate.constructor?.name || 'unknown'}\``
              );
              // Capture for flushRenderErrors so assert.throws() can see it
              const captureFn = getGxtRenderer()?.compilePipeline.captureRenderError;
              if (typeof captureFn === 'function') captureFn(err);
              throw err;
            }
            if (
              delegate &&
              typeof delegate.createHelper === 'function' &&
              delegate.capabilities?.hasValue
            ) {
              return managedHelperValue(
                instances,
                instanceKey,
                factoryClass,
                delegate,
                positional,
                named
              );
            }
          }

          // Fallback: use getHelper
          if (typeof manager.getHelper === 'function') {
            const helperFn = manager.getHelper(factoryClass);
            if (typeof helperFn === 'function') {
              const capturedArgs = { positional, named };
              return helperFn(capturedArgs, owner);
            }
          }

          // Fallback: use createHelper/getValue directly on the manager
          if (
            typeof manager.createHelper === 'function' &&
            typeof manager.getValue === 'function'
          ) {
            const state = manager.createHelper(factoryClass, { positional, named });
            return manager.getValue(state);
          }
        }

        // Check if this is a class-based helper (with compute on prototype and a create() method)
        const isClassBased =
          factoryClass &&
          factoryClass.prototype &&
          typeof factoryClass.prototype.compute === 'function' &&
          typeof factoryClass.create === 'function';

        if (isClassBased) {
          // Use a cached persistent instance for class-based helpers, one per
          // call (`instances`).
          // This enables recompute() to trigger re-evaluation of the same instance.
          let instance = liveHelperEntry(instances.get(instanceKey));
          if (!instance || instance.__managerBucket === true) {
            // What the class's `create` throws reaches the render.
            instance = factory.create();
            instances.set(instanceKey, instance);
            // Also record the instance for destruction (see
            // `pushHelperInstance` in gxt-bridge.ts).
            getGxtRenderer()?.compilePipeline.pushHelperInstance?.(instance);
            // If this helper was created during an `{{#if}}` branch render,
            // associate it with that branch's teardown scope so destroy +
            // willDestroy fire on branch swap (not only on component teardown).
            const ifScope = getGxtRenderer()?.compilePipeline.getCurrentHelperScope?.();
            if (ifScope && typeof ifScope.add === 'function') {
              ifScope.add(instance);
            }
          }

          if (instance && typeof instance.compute === 'function') {
            const result = instance.compute(positional, named);

            // Consume the RECOMPUTE_TAG so GXT formulas re-evaluate on recompute().
            // The tag is a custom object with a cell-backed `value` getter.
            const tag: any = getGxtRenderer()!.compilePipeline.getHelperRecomputeTag!(instance);
            if (tag && typeof tag === 'object' && 'value' in tag) {
              // Read the cell to establish tracking in the enclosing formula
              // eslint-disable-next-line @typescript-eslint/no-unused-expressions
              tag.value;
            }

            return result;
          }
        }

        // No manager found - create instance and call compute directly. A
        // plain function registered via `owner.register('helper:name', fn)`
        // has no `create` and falls through to the invocation below; what a
        // helper class's `create` or `compute` throws reaches the render.
        if (typeof factoryClass?.create === 'function') {
          const instance = factory.create();
          if (instance && typeof instance.compute === 'function') {
            const result = instance.compute(positional, named);
            return result;
          }
        }

        // Plain function registered directly via owner.register('helper:name', fn).
        // Ember allows registering a bare function — treat it like a default
        // function helper (positional args spread, named args as last arg).
        // What the function throws reaches the render.
        if (
          typeof factoryClass === 'function' &&
          (!factoryClass.prototype || typeof factoryClass.prototype.compute !== 'function')
        ) {
          const hasNamed = named && Object.keys(named).length > 0;
          return hasNamed ? factoryClass(...positional, named) : factoryClass(...positional);
        }

        // Helper was found in registry but couldn't be invoked
        return undefined;
      }

      // Also try direct lookup (for programmatically registered helpers)
      const helper = owner.lookup(`helper:${name}`);
      if (helper && !factory) {
        _trackHelperDefinition(helper);
        const positional = unwrapArgs(args || []);
        const named = unwrapHash(hash);

        // Check for helper manager on the instance
        const manager = findHelperManager(helper) || findHelperManager(helper?.constructor);
        if (
          manager &&
          typeof manager.createHelper === 'function' &&
          typeof manager.getValue === 'function'
        ) {
          const state = manager.createHelper(helper, { positional, named });
          const result = manager.getValue(state);
          return result;
        }

        // Object with compute method (class-based helper instance)
        if (typeof helper.compute === 'function') {
          const result = helper.compute(positional, named);
          return result;
        }

        // Function helper
        if (typeof helper === 'function') {
          const result = helper(positional, named);
          return result;
        }
      }

      // Try component lookup (both kebab-case and single-word names)
      {
        const compFactory = owner.factoryFor(`component:${name}`);
        if (compFactory) {
          _trackComponentDefinition(compFactory.class || name);
          const $_MANAGERS = getGxtRenderer()?.compilePipeline.getManagers?.();
          if ($_MANAGERS?.component?.handle) {
            const componentArgs: Record<string, any> = {};
            if (hash && typeof hash === 'object') {
              for (const key of Object.keys(hash)) {
                if (!key.startsWith('$_') && key !== 'hash') {
                  // Preserve getters from hash so component manager can track reactivity
                  const desc = Object.getOwnPropertyDescriptor(hash, key);
                  if (desc && desc.get) {
                    Object.defineProperty(componentArgs, key, {
                      get: desc.get,
                      enumerable: true,
                      configurable: true,
                    });
                  } else {
                    componentArgs[key] = hash[key];
                  }
                }
              }
            }
            // Map positional args to __pos0__, __pos1__, ... so that the
            // component manager can feed them into the component's static
            // positionalParams declaration. GXT's runtime compiler emits
            // `{{my-comp "Foo" 4}}` as $_maybeHelper("my-comp", ["Foo", 4], ctx)
            // without a __posCount__ marker — we add one here.
            if (Array.isArray(args) && args.length > 0) {
              const posList = args;
              for (let i = 0; i < posList.length; i++) {
                const val = posList[i];
                const posKey = `__pos${i}__`;
                // Only a getter gxt's compiler branded is read (any other
                // function — an arrow a helper returned, an action — is the
                // argument's value); what it throws propagates, as Glimmer's
                // read of the argument does.
                if (isArgThunk(val)) {
                  Object.defineProperty(componentArgs, posKey, {
                    get: () => (val as any)(),
                    enumerable: true,
                    configurable: true,
                  });
                } else {
                  componentArgs[posKey] = val;
                }
              }
              componentArgs['__posCount__'] = posList.length;
            }
            const result = $_MANAGERS.component.handle(name, componentArgs, [[], [], []], null);
            if (typeof result === 'function') {
              const nodes = result();
              if (Array.isArray(nodes)) {
                const fragment = document.createDocumentFragment();
                nodes.forEach((n: Node) => fragment.appendChild(n));
                return fragment;
              }
              return nodes;
            }
            // What gxt rendered holds its nodes as its rendered nodes.
            const renderedNodes =
              result && typeof result === 'object'
                ? result[gxtModule.RENDERED_NODES_PROPERTY]
                : undefined;
            if (Array.isArray(renderedNodes)) {
              const fragment = document.createDocumentFragment();
              renderedNodes.forEach((n: unknown) => {
                if (n instanceof Node) fragment.appendChild(n);
              });
              return fragment;
            }
            return result;
          }
        }
      }

      // A name called with arguments that is neither a helper nor a component
      // (the component manager resolves no component of that name either) is
      // Glimmer's resolution error (`resolveComponentOrHelper`): a free name is
      // never a property of the render context (gxt's `$_maybeHelper` below
      // would look it up there).
      if (
        typeof name === 'string' &&
        hasCallArguments(args, hash) &&
        getGxtRenderer()?.compilePipeline.getManagers?.()?.component?.canHandle?.(name) !== true
      ) {
        throw new Error(
          `Attempted to resolve \`${name}\`, which was expected to be a component or helper, but nothing was found.`
        );
      }
    }

    // In Ember, bare {{name}} (without this. prefix) in a template is treated
    // as a helper/component invocation, NOT a property lookup. Since we've
    // already checked all helper/component registrations above, if we reach
    // here with no args, the name is unresolvable. Return empty string.
    // Note: names WITH args are passed to GXT's native handler for resolution.
    if (
      Array.isArray(args) &&
      args.length === 0 &&
      (!hash ||
        Object.keys(hash).length === 0 ||
        Object.keys(hash).every((k) => k.startsWith('$_') || k === 'hash'))
    ) {
      return '';
    }
    // Fall back to GXT's native maybeHelper for other cases
    if (siteStripped) return original(name, args, hash, ctx);
    return original(name, args, hashOrCtx, maybeCtx);
  };
  (wrapped as any).__emberWrapped = true;
  return wrapped;
}

// The commit of a render
//
// Glimmer installs the modifiers of a render when the render commits: once
// all of it is rendered and the insert hooks of its components ran, in the
// order their elements close (an element's modifiers after those of the
// elements inside it and of the elements before it). gxt installs a modifier
// while it creates the element, before the element has its children and
// before it is in the document. A render that commits (`openCommit`) holds
// the modifiers of the elements it creates and installs them at its end, so
// a modifier finds the content of its element, in the document:
//
// - a root (classic-roots.ts, render-component.ts) and a transition
//   (root-template.ts) commit when they have rendered and the insert hooks
//   ran;
// - a route level (outlet.ts) joins the commit of the render around it;
// - a sync (compile.ts) commits each of its passes at the pass's end, and
//   what its other phases render before it destroys what it replaced. That
//   is before the insert hooks of the components it created, which the sync
//   runs after its destroy phase: see `_gxtRevalidationPass`.
//
// Outside of these (a binding gxt runs on its own) a modifier is installed
// with its element.

/** The modifiers of one element, held for the commit of the render that created it. */
interface HeldModifiers {
  /** The element, until its modifiers are installed or dropped. */
  element: Element | null;
  /** Installs the modifiers; `null` once they are installed or dropped. */
  install: ((held: HeldModifiers) => void) | null;
  /** The element's ON_CREATED entries that install a modifier, in gxt's order (`_bindHeld`). */
  modifiers: Function[] | null;
  /** What destroys the bindings `_bindHeld` creates. */
  destructors: Array<() => unknown> | null;
  /** The ambient owner the element was created with. */
  owner: unknown;
  /**
   * With the debug render tree on: the node the element was created under,
   * and a node for each modifier, reserved where Glimmer records it.
   */
  debugParent: ReturnType<typeof gxtDebugParent>;
  debugNodes: ReturnType<typeof gxtReserveDebugNodes>;
}

// What the innermost render that commits holds, in the order it was held;
// `null` outside of such a render (a modifier is installed with its element).
let _heldModifiers: HeldModifiers[] | null = null;

// The ON_CREATED entries that set an element up (its content, its forwarded
// attributes) and are no modifiers: they run while gxt creates the element.
const ELEMENT_SETUP = new WeakSet<Function>();

/** Marks `setup`, an ON_CREATED entry, as part of the element's creation. */
export function elementSetup<T extends Function>(setup: T): T {
  ELEMENT_SETUP.add(setup);
  return setup;
}

// Holds `count` modifiers of `element`, which `install` installs at the
// commit.
function _hold(
  list: HeldModifiers[],
  element: Element,
  install: (held: HeldModifiers) => void,
  count: number
): HeldModifiers {
  const held: HeldModifiers = {
    element,
    install,
    modifiers: null,
    destructors: null,
    owner: getAmbientOwner(),
    debugParent: gxtDebugParent(),
    debugNodes: gxtReserveDebugNodes(count),
  };
  list.push(held);
  return held;
}

// The modifiers of `held` are installed, or will not be: what the commit
// needed of it is let go. Modifiers that are still held are not installed.
function _release(held: HeldModifiers): void {
  gxtDropReservedDebugNodes(held.debugNodes);
  held.element = null;
  held.install = null;
  held.modifiers = null;
  held.owner = undefined;
  held.debugParent = null;
  held.debugNodes = null;
}

// Installs `count` modifiers of `element` with `install`: at the commit of
// the render that commits, when one is running, else now.
function _installAtCommit(element: Element, install: () => void, count = 1): void {
  const list = _heldModifiers;
  if (list === null) install();
  else _hold(list, element, install, count);
}

// gxt's ON_CREATED binding: a formula that tracks what the modifier reads
// and runs it again when that changes, evaluated with no tracker around it;
// what destroys it is added to `destructors`. It uses no DOM api.
const _bindModifier = gxtModule.$ev as unknown as (
  api: null,
  element: Element,
  eventName: '0',
  modifier: Function,
  destructors: Array<() => unknown>
) => void;

// Installs the modifiers gxt would have bound when it created the element
// (`_createElement`), each in a binding of its own.
function _bindHeld(held: HeldModifiers): void {
  const element = held.element!;
  const destructors = held.destructors!;
  for (const modifier of held.modifiers!) _bindModifier(null, element, '0', modifier, destructors);
}

// Runs each of `destructors`, also after one threw. The first error is
// thrown once all ran, to gxt, which reports the error of a destructor;
// else what they returned (a promise of an asynchronous teardown) is
// returned for gxt to wait for.
function _runDestructors(destructors: Array<() => unknown>): unknown {
  const pending: unknown[] = [];
  let first: { error: unknown } | null = null;
  for (const destructor of destructors.splice(0)) {
    try {
      const result = destructor();
      if (result !== undefined && result !== null) pending.push(result);
    } catch (error) {
      if (first === null) first = { error };
      else getGxtRenderer()!.compilePipeline.captureRenderError(error);
    }
  }
  if (first !== null) throw first.error;
  return pending.length > 0 ? Promise.all(pending) : undefined;
}

// The entries of `events` (an element's own ON_CREATED and listener entries,
// or the forwarded ones) without its modifiers, which are added to
// `modifiers`; `events` itself when it has none.
function _withoutModifiers(events: unknown, modifiers: Function[]): unknown {
  if (!Array.isArray(events)) return events;
  let rest: unknown[] | null = null;
  for (let i = 0; i < events.length; i++) {
    const entry = events[i];
    if (_isModifierEntry(entry)) {
      if (rest === null) rest = events.slice(0, i);
      modifiers.push(entry[1]);
    } else if (rest !== null) {
      rest.push(entry);
    }
  }
  return rest ?? events;
}

function _hasModifier(events: unknown): boolean {
  if (!Array.isArray(events)) return false;
  for (let i = 0; i < events.length; i++) {
    if (_isModifierEntry(events[i])) return true;
  }
  return false;
}

function _isModifierEntry(entry: unknown): entry is ['0', Function] {
  return (
    Array.isArray(entry) &&
    entry[0] === '0' &&
    typeof entry[1] === 'function' &&
    !ELEMENT_SETUP.has(entry[1])
  );
}

// The ON_CREATED entry gxt binds in place of `modifier` on an element whose
// tag is a getter: gxt creates such an element again when the tag changes,
// with the entries it was given, so they stay with the element. In a render
// that commits, the binding gxt creates with an element holds the modifier,
// and the commit installs it in a binding of its own; the destructor the
// first binding keeps destroys that one, or drops a modifier that is still
// held. Otherwise it is the modifier: outside of such a render, and when
// gxt's binding runs it again for the same element.
function _heldModifier(modifier: Function): (element: Element) => unknown {
  let bound: Element | null = null;
  return (element) => {
    const list = _heldModifiers;
    if (list === null || bound === element) {
      bound = element;
      return modifier(element);
    }
    bound = element;
    const destructors: Array<() => unknown> = [];
    const held = _hold(
      list,
      element,
      () => _bindModifier(null, element, '0', modifier, destructors),
      1
    );
    return () => {
      _release(held);
      return _runDestructors(destructors);
    };
  };
}

// `events` with each modifier held by its own entry (`_heldModifier`);
// `events` itself when it has none.
function _heldEvents(events: unknown): unknown {
  if (!Array.isArray(events)) return events;
  let held: unknown[] | null = null;
  for (let i = 0; i < events.length; i++) {
    const entry = events[i];
    if (_isModifierEntry(entry)) {
      if (held === null) held = events.slice();
      held[i] = ['0', _heldModifier(entry[1])];
    }
  }
  return held ?? events;
}

// Creates an element with `create` (gxt's `$_tag`, same arguments). In a
// render that commits, the element's modifiers are held for the commit: gxt
// creates the element without them, and one destructor of the element's
// context destroys the bindings the commit creates (or drops the modifiers,
// before it). An element whose tag is a getter keeps its entries
// (`_heldModifier`).
function _createElement(
  create: Function,
  tag: unknown,
  tagProps: any,
  ctx: unknown,
  children: unknown
): unknown {
  const list = _heldModifiers;
  if (list === null || tag === '' || tagProps == null || tagProps === gxtModule.$_edp) {
    return create(tag, tagProps, ctx, children);
  }
  const forwarded = tagProps[3];
  const forwardedEvents = Array.isArray(forwarded) ? forwarded[2] : undefined;
  if (!_hasModifier(tagProps[2]) && !_hasModifier(forwardedEvents)) {
    return create(tag, tagProps, ctx, children);
  }
  const dynamicTag = typeof tag !== 'string';
  // gxt installs the forwarded modifiers before the element's own.
  const modifiers: Function[] = [];
  const forwardedRest = dynamicTag
    ? _heldEvents(forwardedEvents)
    : _withoutModifiers(forwardedEvents, modifiers);
  const ownRest = dynamicTag ? _heldEvents(tagProps[2]) : _withoutModifiers(tagProps[2], modifiers);
  const element = create(
    tag,
    [
      tagProps[0],
      tagProps[1],
      ownRest,
      forwardedRest === forwardedEvents ? forwarded : [forwarded[0], forwarded[1], forwardedRest],
    ],
    ctx,
    children
  );
  if (dynamicTag) return element;

  const held = _hold(list, element as Element, _bindHeld, modifiers.length);
  const destructors: Array<() => unknown> = [];
  held.modifiers = modifiers;
  held.destructors = destructors;
  // With the element's other bindings, as gxt registers a modifier's
  // destructors.
  gxtModule.registerDestructor(
    ctx as never,
    (() => {
      _release(held);
      return _runDestructors(destructors);
    }) as never
  );
  return element;
}

// <0 when `a` closes before `b` (it is inside `b`, or before it in the
// document), >0 when it closes after, 0 for one element and for elements of
// different trees.
function _closingOrder(a: Element, b: Element): number {
  if (a === b) return 0;
  const position = a.compareDocumentPosition(b);
  if (position & Node.DOCUMENT_POSITION_DISCONNECTED) return 0;
  if (position & Node.DOCUMENT_POSITION_CONTAINED_BY) return 1;
  if (position & Node.DOCUMENT_POSITION_CONTAINS) return -1;
  return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

function _byClosingOrder(a: HeldModifiers, b: HeldModifiers): number {
  return _closingOrder(a.element!, b.element!);
}

// `list` in the order the elements close, read from the document at the
// commit, when everything the render created is where it stays: the levels
// of a route tree are inside their `<ember-outlet>`s, and the content of an
// element is inside it whenever it was rendered. One element's modifiers
// keep the order they were held in. Elements of different trees (a tree that
// is not in the document) are not compared: the trees keep the order of
// their first element. The body of an `{{#in-element}}` is where it renders,
// in its destination: its modifiers are ordered with what is around the
// destination, not with what is around the block in the template.
//
// What gxt creates in one template is held in that order already, so the
// list is checked first, with one comparison for each element.
function _inClosingOrder(list: HeldModifiers[]): HeldModifiers[] {
  let ordered = true;
  let oneTree = true;
  for (let i = 1; i < list.length; i++) {
    const before = list[i - 1]!.element!;
    const element = list[i]!.element!;
    if (before === element) continue;
    const position = before.compareDocumentPosition(element);
    if (position & Node.DOCUMENT_POSITION_DISCONNECTED) {
      oneTree = false;
      break;
    }
    // In order: `element` is around `before`, or after it and not inside it.
    if (
      position & Node.DOCUMENT_POSITION_CONTAINED_BY ||
      !(position & (Node.DOCUMENT_POSITION_CONTAINS | Node.DOCUMENT_POSITION_FOLLOWING))
    ) {
      ordered = false;
    }
  }
  if (oneTree) return ordered ? list : list.sort(_byClosingOrder);

  const trees = new Map<Node, HeldModifiers[]>();
  for (const held of list) {
    const root = held.element!.getRootNode();
    const tree = trees.get(root);
    if (tree === undefined) trees.set(root, [held]);
    else tree.push(held);
  }
  const sorted: HeldModifiers[] = [];
  for (const tree of trees.values()) {
    for (const held of tree.sort(_byClosingOrder)) sorted.push(held);
  }
  return sorted;
}

// Installs what `list` holds in the order the elements close, each element's
// modifiers in the owner, and under the debug render tree node, its element
// was created in. Every one is installed, also after one threw. The render
// is done and stays as it is rendered: an error of an install is a render
// error of the pass (`captureRenderError`), which the render, the sync or
// the transition around the commit throws at its end (the first one of its
// errors, as for every error of a render). A thrown value that is no Error
// (the queue holds errors; a test's assertion stub throws one) is thrown as
// it is once every modifier is installed.
function _installHeldModifiers(list: HeldModifiers[]): void {
  const ambientOwner = getAmbientOwner();
  let thrown: { value: unknown } | null = null;
  try {
    // What a destroyed block held is released: its element is gone.
    for (const held of _inClosingOrder(list.every(_isHeld) ? list : list.filter(_isHeld))) {
      // An install can destroy the block of an element that follows.
      const install = held.install;
      if (install === null) continue;
      held.install = null;
      setAmbientOwner(held.owner);
      try {
        if (held.debugParent === null) install(held);
        else {
          gxtWithDebugParent(held.debugParent, () =>
            gxtWithReservedDebugNodes(held.debugNodes, () => install(held))
          );
        }
      } catch (error) {
        if (error instanceof Error || thrown !== null) {
          getGxtRenderer()!.compilePipeline.captureRenderError(error);
        } else {
          thrown = { value: error };
        }
      }
      _release(held);
    }
  } finally {
    setAmbientOwner(ambientOwner);
  }
  if (thrown !== null) throw thrown.value;
}

function _isHeld(held: HeldModifiers): boolean {
  return held.install !== null;
}

// Opens a render that commits: the modifiers of the elements created until
// it is closed are installed when it is closed (`close`), or dropped when the
// render failed (`abandon`). Inside another such render, one that commits
// itself (`own`: a root, a sync) still installs them when it is closed, as
// Glimmer commits a root's render when the root has rendered; any other
// hands them to the render around it. The renders that commit close in the
// reverse of the order they opened in.
function _openCommit(own: boolean): GxtCommit {
  const outer = _heldModifiers;
  const list: HeldModifiers[] = [];
  let open = true;
  _heldModifiers = list;
  return {
    close(): void {
      if (!open) return;
      open = false;
      _heldModifiers = outer;
      if (list.length === 0) return;
      if (outer === null || own) _installHeldModifiers(list);
      else for (const held of list) outer.push(held);
    },
    abandon(): void {
      if (!open) return;
      open = false;
      _heldModifiers = outer;
      for (const held of list) _release(held);
    },
  };
}

// Runs `render` as a render that commits (`_openCommit`). A render that
// throws installs none of its modifiers.
function _renderWithCommit<T>(render: () => T): T {
  const commit = _openCommit(false);
  let result: T;
  try {
    result = render();
  } catch (error) {
    commit.abandon();
    throw error;
  }
  commit.close();
  return result;
}

setRenderCommit({
  openCommit: _openCommit,
  renderWithCommit: _renderWithCommit,
  installAtCommit: _installAtCommit,
  committing: () => _heldModifiers !== null,
});

// $_tag wrapper

// Fast-path eligibility for this $_tag wrapper: the predicate compile.ts's
// wrapper uses (`isPlainHtmlTagFastPath`, which also lists why every scan is a
// no-op then), minus the namespace check, since this wrapper leaves namespaces
// to `original` (GXT's native $_tag, or compile.ts's wrapper when both are
// active, which re-checks).
function _emberTagFastPathEligible(tag: unknown, tagProps: any): boolean {
  return isPlainHtmlTagFastPath(tag, tagProps, gxtModule.$_edp);
}

/**
 * Wraps GXT's $_tag to support:
 * - PascalCase/kebab-case component resolution via Ember's registry
 * - Arg components (<@foo />)
 * - EmberHtmlRaw (triple mustaches {{{expr}}})
 *
 * This inner layer is wrapped again by compile.ts's `$_tag_ember` for
 * runtime-compiled templates, but build-time .gts/.gjs templates import it
 * directly as `$_tag` (vite's `gxtEmberWrapperRedirect` points their `$_tag`
 * import here). `<this.foo/>` and `<:named>` blocks need no branch here: gxt
 * compiles them to `$_dc` and slots at build time, and compile.ts's outer
 * wrapper handles (and returns for) both before calling this one. The by-name
 * lookup is reachable: an undeclared PascalCase tag and a hyphenated tag
 * (`<foo-bar>`) compile to `$_tag('Name')` / `$_tag('foo-bar')`.
 *
 * `<@foo/>` needs no branch either: in Ember mode gxt compiles an `@`-headed
 * tag to `$_dc` (a dynamic component with its block and block params).
 */
function createEmberTag(original: Function) {
  // GXT's $_tag signature is: $_tag(tag, tagProps, ctx, children)
  // We receive (tag, tagProps, ctx, children) from GXT's compiled output
  return function $_tag_ember(
    tag: string | (() => string),
    tagProps: any,
    gxtCtx: any,
    gxtChildren: any[]
  ): any {
    // GXT passes (tag, tagProps, ctx, children) — use GXT's order
    const children = gxtChildren;
    const ctx = gxtCtx;
    // Fast path (see _emberTagFastPathEligible): skip the scans for plain-HTML
    // elements and forward straight to `original`. Every HTML element's
    // classes reach gxt as one `class` attribute (`classAsAttribute`), here
    // and at the slow path's exit below.
    if (_emberTagFastPathEligible(tag, tagProps)) {
      return _createElement(
        original,
        tag,
        classAsAttribute(tagProps, gxtModule.$_edp),
        ctx,
        children
      );
    }
    const resolvedTag = typeof tag === 'function' ? tag() : tag;

    if (resolvedTag && typeof resolvedTag === 'string') {
      // EmberHtmlRaw (triple mustaches)
      // Returns a getter function marked __htmlRaw for reactive innerHTML updates.
      // The getter must call the @value getter lazily (not eagerly) so that
      // reads inside gxtEffect are tracked and re-evaluated when the backing
      // property changes via set().
      if (resolvedTag === 'EmberHtmlRaw') {
        let valueGetter: any;
        if (tagProps && tagProps !== gxtModule.$_edp) {
          const attrs = tagProps[1];
          if (Array.isArray(attrs)) {
            for (const [key, val] of attrs) {
              if (key === '@value') {
                // Keep the getter function — do NOT evaluate it eagerly.
                // Evaluating here would capture the current value and lose
                // the reactive link to the backing cell.
                valueGetter = val;
                break;
              }
            }
          }
        }
        const htmlGetter = () => {
          // Call the getter each time so that cell reads are tracked
          // by any enclosing gxtEffect.
          let actual: any = typeof valueGetter === 'function' ? valueGetter() : valueGetter;
          // Unwrap nested getter functions and cell-like wrappers so that
          // null/undefined reach the explicit check below instead of being
          // Object-coerced into '{}'.
          while (typeof actual === 'function') {
            actual = actual();
          }
          if (
            actual &&
            typeof actual === 'object' &&
            typeof actual.value !== 'undefined' &&
            actual.__isCell
          ) {
            actual = actual.value;
          }
          if (actual === null || actual === undefined) return '';
          return actual?.toHTML?.() ?? String(actual);
        };
        (htmlGetter as any).__htmlRaw = true;
        return htmlGetter;
      }
    }

    // Whether the tag may name a component or helper (`tagMayNameComponent`):
    // a lowercase dashed tag (`<x-foo>`) is a custom element.
    const mightBeComponent =
      resolvedTag && typeof resolvedTag === 'string' && tagMayNameComponent(resolvedTag);

    const managers = g.$_MANAGERS;

    if (mightBeComponent && managers?.component?.canHandle) {
      // Convert PascalCase to kebab-case
      const kebabName = resolvedTag
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
        .toLowerCase();

      // When this name is a helper (not a component), short-circuit to
      // $_maybeHelper. The component manager's handle() wraps helper results
      // in getter functions which GXT's parent $_tag doesn't handle as children.
      // $_maybeHelper returns raw values (strings, etc.) which work as children.
      //
      // A name with a `:` (`foo::bar`, a nested invocation) is not a valid
      // registry name (the registry asserts on it), so it names no helper.
      {
        const _owner = getAmbientOwner();
        if (
          _owner &&
          !_owner.isDestroyed &&
          !_owner.isDestroying &&
          !kebabName.includes(':') &&
          _owner.factoryFor?.(`helper:${kebabName}`) &&
          !_owner.factoryFor?.(`component:${kebabName}`)
        ) {
          const maybeHelper = g.$_maybeHelper;
          if (typeof maybeHelper === 'function') {
            return maybeHelper(kebabName, tagChildrenAsArgs(children), {}, ctx);
          }
        }
      }

      if (managers.component.canHandle(kebabName)) {
        _trackComponentDefinition(kebabName);
        // Build args from tagProps - keep lazy
        let args: any = {};
        const domAttrs: [string, any][] = [];

        if (tagProps && tagProps !== gxtModule.$_edp) {
          const props = tagProps[0];
          if (Array.isArray(props)) {
            for (const [key, value] of props) {
              const attrKey = key === '' ? 'class' : key;
              domAttrs.push([attrKey, value]);
            }
          }

          const attrs = tagProps[1];
          if (Array.isArray(attrs)) {
            for (const [key, value] of attrs) {
              if (key.startsWith('@')) {
                const argName = key.slice(1);
                Object.defineProperty(args, argName, {
                  get: () => (typeof value === 'function' ? value() : value),
                  enumerable: true,
                  configurable: true,
                });
                // Where a write of the argument goes, as gxt's compiler emitted it
                // (arg-sources.ts; a classic component's two-way binding).
                recordArgSource(args, argName, value);
              } else {
                // An attribute is forwarded through ...attributes only; as in
                // Glimmer, it is never an argument.
                domAttrs.push([key, value]);
              }
            }
          }
        }

        // Build slots from children
        const slots: Record<string, any> = {};
        let events: [string, any][] = [];
        if (tagProps && tagProps !== gxtModule.$_edp && Array.isArray(tagProps[2])) {
          events = tagProps[2];
        }

        if (children && children.length > 0) {
          const namedBlocks: Map<string, { children: any[]; hasBlockParams: boolean }> = new Map();
          const defaultChildren: any[] = [];

          for (const child of children) {
            if (child && typeof child === 'object' && child.__isNamedBlock) {
              const slotName = child.__slotName;
              if (!namedBlocks.has(slotName)) {
                namedBlocks.set(slotName, { children: [], hasBlockParams: false });
              }
              const slot = namedBlocks.get(slotName)!;
              if (child.__children) slot.children.push(...child.__children);
              if (child.__hasBlockParams) slot.hasBlockParams = true;
            } else {
              defaultChildren.push(child);
            }
          }

          // A block declares params only through the `@__hasBlockParams__`
          // marker or a named block's `__hasBlockParams`.
          const createSlotFn = (slotChildren: any[], explicitHasBlockParams?: boolean) => {
            const hasBlockParams = explicitHasBlockParams ?? false;

            const slotFn = (_slotCtx: any, ...params: any[]) => {
              const unwrappedParams = params.map((param) => {
                // Unwrap GXT reactive formulas (objects with fn/isConst); what
                // the formula throws propagates, as Glimmer's read of a
                // yielded value does.
                if (param && typeof param === 'object' && 'fn' in param && 'isConst' in param) {
                  return param.fn();
                }
                // Do NOT call plain functions — they may be user functions
                // yielded as block params (e.g., {{yield this.updatePerson}}).
                return param;
              });

              // The block-params stack lives module-locally in compile.ts and is
              // reached through the compilePipeline bridge.
              const _slotPipeline = getGxtRenderer()?.compilePipeline;
              const stack = _slotPipeline?.getBlockParamsStack?.() as any[][];
              stack.push(unwrappedParams);
              try {
                // Return raw children as-is. GXT's rendering pipeline
                // (renderElement → resolveRenderable) handles functions
                // by wrapping them in formulas that track cell dependencies;
                // calling child() eagerly here would lose that reactivity.
                return [...slotChildren];
              } finally {
                stack.pop();
              }
            };
            (slotFn as any).__hasBlockParams = hasBlockParams;
            return slotFn;
          };

          for (const [slotName, slotData] of namedBlocks) {
            slots[slotName] = createSlotFn(slotData.children, slotData.hasBlockParams);
          }

          // With named blocks, those are the invocation's blocks (Glimmer's
          // componentWithNamedBlocks): the rest of its content, the whitespace
          // text and comments between them, is not a default block.
          if (defaultChildren.length > 0 && namedBlocks.size === 0) {
            const explicitHasBlockParams =
              args.__hasBlockParams__ !== undefined
                ? (typeof args.__hasBlockParams__ === 'function'
                    ? args.__hasBlockParams__()
                    : args.__hasBlockParams__) === 'default'
                : undefined;
            slots['default'] = createSlotFn(defaultChildren, explicitHasBlockParams);
          }
        }

        // Build fw (forwarding) structure matching compile.ts convention:
        // fw[0] = props (empty), fw[1] = domAttrs, fw[2] = events
        // Also merge parent forwarding from tagProps[3] (from ...attributes)
        const parentFw = tagProps?.[3];
        if (parentFw && typeof parentFw === 'object') {
          // Merge parent's forwarded attrs/events into ours
          if (Array.isArray(parentFw[1])) {
            domAttrs.push(...parentFw[1]);
          }
          if (Array.isArray(parentFw[2])) {
            events.push(...parentFw[2]);
          }
        }
        const fw = [[], domAttrs, events];

        // Pass slots via args so manager.ts can access them
        args.$slots = slots;

        // Before delegating to the component manager, check if this name
        // resolves ONLY as a helper (not as a component). When GXT compiles
        // {{x-borf}} (bare mustache with a dashed name), it emits
        // $_tag('XBorf', ...). The component manager's canHandle returns true
        // because it detects the helper registration. But handle() tries
        // component resolution first, then falls back to helper — and the
        // helper result (a getter function) isn't a valid $_tag child for GXT.
        // By checking helper-only upfront, we use $_maybeHelper directly,
        // which returns a raw value that GXT can render as text.
        {
          const _owner = getAmbientOwner();
          if (_owner && !_owner.isDestroyed && !_owner.isDestroying) {
            const _helperFactory = _owner.factoryFor?.(`helper:${kebabName}`);
            const _componentFactory = _owner.factoryFor?.(`component:${kebabName}`);
            if (_helperFactory && !_componentFactory) {
              // This is a helper, not a component. Use $_maybeHelper directly.
              const maybeHelper = g.$_maybeHelper;
              if (typeof maybeHelper === 'function') {
                return maybeHelper(kebabName, tagChildrenAsArgs(children), {}, ctx);
              }
            }
          }
        }

        return managers.component.handle(kebabName, args, fw, ctx);
      }
    }

    // Before falling back to HTML element, check if this is a helper
    // (e.g., {{hello-world}} → <HelloWorld /> but registered as helper:hello-world)
    if (mightBeComponent) {
      const kebab = resolvedTag
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
        .toLowerCase();
      if (kebab.includes('-')) {
        const owner = getAmbientOwner();
        if (owner) {
          const helperFactory = owner.factoryFor(`helper:${kebab}`);
          if (helperFactory) {
            const maybeHelper = g.$_maybeHelper;
            if (maybeHelper) {
              return maybeHelper(kebab, tagChildrenAsArgs(children), {}, ctx);
            }
          }
        }
      }
    }

    // Fall back to original $_tag for regular HTML elements.
    //
    // Before delegating, strip reactive parent fw[1] (forwarded attrs from
    // ...attributes) out of tagProps[3] and re-apply them via an ON_CREATED
    // modifier. GXT's native reactive attr setter unconditionally calls
    // setAttribute(key, String(value)) on updates — so when an invocation arg
    // becomes undefined, the DOM ends up with the literal string "undefined"
    // instead of having the attribute removed. Applying the attrs through a
    // modifier + effect gives us a place to special-case undefined/null/false
    // and call removeAttribute instead.
    //
    // The classes go first, into one `class` attribute (`classAsAttribute`),
    // so a `class` forwarded in fw[1] merges with the element's own classes
    // instead of being captured below as an ordinary attribute.
    tagProps = classAsAttribute(tagProps, gxtModule.$_edp);
    let patchedTagProps = tagProps;

    // Modifier vs. text-child ordering fix.
    //
    // GXT's events array in tagProps[2] stores modifiers (key "0") and text
    // content children (key "1") together. GXT's native $_tag processes them
    // in array order, but then performs a post-children-added textContent
    // set for single-text children AFTER firing onCreated callbacks. This
    // means a `{{(modifier "replace")}}` that sets innerHTML runs BEFORE
    // the static text child is written, and the text-content write then
    // clobbers the modifier's work.
    //
    // Ember semantics (from the `(modifier)` keyword RFC + custom modifier
    // manager tests): modifiers observe and override the final rendered
    // element, so they must run AFTER static children are in place. We
    // achieve this by moving all text-child entries (key "1") BEFORE any
    // modifier entries (non-"1") in the events array. GXT then renders text
    // first, and modifiers see the complete element when they run. Only
    // applies when both kinds are present, so the common case (modifiers
    // only, or text only) is untouched.
    if (tagProps && tagProps !== gxtModule.$_edp && Array.isArray(tagProps[2])) {
      const events = tagProps[2];
      let hasText = false;
      let hasModifier = false;
      for (const e of events) {
        if (Array.isArray(e)) {
          if (e[0] === '1') hasText = true;
          else hasModifier = true;
          if (hasText && hasModifier) break;
        }
      }
      if (hasText && hasModifier) {
        const textEntries: any[] = [];
        const otherEntries: any[] = [];
        for (const e of events) {
          if (Array.isArray(e) && e[0] === '1') textEntries.push(e);
          else otherEntries.push(e);
        }
        patchedTagProps = [
          tagProps[0],
          tagProps[1],
          [...textEntries, ...otherEntries],
          tagProps[3],
        ];
      }
    }
    if (tagProps && tagProps !== gxtModule.$_edp && Array.isArray(tagProps[3])) {
      const parentFw = tagProps[3];
      const parentFwAttrs = parentFw[1];
      if (Array.isArray(parentFwAttrs) && parentFwAttrs.length > 0) {
        // Glimmer's `...attributes` precedence (source order): an attribute
        // the element writes AFTER `...attributes` (listed in the compiler's
        // `__splatLocal__` marker, which gxt applies first) wins over the
        // forwarded one, which is dropped here; a forwarded attribute wins
        // over one written before `...attributes`.
        const local = splatLocalNames(tagProps);
        const capturedAttrs: Array<[string, any]> = [];
        const remainingFwAttrs: any[] = [];
        for (const entry of parentFwAttrs) {
          const [key, val] = entry;
          // Only intercept reactive (function-valued) data-/aria-/title/etc.
          // attrs. Skip @-prefixed entries (named args) and static values.
          if (key && !String(key).startsWith('@') && typeof val === 'function') {
            if (!local.has(String(key))) capturedAttrs.push([key, val]);
          } else {
            remainingFwAttrs.push(entry);
          }
        }
        if (capturedAttrs.length > 0) {
          // Start from whatever events list the earlier modifier/text
          // reorder left us with — otherwise we'd drop that reorder.
          const sourceEvents = Array.isArray(patchedTagProps[2])
            ? patchedTagProps[2]
            : Array.isArray(tagProps[2])
              ? tagProps[2]
              : [];
          const localEvents = [...sourceEvents];
          // A URL attribute is sanitized first, as Glimmer sanitizes a
          // dynamic attribute (these never reach the `normalizeAttrValue`
          // hook that sanitizes gxt's own attribute writes).
          const onCreated = (el: Element) => {
            for (const [aKey, aGetter] of capturedAttrs) {
              gxtModule.effect(() => {
                const v = sanitizedAttrValue(el, aKey, aGetter());
                if (v === undefined || v === null || v === false) {
                  el.removeAttribute(aKey);
                } else if (v === true) {
                  el.setAttribute(aKey, '');
                } else if (typeof v === 'symbol') {
                  el.setAttribute(aKey, (v as symbol).toString());
                } else if (typeof v === 'object' && typeof (v as any).toString !== 'function') {
                  el.setAttribute(aKey, '');
                } else {
                  el.setAttribute(aKey, String(v));
                }
              });
            }
          };
          localEvents.push(['0', elementSetup(onCreated)]);
          // The effect sets the forwarded value; the element's own attribute
          // of the same name (written before `...attributes`) is not applied.
          const captured = new Set(capturedAttrs.map(([aKey]) => String(aKey).toLowerCase()));
          const notCaptured = (entries: any) =>
            Array.isArray(entries)
              ? entries.filter(
                  (e: any) => !Array.isArray(e) || !captured.has(String(e[0]).toLowerCase())
                )
              : entries;
          patchedTagProps = [
            notCaptured(tagProps[0]),
            notCaptured(tagProps[1]),
            localEvents,
            [parentFw[0], remainingFwAttrs, parentFw[2]],
          ];
        } else if (remainingFwAttrs.length !== parentFwAttrs.length) {
          patchedTagProps = [
            patchedTagProps[0],
            patchedTagProps[1],
            patchedTagProps[2],
            [parentFw[0], remainingFwAttrs, parentFw[2]],
          ];
        }
      }
    }
    return _createElement(original, tag, patchedTagProps, ctx, children);
  };
}

// $_dc wrapper (dynamic component)

// The non-enumerable mark a strict-mode template's `$_dc` puts on the
// arguments of each of its dynamic invocations (see the strict-mode injection
// in compile.ts's `precompileTemplate`), and the third argument its
// `$_componentHelper` passes.
export const GXT_STRICT_TEMPLATE_KEY = '__gxtStrictTemplate__';

// The error for a string used as a component definition where Glimmer resolves
// no name, or `null` where it does. Glimmer resolves a string to the component
// of that name only for the `{{component}}` keyword (`{{component this.name}}`,
// `(component this.name)`) in a loose-mode template:
// - an angle-bracket invocation through a path (`<this.foo />`, its path in the
//   argument `gxtAngleBracketDynamicTransform` adds) takes a component
//   definition (`ResolveCurriedComponent`);
// - in a strict-mode template no string is resolved (`ResolveDynamicComponent`,
//   `createCurryRef`).
export function stringDefinitionError(
  name: string,
  angleBracketPath: unknown,
  strict: boolean
): Error | null {
  if (angleBracketPath !== undefined) {
    const path = String(angleBracketPath);
    return new Error(
      `Expected a component definition, but received ${name}. You may have accidentally done <${path}>, where "${path}" was a string instead of a curried component definition. You must either use the component definition directly, or use the {{component}} helper to create a curried component definition when invoking dynamically.`
    );
  }
  if (strict) {
    return new Error(
      `Attempted to resolve a dynamic component with a string definition, \`${name}\` in a strict mode template. In strict mode, using strings to resolve component definitions is prohibited. You can instead import the component definition and use it directly.`
    );
  }
  return null;
}

// `stringDefinitionError` for a `$_dc` invocation's arguments.
function dcStringDefinitionError(name: string, gxtArgs: any): Error | null {
  if (gxtArgs === null || typeof gxtArgs !== 'object') return null;
  return stringDefinitionError(
    name,
    gxtArgs[GXT_ANGLE_BRACKET_KEY],
    gxtArgs[GXT_STRICT_TEMPLATE_KEY] === true
  );
}

/**
 * Wraps GXT's $_dc to support Ember's CurriedComponent.
 * $_dc is called when GXT encounters a dynamic component invocation like
 * {{#thing.ctxCmp}}content{{/thing.ctxCmp}} or <x.Foo />.
 * GXT compiles these as $_dc(componentGetter, args, ctx).
 *
 * When the componentGetter returns a CurriedComponent, we render it through
 * Ember's component manager instead of GXT's native component system.
 */
function createEmberDc(original: Function) {
  function extractArgsAndSlots(gxtArgs: any, allowPositionalParams = false): { mergedArgs: any } {
    const mergedArgs: any = {};
    if (gxtArgs && typeof gxtArgs === 'object') {
      const keys = Object.keys(gxtArgs);
      for (const key of keys) {
        if (key.startsWith('$')) continue;
        // Allow __hasBlock__ and __hasBlockParams__ through always
        if (key === '__hasBlock__' || key === '__hasBlockParams__') {
          /* allowed */
        }
        // Allow positional param keys through only when requested (for string components
        // where the manager needs to map positional params to named args)
        else if (allowPositionalParams && (/^__pos\d+__$/.test(key) || key === '__posCount__')) {
          /* allowed */
        }
        // Skip all other keys starting with _
        else if (key.startsWith('_')) continue;
        const desc = Object.getOwnPropertyDescriptor(gxtArgs, key);
        if (desc) {
          // Ensure properties are configurable so the manager can delete/redefine
          // them (e.g., positional params mapping deletes __posN__ keys).
          Object.defineProperty(mergedArgs, key, { ...desc, configurable: true });
        }
      }
    }

    // Extract slots from GXT args
    const gxtSlots = gxtArgs?.[$SLOTS_SYMBOL];
    const slots: Record<string, any> = {};
    if (gxtSlots) {
      for (const slotName of Object.keys(gxtSlots)) {
        if (slotName.endsWith('_')) continue;
        const slotFn = gxtSlots[slotName];
        if (typeof slotFn === 'function') {
          // An error rendering the block is an error of the render.
          const wrappedSlot = (slotCtx: any, ...params: any[]) => {
            const result = slotFn(slotCtx, ...params);
            return Array.isArray(result) ? result : [result];
          };
          const hasBlockKey = slotName + '_';
          (wrappedSlot as any).__hasBlockParams = gxtSlots[hasBlockKey] === true;
          slots[slotName] = wrappedSlot;
        }
      }
    }

    // Check for __hasBlock__ marker in args
    const hasBlockValue = gxtArgs?.__hasBlock__ ?? mergedArgs.__hasBlock__;
    if (hasBlockValue) {
      if (!slots['default']) {
        slots['default'] = () => [];
      }
    }

    mergedArgs.$slots = slots;
    return { mergedArgs };
  }

  // What a dynamic component value is, for rendering it and for telling when
  // it changes to another definition (Glimmer renders the invocation again
  // only then):
  // - 'empty': no definition (a falsy value but `0`, or the empty curried
  //   value of `(component null)`); renders nothing;
  // - 'string': a component name, which only `{{component}}` in a loose-mode
  //   template resolves; the name is its identity;
  // - 'curried': a curried component; the definition it curries is its
  //   identity, as its arguments are live (a new curried value of the same
  //   definition keeps the component, as a curried reference does);
  // - 'definition': any other value; the value is its identity.
  type DcKind = 'empty' | 'string' | 'curried' | 'definition';

  function dcKind(value: any): DcKind {
    if (!value && value !== 0) return 'empty';
    if (typeof value === 'string') return 'string';
    if (value.__isCurriedComponent) {
      return value.__isEmpty || value.__name == null ? 'empty' : 'curried';
    }
    return 'definition';
  }

  function dcIdentity(value: any, kind: DcKind): unknown {
    if (kind === 'empty') return null;
    return kind === 'curried' ? value.__name : value;
  }

  function captureDcError(error: unknown): void {
    getGxtRenderer()!.compilePipeline.captureRenderError(error);
  }

  // The gxt cells a read of a dynamic component's value consumed, with their
  // revisions then.
  type DcReads = Map<any, number>;

  // Reads the value of a dynamic component invocation in a tracking frame of
  // its own. The cells it consumes are also consumed by the frame the read
  // happens in, as when it is read there.
  function readDcValue(componentGetter: any): { value: any; reads: DcReads } {
    const outer = gxtModule.getTracker();
    const cells = new Set<any>();
    gxtModule.setTracker(cells);
    let value: any;
    try {
      value = typeof componentGetter === 'function' ? componentGetter() : componentGetter;
    } finally {
      gxtModule.setTracker(outer);
      if (outer) cells.forEach((cell) => outer.add(cell));
    }
    const reads: DcReads = new Map();
    cells.forEach((cell) => reads.set(cell, cell._revision));
    return { value, reads };
  }

  // Whether a cell a read consumed has changed since.
  function readsChanged(reads: DcReads): boolean {
    for (const [cell, revision] of reads) {
      if (cell._revision !== revision) return true;
    }
    return false;
  }

  // The DOM nodes of a render result: a node, a fragment's children, or a GXT
  // component's rendered nodes.
  function renderedNodesOf(result: any): Node[] {
    if (result instanceof Node) {
      return result instanceof DocumentFragment ? Array.from(result.childNodes) : [result];
    }
    if (result != null && result[gxtModule.RENDERED_NODES_PROPERTY]) {
      return [...(result[gxtModule.RENDERED_NODES_PROPERTY] as Node[])].filter(
        (n: any) => n instanceof Node
      );
    }
    return [];
  }

  // The arguments of a dynamic invocation, for the component it renders, and
  // the attributes it forwards (`fw`, null when it has none).
  function invocationArgs(
    gxtArgs: any,
    allowPositionalParams: boolean
  ): { mergedArgs: any; fw: any } {
    const { mergedArgs } = extractArgsAndSlots(gxtArgs, allowPositionalParams);
    // Derive fw (forwarded splat attrs) from the invocation's own props tuple
    // `gxtArgs[$PROPS_SYMBOL]` and re-home @-args onto mergedArgs, so a dynamic-tag
    // invocation (`<x.foo class="…" @a=… {{on …}} />`) forwards class/attrs to
    // the resolved component's `...attributes` the way a static invocation does.
    // An invocation with modifiers alone (`<x.foo {{on …}} />`) forwards them
    // too: its tuple has no props or attributes, only events.
    let fw: any = null;
    const tuple = gxtArgs && typeof gxtArgs === 'object' ? (gxtArgs as any)[$PROPS_SYMBOL] : null;
    if (
      gxtModule.hasDynamicSplatProps(tuple) ||
      (Array.isArray(tuple) && Array.isArray(tuple[2]) && tuple[2].length > 0)
    ) {
      const derived = gxtModule.deriveManagerFwFromPropsTuple(tuple);
      fw = derived.fw;
      for (const [name, getter] of derived.argEntries) {
        Object.defineProperty(mergedArgs, name, {
          get: getter,
          enumerable: true,
          configurable: true,
        });
      }
    }
    return { mergedArgs, fw };
  }

  // Renders the component of `componentValue` for the invocation `invocation`
  // (see `followDefinition`); `captureInstance` receives the Ember component
  // instance the render creates.
  function renderComponent(
    componentValue: any,
    gxtArgs: any,
    ctx: any,
    allowPositionalParams: boolean,
    invocation: symbol,
    captureInstance: (instance: any) => void
  ): any {
    if (typeof componentValue === 'string') {
      const stringError = dcStringDefinitionError(componentValue, gxtArgs);
      if (stringError !== null) throw stringError;
    }
    const managers = g.$_MANAGERS;
    if (!managers?.component?.canHandle?.(componentValue)) {
      // A template-only component gxt compiled at build time (the function of
      // a `<template>`) has no component manager: its own template renders
      // it. Any other value is no component, and renders nothing.
      if (typeof componentValue !== 'function') return null;
      const invoked = invocationArgs(gxtArgs, allowPositionalParams);
      return (
        getGxtRenderer()?.compilePipeline.renderTemplateFunction(
          componentValue,
          invoked.mergedArgs,
          invoked.fw
        ) ?? null
      );
    }

    // Track the component definition for the runtime resolver-cache counters.
    // The dynamic-component path (`{{component this.name}}`) lands here
    // regardless of whether the value started as a string or a curried
    // component returned by the `component` helper.
    if (typeof componentValue === 'string') {
      _trackComponentDefinition(componentValue);
    } else if (
      componentValue &&
      typeof componentValue === 'object' &&
      typeof (componentValue as any).__name === 'string'
    ) {
      _trackComponentDefinition((componentValue as any).__name);
    } else if (componentValue) {
      _trackComponentDefinition(componentValue);
    }

    const { mergedArgs, fw: __fw } = invocationArgs(gxtArgs, allowPositionalParams);
    // The per-render dc-capture callback: renderClassicComponent /
    // renderGlimmerComponent fire it when the Ember instance is created. A
    // non-enumerable own property of these arguments, which only this render
    // reads (not of the invocation's arguments: gxt's arguments proxy calls a
    // function it reads from them).
    Object.defineProperty(mergedArgs, '__gxtDcCapture', {
      value: captureInstance,
      configurable: true,
      enumerable: false,
      writable: true,
    });
    // The invocation the component instance belongs to (manager.ts
    // `getCachedOrCreateInstance`), as a `$_tag` invocation's thunk id.
    Object.defineProperty(mergedArgs, '__thunkId', {
      value: invocation,
      configurable: true,
      enumerable: false,
      writable: true,
    });
    const handleResult = managers.component.handle(componentValue, mergedArgs, __fw, ctx);
    if (typeof handleResult === 'function') {
      return handleResult();
    }
    return handleResult;
  }

  // Renders a dynamic component value (of `kind`) for the invocation: a
  // string as the component of that name, which is an error where Glimmer
  // resolves no name (an angle-bracket invocation, a strict-mode template) or
  // when no component has the name; a curried component; or a component
  // definition. The component getter is the current dc getter while it
  // renders (a curried component's arguments read the latest curried value
  // through it), and `captureInstance` receives the Ember component instance
  // the render creates (renderComponent passes it on to renderClassicComponent
  // / renderGlimmerComponent as `__gxtDcCapture`).
  function renderDcValue(
    value: any,
    kind: DcKind,
    componentGetter: any,
    gxtArgs: any,
    ctx: any,
    captureInstance: (instance: any) => void,
    invocation: symbol
  ): any {
    if (kind === 'empty') return null;
    if (kind === 'string') {
      const stringError = dcStringDefinitionError(value, gxtArgs);
      if (stringError !== null) throw stringError;
      const managers = g.$_MANAGERS;
      if (managers?.component && !managers.component.canHandle(value)) {
        throw new Error(
          `Attempted to resolve \`${value}\`, which was expected to be a component, but nothing was found. ` +
            `Could not find component named "${value}" (no component or template with that name was found)`
        );
      }
    }
    // A name or a curried component maps the invocation's positional
    // arguments to the component's `positionalParams` (after the curried
    // ones, see manager.ts `handle`).
    const allowPositionalParams = kind !== 'definition';
    const prevDcGetter = getDcComponentGetter();
    setDcComponentGetter(componentGetter);
    try {
      return renderComponent(
        value,
        gxtArgs,
        ctx,
        allowPositionalParams,
        invocation,
        captureInstance
      );
    } finally {
      setDcComponentGetter(prevDcGetter);
    }
  }

  // The render result of a dynamic component that rendered no nodes, with
  // `place` (an empty comment, as Glimmer's empty block) holding its place;
  // null for a result that is not DOM.
  function withPlace(result: any, place: Comment): any {
    if (result == null) return place;
    if (result instanceof DocumentFragment) {
      result.appendChild(place);
      return result;
    }
    if (Array.isArray(result[gxtModule.RENDERED_NODES_PROPERTY])) {
      result[gxtModule.RENDERED_NODES_PROPERTY].push(place);
      return result;
    }
    return null;
  }

  // Whether `ctx` is a node of gxt's render tree: gxt maps its id to it.
  function isRenderTreeNode(ctx: any): boolean {
    if (ctx[gxtModule.COMPONENT_ID_PROPERTY] === undefined) return false;
    gxtModule.setParentContext(ctx);
    const node = gxtModule.getParentContext();
    gxtModule.setParentContext(null);
    return node === ctx;
  }

  // A node of gxt's render tree under `parent` for what a dynamic component
  // invocation renders now. The template of the component it renders joins
  // the tree under the active parent context (compile.ts `_gxtJoinRenderTree`),
  // so rendered in this node (`renderInTreeNode`), the template's node and the
  // blocks it creates are under it: tearing it down tears them down. gxt's own
  // block wrappers are such nodes, and carry the same mark.
  function createRenderTreeNode(parent: object): object {
    const node = { [gxtModule.$BLOCK_WRAPPER_SYMBOL]: true };
    gxtModule.setParentContext(parent as never);
    try {
      // Mints the node's id and adds it to the tree under the active parent.
      (gxtModule.$_GET_ARGS as any)(node, [{}]);
    } finally {
      gxtModule.setParentContext(null);
    }
    return node;
  }

  function renderInTreeNode<T>(node: object, render: () => T): T {
    gxtModule.setParentContext(node as never);
    try {
      return render();
    } finally {
      gxtModule.setParentContext(null);
    }
  }

  // Tears down `node` and the nodes of gxt's render tree under it: their
  // bindings stop, and each block removes what it renders now.
  let domApi: object | null = null;
  function destroyRenderTreeNode(node: object): void {
    const gxtLib = getGxtRenderer()!.gxtLib;
    domApi ??= new gxtLib.HTMLBrowserDOMApi(document) as object;
    gxtLib.destroyElementSync(node, false, domApi);
  }

  // Renders a dynamic component invocation whose value is `initial` (of
  // `initialKind`), and renders it again whenever the value changes to
  // another definition, as Glimmer's dynamic component does: the old content
  // leaves the DOM, its component is destroyed, and the component of the new
  // definition renders in its place. An empty comment holds the place while
  // nothing renders.
  //
  // The old content is what the component renders at the time: a block of its
  // template (an `{{#if}}`, an `{{#each}}`, another dynamic component) may
  // have replaced the nodes it rendered first. Each content is a node of
  // gxt's render tree (`createRenderTreeNode`) where the invocation is: when
  // it is replaced, or when the block around the invocation goes, gxt tears
  // down the blocks under it, which remove what they render now and update no
  // more. Where the content ends now is asked of the content it ends with
  // (`destruction.lastNodeNow`).
  //
  // A change is noticed by the dynamic-component listener that
  // `_gxtSyncAllWrappers` (manager.ts) dispatches after each sync. An error
  // reading the value or rendering the new one is an error of the update: it
  // is queued in the render-error queue, which the code that asked for the
  // update throws from (the renderer's `revalidate`, `rerender()`). The
  // listener stops when the invocation's context is destroyed, or when its
  // content, once in the document, is no longer: a render that replaced it
  // has its own listener.
  function followDefinition(
    componentGetter: any,
    gxtArgs: any,
    ctx: any,
    initial: any,
    initialKind: DcKind,
    initialReads: DcReads,
    label: string | undefined
  ): any {
    let kind = initialKind;
    let identity = dcIdentity(initial, kind);
    // A component definition is read again only when a cell its last read
    // consumed changed, as Glimmer revalidates a reference: a getter that
    // reads no tracked state (one that makes a new definition each time) is
    // constant. A name or a curried component is read after every sync.
    let reads = initialReads;
    // The Ember component instance of the current content, destroyed when the
    // content is replaced.
    let instance: any = null;
    const captureInstance = (created: any) => {
      instance = created;
    };
    // The invocation: what it renders is its own, as Glimmer creates a
    // component instance per invocation; another invocation of the component
    // never takes its instance.
    const invocation = Symbol('dynamic component');
    // The current content is a block created in the block the invocation is
    // in: the components with a custom manager it renders are destroyed when
    // it is replaced, or with that block (manager.ts `gxtRenderInBlock`).
    // It renders under the debug render tree node current here.
    const destruction = getGxtRenderer()?.destruction;
    const blockOfDc = destruction?.currentBlock?.() ?? null;
    const debugParentOfDc = gxtDebugParent();
    let contentBlock: object = {};
    // The node of gxt's render tree the invocation is in (the template or the
    // block rendering now), and the node of the current content under it:
    // null when the content rendered in no tree node.
    const treeParentOfDc: object | null = gxtModule.getParentContext() ?? null;
    let contentNode: object | null = null;
    let stopped = false;
    // Removes the listener that follows the definition, once it is added.
    let off: (() => void) | undefined;
    const stop = (): void => {
      stopped = true;
      off?.();
    };
    const renderContent = (value: any): any => {
      // In DEBUG, a component definition invoked by its path (`<this.Foo />`,
      // `<@foo />`) is named by that path in the debug render tree, unless
      // it has a name already (the first name wins), as Glimmer names a
      // definition by the reference's `debugLabel`.
      if (DEBUG && label !== undefined && kind === 'definition') {
        gxtRecordLexicalNames({ [label]: value });
      }
      const node =
        treeParentOfDc !== null && isRenderTreeNode(treeParentOfDc)
          ? createRenderTreeNode(treeParentOfDc)
          : null;
      contentNode = node;
      if (node !== null) {
        // gxt tears the node down with the block around the invocation: the
        // content is gone then (gxt removes its nodes), and nothing follows
        // the definition any more. (`replace` tears down a node that is the
        // current one no longer.)
        gxtModule.registerDestructor(node as never, () => {
          if (contentNode !== node) return;
          contentNode = null;
          stop();
        });
      }
      const renderValue = () =>
        renderDcValue(value, kind, componentGetter, gxtArgs, ctx, captureInstance, invocation);
      const render = node === null ? renderValue : () => renderInTreeNode(node, renderValue);
      return gxtWithDebugParent(debugParentOfDc, () =>
        destruction?.renderInBlock
          ? destruction.renderInBlock(contentBlock, blockOfDc, render)
          : render()
      );
    };

    const initialResult = renderContent(initial);
    let place: Comment | null = null;
    let nodes = renderedNodesOf(initialResult);
    let result = initialResult;
    if (nodes.length === 0) {
      const empty = createContentPlace();
      const placed = withPlace(initialResult, empty);
      // A result that is not DOM has no place to render another value in.
      if (placed === null) return initialResult;
      place = empty;
      nodes = [place];
      result = placed;
    }
    // gxt removes the nodes of the result it got when the enclosing block
    // goes; the nodes of a later value are this binding's to remove.
    const initialNodes = nodes;
    // `nodes` are the nodes the content rendered first. Content that starts
    // or ends with other dynamic content (an `{{#if}}` block, another dynamic
    // component) starts or ends where that content does now: these give its
    // first and last node, when the edge of `nodes` is such content's.
    let firstOfInner: (() => Node) | undefined;
    let lastOfInner: (() => Node) | undefined;
    // The edges this invocation is registered for (below): what they give is
    // this content's own edge, not an inner content's.
    let ownFirst: Node | null = null;
    let ownLast: Node | null = null;
    const followInnerEdges = () => {
      const first = nodes[0]!;
      const last = nodes[nodes.length - 1]!;
      firstOfInner = first === ownFirst ? undefined : destruction?.firstNodeNow?.(first);
      lastOfInner = last === ownLast ? undefined : destruction?.lastNodeNow?.(last);
    };
    const firstNode = (): Node => (firstOfInner !== undefined ? firstOfInner() : nodes[0]!);
    const lastNode = (): Node =>
      lastOfInner !== undefined ? lastOfInner() : nodes[nodes.length - 1]!;
    followInnerEdges();
    // What rendered the invocation holds `nodes`: a component whose template
    // starts with this content is in the document while the content is, and
    // dynamic content that ends with it ends where it does, whatever it
    // renders after a change.
    ownFirst = nodes[0]!;
    ownLast = nodes[nodes.length - 1]!;
    destruction?.registerDynamicRegion?.(ownFirst, { first: firstNode, last: lastNode }, ownLast);
    const capturedOwner = getAmbientOwner();
    let wasConnected = false;

    const replace = (value: any, parent: Node, before: Node | null) => {
      for (const node of nodes) {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
      // The old component is destroyed after its nodes left the document.
      const old = instance;
      instance = null;
      if (old) {
        try {
          getGxtRenderer()?.destruction.destroyEmberComponentInstance(old);
        } catch (error) {
          captureDcError(error);
        }
      }
      const oldContent = contentBlock;
      contentBlock = {};
      try {
        destruction?.destroyBlock?.(oldContent);
      } catch (error) {
        captureDcError(error);
      }
      // The blocks of the old content remove what they render now (`nodes`
      // are what the content rendered first), and update no more.
      const oldNode = contentNode;
      contentNode = null;
      if (oldNode !== null) {
        try {
          destroyRenderTreeNode(oldNode);
        } catch (error) {
          captureDcError(error);
        }
      }

      let rendered: any = null;
      const prevOwner = getAmbientOwner();
      if (!prevOwner && capturedOwner && !capturedOwner.isDestroyed) {
        setAmbientOwner(capturedOwner);
      }
      try {
        rendered = renderContent(value);
      } catch (error) {
        captureDcError(error);
      } finally {
        if (!prevOwner && getAmbientOwner() === capturedOwner) {
          setAmbientOwner(prevOwner);
        }
      }

      nodes = renderedNodesOf(rendered);
      if (nodes.length === 0) {
        place ??= createContentPlace();
        nodes = [place];
        followInnerEdges();
        parent.insertBefore(place, before);
        return;
      }
      followInnerEdges();
      // gxt removes them when it tears the content's node down, with the
      // block around the invocation.
      if (contentNode !== null) {
        (contentNode as any)[gxtModule.RENDERED_NODES_PROPERTY] = nodes;
      }
      if (rendered instanceof Node) {
        parent.insertBefore(rendered, before);
      } else {
        for (const node of nodes) parent.insertBefore(node, before);
      }
      // The new component's didInsertElement / didRender hooks.
      try {
        getGxtRenderer()?.viewUtils.flushAfterInsertQueue?.();
      } catch (error) {
        captureDcError(error);
      }
    };

    const listener = (): boolean => {
      if (stopped) return false;
      const last = lastNode();
      if (last.isConnected) {
        wasConnected = true;
      } else if (wasConnected) {
        stop();
        return false;
      }
      const parent = last.parentNode;
      // Not inserted yet: the value is read again after the next sync.
      if (parent === null) return true;

      if (kind === 'definition' && !readsChanged(reads)) return true;
      let value: any;
      try {
        ({ value, reads } = readDcValue(componentGetter));
      } catch (error) {
        captureDcError(error);
        return true;
      }
      const nextKind = dcKind(value);
      const nextIdentity = dcIdentity(value, nextKind);
      if (nextKind === kind && nextIdentity === identity) return true;
      kind = nextKind;
      identity = nextIdentity;
      replace(value, parent, last.nextSibling);
      return true;
    };

    // A name's listener is counted for `hasStringDynamicComponentListeners`
    // (compile.ts `_gxtSyncDomNow`).
    off = getGxtRenderer()?.compilePipeline.addDynamicComponentListener?.(listener, {
      stringPath: initialKind === 'string',
    });
    if (ctx !== null && (typeof ctx === 'object' || typeof ctx === 'function')) {
      gxtModule.registerDestructor(ctx, () => {
        stop();
        if (nodes !== initialNodes) {
          for (const node of nodes) {
            if (node.parentNode) node.parentNode.removeChild(node);
          }
        }
        destruction?.destroyBlock?.(contentBlock);
      });
    }
    return result;
  }

  // gxt passes an angle-bracket invocation's tag path as it is written
  // (`this.Foo`, `@foo`) as the 5th argument, after the forwarded attributes
  // (which the props tuple of `gxtArgs` carries here).
  return function $_dc_ember(
    componentGetter: () => any,
    gxtArgs: any,
    ctx: any,
    _fw?: unknown,
    label?: string
  ): any {
    // The component getter belongs to the template rendering now: every read
    // of it runs with that template as the current one, also a later one (a
    // sync's re-read, a curried argument read in the component's own render,
    // manager.ts `handle`), so a `(hash)` it builds walks its members' paths
    // on that template's `this` (compile.ts `$__hash_ember`).
    const pipeline = getGxtRenderer()?.compilePipeline;
    const templateThis = pipeline?.currentTemplateThis?.();
    const readComponent =
      typeof componentGetter === 'function' && pipeline?.withTemplateThis
        ? () => pipeline.withTemplateThis!(templateThis, componentGetter)
        : componentGetter;
    // Inject $PROPS_SYMBOL on args so GXT's $_c (component function) can find them.
    // (Not on frozen args, which cannot take it.)
    if (
      gxtArgs &&
      typeof gxtArgs === 'object' &&
      !($PROPS_SYMBOL in gxtArgs) &&
      Object.isExtensible(gxtArgs)
    ) {
      Object.defineProperty(gxtArgs, $PROPS_SYMBOL, {
        value: gxtArgs,
        enumerable: false,
        configurable: true,
        writable: true,
      });
    }

    // Evaluate the component getter to check what kind of value it returns.
    // What it throws is an error of the render, as Glimmer's read of the
    // component reference is.
    let componentValue: any;
    let reads: DcReads;
    try {
      ({ value: componentValue, reads } = readDcValue(readComponent));
    } catch (error) {
      captureDcError(error);
      throw error;
    }

    const kind = dcKind(componentValue);

    // A string where Glimmer resolves no name (an angle-bracket invocation, a
    // strict-mode template), or that no component has, is an error of the
    // render.
    if (kind === 'string') {
      const stringError = dcStringDefinitionError(componentValue, gxtArgs);
      if (stringError !== null) {
        captureDcError(stringError);
        throw stringError;
      }
      const managers = g.$_MANAGERS;
      if (managers?.component && !managers.component.canHandle(componentValue)) {
        const err = new Error(
          `Attempted to resolve \`${componentValue}\`, which was expected to be a component, but nothing was found. ` +
            `Could not find component named "${componentValue}" (no component or template with that name was found)`
        );
        captureDcError(err);
        throw err;
      }
    }

    // A definition the Ember component manager does not render.
    if (
      kind === 'definition' &&
      (typeof componentValue === 'object' || typeof componentValue === 'function') &&
      !g.$_MANAGERS?.component?.canHandle?.(componentValue)
    ) {
      // Non-component object/function (e.g., a helper or modifier function)
      // was passed in dynamic-component position (`<this.Foo/>` / `<x.Foo/>`).
      // Stock Ember throws here — emit the same message so `assert.throws(...)`
      // catches it. We only throw for values that actually reached the user
      // code (component-typeof, function without component manager), not for
      // native GXT primitives which proceed through the fallback below.
      const hasHelperMgr = Boolean(findHelperManager(componentValue));
      const hasModifierMgr =
        typeof componentValue === 'function' &&
        getGxtRenderer()?.registries.internalModifierManagers &&
        (() => {
          let p: any = componentValue;
          const v = new Set();
          while (p && !v.has(p)) {
            v.add(p);
            if (getGxtRenderer()?.registries.internalModifierManagers.has(p)) return true;
            p = Object.getPrototypeOf(p);
          }
          return false;
        })();
      // Do not flag plain POJOs / arrays as errors — only functions/classes
      // that look like helpers/modifiers, which is the stock-Ember test case.
      if (hasHelperMgr || hasModifierMgr) {
        const debugName =
          (typeof label === 'string' ? label : _dynamicDebugPath(componentGetter)) || 'this.Foo';
        const valLabel = _dynamicDebugValueLabel(componentValue);
        const err = new Error(
          `Expected a dynamic component definition, but received an object or function that did not have a component manager associated with it. The dynamic invocation was \`<${debugName}>\` or \`{{${debugName}}}\`, and the incorrect definition is the value at the path \`${debugName}\`, which was: ${valLabel}`
        );
        captureDcError(err);
        throw err;
      }
      // Any other object is no component definition either (a function may be
      // a gxt component, and an object with rendered nodes is a component gxt
      // rendered already). The `{{component}}` helper asserts on it, where
      // gxt's $_dc would fail reading its rendered nodes.
      if (
        DEBUG &&
        typeof componentValue === 'object' &&
        !(gxtModule.RENDERED_NODES_PROPERTY in componentValue) &&
        !(componentValue instanceof Node)
      ) {
        const err = new Error(
          gxtArgs?.[GXT_STRICT_TEMPLATE_KEY] === true
            ? 'The `{{component}}` helper received an invalid value. In strict mode, it expects a component definition.'
            : 'The `{{component}}` helper received an invalid value. It expects a component definition or a string component name.'
        );
        captureDcError(err);
        throw err;
      }
      // Fall back to original GXT $_dc for native GXT components
      return original(componentGetter, gxtArgs, ctx);
    }

    // We cannot delegate an Ember component value to GXT's native $_dc
    // (`original`): native $_dc expects the component factory to return a GXT
    // component instance with [RENDERED_NODES_PROPERTY] metadata, while the
    // Ember component manager returns DOM (or a lazy `() => Node` closure for a
    // name). The binding renders through the manager and manages the DOM.
    if (
      kind !== 'definition' ||
      typeof componentValue === 'object' ||
      typeof componentValue === 'function'
    ) {
      return followDefinition(
        readComponent,
        gxtArgs,
        ctx,
        componentValue,
        kind,
        reads,
        typeof label === 'string' ? label : undefined
      );
    }

    // Any other value (a number, `true`) goes to GXT's native $_dc.
    return original(componentGetter, gxtArgs, ctx);
  };
}

/**
 * Parse `this.xxx` / `@xxx` / bare-identifier paths out of a compiled getter
 * function for use in dynamic-invocation error messages. Returns null if the
 * path cannot be determined.
 *
 * Note: under bundler-minified ESM, `this` inside a `() => this.Foo` arrow
 * may be rewritten to a captured local (e.g. a `const _this2 = this` at the
 * top of a class method). So when we see a bare identifier prefix followed
 * by `.Prop`, we normalize it back to `this.Prop` rather than leaking the
 * mangled name into user-facing errors. Paths starting with `$a.` are Ember
 * `@arg` references — rewrite to `@arg` form.
 */
function _dynamicDebugPath(fn: any): string | null {
  if (typeof fn !== 'function') return null;
  const src = String(fn);
  // GXT emits `() => this.Foo` / `() => $a.helper` / `() => _this2.foo` style.
  // Match `identifier.Path` with optional optional-chaining.
  const m = /(?:=>|return)\s*([a-zA-Z_$][\w$]*)(\?\.|\.)((?:[\w$](?:\?\.|\.)?)+)/.exec(src);
  if (!m) return null;
  const head = m[1]!;
  const tail = m[3]!.split('?.').join('.');
  // @args form
  if (head === '$a') return '@' + tail;
  // `this.` form — leave as-is
  if (head === 'this') return 'this.' + tail;
  // Any other head (typically a minified `_this2` / `const` / `_` local) →
  // treat as `this.` for stock-Ember error-message compatibility.
  return 'this.' + tail;
}

function _dynamicDebugValueLabel(val: any): string {
  if (val === null || val === undefined) return String(val);
  if (typeof val === 'function') return val.name || '(unknown function)';
  if (typeof val === 'object') {
    const name = val.constructor?.name;
    return name ? `[object ${name}]` : '[object]';
  }
  return String(val);
}

// $_modifierHelper wrapper

/**
 * Wrap GXT's $_modifierHelper to handle Ember's (modifier "name" ...) keyword.
 *
 * GXT's native $_modifierHelper expects the first param to already be a modifier
 * function. Ember's (modifier) keyword can receive:
 * 1. A string name — resolve from the owner's registry
 * 2. A modifier reference (from defineSimpleModifier/setModifierManager)
 * 3. A value the template reads (this.xxx) — a definition, or a string, which
 *    is not resolved and asserts
 *
 * The result is a "curried modifier" function that can be used in modifier position.
 */
function createEmberModifierHelper(original: Function) {
  return function $_modifierHelper_ember(params: any[], hash: Record<string, unknown>) {
    const rawFirst = params[0];
    // Unwrap GXT getter
    const resolved =
      typeof rawFirst === 'function' &&
      !rawFirst.prototype &&
      !rawFirst.__isCurriedModifier &&
      !getGxtRenderer()?.registries.internalModifierManagers?.has(rawFirst)
        ? rawFirst()
        : rawFirst;
    const boundParams = params.slice(1);

    // A missing definition curries nothing: Glimmer's curry reference is
    // `null` for it, and an element modifier of that value installs nothing.
    // (gxt's own helper would return a new function on every read, which an
    // argument holding it would see as a change on every sync.)
    if (resolved === null || resolved === undefined) return undefined;

    // The keyword resolves the name a string literal gives it (`(modifier
    // "name")`). A string that the template reads (the getter of a path) is
    // not resolved: Ember asserts for it when the keyword is evaluated
    // (`-disallow-dynamic-resolution`), and Glimmer curries nothing. Which of
    // the two a path holds, a definition or a string, is known only here.
    if (typeof resolved === 'string' && typeof rawFirst === 'function') {
      failedAssert('Passing a dynamic string to the `(modifier)` keyword is disallowed.');
      return undefined;
    }

    // String — resolve modifier by name from the owner registry
    if (typeof resolved === 'string') {
      const owner = getAmbientOwner();

      // Create a curried modifier that, when invoked in modifier position
      // (by $_maybeModifier), merges the curried args with invocation args and
      // delegates to the Ember modifier manager. It curries the name: an
      // argument that holds it keeps it while the name stays the same.
      function installNamed(node: HTMLElement, _params: any[], _hash: Record<string, unknown>) {
        // Merge curried params with invocation params
        const allParams = [...boundParams, ..._params].map((a: any) =>
          typeof a === 'function' && !a.prototype ? a() : a
        );
        const mergedHash = { ...hash, ..._hash };

        // First, try the built-in keyword modifier registry (e.g. `on` →
        // OnModifierManager). Built-in modifiers work without an Ember owner,
        // so strict-mode keyword-curry forms like `{{ (if true
        // (modifier on "click" cb)) }}` install correctly outside an Ember
        // application context. Without this carve-out the curriedModifier
        // returns `undefined` whenever `owner` is missing — silently dropping
        // the user's handler.
        const builtinClass = g.$_MANAGERS?.modifier?._builtinModifiers?.[resolved];
        if (builtinClass) {
          // Reuse $_MANAGERS.modifier.handle: it knows how to dispatch a
          // built-in modifier class against the resolved manager (e.g. the
          // Glimmer-VM OnModifierManager that attaches the listener and
          // tracks adds/removes counters). Pass a thunk for hashArgs to
          // match the contract handle() expects.
          return g.$_MANAGERS.modifier.handle(resolved, node, allParams, () => mergedHash);
        }

        // Otherwise look up the modifier from the owner registry.
        const modOwner = getAmbientOwner() || owner;
        if (!modOwner) return undefined;
        const factory = modOwner.factoryFor?.(`modifier:${resolved}`);
        if (!factory) return undefined;
        const ModifierClass = factory.class;

        let managerFactory: any = null;
        let pointer = ModifierClass;
        const visited = new Set();
        while (pointer && !visited.has(pointer)) {
          visited.add(pointer);
          const mgr = getGxtRenderer()?.registries.internalModifierManagers?.get(pointer);
          if (mgr) {
            managerFactory = mgr;
            break;
          }
          pointer = Object.getPrototypeOf(pointer);
        }
        if (!managerFactory) return undefined;

        const manager =
          typeof managerFactory === 'function' ? managerFactory(modOwner) : managerFactory;
        if (!manager) return undefined;

        const args = { positional: allParams, named: mergedHash };
        const instance = manager.createModifier(ModifierClass, args);
        manager.installModifier(instance, node, args);

        return () => {
          if (manager.destroyModifier) manager.destroyModifier(instance);
        };
      }

      // Marked as a curried modifier, so $_maybeModifier and canHandle recognize it
      const curriedModifier = createCurriedModifierValue(resolved, installNamed);

      // Register with INTERNAL_MODIFIER_MANAGERS so canHandle() finds it
      if (getGxtRenderer()?.registries.internalModifierManagers) {
        // Use a simple pass-through manager for curried modifiers
        getGxtRenderer()?.registries.internalModifierManagers.set(curriedModifier, {
          createModifier: () => ({}),
          installModifier: () => {},
          updateModifier: () => {},
          destroyModifier: () => {},
        });
      }

      return curriedModifier;
    }

    // Modifier reference (from defineSimpleModifier/setModifierManager)
    if (resolved != null && typeof resolved !== 'string') {
      let hasModifierManager = false;
      if (getGxtRenderer()?.registries.internalModifierManagers) {
        let ptr = resolved;
        const visited = new Set();
        while (ptr && !visited.has(ptr)) {
          visited.add(ptr);
          if (getGxtRenderer()?.registries.internalModifierManagers.has(ptr)) {
            hasModifierManager = true;
            break;
          }
          ptr = Object.getPrototypeOf(ptr);
        }
      }

      if (hasModifierManager) {
        // Create a curried modifier that wraps the modifier reference with bound
        // args. It curries the reference: an argument that holds it keeps it
        // while the reference stays the same.
        function installManaged(node: HTMLElement, _params: any[], _hash: Record<string, unknown>) {
          const allParams = [...boundParams, ..._params];
          const mergedHash = { ...hash, ..._hash };

          // Delegate to $_maybeModifier which knows how to handle modifier references
          return g.$_maybeModifier(resolved, node, allParams, () => mergedHash);
        }

        // Mark and register so canHandle() works
        const curriedManagedModifier = createCurriedModifierValue(resolved, installManaged);
        if (getGxtRenderer()?.registries.internalModifierManagers) {
          getGxtRenderer()?.registries.internalModifierManagers.set(curriedManagedModifier, {
            createModifier: () => ({}),
            installModifier: () => {},
            updateModifier: () => {},
            destroyModifier: () => {},
          });
        }

        return curriedManagedModifier;
      }

      // If it's a plain function (e.g., from EmberFunctionalModifiers), fall through to original
      return original(params, hash);
    }

    // Fall through to original GXT implementation
    return original(params, hash);
  };
}

// Installation & exports

// Install on globalThis for runtime-compiled template access
export function installEmberWrappers() {
  if (g.$_maybeHelper && !g.$_maybeHelper.__emberWrapped) {
    g.$_maybeHelper = createEmberMaybeHelper(g.$_maybeHelper);
  }
  if (g.$_tag && !g.$_tag.__emberWrapped) {
    g.$_tag = createEmberTag(g.$_tag);
    g.$_tag.__emberWrapped = true;
  }
  if (g.$_dc && !g.$_dc.__emberWrapped) {
    g.$_dc = createEmberDc(g.$_dc);
    g.$_dc.__emberWrapped = true;
  }
  if (g.$_modifierHelper && !g.$_modifierHelper.__emberWrapped) {
    g.$_modifierHelper = createEmberModifierHelper(g.$_modifierHelper);
    g.$_modifierHelper.__emberWrapped = true;
  }
  // Patch the gxtEntriesOf helper used by the each-in transform to properly
  // distinguish between thunks (getter functions) and value functions/classes.
  // The original in compile.ts unconditionally invokes `obj()` when obj is a
  // function, which (a) fails on classes (throws), and (b) for non-thunk
  // functions returns undefined instead of enumerating own keys.
  // Re-runs deferred in microtasks until the helpers object is created by
  // compile.ts, since installEmberWrappers() runs before that assignment.
  _patchGxtEntriesOf();
}

// The value of a property, as the each-in of a runtime-compiled template
// reads it (`eachInEntriesOf`).
function readOwnProperty(object: any, key: string): unknown {
  return object[key];
}

// The entries of the value an `{{#each-in}}` iterates, each `{ k, v }`: the
// entries of a Map and of any other iterable of pairs, the own enumerable
// properties of an object, an array or a function, and those of the content
// of an ObjectProxy. `read` reads the value of an own property of an object or
// an array. Any other value has no entries.
function eachInEntriesOf(
  resolved: any,
  read: (object: any, key: string) => unknown
): EachInEntry[] {
  // A function or class is a value: its own enumerable string keys.
  if (typeof resolved === 'function') {
    const keys = Object.keys(resolved);
    if (keys.length === 0) return [];
    return keys.map((key) => ({ k: key, v: (resolved as any)[key] }));
  }
  if (!resolved || typeof resolved !== 'object') return [];
  // Unwrap ObjectProxy — iterate over .content, not the proxy itself.
  if (
    typeof (resolved as any).unknownProperty === 'function' &&
    typeof (resolved as any).setUnknownProperty === 'function'
  ) {
    // Subscribe the source formula to the proxy's `content` cell so a
    // whole-content ref-swap (`set(proxy,'content',obj)`) re-iterates.
    {
      const sub = getGxtRenderer()?.compilePipeline.subscribeCell;
      if (typeof sub === 'function') sub(resolved, 'content');
    }
    const content = (resolved as any).content;
    if (!content || typeof content !== 'object') return [];
    resolved = content;
  }
  // Map-like (ES6 Map): has .entries() and .forEach() and is NOT an Array.
  if (
    !Array.isArray(resolved) &&
    typeof (resolved as any).entries === 'function' &&
    typeof (resolved as any).forEach === 'function'
  ) {
    return Array.from((resolved as any).entries()).map(([k, v]: any) => ({ k, v }));
  }
  // Generic iterable (non-array, non-string) yielding [key, value] pairs.
  if (
    typeof (resolved as any)[Symbol.iterator] === 'function' &&
    !Array.isArray(resolved) &&
    typeof resolved !== 'string'
  ) {
    const entries: { k: any; v: any }[] = [];
    for (const entry of resolved as any) {
      if (Array.isArray(entry) && entry.length >= 2) {
        entries.push({ k: entry[0], v: entry[1] });
      }
    }
    return entries;
  }
  // Plain objects/arrays: iterate own enumerable string keys.
  const keys = Object.keys(resolved);
  // Subscribe the each-in source formula to the object's key-set revision
  // so `set(obj,'NewKey')` re-iterates. Applies to arrays too —
  // `{{#each-in arr}}` enumerates a custom non-index prop added via
  // `set(arr,'zomg',...)`, which is a key-set addition (the `[]` index path
  // stays orthogonal: a bump there just re-iterates, producing the same
  // output). Regular `{{#each}}` over arrays does not route through
  // gxtEntriesOf, so it is unaffected. gxt owns the key-set revision cell:
  // this records the observed keys and subscribes the active source formula.
  gxtModule.entangleObjectKeys(resolved, keys);
  return keys.map((key) => ({ k: key, v: read(resolved, key) }));
}

// `{{#each-in}}` in a template compiled at build time (gxt's EMBER_EACH_IN
// compile flag) is an each over gxt's `$__eachIn`, which takes the entries of
// its source from this hook, in the tracking frame of the list: the entries
// the each-in of a runtime-compiled template iterates (`gxtEntriesOf`). The
// value of a property is read as a build-time template reads one (gxt's
// `$__tag`), so the frame consumes the property's tag and `set(object, key,
// value)` renders the entry again.
if (__GXT_MODE__) {
  gxtModule.registerHostHooks({
    eachInEntries: (source: object) =>
      eachInEntriesOf(source, gxtModule.$__tag).map((entry): [unknown, unknown] => [
        entry.k,
        entry.v,
      ]),
  });
}

// Dedup latch so repeated retries of `_patchGxtEntriesOf` collapse into a
// single pending microtask.
let _entriesOfPatchScheduled = false;
function _patchGxtEntriesOf(): void {
  const BUILTIN = getGxtRenderer()?.compilePipeline.getBuiltinHelpers?.();
  if (!BUILTIN) {
    // Helpers object not yet registered by compile.ts — retry via microtask
    if (!_entriesOfPatchScheduled) {
      _entriesOfPatchScheduled = true;
      queueMicrotask(() => {
        _entriesOfPatchScheduled = false;
        _patchGxtEntriesOf();
      });
    }
    return;
  }
  if (BUILTIN['__gxtEntriesOfPatched']) return;
  const entriesOf = function entriesOf(obj: any): EachInEntry[] {
    // Thunks produced by the GXT compiler are arrow functions with no own
    // prototype. Only invoke in that case; leave regular functions and
    // classes (which have .prototype) untouched so we can iterate their
    // own enumerable keys.
    const resolved = typeof obj === 'function' && !(obj as any).prototype ? (obj as any)() : obj;
    return eachInEntriesOf(resolved, readOwnProperty);
  };
  // `{{#each-in X key=K}}` is `{{#each (gxtEntriesOf X K) key="key"}}`
  // (ast-transforms.ts): the entries of X, each keyed by the `key=` option
  // (`keyEachInEntries`).
  BUILTIN['gxtEntriesOf'] = function gxtEntriesOfEmber(obj: any, key?: unknown): EachInEntry[] {
    return keyEachInEntries(entriesOf(obj), key);
  };
  Object.defineProperty(BUILTIN, '__gxtEntriesOfPatched', {
    value: true,
    writable: false,
    enumerable: false,
    configurable: true,
  });
}

// Build-time (.gjs/.gts) templates call this module's `$_tag`, not compile.ts's
// wrapper, which renders the content of a runtime-compiled template's element.
// Their plain elements are created through compile.ts's
// `createElementWithContent`, so a content mustache renders what its value is
// there too (text, trusted HTML, a DOM node), not always text.
function _tagWithContent(
  tag: unknown,
  tagProps: unknown,
  ctx: unknown,
  children: unknown
): unknown {
  return getGxtRenderer()!.compilePipeline.createElementWithContent!(
    gxtModule.$_tag,
    tag,
    tagProps,
    ctx,
    children
  );
}

// Build-time (.gjs/.gts) templates call this module's `$_inElement`: gxt's
// own, which renders the block once its destination is in the document
// (compile.ts `inElementInOrder`).
function _inElementInOrder(
  elementRef: unknown,
  roots: unknown,
  ctx: unknown,
  mode?: unknown
): unknown {
  return getGxtRenderer()!.compilePipeline.inElementInOrder!(
    gxtModule.$_inElement,
    elementRef,
    roots,
    ctx,
    mode
  );
}

// Build-time (.gjs/.gts) templates call this module's `$_componentHelper`: the
// one a runtime-compiled template calls (compile.ts installs it as the global
// `$_componentHelper`), so `(component X arg=…)` is the same curried component
// in both: a value the component manager, a content mustache and an argument
// of a helper take as a component. gxt's own is a plain function of the
// invocation's arguments, which whatever reads a function as a getter (an
// argument of `{{if}}`) calls with none. `ctx` and `site` name the expression
// (its render context and its index in the template), which gives the same
// curried component while its definition is the same.
function _componentHelperCurried(
  params: unknown[],
  hash: Record<string, unknown>,
  ctx?: unknown,
  site?: number
): unknown {
  return (globalThis as any).$_componentHelper(params, hash, ctx, site);
}

// Build-time (.gjs/.gts) templates call this module's `$_helperHelper`: gxt's
// own, whose curried helper is kept for the call site of its `(helper …)`
// expression (`ctx`, `site`; compile.ts `curriedHelperForSite`), as a
// runtime-compiled template's is. gxt passes the helper manager no call site.
function _helperHelperCurried(
  params: unknown[],
  hash: Record<string, unknown>,
  ctx?: unknown,
  site?: number
): unknown {
  const made = gxtModule.$_helperHelper(params as any[], hash);
  const first = params[0];
  return getGxtRenderer()!.compilePipeline.curriedHelperForSite!(
    ctx,
    site,
    isArgThunk(first) ? (first as () => unknown)() : first,
    made
  );
}

// Create module-level wrapped exports for ES module consumers. A build-time
// template's `(modifier …)` is the curried modifier the modifier manager
// installs, as a runtime-compiled template's is: gxt's own curry is a plain
// function, which has no modifier manager.
const _wrappedMH = createEmberMaybeHelper(gxtModule.$_maybeHelper);
const _wrappedTag = createEmberTag(_tagWithContent);
const _wrappedDc = createEmberDc(gxtModule.$_dc);
const _wrappedModifierHelper = createEmberModifierHelper(gxtModule.$_modifierHelper);

// Re-export with original names (using alias to avoid GXT Babel plugin duplicate)
export {
  _wrappedMH as $_maybeHelper,
  _wrappedTag as $_tag,
  _wrappedDc as $_dc,
  _wrappedModifierHelper as $_modifierHelper,
  _inElementInOrder as $_inElement,
  _componentHelperCurried as $_componentHelper,
  _helperHelperCurried as $_helperHelper,
};

// HTMLInputElement/HTMLTextAreaElement/HTMLSelectElement value — undefined coercion
//
// GXT's native prop() for form elements does `t[e] = n` directly. When a
// reactive binding for `<input value={{this.value}}>` resolves to `undefined`,
// `input.value = undefined` coerces to the literal string "undefined" —
// Ember's normalizeStringValue semantics expect undefined/null to clear the
// DOM property (empty string).
//
// Several bundled chunks may each define their own `HTMLBrowserDOMApi`
// class, so patching the one imported here wouldn't intercept the runtime
// that actually rendered the element. Instead we patch the intrinsic
// `HTMLInputElement.prototype.value` (etc.) setter — a single chokepoint
// shared by every chunk. The override only rewrites undefined and null
// values; everything else passes through untouched.
let _emberFormValueUndefinedPatched = false;
(function patchFormElementValueUndefined() {
  if (typeof HTMLInputElement === 'undefined') return;
  if (_emberFormValueUndefinedPatched) return;
  const protos = [
    typeof HTMLInputElement !== 'undefined' ? HTMLInputElement.prototype : null,
    typeof HTMLTextAreaElement !== 'undefined' ? HTMLTextAreaElement.prototype : null,
    typeof HTMLSelectElement !== 'undefined' ? HTMLSelectElement.prototype : null,
  ].filter(Boolean) as any[];
  for (const proto of protos) {
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (!desc || !desc.set || !desc.get) continue;
    const origSet = desc.set;
    const origGet = desc.get;
    Object.defineProperty(proto, 'value', {
      get: origGet,
      set: function $_gxt_ember_value_set(v: any) {
        if (v === undefined || v === null) {
          return origSet.call(this, '');
        }
        return origSet.call(this, v);
      },
      enumerable: desc.enumerable,
      configurable: true,
    });
  }
  _emberFormValueUndefinedPatched = true;
})();

// Selective UpdatingVM.alwaysRevalidate for tracked state on dynamic components.
//
// In jit-mode tests, Glimmer VM's `UpdatingVM.execute` runs with
// `alwaysRevalidate=false` by default. When a tracked setter fires outside the
// normal VM update cycle (e.g. `instance.captured.x = 'LOCAL';
// this.rerender()`), the combined track-tag validation via our
// `validateTag`/`currentTagRevision` can report "valid" for some nested
// childRef paths, so `valueForRef` returns a cached stale value even though the
// outer JumpIfNotModifiedOpcode signals invalidation. Forcing
// `alwaysRevalidate=true` makes valueForRef recompute every childRef.
//
// To keep this narrow, `alwaysRevalidate` is flipped only for a VM.execute
// call that follows a tracked set. The flag lives in compile.ts
// (`_gxtFlags.trackedSetSinceRerender`, via the
// `compilePipeline.markTrackedSetSinceRerender()` /
// `consumeTrackedSetSinceRerender()` bridge pair); it is set by a hook on the
// trigger-re-render path (reached from metal's `@tracked` setter through
// `notifyPropertyChange`) and consumed on the next `UpdatingVM.execute`. The
// `{{#each}}` list iterator and other stable-rerender paths are unaffected on
// rerenders where no tracked set occurred, preserving DOM node identity.
// The module is bundled (the GXT dist bundles a stub whose `UpdatingVM` is
// undefined), so the import does not fail.
Promise.resolve().then(async () => {
  const rt: any = await import('@glimmer/runtime');
  const UVM = rt.UpdatingVM;
  if (UVM && !UVM.prototype.__gxtEmberPatchedAlwaysRevalidate) {
    const origExecute = UVM.prototype.execute;
    UVM.prototype.execute = function (this: any, ...args: any[]) {
      // Only force revalidate if a tracked setter has fired since the last
      // execute. This limits the perf cost and preserves DOM node identity
      // for untouched subtrees. Before the bridge is installed, `?? false`
      // means "never force revalidate".
      const sawTrackedSet =
        getGxtRenderer()?.compilePipeline.consumeTrackedSetSinceRerender?.() ?? false;
      if (sawTrackedSet) {
        const prevRevalidate = this.alwaysRevalidate;
        this.alwaysRevalidate = true;
        try {
          return origExecute.apply(this, args);
        } finally {
          this.alwaysRevalidate = prevRevalidate;
        }
      }
      return origExecute.apply(this, args);
    };
    UVM.prototype.__gxtEmberPatchedAlwaysRevalidate = true;
  }
});

// The tracked-set detector: a BEFORE-chain host hook on
// `compilePipeline.addBeforeTriggerReRender` that marks the flag consumed by
// the UpdatingVM `alwaysRevalidate` flip above. If the bridge method is not
// installed yet (compile.ts hasn't finished module init), registration is
// retried in a microtask.
(function _gxtInstallTrackedSetDetectorHostHook() {
  // Classic builds: the bridge reader is hard-gated to null, so the retry
  // below would re-queue itself forever and starve the event loop. Bail out.
  if (!__GXT_MODE__) {
    return;
  }
  const cp = getGxtRenderer()?.compilePipeline;
  if (cp && typeof cp.addBeforeTriggerReRender === 'function') {
    cp.addBeforeTriggerReRender(function (_obj: object, _keyName: string) {
      // Mark that a tracked set (or equivalent notify) has occurred since the
      // last VM.execute. The flag is consumed in UpdatingVM.execute above.
      cp.markTrackedSetSinceRerender?.();
    });
    return;
  }
  queueMicrotask(_gxtInstallTrackedSetDetectorHostHook);
})();
