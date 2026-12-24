/* eslint-disable @typescript-eslint/no-explicit-any */
import { CollectionTags } from './key-tags';

/**
 * What every method of a keyed collection works with.
 */
export interface KeyedState<Target extends object> {
  target: Target;
  proxy: Target;
  tags: CollectionTags;
  equals: (a: any, b: any) => boolean;
}

/**
 * The methods that read or write a key.
 * Each one replaces the native method of the same name.
 *
 * No native method that does this takes more than 2 arguments.
 */
export type KeyedMethods<Target extends object> = Record<
  PropertyKey,
  (state: KeyedState<Target>, a?: any, b?: any) => unknown
>;

/**
 * The proxy behind `trackedMap`, `trackedSet`, `trackedWeakMap` and `trackedWeakSet`.
 *
 * A method that is not in `methods` is passed through to the native one,
 * and consumes the collection tag.
 *
 * That way, a method that a later version of JavaScript adds works without changes here,
 * unless it writes.
 */
export function createKeyed<Target extends object>(
  target: Target,
  methods: KeyedMethods<Target>,
  options: { weak: boolean; equals: ((a: any, b: any) => boolean) | undefined }
): Target {
  const tags = new CollectionTags(options.weak);

  /**
   * Holds only the functions made from `methods`.
   * A native method, or a property that was assigned to the proxy, can be replaced later.
   */
  const bound = new Map<PropertyKey, (a?: unknown, b?: unknown) => unknown>();

  const proxy: Target = new Proxy(target, {
    get(target, prop) {
      if (prop === 'size') {
        tags.consumeCollection();

        return (target as { size?: number }).size;
      }

      const existing = bound.get(prop);

      if (existing !== undefined) return existing;

      if (Object.prototype.hasOwnProperty.call(methods, prop)) {
        const method = methods[prop] as KeyedMethods<Target>[PropertyKey];
        const fn = (a?: unknown, b?: unknown) => method(state, a, b);

        bound.set(prop, fn);

        return fn;
      }

      const value: unknown = Reflect.get(target, prop, target);

      if (typeof value !== 'function') return value;

      return function () {
        tags.consumeCollection();

        // eslint-disable-next-line prefer-rest-params, @typescript-eslint/no-unsafe-return
        return Reflect.apply(value, target, arguments);
      };
    },
  });

  const state: KeyedState<Target> = { target, proxy, tags, equals: options.equals ?? Object.is };

  return proxy;
}
