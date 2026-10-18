// gxt NATIVE layer — the `$_MANAGERS.helper` slot.
//
// Under NATIVE_FLAGS.EMBER_NATIVE every helper invocation compiles to
//   $_maybeHelper(definition, [args], {named}, ctx, site)
// (literal-or-thunk arguments, the enclosing render context, a per-template
// call-site index) and gxt hands every value this manager claims to `handle`.
//
// One helper INSTANCE per call site instance — keyed on (ctx, site), destroyed
// when gxt destroys `ctx` (the template / block instance holding the call
// site). That is the lifetime of a Glimmer helper reference (created once per
// call site per block, associated with the block). Its value is a native
// `createCache` over the manager's `getValue`: an evaluation of the call site
// whose consumed tags are unchanged returns the cached value without
// re-running the helper (gxt reads each binding twice on create — the helper
// still computes once) and re-consumes those tags into the reading binding
// formula, so it stays subscribed.
//
// Definitions:
//   - a curried helper (`(helper X 1)`): resolved with Glimmer's rules —
//     curried positional first, later named arguments win;
//   - a curried component (`{{comp 1 2}}` where `comp` is a block param or an
//     argument): not a helper — the call site's value is the component with
//     the arguments curried on top;
//   - a component definition (`{{Foo 1 2}}`, `{{this.Foo a=1}}` where the
//     value is a component class, a `<template>` or `templateOnly()`): the
//     same, decided once per call site instance;
//   - a public custom manager (`setHelperManager`, capabilities 3.23; the
//     classic `Helper` class and `helper()` wrapper use it): delegate per owner,
//     `createHelper(definition, args)`, `getValue`, `getDestroyable` destroyed
//     with the call site;
//   - a plain function: the default (function) helper manager (manager-api
//     DEFAULT_HELPER_MANAGER) — positional arguments + the named hash as a
//     trailing argument when non-empty. Driven directly (functionHelperCache):
//     the call site's arguments are read straight into the call, with no
//     manager delegate, no positional args proxy and no owner lookup;
//   - an INTERNAL helper (`(capturedArgs, owner) => Reference`: `hash`,
//     `array`, `concat`, `get`, `fn`, `and`, `or`, classic `unique-id` /
//     `element`): one native reference per argument, the helper called once
//     per call site — or, when the helper has a direct form (`fn`,
//     runtime-helpers.ts `valueForCallSite`), that form's value, with no
//     references at all;
//   - a string: a loose-mode helper NAME (`(foo-bar)`, `attr={{foo-bar}}`, a
//     `{{foo-bar}}` the host resolved to a helper) or an unbound Ember
//     keyword helper gxt does not compile natively (`neq`, `gt`, …; Ember
//     auto-imports them in strict mode): resolved with classic `lookupHelper`
//     (native/resolver.ts) when the call site's instance is created; a miss is
//     Glimmer's "nothing was found" error.
import { DEBUG } from '@glimmer/env';
import {
  $_componentHelper,
  CURRIED_COMPONENT,
  getCurried,
  registerDestructor as gxtRegisterDestructor,
  resolveCurried,
} from '@lifeart/gxt';
import {
  argsProxyFor,
  namedSource,
  shiftLabels,
  thunkOf,
  unwrapArg,
  type ArgLabels,
  type ArgsSource,
} from './args';
import { _hasDestroyableChildren, destroy, isDestroying } from './destroyable';
import {
  DEFAULT_HELPER_MANAGER,
  getInternalHelperManager,
  hasInternalComponentManager,
  CustomHelperManager,
  type HelperDelegate,
} from './manager-api';
import { ownerOfContext } from './managers';
import { createComputeRef, valueForRef, type Reference } from './reference';
import { installedNameResolution, noNameResolution } from './name-resolution';
import { KEYWORD_HELPERS, type InternalHelper } from './runtime-helpers';
import { createCache, getValue, type Cache } from './validator';

/**
 * The helper instance of one call site. It IS the call site's argument source
 * (`ArgsSource`: `positional` / `named` / `labels`, updated per evaluation) —
 * the manager's caches, references and proxies read the arguments through it,
 * so a call site costs one object, not an instance plus a source.
 */
interface HelperInstance extends ArgsSource {
  readonly definition: unknown;
  /**
   * The curried value (`(helper f 1)`) the call site invoked, or `null`. A
   * different curried value is a new invocation, also of the same definition:
   * Glimmer's dynamic helper creates a helper for each value it gets.
   */
  readonly curried: object | null;
  positional: readonly unknown[];
  named: Readonly<Record<string, unknown>>;
  labels?: ArgLabels | undefined;
  /**
   * What the call site evaluates. `null` for an internal helper's direct form,
   * whose value (`value`) is computed once and never changes.
   */
  readonly cache: Cache | null;
  readonly value?: unknown;
  /** What destroying the call site destroys (Ember destroyable), if any. */
  readonly destroyable: object | null;
}

const valueOf = (instance: HelperInstance): unknown =>
  instance.cache === null ? instance.value : getValue(instance.cache);

const hasOwn = Object.prototype.hasOwnProperty;

function hasNamedArgs(named: Readonly<Record<string, unknown>>): boolean {
  for (const key in named) if (hasOwn.call(named, key)) return true;
  return false;
}

/**
 * A plain function helper (Glimmer's FunctionHelperManager, manager-api
 * DEFAULT_HELPER_MANAGER), driven directly: `helper(...positional)`, plus the
 * named arguments object as a trailing argument when the call site passes any
 * named argument (Glimmer: `Object.keys(args.named).length > 0`). Each argument
 * is read inside the cache, so the cache consumes exactly what the call reads.
 * The trailing object is the same named args proxy the manager path passes,
 * created once per call site; no positional proxy, no delegate, and no owner
 * (the default manager does not use it).
 */
function functionHelperCache(helper: (...args: unknown[]) => unknown, source: ArgsSource): Cache {
  let named: Record<string, unknown> | null = null;
  return createCache(
    () => {
      const positional = source.positional;
      const args: unknown[] = [];
      for (let i = 0; i < positional.length; i++) args.push(unwrapArg(positional[i]));
      if (hasNamedArgs(source.named)) {
        named ??= argsProxyFor(source, 'helper').named;
        args.push(named);
      }
      return helper(...args);
    },
    DEBUG &&
      resultLabel(helper.name ? `(helper function ${helper.name})` : '(anonymous helper function)')
  );
}

// DEV: the debugging label of the cache that computes a helper's value — the
// line the backtracking assertion's render stack shows for a tracked value
// the helper read ("first used"), as Glimmer labels a helper's reference.
// `name` is the helper manager's debug name for the definition; a manager
// without `getDebugName` gets no line.
function resultLabel(name: string | undefined): string | undefined {
  return name === undefined ? undefined : `(result of a \`${name}\` helper)`;
}

function describe(value: unknown): string {
  if (typeof value === 'function')
    return (value as { name?: string }).name || '(anonymous function)';
  return String(value);
}

/**
 * The helper instance for one call site. `source` holds the call site's
 * current arguments; it is updated on every evaluation of the call site.
 * `key` is what the call site evaluates (a definition or a helper NAME) — a
 * name resolves here, once per instance (Glimmer resolves a free name once
 * per template + owner). The owner is looked up (a render-tree walk from
 * `ctx`) only for the shapes that use it.
 */
// The reference of one argument of a call site: its label is the argument's
// source path (gxt EMBER_ARG_LABELS, DEBUG builds), when it is a path.
function argumentRef(read: () => unknown, label: string | null | undefined): Reference {
  const ref = createComputeRef(read);
  if (DEBUG && typeof label === 'string') ref.debugLabel = label;
  return ref;
}

// The instance under construction: its `cache` / `value` / `destroyable` are
// set once below; the caches close over the instance as their argument source.
interface PendingInstance extends HelperInstance {
  cache: Cache | null;
  value?: unknown;
  destroyable: object | null;
}

function createInstance(
  key: object | string,
  curried: object | null,
  ctx: unknown,
  positional: readonly unknown[],
  named: Readonly<Record<string, unknown>>,
  labels: ArgLabels | undefined
): HelperInstance {
  let owner: object | undefined;
  let definition: object;
  if (typeof key === 'string') {
    owner = ownerOfContext(ctx);
    definition = resolveHelperName(key, owner);
  } else {
    definition = key;
  }
  const manager = getInternalHelperManager(definition) as
    | CustomHelperManager
    | InternalHelper
    | undefined;
  // Every field in the literal (the `value` slot included), so the object
  // keeps all of them in-object: a field added afterwards would move the
  // instance's properties to a separate backing store.
  const instance: PendingInstance = {
    definition: key,
    curried,
    positional,
    named,
    labels,
    cache: null,
    value: undefined,
    destroyable: null,
  };

  // A component definition invoked with arguments in content position
  // (`{{Foo 1 2}}`, `{{this.Foo a=1}}`; without arguments gxt renders the value
  // itself) is not a helper: Glimmer's append decides by the value, and a
  // component manager comes first. The call site's value is the component
  // with the arguments curried on top, as for a curried component (`handle`),
  // made once per instance: the arguments are the call site's thunks, read
  // when the component renders. Only a value without a helper manager of its
  // own is asked, and not one a curried helper or a helper name stands for:
  // a plain function pays one component-manager lookup when its call site is
  // created, and nothing when it is evaluated.
  if (
    (manager === DEFAULT_HELPER_MANAGER || manager === undefined) &&
    curried === null &&
    typeof key !== 'string' &&
    hasInternalComponentManager(definition)
  ) {
    instance.value = $_componentHelper([thunkOf(definition), ...positional], named, ctx);
    return instance;
  }
  if (manager === DEFAULT_HELPER_MANAGER) {
    instance.cache = functionHelperCache(definition as (...args: unknown[]) => unknown, instance);
    return instance;
  }
  if (typeof manager === 'function' && manager.valueForCallSite !== undefined) {
    instance.value = manager.valueForCallSite(instance);
    return instance;
  }
  if (typeof key !== 'string') owner = ownerOfContext(ctx);

  if (typeof manager === 'function') {
    // Internal helper (Glimmer protocol): one reference per argument over the
    // call site's source (a call site's arity and named keys never change),
    // the helper invoked ONCE per call site.
    // DEBUG: a path argument's reference is labelled with its path, as
    // Glimmer's is (its `fn` assertion names the callback by it).
    const source: ArgsSource = instance;
    const positionalRefs = positional.map((_, i) =>
      argumentRef(() => unwrapArg(source.positional[i]), labels?.positional?.[i])
    );
    const namedRefs: Record<string, Reference> = {};
    for (const key of Object.keys(named)) {
      namedRefs[key] = argumentRef(() => unwrapArg(source.named[key]), labels?.named?.[key]);
    }
    const ref = manager({ positional: positionalRefs, named: namedRefs }, owner);
    instance.cache = createCache(() => valueForRef(ref));
    instance.destroyable = _hasDestroyableChildren(ref) ? ref : null;
    return instance;
  }

  if (manager instanceof CustomHelperManager) {
    const delegate = manager.getDelegateFor(owner) as HelperDelegate;
    const args = argsProxyFor(instance, 'helper');
    const bucket = delegate.createHelper(definition, args);
    instance.cache = delegate.capabilities.hasValue
      ? createCache(
          () => delegate.getValue!(bucket),
          DEBUG && resultLabel(delegate.getDebugName?.(definition))
        )
      : createCache(() => undefined);
    instance.destroyable = delegate.capabilities.hasDestroyable
      ? (delegate.getDestroyable!(bucket) ?? null)
      : null;
    return instance;
  }

  throw new Error(
    DEBUG
      ? `Attempted to use a value as a helper, but it was not an object or function. Helper definitions must be objects or functions with an associated helper manager. The value was: ${describe(definition)}`
      : 'BUG: helper manager expected'
  );
}

// A helper NAME. A loose-mode template resolves it as classic `lookupHelper`
// does (native/by-name.ts, which such a template loads). Without that module
// the only names are the keyword helpers that the gxt compiler passes by name
// in a strict-mode template too.
function resolveHelperName(name: string, owner: object | undefined): object {
  const resolution = installedNameResolution();
  if (resolution !== null) return resolution.helper(owner, name);
  const keyword = Object.prototype.hasOwnProperty.call(KEYWORD_HELPERS, name)
    ? KEYWORD_HELPERS[name]
    : undefined;
  if (keyword === undefined) throw noNameResolution('helper', name);
  return keyword;
}

// ---------------------------------------------------------------- call sites
// A render context's call-site instances, indexed by the compiler's per-template
// call-site index (small consecutive integers): an array, not a Map — a
// `{{#each}}` row context holds a few sites, and a four-slot array is a
// fraction of a Map and its hash table. Pre-sized: an element store that grows
// from empty reserves room for seventeen.
const SITES = new WeakMap<object, (HelperInstance | undefined)[]>();
const SITES_INITIAL_SLOTS = 4;

function destroyInstance(instance: HelperInstance): void {
  const { destroyable } = instance;
  if (destroyable !== null && !isDestroying(destroyable)) destroy(destroyable);
}

function instanceFor(
  ctx: object,
  site: number,
  definition: object | string,
  curried: object | null,
  positional: readonly unknown[],
  named: Readonly<Record<string, unknown>>,
  labels: ArgLabels | undefined
): HelperInstance {
  let sites = SITES.get(ctx);
  if (sites === undefined) {
    sites = new Array<HelperInstance | undefined>(SITES_INITIAL_SLOTS);
    SITES.set(ctx, sites);
    const owned = sites;
    // The call sites live as long as the render context holding them.
    gxtRegisterDestructor(ctx as never, () => {
      SITES.delete(ctx);
      for (const instance of owned) if (instance !== undefined) destroyInstance(instance);
      owned.length = 0;
    });
  }
  let instance = sites[site];
  if (
    instance !== undefined &&
    instance.definition === definition &&
    instance.curried === curried
  ) {
    instance.positional = positional;
    instance.named = named;
    return instance;
  }
  // First evaluation — or a dynamic helper (`{{(this.helper) …}}`) whose
  // definition or curried value changed: a new instance; the outgoing one is
  // destroyed. (A curried value's own arguments may be literals, which no
  // tag tracks: the old instance's cache would keep their old values.)
  if (instance !== undefined) destroyInstance(instance);
  instance = createInstance(definition, curried, ctx, positional, named, labels);
  sites[site] = instance;
  return instance;
}

// ---------------------------------------------------------------- the slot
function canHandle(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  const type = typeof value;
  if (type === 'function' || type === 'string') return true;
  // An object is a helper with a manager, or a component definition
  // (`templateOnly()`) invoked with arguments (createInstance).
  return (
    type === 'object' &&
    (getInternalHelperManager(value as object) !== undefined ||
      hasInternalComponentManager(value as object))
  );
}

function handle(
  value: unknown,
  args: readonly unknown[],
  named: Readonly<Record<string, unknown>> | undefined,
  ctx?: unknown,
  site?: number,
  // gxt EMBER_ARG_LABELS (DEBUG builds): the source paths of the arguments.
  labels?: ArgLabels
): unknown {
  let definition: unknown = value;
  let curried: object | null = null;
  let positional = args;
  let namedArgs = namedSource(named);

  const state = getCurried(value);
  if (state !== undefined) {
    // `{{comp 1 2}}`, `{{@comp 1 2}}`: a curried COMPONENT invoked with
    // arguments in content position (Glimmer's dynamic append decides by the
    // value) is that component with the arguments curried on top, which the
    // content binding renders.
    if (state.kind === CURRIED_COMPONENT) {
      return $_componentHelper([thunkOf(value), ...args], namedArgs, ctx);
    }
    curried = value as object;
    const resolved = resolveCurried(value);
    definition = resolved.definition;
    if (resolved.positional.length > 0) positional = [...resolved.positional, ...args];
    if (resolved.named.length > 0) {
      namedArgs = namedSource(Object.assign({}, ...resolved.named, namedArgs));
    }
    labels = shiftLabels(labels, resolved.positional.length);
  }

  if (definition === null || definition === undefined || definition === '') return undefined;

  if (ctx !== null && typeof ctx === 'object' && typeof site === 'number') {
    return valueOf(
      instanceFor(ctx, site, definition as object | string, curried, positional, namedArgs, labels)
    );
  }
  // No call site to own it (not compiler-emitted): a one-shot invocation.
  const instance = createInstance(
    definition as object | string,
    curried,
    ctx,
    positional,
    namedArgs,
    labels
  );
  try {
    return valueOf(instance);
  } finally {
    destroyInstance(instance);
  }
}

/** The `$_MANAGERS.helper` slot (registered by native/install.ts). */
export const helperManager = {
  canHandle,
  handle: handle as (helper: unknown, params: unknown[], hash: unknown) => unknown,
};
