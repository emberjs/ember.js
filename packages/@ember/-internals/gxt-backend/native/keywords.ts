// gxt NATIVE layer — the keywords `mut`, `readonly` and `unbound` (Ember's
// BUILTIN_KEYWORD_HELPERS: a template has them without an import).
//
// Nothing registers them by name, so an app whose templates use none of them
// has none of this code. Under NATIVE_FLAGS.EMBER_KEYWORDS the gxt compiler
// lowers a free keyword to a call of one of the helpers below, by its name:
// a module compiled at build time imports the ones it calls from this module
// (the compiler's `keywordRuntime`, scripts/gxt-alias-map.mjs), and the
// runtime compiler binds them (native/runtime-compile.ts).
//
// `(mut path)` is, in Glimmer, a reference that reads the path and that `fn`
// invokes to set it. Here the two are two helpers, and the compiler picks one
// by where the keyword stands:
//
//   - the function that sets the path, where `(mut path)` is the first
//     argument of `fn` (`{{on "click" (fn (mut this.isOpen) true)}}`): it sets
//     the path to its first argument, and is the same function for as long as
//     its call site lives;
//   - the value of the path, anywhere else, as `{{@value}}` shows it in a
//     component that was given `@value={{mut this.name}}`. What follows an
//     argument to the property it comes from (`<Input @value={{mut …}}>`,
//     `(fn (mut @value) …)` in that component) takes this helper's call for
//     its path.
//
// The compiler passes the path in one of two forms, each with its pair of
// helpers:
//
//   - a getter of the path (and the path's text), for a path that starts at
//     `this` or at an argument, and for what is no path (`$_mut`, `$_set`);
//   - an object and a key, for `(mut (get object key))` and for a path that
//     starts at a variable — a block parameter, a `{{#let}}` binding, a
//     variable of the JavaScript scope (`$_mutGet`, `$_setGet`).
//
// Where a write goes is what settable-arguments.ts finds: the property the
// path ends in, also through the arguments a component was given, and only
// for a path.
import { assert } from '@ember/debug';
import { DEBUG } from '@glimmer/env';
import { NO_NAMED, thunkOf, unwrapArg, type ArgsSource } from './args';
import { getInternalHelperManager, setInternalHelperManager } from './manager-api';
import {
  createComputeRef,
  createUnboundRef,
  UNDEFINED_REFERENCE,
  valueForRef,
  type Reference,
} from './reference';
import { get, type CapturedArguments, type InternalHelper } from './runtime-helpers';
import { isMutPath, mutable, setMut } from './settable-arguments';
import { untrack } from './validator';

// An internal helper (runtime-helpers.ts `internalHelper`): `helper` for a
// caller that has references, `valueForCallSite` for a compiled call site.
function keyword(
  helper: InternalHelper,
  valueForCallSite?: (source: ArgsSource) => unknown
): object {
  if (valueForCallSite !== undefined) helper.valueForCallSite = valueForCallSite;
  return setInternalHelperManager(helper, {});
}

// The arguments of a call as a call site has them (literals and getters),
// for a caller that has references.
const argsOf = (positional: Reference[]): unknown[] =>
  positional.map((reference) => reference.compute ?? thunkOf(reference.value));

// Glimmer's assertion of `mut`.
function assertPath(args: readonly unknown[], ofKey: boolean): void {
  assert('You can only pass a path to mut', isMutPath(args, ofKey));
}

/**
 * `(mut path)` read as a value, for a getter of the path: the value of the
 * path. A call of it is the path for what writes an argument back
 * (settable-arguments.ts `mutable`).
 */
export const $_mut = /*#__PURE__*/ mutable(
  /*#__PURE__*/ keyword(({ positional }: CapturedArguments) => {
    if (DEBUG) assertPath(argsOf(positional), false);
    return positional[0] ?? UNDEFINED_REFERENCE;
  }),
  false
);

/**
 * `(mut path)` read as a value, for an object and a key: what the `get`
 * helper reads for them.
 */
export const $_mutGet = /*#__PURE__*/ mutable(
  /*#__PURE__*/ setInternalHelperManager(/*#__PURE__*/ getInternalHelperManager(get), {}),
  true
);

// The function `fn` calls for `(mut path)`: it sets the path to its first
// argument (Glimmer's `fn` updates an invokable reference with the first of
// the arguments it has). It reads the call site's arguments when it is
// called, so it writes where the path leads then.
const setterFor =
  (ofKey: boolean) =>
  (source: ArgsSource): ((value: unknown) => void) => {
    if (DEBUG) assertPath(source.positional, ofKey);
    // a regular function: never mistaken for a compiler getter by gxt
    return function mut(value: unknown): void {
      setMut(source.positional, ofKey, value);
    };
  };

// `(mut path)` as the first argument of `fn`: the function that sets the path.
function setter(ofKey: boolean): object {
  const forCallSite = setterFor(ofKey);
  return keyword(({ positional }: CapturedArguments) => {
    const set = forCallSite({ positional: argsOf(positional), named: NO_NAMED });
    return createComputeRef(() => set);
  }, forCallSite);
}

/** The function that sets the path, for a getter of the path. */
export const $_set = /*#__PURE__*/ setter(false);

/** The function that sets the path, for an object and a key. */
export const $_setGet = /*#__PURE__*/ setter(true);

/**
 * `(readonly value)`: the value. A component that writes an argument back
 * (`<Input>`) does not write this one: it is no path.
 */
export const $_readonly = /*#__PURE__*/ keyword(
  ({ positional }: CapturedArguments) => positional[0] ?? UNDEFINED_REFERENCE
);

// Glimmer's assertion of `unbound`.
function assertOneArgument(positional: number, named: object): void {
  assert(
    'unbound helper cannot be called with multiple params or hash params',
    positional === 1 && Object.keys(named).length === 0
  );
}

// `value` as `unbound` hands it on. Glimmer reads a member of an unbound
// value once (a child of an unbound reference is a snapshot). What `(hash …)`
// makes is a plain object whose members are getters that read their values
// when they are read (gxt's `$__hash`, and the `hash` of runtime-helpers.ts):
// its members are read here, once, into a plain object. Any other value is
// handed on as it is.
function snapshot(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  const members = Object.getOwnPropertyDescriptors(value);
  const keys = Object.keys(members);
  if (keys.length === 0 || keys.some((key) => members[key]!.get === undefined)) return value;
  const read: Record<string, unknown> = {};
  for (const key of keys) read[key] = snapshot((value as Record<string, unknown>)[key]);
  return read;
}

// The value a call site of `unbound` has for as long as it lives: what its
// argument is when the call site is created. Whoever renders it does not
// follow what the argument read.
function unboundFor(source: ArgsSource): unknown {
  if (DEBUG) assertOneArgument(source.positional.length, source.named);
  return untrack(() => snapshot(unwrapArg(source.positional[0])));
}

/** `(unbound value)`: the value as it is first read, and no update. */
export const $_unbound = /*#__PURE__*/ keyword(({ positional, named }: CapturedArguments) => {
  if (DEBUG) assertOneArgument(positional.length, named);
  const reference = positional[0] ?? UNDEFINED_REFERENCE;
  return createUnboundRef(
    untrack(() => snapshot(valueForRef(reference))),
    DEBUG && '(result of an `unbound` helper)'
  );
}, unboundFor);
