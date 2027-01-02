// gxt NATIVE layer — arguments that an internal component writes back
// (`@value` of `<Input>` / `<Textarea>`, `@checked` of `<Input>`:
// native/input.ts, native/textarea.ts).
//
// Glimmer hands an internal component one Reference per argument, and the
// reference of a path (`this.name`, `@person.name`, `row.text`, and what such
// a path is handed on as) is updatable: writing it sets the property the path
// ends in. So is the reference of `(get object key)`. Ember's `AbstractInput`
// asks the reference (`isUpdatableRef`) and writes what the user types
// through it (`updateRef`). No other reference is updatable: not a literal,
// and not the result of a helper, of `if` or of a string with a `{{…}}` in
// it, whatever value it has.
//
// gxt compiles an argument to a getter, and nothing says where a write would
// go, or whether the getter is a path. A TRACE of the getter shows both. It
// runs the getter and sees every step that is not plain JavaScript:
//
//   - a property read: under NATIVE_FLAGS.EMBER_PROPERTY_TAGS every member
//     segment of a path goes through gxt's `getProp` host hook;
//   - a helper call: gxt hands every helper to the host helper manager
//     (`$_MANAGERS.helper`), `get` and `concat` among them;
//   - `if` / `unless` / `and` / `or` / `not`: gxt's own, which ask the
//     `toBool` host hook for each operand they test.
//
// For the time of the trace, tracing versions of the two hooks and of the
// helper manager stand in for the ones in place. Steps that run inside
// another step (the reads of a helper's arguments, a read made by a getter of
// the property being read) belong to that step.
//
// THE RULE. The getter is a path, and the property its last step read is
// where a write goes, when
//
//   1. the last step is a property read that ran no other step, and the
//      getter returns what that read returned (`undefined` where it returned
//      `null`: the path goes on, and gxt reads a member of `null` as
//      `undefined` in no step);
//   2. the object of that read is what the step before it returned (the read
//      before it in `this.a.b`, the helper call in `{{#let (helper) as |x|}}`
//      … `x.name`), or there is no step before it;
//   3. the getter still returns what that read returns when the read returns
//      an object made for the trace (the PROBE run), and that read is still
//      its last step.
//
// `(get object key)` as the only step counts as the read of `key` on
// `object`. `(mut path)` as the only step counts as its path: where `mut`
// would write (`sourceOfMut`; native/keywords.ts).
//
// Why this is a path and nothing else. A helper call, or a `toBool`, after
// the read is a later step (1): `{{identity this.a}}`, `{{or this.a this.b}}`.
// `if` asks `toBool` before the read, and a boolean is not the object the
// read reads from (2): `{{if this.c this.a}}`, also when the condition reads
// no property. What gxt runs without a step that the trace sees (`concat`
// of a quoted attribute, `eq`) returns a string or a boolean, which the
// probe is not (3). And a path through an object that is missing stops at
// the read that returned `undefined` or `null`; with the probe in its place
// the path goes on, and its last read is another one (3).
//
// A path that starts at a JavaScript variable of the template's scope
// (`{{state.name}}`) is compiled to a plain member access: the trace sees no
// read, and the argument is read and not written. An argument that a
// component hands on (`@value={{@value}}`) runs the expression of that
// component's caller: for the trace, a read of `args.x` runs the caller's
// expression, whatever the component keeps of its last run (native/args.ts
// `readingCallerExpressions`).
//
// A write traces the getter again, at the time of the write, so it goes
// where the path leads then.
//
// The keyword `mut` sets a path with the same trace (`isMutPath`, `setMut`).
// For `(mut state.name)` the compiler passes the variable and the key, so
// that path is written with no trace.
//
// Imported by the built-in components and by native/keywords.ts only: an app
// that renders none of the components and writes no `mut` has none of this.
import { get as getPath } from '@ember/-internals/metal/lib/property_get';
import { _setProp, set } from '@ember/-internals/metal/lib/property_set';
import { $_MANAGERS, registerHostHooks, registerHostManagers } from '@lifeart/gxt';
import { readingCallerExpressions, unwrapArg } from './args';
import { getProp, toBool } from './host-hooks';
import { getInternalComponentManager, setInternalComponentManager } from './manager-api';
import { createComputeRef, valueForRef, type Reference } from './reference';
import { get } from './runtime-helpers';
import { untrack } from './validator';

/** Where a write goes. */
interface Source {
  object: object;
  key: string;
  /** The key is the path of a `get` helper, which may have dots (`a.b`). */
  path: boolean;
}

interface Trace {
  /** How many steps are running, one inside the other. */
  depth: number;
  /** How many outermost steps have ended. */
  steps: number;
  /** What the last outermost step returned. */
  result: unknown;
  /**
   * The property the last outermost step read, when that step is a read that
   * fits the rule (1, 2); else `null`.
   */
  source: Source | null;
  /** A step ran inside the outermost step that is running. */
  nested: boolean;
  /** The probe run: the read of this property returns `probe`. */
  pretended: Source | null;
  probe: unknown;
}

// The part of gxt's helper manager slot that the trace stands in for.
interface HelperManager {
  canHandle(value: unknown): boolean;
  handle(value: unknown, args: readonly unknown[], ...rest: unknown[]): unknown;
}

// The trace that is running. A getter can start another one (a helper that
// renders an `<Input>`): that one is the current trace until it ends.
let current: Trace | null = null;
// The helper manager that was in place when the outermost trace began.
let helpers: HelperManager | null = null;

// The helpers that are `mut` (native/keywords.ts), and whether their
// arguments are an object and a key (`true`) or a getter of the path.
const MUT = /*#__PURE__*/ new WeakMap<object, boolean>();

/**
 * The helper `definition` is `mut`: a trace takes its call for its path.
 * `ofKey`: its arguments are an object and a key, not a getter of the path.
 */
export function mutable<T extends object>(definition: T, ofKey: boolean): T {
  MUT.set(definition, ofKey);
  return definition;
}

const isObject = (value: unknown): value is object =>
  value !== null && (typeof value === 'object' || typeof value === 'function');

// Where `(mut path)` with the arguments `args` writes now: the property its
// path ends in. The gxt compiler passes the path in one of two forms:
//
//   - an object and a key (`ofKey`): the arguments of `(mut (get object
//     key))`, and for a path that starts at a variable (a block parameter, a
//     `{{#let}}` binding, a variable of the JavaScript scope) the variable
//     and the rest of the path. The key can be a path itself (`a.b`): the
//     property is the last key of it, on the object the keys before it lead
//     to, and none when they lead to no object;
//   - a getter of the path, for a path that starts at `this` or at an
//     argument: the property a trace of the getter finds.
function sourceOfMut(args: readonly unknown[], ofKey: boolean): Source | null {
  if (!ofKey) {
    const path = args[0];
    return typeof path === 'function' ? sourceOf(path as () => unknown) : null;
  }
  let object = unwrapArg(args[0]);
  let key = String(unwrapArg(args[1]));
  const dot = key.lastIndexOf('.');
  if (dot !== -1 && isObject(object)) {
    object = getPath(object, key.slice(0, dot));
    key = key.slice(dot + 1);
  }
  return isObject(object) ? { object, key, path: false } : null;
}

// A step of `trace` begins. Whether it is an outermost step.
function begin(trace: Trace): boolean {
  const outermost = trace.depth === 0;
  trace.nested = !outermost;
  trace.depth++;
  return outermost;
}

// An outermost step of `trace` ended.
function ended(trace: Trace, result: unknown, source: Source | null): void {
  trace.steps++;
  trace.result = result;
  trace.source = source;
}

// Something that is no property read ran in the getter of `trace`.
function ran(trace: Trace, result: unknown): void {
  if (trace.depth === 0) ended(trace, result, null);
  else trace.nested = true;
}

const isPretended = (trace: Trace, object: unknown, key: string): boolean =>
  trace.pretended !== null && trace.pretended.object === object && trace.pretended.key === key;

// gxt's `getProp` host hook during a trace.
function tracedGetProp(object: object, key: string): unknown {
  const trace = current as Trace;
  const outermost = begin(trace);
  const chained = outermost && (trace.steps === 0 || trace.result === object);
  let result: unknown;
  try {
    result = outermost && isPretended(trace, object, key) ? trace.probe : getProp(object, key);
  } finally {
    trace.depth--;
  }
  if (outermost) {
    ended(trace, result, chained && !trace.nested ? { object, key, path: false } : null);
  }
  return result;
}

// gxt's `toBool` host hook during a trace.
function tracedToBool(value: unknown): boolean {
  const result = toBool(value);
  ran(current as Trace, result);
  return result;
}

// gxt's helper manager during a trace.
const tracedHelpers: HelperManager = {
  canHandle(value: unknown): boolean {
    return (helpers as HelperManager).canHandle(value);
  },

  handle(value: unknown, args: readonly unknown[], ...rest: unknown[]): unknown {
    const trace = current as Trace;
    const outermost = begin(trace);
    let source: Source | null = null;
    let result: unknown;
    try {
      // `(get object key)`, alone in the getter: Glimmer's reference for it
      // writes `key` (a path) on `object`. A helper named `get` is this one
      // (native/resolver.ts `lookupHelper`).
      if (outermost && trace.steps === 0 && (value === get || value === 'get')) {
        const object = unwrapArg(args[0]);
        if (isObject(object)) source = { object, key: String(unwrapArg(args[1])), path: true };
      } else if (outermost && trace.steps === 0 && isObject(value)) {
        // `(mut path)`, alone in the getter: Glimmer's reference for it writes
        // where the reference of `path` does.
        const ofKey = MUT.get(value);
        if (ofKey !== undefined) source = sourceOfMut(args, ofKey);
      }
      result =
        source !== null && isPretended(trace, source.object, source.key)
          ? trace.probe
          : (helpers as HelperManager).handle(value, args, ...rest);
    } finally {
      trace.depth--;
    }
    if (outermost) ended(trace, result, source);
    return result;
  },
};

// Run the getter `read` as a trace: the property its last step read, when the
// steps fit the rule (1, 2) and `read` returned what that read did. With
// `pretended`, the read of that property returns `probe`.
function trace(read: () => unknown, pretended: Source | null, probe: unknown): Source | null {
  const outer = current;
  const own: Trace = {
    depth: 0,
    steps: 0,
    result: undefined,
    source: null,
    nested: false,
    pretended,
    probe,
  };
  if (outer === null) {
    // gxt has no way to read a registered hook. The two hooks are the ones
    // native/install.ts registers (host-hooks.ts `getProp`, `toBool`), which
    // go back in place below; the helper manager is read off gxt's slot.
    helpers = $_MANAGERS.helper as unknown as HelperManager;
    registerHostManagers({ helper: tracedHelpers as never });
    registerHostHooks({ getProp: tracedGetProp, toBool: tracedToBool });
  } else {
    // What starts a trace inside a getter is no step of a path.
    ran(outer, undefined);
  }
  current = own;
  let result: unknown;
  try {
    // Untracked: the read is for the source, and whoever renders now does not
    // depend on it.
    result = untrack(() => readingCallerExpressions(read));
  } finally {
    current = outer;
    if (outer === null) {
      registerHostHooks({ getProp, toBool });
      registerHostManagers({ helper: helpers as never });
      helpers = null;
    }
  }
  if (own.source === null) return null;
  // The getter returns what the last read did, or `undefined` where that read
  // returned `null`: gxt reads a member of `null` as `undefined`, in no step.
  const stopped = own.result === null && result === undefined;
  return stopped || Object.is(own.result, result) ? own.source : null;
}

/**
 * The property the getter `read` takes its value from, when the getter is a
 * path (the rule above); else `null`.
 */
function sourceOf(read: () => unknown): Source | null {
  const source = trace(read, null, undefined);
  if (source === null) return null;
  // The probe: an object that no other code has, so a getter that returns it
  // returns what the read gave it, and gxt's own string and boolean results
  // are not it. Only code that runs after the last step gets it, and that is
  // gxt's: every helper is a step.
  const probed = trace(read, source, {});
  return probed !== null && probed.object === source.object && probed.key === source.key
    ? source
    : null;
}

// Whether the getter `read` is a path, also one that leads through an object
// that is missing now (its last read is another one once the probe stands in
// for that object, and it is still a read).
function isPath(read: () => unknown): boolean {
  const source = trace(read, null, undefined);
  return source !== null && trace(read, source, {}) !== null;
}

// Set the property `source` to `value`; nothing without one.
function setSource(source: Source | null, value: unknown): void {
  if (source === null) return;
  if (source.path) set(source.object, source.key, value);
  else _setProp(source.object, source.key, value);
}

// Set the property `read` takes its value from to `value`.
function write(read: () => unknown, value: unknown): void {
  setSource(sourceOf(read), value);
}

/**
 * Whether `(mut path)` with the arguments `args` (literals and getters, as a
 * call site has them; `ofKey` as for `mutable`) was given a path: Glimmer's
 * `mut` takes nothing else. An object and a key are a path.
 */
export function isMutPath(args: readonly unknown[], ofKey: boolean): boolean {
  if (ofKey) return true;
  const path = args[0];
  return typeof path === 'function' && isPath(path as () => unknown);
}

/**
 * Set the property the path of `(mut path)` ends in to `value`, where the
 * path leads at the time of the call. Nothing is set when it leads through an
 * object that is missing, as Glimmer's reference of such a path sets nothing.
 */
export function setMut(args: readonly unknown[], ofKey: boolean, value: unknown): void {
  setSource(
    untrack(() => sourceOfMut(args, ofKey)),
    value
  );
}

// The reference of an argument as Glimmer captures it: updatable for a path,
// constant for a literal, else as it is.
function settable(reference: Reference): Reference {
  const read = reference.compute;
  if (read === null) return reference;
  if (sourceOf(read) === null) {
    // A reference that consumes nothing when it is read is constant from
    // then on (native/reference.ts), as the reference of a literal is.
    untrack(() => valueForRef(reference));
    return reference;
  }
  return createComputeRef(read, (value: unknown) => write(read, value));
}

interface CapturedArguments {
  named: Record<string, Reference>;
  positional: Reference[];
}

// The part of Glimmer's InternalComponentManager that the native component
// manager calls (native/managers.ts).
interface InternalManager {
  create(
    owner: object,
    definition: object,
    args: { capture(): CapturedArguments },
    env: null,
    dynamicScope: null,
    caller: Reference
  ): object;
  getSelf(instance: object): Reference;
  getDestroyable(instance: object): object | null;
}

// The manager of `definition`, which creates its component with updatable
// references for the arguments `names`.
class SettableArgumentsManager implements InternalManager {
  constructor(
    private manager: InternalManager,
    private definition: object,
    private names: readonly string[]
  ) {}

  create(
    owner: object,
    _definition: object,
    args: { capture(): CapturedArguments },
    env: null,
    dynamicScope: null,
    caller: Reference
  ): object {
    const captured = args.capture();
    for (const name of this.names) {
      const reference = captured.named[name];
      if (reference !== undefined) captured.named[name] = settable(reference);
    }
    return this.manager.create(
      owner,
      this.definition,
      { capture: () => captured },
      env,
      dynamicScope,
      caller
    );
  }

  getSelf(instance: object): Reference {
    return this.manager.getSelf(instance);
  }

  getDestroyable(instance: object): object | null {
    return this.manager.getDestroyable(instance);
  }
}

/**
 * The internal component `definition` as a definition whose arguments `names`
 * are updatable references when they are paths. It inherits from
 * `definition`: its name and its template are that one's, and its manager is
 * its own.
 */
export function withSettableArguments<T extends object>(
  definition: T,
  names: readonly string[]
): T {
  return setInternalComponentManager(
    new SettableArgumentsManager(
      getInternalComponentManager(definition) as InternalManager,
      definition,
      names
    ),
    Object.create(definition) as T
  );
}
