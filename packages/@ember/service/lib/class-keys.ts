import { assert } from '@ember/debug';
import type Owner from '@ember/-internals/owner';
import { getOwner, setOwner } from '@ember/-internals/owner';
import { associateDestroyableChild, isDestroyed, isDestroying } from '@glimmer/destroyable';

/**
  Anything with a `create(props)` method.
  `owner.register('service:x', { create })` accepts the same protocol.
*/
export interface Factory<T extends object = object> {
  create(props: object): T;
}

/**
  A class key, or a factory key.
  A class key can be abstract, because a key can be only a contract.
*/
export type Key<T extends object = object> = (abstract new (owner: Owner) => T) | Factory<T>;

/**
  The class branch comes first.
  A subclass of `Service` is also a `Factory`,
  but its generic static `create` infers the base class, not the subclass.
*/
export type Instance<K extends Key> = K extends abstract new (owner: Owner) => infer T
  ? T
  : K extends Factory<infer T>
    ? T
    : never;

export type KeyOrThunk<K extends Key> = K | (() => KeyOrThunk<K>);

export type Context = Owner | object;

/**
  The RFC defines a class key as a function with a `prototype`. A bound class
  has `[[Construct]]` but no `prototype`, so it is a thunk. A generator function
  has a `prototype` but no `[[Construct]]`, so `new` on it throws. We do not
  support either case.
*/
function isNewableForService(value: unknown): value is abstract new (owner: Owner) => object {
  return typeof value === 'function' && Object.prototype.hasOwnProperty.call(value, 'prototype');
}

/**
  Checked before the `prototype` test, so an arrow function with a `create` method
  is a factory and not a thunk.
*/
function isFactory(value: unknown): value is Factory {
  if (typeof value !== 'function' && (typeof value !== 'object' || value === null)) return false;

  return typeof (value as Partial<Factory>).create === 'function';
}

function isThunk(value: unknown): value is () => unknown {
  return typeof value === 'function' && !isFactory(value) && !isNewableForService(value);
}

function isKey(value: unknown): value is Key {
  return isFactory(value) || isNewableForService(value);
}

/**
  Tells `service(Key)` and `service(this, Key)` apart from the string forms
  and from decorator calls.
*/
export function isKeyOrThunk(value: unknown): value is KeyOrThunk<Key> {
  return isKey(value) || isThunk(value);
}

const MAX_THUNK_DEPTH = 10;

export function resolveKey<K extends Key>(keyOrThunk: KeyOrThunk<K>): K {
  let value: unknown = keyOrThunk;

  for (let depth = 0; isThunk(value); depth++) {
    assert(
      `A thunk returned another thunk more than ${MAX_THUNK_DEPTH} times. ` +
        `A thunk must return a class, or an object with a create() method.`,
      depth < MAX_THUNK_DEPTH
    );

    value = value();
  }

  assert(
    `A thunk passed to service() returned ${nameOf(value)}, which is not a key. ` +
      `A thunk must return a class, or an object with a create() method.` +
      (value === undefined
        ? ` The class is probably imported from a module that has not finished evaluating.`
        : ''),
    keyOrThunk === value || isKey(value)
  );

  return value as K;
}

/**
  Never calls `String(key)`.
  A factory object can inherit from a class, and then `String()` uses
  `Function.prototype.toString`, which throws for an object.
*/
function nameOf(key: unknown): string {
  if (typeof key === 'function') return key.name || 'an anonymous class';
  if (typeof key !== 'object' || key === null) return String(key);

  let name = (key as { name?: unknown }).name;

  if (typeof name === 'string' && name) return name;

  return isFactory(key) ? 'an anonymous factory' : 'an object';
}

/**
  One instance per key per owner.
  The outer maps are weak, so an owner's instances are collected with the owner.
*/
const INSTANCES = new WeakMap<object, Map<Key, object>>();

/**
  The implementation to make for a key, written only by `overrideService`.
  A key with no binding is its own implementation.
*/
const BINDINGS = new WeakMap<object, Map<Key, Key>>();

function mapFor<V>(store: WeakMap<object, Map<Key, V>>, owner: object): Map<Key, V> {
  let map = store.get(owner);

  if (!map) {
    map = new Map();
    store.set(owner, map);
  }

  return map;
}

function isOwner(value: unknown): value is Owner {
  if (!value || typeof value !== 'object') return false;

  let candidate = value as Partial<Record<'lookup' | 'register', unknown>>;

  return typeof candidate.lookup === 'function' && typeof candidate.register === 'function';
}

function ownerOf(context: Context, key: Key): Owner {
  /**
    An object that has an owner is never an owner itself,
    even if it has `lookup` and `register` methods.
  */
  let canHold = canHoldOwner(context);
  let owner = canHold ? (getOwner(context) ?? (isOwner(context) ? context : undefined)) : undefined;

  /**
    `service(getOwner(this), Key)` passes `undefined` when `this` has no owner,
    and `getOwner(undefined)` throws a `TypeError` instead of this assertion.
  */
  assert(
    `Cannot resolve ${nameOf(key)} from ${nameOf(canHold ? context.constructor : context)}: it has no owner. ` +
      `A plain class gets its owner after its constructor returns, so a field initializer ` +
      `cannot inject. Extend Service from @ember/service. Or inject from the owner passed ` +
      `to the constructor, or from a getter.`,
    owner
  );

  return owner;
}

function canHoldOwner(value: unknown): value is object {
  return (typeof value === 'object' && value !== null) || typeof value === 'function';
}

/**
  A key that is not a class has no hierarchy to protect.

  `class B extends A` sets the prototype of `B` to `A`,
  and `{ __proto__: Key, create() {} }` does the same for a factory object,
  so one `isPrototypeOf` check covers both.
  A constructor function that only sets `B.prototype` needs the second check.
*/
function isSubstitute(key: Key, impl: Key): boolean {
  if (!isNewableForService(key)) return true;
  if (impl === key || Object.prototype.isPrototypeOf.call(key, impl)) return true;

  return isNewableForService(impl) && impl.prototype instanceof key;
}

function instantiate(key: Key, impl: Key, owner: Owner): object {
  if (isFactory(impl)) {
    let props = {};

    setOwner(props, owner);

    let instance: unknown = impl.create(props);

    assert(
      `${nameOf(impl)}.create() must return an object, and returned ${nameOf(instance)}.`,
      canHoldOwner(instance)
    );

    /**
      Consumers of a class key rely on its type,
      so an override must return an instance of the key.
    */
    assert(
      `${nameOf(impl)}.create() must return an instance of ${nameOf(key)}, ` +
        `because ${nameOf(impl)} overrides ${nameOf(key)}.`,
      impl === key || !isNewableForService(key) || instance instanceof key
    );

    if (!getOwner(instance)) setOwner(instance, owner);

    return instance;
  }

  let instance = new (impl as unknown as new (owner: Owner) => object)(owner);

  setOwner(instance, owner);

  return instance;
}

function assertKey(key: unknown, verb: string): asserts key is Key {
  assert(
    `Cannot ${verb} ${nameOf(key)}: a key must be a class, or an object with a create() ` +
      `method. If the class is imported from a module in an import cycle, pass ` +
      `\`() => Key\` instead.`,
    isKey(key)
  );
}

export function lookup<K extends Key>(context: Context, key: K): Instance<K> {
  assertKey(key, 'look up');

  let owner = ownerOf(context, key);

  /**
    Matches `owner.lookup`. A destructor that runs while the owner
    is being destroyed can still read the services that exist.
  */
  if (isDestroyed(owner)) {
    throw new Error(`Cannot look up ${nameOf(key)} after the owner has been destroyed.`);
  }

  let instances = mapFor(INSTANCES, owner);
  let existing = instances.get(key);

  if (existing) return existing as Instance<K>;

  assert(`Cannot create ${nameOf(key)} on an owner that is being destroyed.`, !isDestroying(owner));

  let impl = BINDINGS.get(owner)?.get(key) ?? key;
  let instance = instantiate(key, impl, owner);

  /**
    A factory can return an instance of another owner, such as an engine
    that shares a service of its host. That owner destroys it.
  */
  if (getOwner(instance) === owner) {
    associateDestroyableChild(owner, instance);
  }

  instances.set(key, instance);

  return instance as Instance<K>;
}

/**
  Makes `impl` the implementation of `key` on `owner`.

  Call it before the first lookup of `key` on that owner.
  In a test, that means before `render` or `visit`.

  ```js
  import { overrideService } from '@ember/service';
  import { CookieStore } from 'my-app/cookies/cookie-store';
  import { BrowserCookieStore } from 'my-app/cookies/browser-cookie-store';

  export function initialize(appInstance) {
    overrideService(appInstance, CookieStore, BrowserCookieStore);
  }
  ```

  If `key` is a class, `impl` must be `key` or inherit from it.
  A factory object inherits from a class through `__proto__`.
  For example, an engine can use the session of its host:

  ```js
  import { overrideService, service } from '@ember/service';
  import { Session } from 'my-app/session';

  overrideService(engineInstance, Session, {
    __proto__: Session,
    create: () => service(hostInstance, Session),
  });
  ```

  The host still owns that session,
  so destroying the engine does not destroy it.

  @method overrideService
  @static
  @since 7.6.0
  @for @ember/service
  @param {Owner} owner the owner to override the service on
  @param {Class|Object} key a class, or an object with a `create` method
  @param {Class|Object} impl the implementation to make for `key`
  @public
*/
export function overrideService<K extends Key>(owner: Owner, key: K, impl: Key<Instance<K>>): void {
  assertKey(key, 'override');
  assertKey(impl, 'override');
  assert(
    `Cannot override ${nameOf(key)}: overrideService needs an owner as its first argument.`,
    isOwner(owner)
  );
  assert(
    `Cannot override ${nameOf(key)} with ${nameOf(impl)}: ${nameOf(impl)} is neither ` +
      `${nameOf(key)} nor a subclass of it.`,
    isSubstitute(key, impl)
  );
  assert(
    `${nameOf(key)} has already been resolved on this owner, so overriding it with ` +
      `${nameOf(impl)} would have no effect. Override before the first lookup. In a test, ` +
      `that means before render or visit.`,
    !INSTANCES.get(owner)?.has(key)
  );

  mapFor(BINDINGS, owner).set(key, impl);
}

/**
  For the arguments of `service()` that are not names and not decorator calls.
  `undefined` has its own message, because an import cycle is the usual cause.
*/
export function assertKeyOrThunk(value: unknown): void {
  let missing = value === undefined;

  assert(
    'service() was called with undefined. This usually means that the class is imported ' +
      'from a module that has not finished evaluating, because of an import cycle. ' +
      'Pass `() => Key` instead.',
    !missing
  );

  /**
    Thrown in every build. Without it, a production build injects the service
    that has the name of the property.
  */
  if (missing) throw new Error('service() was called with undefined');

  assert(
    `service() was called with ${nameOf(value)}, which is not a key. A key must be a ` +
      `class, or an object with a create() method. The name of a service must be a string.`,
    isKeyOrThunk(value)
  );
}
