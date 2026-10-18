// gxt NATIVE layer — Glimmer content semantics gxt asks the host about
// (registered as gxt host hooks by native/install.ts):
//
//   classifyContent  what a content-position `{{value}}` IS: trusted HTML
//                    (SafeString — Glimmer's `isSafeString`: a `toHTML`
//                    method), a component (a definition with a component
//                    manager, `templateOnly()`, a curried component) or a
//                    helper (an explicit helper manager, a curried helper).
//                    Text and DOM nodes gxt recognizes itself; plain functions
//                    keep gxt's call semantics.
//   eachInEntries    `{{#each-in}}` entries with Glimmer's `toEachInIterator`
//                    rules (utils/iterator.ts): arrays / plain objects by own
//                    keys (consuming each key's tag + an array value's `[]`
//                    tag), native iterables of pairs (Maps), forEach-ables —
//                    plus the object tag (`-each-in` helper parity:
//                    `set(obj, 'newKey', v)` re-iterates).
//   assert           gxt's host-parity runtime checks (in-element destination /
//                    insertBefore) through `@ember/debug`.
//   consumeEachSource  the `[]` tag of an `{{#each}}` source, as classic's
//                    `(-track-array)` consumes it (below).
import { assert } from '@ember/debug';
import { get, tagForObject, tagForProperty } from '@ember/-internals/metal';
import { isProxy } from '@ember/-internals/utils';
import { consumeTag, isTracking, tagFor } from '@glimmer/validator';
import { CURRIED_COMPONENT, CURRIED_HELPER, getCurried } from '@lifeart/gxt';
import { getInternalComponentManager, hasInternalHelperManager } from './manager-api';
import { TemplateOnlyComponentDefinition } from './template-only';

export function classifyContent(value: unknown): 'html' | 'component' | 'helper' | undefined {
  if (value === null || value === undefined) return undefined;
  const type = typeof value;
  if (type !== 'object' && type !== 'function') return undefined;
  if (typeof (value as { toHTML?: unknown }).toHTML === 'function') return 'html';
  const curried = getCurried(value);
  if (curried !== undefined) {
    if (curried.kind === CURRIED_COMPONENT) return 'component';
    if (curried.kind === CURRIED_HELPER) return 'helper';
    return undefined;
  }
  if (value instanceof TemplateOnlyComponentDefinition) return 'component';
  if (getInternalComponentManager(value as object) !== undefined) return 'component';
  if (hasInternalHelperManager(value as object)) return 'helper';
  return undefined;
}

type Pair = [unknown, unknown];

function fromIndexable(obj: Record<string, unknown>): Pair[] {
  const tracking = isTracking();
  const out: Pair[] = [];
  for (const key of Object.keys(obj)) {
    const value = obj[key];
    if (tracking) {
      consumeTag(tagFor(obj, key));
      if (Array.isArray(value)) consumeTag(tagFor(value, '[]'));
    }
    out.push([key, value]);
  }
  return out;
}

export function eachInEntries(source: object): Pair[] {
  consumeTag(tagForObject(source));
  let obj = source;
  if (isProxy(obj)) {
    // `-each-in` unwraps an ObjectProxy to its content (legacy-tolerated).
    const content = get(obj, 'content');
    if (content === null || typeof content !== 'object') return [];
    obj = content as object;
  }
  if (Array.isArray(obj)) return fromIndexable(obj as unknown as Record<string, unknown>);
  if (typeof (obj as { [Symbol.iterator]?: unknown })[Symbol.iterator] === 'function') {
    const out: Pair[] = [];
    for (const entry of obj as Iterable<Pair>) out.push([entry[0], entry[1]]);
    return out;
  }
  const forEach = (obj as { forEach?: unknown }).forEach;
  if (typeof forEach === 'function') {
    const keys: unknown[] = [];
    const values: unknown[] = [];
    let isMapLike = false;
    // Not an arrow: `arguments.length` tells a (value, key) forEach from a
    // (value) one (Glimmer ObjectIterator.fromForEachable).
    forEach.call(obj, function (value: unknown, key: unknown) {
      isMapLike = isMapLike || arguments.length >= 2;
      if (isMapLike) keys.push(key);
      values.push(value);
    });
    return values.map((value, i): Pair => [isMapLike ? keys[i] : i, value]);
  }
  return fromIndexable(obj as Record<string, unknown>);
}

// `{{#each}}` sources. Classic wraps the source of every `{{#each}}` in
// `(-track-array source)`, which consumes `tagForProperty(source, '[]')` in the
// iterator reference's frame, whatever expression produced the source. gxt
// calls this hook in the list's frame, where it has consumed the plain `[]`
// tag of the source itself: that is the whole `[]` tag of a native array. Any
// other object is asked for its `[]` tag here: an ArrayProxy has one of its
// own (CUSTOM_TAG_FOR) that follows its `content` / `arrangedContent`, and
// asking for it sets the proxy up (`_revalidate`). So a proxy that is a block
// param, a helper result or a `{{#let}}` binding re-renders its rows like one
// read from a property.
export function consumeEachSource(source: object): void {
  if (!Array.isArray(source)) consumeTag(tagForProperty(source, '[]'));
}

export function hostAssert(message: string): void {
  assert(message, false);
}
