// gxt NATIVE layer — the entries of an `{{#each-in}}` source, with Glimmer's
// `toEachInIterator` rules (utils/iterator.ts): arrays / plain objects by own
// keys (consuming each key's tag + an array value's `[]` tag), native
// iterables of pairs (Maps), forEach-ables — plus the object tag (`-each-in`
// helper parity: `set(obj, 'newKey', v)` re-iterates).
//
// An entry of the native dist of its own, which registers the gxt
// `eachInEntries` host hook when it is evaluated. No module of the dist's app
// closure imports it: the gxt compiler imports it into the modules whose
// templates have an `{{#each-in}}` (NATIVE_COMPILER_OPTIONS.eachInRuntime), and
// native/runtime-compile.ts imports it for templates compiled at runtime.
import { get, tagForObject } from '@ember/-internals/metal';
import { isProxy } from '@ember/-internals/utils';
import { consumeTag, isTracking, tagFor } from '@glimmer/validator';
import { registerHostHooks } from '@lifeart/gxt';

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

registerHostHooks({ eachInEntries });
