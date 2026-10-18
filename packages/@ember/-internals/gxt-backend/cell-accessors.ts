// Which properties the compat backend may turn into a cell.
//
// gxt's `cellFor(obj, key)` creates the cell of a property and, unless told
// not to (`skipDefine`), defines `key` as an own accessor of `obj` that reads
// and writes the cell. That is how a data property (a class field, a property
// of a classic object, one that `set()` adds later) becomes reactive. Over an
// accessor it is wrong: the cell holds what the getter returned when it was
// created, and the own accessor lies over the getter and the setter, so the
// property keeps that value whatever the getter reads changes to, and a write
// never reaches the setter. That holds for a getter or an accessor pair of a
// class or of the object itself, and for the accessors Ember defines (a
// `@tracked`, a computed or an aliased property): their storage is not that
// cell's value, and their setter notifies.
//
// The accessors `cellFor` defines are recorded here, so a caller can tell one
// from an accessor that is the object's own: shape does not (an accessor pair
// a constructor defines looks the same).
import { cellFor as gxtCellFor, getTracker, tagFor } from '@lifeart/gxt';

// The getters of the accessors `cellFor` defined.
const cellGetters = new WeakSet<object>();

// The keys a class's prototype has an accessor for that is not a cell's (its
// own or one it inherits): every instance of the class reads through it.
const inheritedAccessors = new WeakMap<object, Set<string>>();

/**
 * gxt's `cellFor`: the cell of `obj[key]`, which it creates with the
 * property's value. Without `skipDefine` it also defines `key` as an own
 * accessor of `obj` over the cell, recorded for `propertyAccess`.
 */
export const cellFor = ((obj: object, key: PropertyKey, skipDefine?: boolean) => {
  const cell = (gxtCellFor as (obj: object, key: PropertyKey, skipDefine?: boolean) => unknown)(
    obj,
    key,
    skipDefine
  );
  if (skipDefine !== true) {
    // gxt leaves a property it cannot redefine (not configurable) as it is.
    const own = Object.getOwnPropertyDescriptor(obj, key);
    if (own !== undefined && own.configurable === true && own.get !== undefined) {
      cellGetters.add(own.get);
    }
  }
  return cell;
}) as typeof gxtCellFor;

/** A data property, or none: `cellFor` may define its accessor. */
export const DATA = 0;
/** The accessor `cellFor` defined: the read is the cell's value. */
export const CELL = 1;
/**
 * An accessor of the object's own or of its class, a `@tracked`, a computed or
 * an aliased property: it is read and written as it is.
 */
export const ACCESSOR = 2;
/** What a read of `obj[key]` runs (`propertyAccess`). */
export type PropertyAccess = typeof DATA | typeof CELL | typeof ACCESSOR;

export function propertyAccess(obj: unknown, key: string): PropertyAccess {
  if (obj === null || (typeof obj !== 'object' && typeof obj !== 'function')) return DATA;
  const own = Object.getOwnPropertyDescriptor(obj, key);
  if (own !== undefined) return accessOf(own);
  const proto = Object.getPrototypeOf(obj);
  if (proto === null || proto === Object.prototype) return DATA;
  if (inheritedAccessors.get(proto)?.has(key) === true) return ACCESSOR;
  let pointer: object | null = proto;
  while (pointer !== null && pointer !== Object.prototype) {
    const desc = Object.getOwnPropertyDescriptor(pointer, key);
    if (desc !== undefined) {
      const access = accessOf(desc);
      // Kept for a class's prototype only (it has its own `constructor`): an
      // object that is the prototype of a render context can be given the
      // property later.
      if (access === ACCESSOR && Object.prototype.hasOwnProperty.call(proto, 'constructor')) {
        let keys = inheritedAccessors.get(proto);
        if (keys === undefined) {
          keys = new Set();
          inheritedAccessors.set(proto, keys);
        }
        keys.add(key);
      }
      return access;
    }
    pointer = Object.getPrototypeOf(pointer);
  }
  return DATA;
}

function accessOf(desc: PropertyDescriptor): PropertyAccess {
  if (desc.get === undefined) {
    // A setter without a getter is an accessor too: a cell over it would
    // take the writes its setter is there for.
    return desc.set === undefined ? DATA : ACCESSOR;
  }
  return cellGetters.has(desc.get) ? CELL : ACCESSOR;
}

/** Whether `getter` is the getter of an accessor `cellFor` defined. */
export function isCellGetter(getter: object): boolean {
  return cellGetters.has(getter);
}

/** Whether a read of `obj[key]` runs an accessor that is not a cell's. */
export function readsThroughAccessor(obj: unknown, key: string): boolean {
  return propertyAccess(obj, key) === ACCESSOR;
}

/**
 * Reads `obj[key]` as a binding reads an accessor: the reader depends on what
 * the getter reads and on the property's tag, which `set()` and
 * `notifyPropertyChange()` dirty (created without a read, `tagFor`).
 */
export function readProperty(obj: object, key: string): unknown {
  const tracker = getTracker();
  if (tracker !== null) tracker.add(tagFor(obj, key));
  return (obj as Record<string, unknown>)[key];
}

// The controller of a route template's render context.
const contextControllers = new WeakMap<object, object>();

/**
 * The controller `context` is the render context of, when it is one of a
 * route template: what the template's `this` stands for. A write the template
 * makes (`(mut this.key)`) is the controller's.
 */
export function controllerOf(context: object): object | undefined {
  return contextControllers.get(context);
}

/**
 * Defines, on the render context of a route template (`Object.create(
 * controller)`), each accessor of the controller's class that the context does
 * not define, as an accessor of the controller's: read and written with the
 * controller as `this`. Through the prototype chain it would run with the
 * context as `this`, where a `@tracked` property has a storage entry of its
 * own and an `@action` binds the context.
 *
 * A read is a binding's read of the controller's property (`readProperty`),
 * and runs when the template reads it. A write runs the controller's setter;
 * a getter without one throws, as it does in Glimmer, whose `this` is the
 * controller. No cell holds the value: one would keep what the getter first
 * returned whatever it reads changes to, and take the writes.
 *
 * An object the property holds is registered as held by it
 * (`registerValueOwner`, compile.ts `registerObjectValueOwner`): in a template
 * compiled at runtime a change of one of the object's properties re-runs the
 * readers of the property that holds it.
 */
export function defineControllerAccessors(
  context: object,
  controller: object,
  skipKeys: ReadonlySet<string>,
  registerValueOwner: ((value: object, owner: object, key: string) => void) | undefined
): void {
  contextControllers.set(context, controller);
  const seen = new Set<string>();
  let proto = Object.getPrototypeOf(controller);
  while (proto !== null && proto !== Object.prototype) {
    for (const key of Object.getOwnPropertyNames(proto)) {
      if (seen.has(key)) continue;
      seen.add(key);
      if (key.startsWith('_') || key.startsWith('$') || skipKeys.has(key)) continue;
      if (!Object.getOwnPropertyDescriptor(proto, key)?.get) continue;
      if (Object.getOwnPropertyDescriptor(context, key)) continue;
      Object.defineProperty(context, key, {
        get() {
          const value = readProperty(controller, key);
          if (registerValueOwner !== undefined && value !== null && typeof value === 'object') {
            registerValueOwner(value, controller, key);
          }
          return value;
        },
        set(value: unknown) {
          (controller as Record<string, unknown>)[key] = value;
        },
        enumerable: true,
        configurable: true,
      });
    }
    proto = Object.getPrototypeOf(proto);
  }
}
