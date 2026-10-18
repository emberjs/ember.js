// gxt NATIVE layer — the argument objects handed to helper and modifier
// managers (Glimmer `argsProxyFor`, `@glimmer/manager/lib/util/args-proxy`),
// and the named arguments of a component (`cachedNamedArgs`, at the end).
//
// Under NATIVE_FLAGS.EMBER_NATIVE the gxt compiler emits every helper /
// modifier / curry argument as a primitive LITERAL or a zero-arg THUNK (gxt
// `buildNativeArg`), so unwrapping is exact: a function argument is a thunk,
// called once. The proxies read a MUTABLE source — a per-call-site helper keeps
// its proxies while each evaluation of the call site hands it the current
// thunks — and they read lazily, so whatever tracking frame is active when a
// manager reads an argument (a helper's cache, a modifier's install/update
// frame, a binding formula) subscribes to exactly the arguments it reads.
import { DEBUG } from '@glimmer/env';
import {
  type Revision,
  type Tag,
  CONSTANT_TAG,
  beginCacheFrame,
  consumeTag,
  endCacheFrame,
  isTracking,
  validateTag,
  valueForTag,
} from './validator';

const hasOwn = Object.prototype.hasOwnProperty;

/**
 * The source text of a call site's path arguments (gxt's EMBER_ARG_LABELS
 * compile flag, on in DEBUG builds): `positional[i]` for the i-th argument
 * (`null` when it is not a path), `named[key]` for a named one. They are the
 * debug labels of the argument references, as Glimmer labels a path
 * reference with its path (`this.foo`).
 */
export interface ArgLabels {
  readonly positional?: readonly (string | null)[];
  readonly named?: Readonly<Record<string, string>>;
}

/** The current arguments of one call site (literal-or-thunk values). */
export interface ArgsSource {
  positional: readonly unknown[];
  /** `NO_NAMED` when the call site passes no named argument. */
  named: Readonly<Record<string, unknown>>;
  /** The call site's argument labels (DEBUG builds). */
  labels?: ArgLabels | undefined;
}

/** The named arguments of a call site that passes none: one frozen object. */
export const NO_NAMED: Readonly<Record<string, unknown>> = Object.freeze({});

/**
 * A call site's named arguments as its `ArgsSource` keeps them: `NO_NAMED`
 * when there are none. The compiler passes a fresh `{}` on every evaluation
 * of a call site without named arguments, and a helper instance or a modifier
 * keeps its source for as long as it lives.
 */
export function namedSource(
  named: Readonly<Record<string, unknown>> | undefined
): Readonly<Record<string, unknown>> {
  if (named === undefined) return NO_NAMED;
  for (const key in named) if (hasOwn.call(named, key)) return named;
  return NO_NAMED;
}

/**
 * The labels of a call site whose curried value supplies `curried` leading
 * positional arguments: those have no label at this call site.
 */
export function shiftLabels(labels: ArgLabels | undefined, curried: number): ArgLabels | undefined {
  if (labels === undefined || curried === 0 || labels.positional === undefined) return labels;
  return {
    positional: [...new Array<null>(curried).fill(null), ...labels.positional],
    named: labels.named,
  };
}

export interface Arguments {
  positional: readonly unknown[];
  named: Record<string, unknown>;
}

/** Read one literal-or-thunk argument. */
export function unwrapArg(value: unknown): unknown {
  return typeof value === 'function' ? (value as () => unknown)() : value;
}

const same = <T>(value: T): T => value;

/**
 * `value` as a thunk argument (what `unwrapArg` reads): a bound function, not
 * `() => value`. A function that contains a closure over one of its own
 * variables allocates a scope object for them every time it is called,
 * whether or not that call creates the closure, and what the call creates
 * keeps the scope. A manager's `handle` is called for every evaluation of a
 * call site and for every component invocation.
 */
export function thunkOf(value: unknown): () => unknown {
  return same.bind(null, value) as () => unknown;
}

function convertToInt(prop: PropertyKey): number | null {
  if (typeof prop === 'symbol') return null;
  const num = Number(prop);
  if (isNaN(num)) return null;
  return num % 1 === 0 ? num : null;
}

class NamedArgsHandler implements ProxyHandler<object> {
  declare set?: (target: object, prop: PropertyKey) => boolean;
  constructor(private source: ArgsSource) {}

  get(_target: object, prop: PropertyKey): unknown {
    const named = this.source.named;
    if (typeof prop === 'string' && hasOwn.call(named, prop)) return unwrapArg(named[prop]);
    return undefined;
  }

  has(_target: object, prop: PropertyKey): boolean {
    return typeof prop === 'string' && hasOwn.call(this.source.named, prop);
  }

  ownKeys(): string[] {
    return Object.keys(this.source.named);
  }

  getOwnPropertyDescriptor(_target: object, prop: PropertyKey): PropertyDescriptor | undefined {
    if (typeof prop !== 'string' || !hasOwn.call(this.source.named, prop)) {
      if (DEBUG) {
        throw new Error(
          `args proxies do not have real property descriptors, so you should never need to call getOwnPropertyDescriptor yourself. This code exists for enumerability, such as in for-in loops and Object.keys(). Attempted to get the descriptor for \`${String(prop)}\``
        );
      }
      return undefined;
    }
    return { enumerable: true, configurable: true };
  }
}

class PositionalArgsHandler implements ProxyHandler<unknown[]> {
  declare set?: (target: unknown[], prop: PropertyKey) => boolean;
  declare ownKeys?: (target: unknown[]) => string[];
  constructor(
    private source: ArgsSource,
    /**
     * A component's positional arguments can be the source of an `{{#each}}`.
     * gxt's list reads its source's `length` inside the list's tracking frame
     * and the items outside it, where Glimmer's iterator reads the items in
     * the frame: reading `length` in a frame reads every argument, so the list
     * follows them.
     */
    private iterable: boolean
  ) {}

  get(target: unknown[], prop: PropertyKey): unknown {
    const positional = this.source.positional;
    if (prop === 'length') {
      if (this.iterable && isTracking()) positional.forEach(unwrapArg);
      return positional.length;
    }
    const index = convertToInt(prop);
    if (index !== null) {
      return index >= 0 && index < positional.length ? unwrapArg(positional[index]) : undefined;
    }
    return (target as unknown as Record<PropertyKey, unknown>)[prop];
  }

  has(_target: unknown[], prop: PropertyKey): boolean {
    const index = convertToInt(prop);
    return index !== null && index >= 0 && index < this.source.positional.length;
  }
}

function setHandler(_target: unknown, prop: PropertyKey): never {
  throw new Error(
    `You attempted to set ${String(prop)} on the arguments of a component, helper, or modifier. Arguments are immutable and cannot be updated directly; they always represent the values that are passed down. If you want to set default values, you should use a getter and local tracked state instead.`
  );
}

/** Lazy `{ positional, named }` over a (mutable) argument source. */
export function argsProxyFor(
  source: ArgsSource,
  type: 'helper' | 'modifier' | 'component'
): Arguments {
  const namedHandler = new NamedArgsHandler(source);
  const positionalHandler = new PositionalArgsHandler(source, type === 'component');
  if (DEBUG) {
    namedHandler.set = setHandler;
    positionalHandler.set = setHandler;
    positionalHandler.ownKeys = (): never => {
      throw new Error(
        `Object.keys() was called on the positional arguments array for a ${type}, which is not supported. This function is a low-level function that should not need to be called for positional argument arrays. You may be attempting to iterate over the array using for...in instead of for...of.`
      );
    };
  }
  return {
    named: new Proxy(Object.create(null) as object, namedHandler) as Record<string, unknown>,
    positional: new Proxy([] as unknown[], positionalHandler),
  };
}

// ---------------------------------------------------------------- component
// What one component invocation keeps of its named arguments: gxt's args
// object and, once the component reads an argument, what a cache holds for
// each argument read (validator.ts `getValue`) — the value the caller's
// expression gave, the tag of what the expression consumed and that tag's
// revision then. `entries` holds them flat, four slots per argument in the
// order of the first reads (`name, value, tag, snapshot`), so an argument
// costs four array slots: no cache object, no function and no map entry of
// its own. A free entry's name is `undefined`.
interface ComponentArgs {
  readonly source: Record<PropertyKey, unknown>;
  entries: unknown[] | undefined;
}

const VALUE = 1;
const TAG = 2;
const SNAPSHOT = 3;
const ENTRY = 4;

// `entries` with twice the room, the entries read so far in their places.
function grow(entries: unknown[]): unknown[] {
  const length = entries.length;
  const next = new Array<unknown>(length * 2);
  for (let i = 0; i < length; i++) next[i] = entries[i];
  return next.fill(undefined, length);
}

// Run the caller's expression of the argument at `at` in a frame (validator.ts
// `beginCacheFrame`: one of its own, or the reader's) and keep what it gave,
// as `getValue` does for a cache: the frame's tag and its revision are kept
// when the expression throws too, and the reader consumes the tag either way.
function evaluate(target: ComponentArgs, at: number, name: string): unknown {
  const previous = target.entries![at + TAG] as Tag | undefined;
  let value: unknown;
  const reader = beginCacheFrame();
  try {
    value = target.source[name];
    // `target.entries` is read again from here on: an expression that reads
    // another argument of this invocation for the first time can grow it.
    target.entries![at + VALUE] = value;
  } finally {
    const tag = endCacheFrame(reader, previous);
    const entries = target.entries!;
    entries[at + TAG] = tag;
    entries[at + SNAPSHOT] = valueForTag(tag);
  }
  return value;
}

// One handler for every invocation: the state is the proxy's target, so an
// invocation has no handler of its own. The target is that plain object and
// not gxt's args object, which is a Proxy itself in a production build: the
// engine checks every value a `get` trap returns against the target. The
// traps answer `in`, own keys and descriptors from gxt's object.
const COMPONENT_ARGS_HANDLER: ProxyHandler<ComponentArgs> = {
  get(target: ComponentArgs, prop: PropertyKey): unknown {
    const source = target.source;
    // gxt's own keys (slots, forwarded attributes)
    if (typeof prop !== 'string') return source[prop];
    let entries = target.entries;
    let at = 0;
    if (entries !== undefined) {
      for (const length = entries.length; at < length; at += ENTRY) {
        const name = entries[at];
        if (name === prop) {
          const tag = entries[at + TAG] as Tag | undefined;
          // An expression that consumed nothing never runs again, and a
          // reader has nothing to follow.
          if (tag === CONSTANT_TAG) return entries[at + VALUE];
          if (tag !== undefined && validateTag(tag, entries[at + SNAPSHOT] as Revision)) {
            consumeTag(tag);
            return entries[at + VALUE];
          }
          return evaluate(target, at, prop);
        }
        if (name === undefined) break;
      }
    }
    // The first read of `prop`. An absent argument gets no entry.
    if (!(prop in source)) return source[prop];
    if (entries === undefined) {
      // room for two arguments
      target.entries = [prop, undefined, undefined, 0, undefined, undefined, undefined, undefined];
    } else {
      if (at === entries.length) target.entries = entries = grow(entries);
      entries[at] = prop;
    }
    return evaluate(target, at, prop);
  },

  set(target: ComponentArgs, prop: PropertyKey, value: unknown): boolean {
    // gxt's args object refuses the write, as it does for a template-only
    // component.
    return Reflect.set(target.source, prop, value);
  },

  has(target: ComponentArgs, prop: PropertyKey): boolean {
    return prop in target.source;
  },

  ownKeys(target: ComponentArgs): (string | symbol)[] {
    return Reflect.ownKeys(target.source);
  },

  getOwnPropertyDescriptor(
    target: ComponentArgs,
    prop: PropertyKey
  ): PropertyDescriptor | undefined {
    const descriptor = Reflect.getOwnPropertyDescriptor(target.source, prop);
    // A proxy may report a property its target does not have only as
    // configurable.
    if (descriptor !== undefined) descriptor.configurable = true;
    return descriptor;
  },

  // The target is the state above: frozen, it could keep no argument.
  preventExtensions(): boolean {
    return false;
  },
};

/**
 * Run `read` with every component argument read from its caller's expression:
 * for the time of the call, a read of `args.x` runs the expression, whatever
 * the invocation keeps of its last run. A caller that follows an argument to
 * the property it comes from (settable-arguments.ts) reads it this way, so
 * that an argument a component hands on (`@value={{@value}}`) leads to the
 * expression of the component's own caller.
 */
export function readingCallerExpressions<T>(read: () => T): T {
  const get = COMPONENT_ARGS_HANDLER.get;
  COMPONENT_ARGS_HANDLER.get = (target, prop) => target.source[prop];
  try {
    return read();
  } finally {
    COMPONENT_ARGS_HANDLER.get = get;
  }
}

/**
 * The named arguments of one component invocation as its manager and its
 * template read them, over gxt's args object `source` (whose keys, `in` and
 * slot / forwarded-attribute symbols it keeps): each argument is read as
 * through a cache, as Glimmer captures a component's arguments as references.
 * gxt's args object evaluates the caller's expression on every read; here it
 * runs once per change of the tags it consumed, however often the component
 * reads `args.x`, and each reader subscribes to those tags.
 */
export function cachedNamedArgs(source: object): object {
  return new Proxy<ComponentArgs>(
    { source: source as Record<PropertyKey, unknown>, entries: undefined },
    COMPONENT_ARGS_HANDLER
  );
}
