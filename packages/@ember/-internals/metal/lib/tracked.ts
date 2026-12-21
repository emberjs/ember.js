import { meta as metaFor } from '@ember/-internals/meta/lib/meta';
import { isEmberArray } from '@ember/array/-internals';
import { assert } from '@ember/debug';
import { DEBUG } from '@glimmer/env';
import { debug } from '@glimmer/validator/lib/debug';
import { consumeTag, untrack } from '@glimmer/validator/lib/tracking';
import { unwrap } from '@glimmer/validator/lib/utils';
import { dirtyTagFor, tagFor } from '@glimmer/validator/lib/meta';
import { TrackedValue, trackedValue } from '@glimmer/validator/lib/tracked-value';
import type { ElementDescriptor } from '..';
import { CHAIN_PASS_THROUGH } from './chain-tags';
import type { ExtendedMethodDecorator, DecoratorPropertyDescriptor } from './decorator';
import { COMPUTED_SETTERS, isElementDescriptor, setClassicDecorator } from './decorator';
import { SELF_TAG, TRACKED_INVALIDATORS } from './tags';
import {
  type Decorator,
  identifyModernDecoratorArgs,
  isModernDecoratorArgs,
  type StandardAccessorDecorator,
  type StandardFieldDecorator,
} from './decorator-util';

/**
  @decorator
  @private

  Marks a property as tracked.

  By default, a component's properties are expected to be static,
  meaning you are not able to update them and have the template update accordingly.
  Marking a property as tracked means that when that property changes,
  a rerender of the component is scheduled so the template is kept up to date.

  There are two usages for the `@tracked` decorator, shown below.

  @example No dependencies

  If you don't pass an argument to `@tracked`, only changes to that property
  will be tracked:

  ```typescript
  import Component from '@glimmer/component';
  import { tracked } from '@glimmer/tracking';

  export default class MyComponent extends Component {
    @tracked
    remainingApples = 10
  }
  ```

  When something changes the component's `remainingApples` property, the rerender
  will be scheduled.

  @example Dependents

  In the case that you have a computed property that depends other
  properties, you want to track both so that when one of the
  dependents change, a rerender is scheduled.

  In the following example we have two properties,
  `eatenApples`, and `remainingApples`.

  ```typescript
  import Component from '@glimmer/component';
  import { tracked } from '@glimmer/tracking';

  const totalApples = 100;

  export default class MyComponent extends Component {
    @tracked
    eatenApples = 0

    get remainingApples() {
      return totalApples - this.eatenApples;
    }

    increment() {
      this.eatenApples = this.eatenApples + 1;
    }
  }
  ```

  @param dependencies Optional dependents to be tracked.
*/
/**
 * Reactivity options for the standalone `tracked(value, options)` form.
 *
 * - `equals` decides whether writing a value notifies consumers; it defaults to
 *   `Object.is`.
 * - `description` is used in development for debugging.
 *
 * `equals` is a function-typed property (rather than method syntax) on purpose:
 * this keeps its parameters checked strictly, so passing an `equals` typed for
 * the wrong value type is a type error instead of being silently accepted.
 */
interface TrackedValueOptions<Value> {
  equals?: (a: Value, b: Value) => boolean;
  description?: string;
}

/**
 * Options for `tracked` used as a decorator, or as a field on a *classic* class
 * (`EmberObject.extend({ foo: tracked({ value }) })`).
 *
 * All properties are optional because this single shape backs several usages:
 * classic-field defaults (`tracked({ value })` / `tracked({ initializer })`) and
 * options-only native decorators (`@tracked({ equals })`). The mutually
 * exclusive combinations (e.g. both `value` and `initializer`) and the
 * classic-only restriction on `value`/`initializer` are enforced at runtime via
 * assertions rather than in the type, matching the runtime `isDecoratorOptions`
 * check that accepts any object composed of these keys.
 *
 * - `value` / `initializer` supply a default value and are only valid on classic
 *   classes; native classes use class field initializers instead.
 * - `equals` / `description` configure reactivity, mirroring
 *   {@link TrackedValueOptions}.
 */
interface TrackedDecoratorOptions {
  value?: any;
  initializer?: () => any;
  // `equals`/`description` intentionally duplicate `TrackedValueOptions` rather
  // than extending it: this form declares `equals` in *method* syntax so its
  // parameters are checked loosely. That lets a typed `equals` (e.g.
  // `(a: number, b: number) => boolean`) still select this decorator overload
  // instead of falling through to the standalone-value overload — whereas
  // `TrackedValueOptions.equals` is a strict function-typed property (checked
  // against the value's type) on purpose.
  equals?(a: any, b: any): boolean;
  description?: string;
}

// `PropertyDecorator` covers the `(target, key)` call TypeScript emits for
// native class fields with legacy decorators; `ExtendedMethodDecorator` covers
// the classic-class call; the standard decorator types cover fields and
// auto-accessors with standard (stage 3) decorators.
export type TrackedDecorator = ExtendedMethodDecorator &
  PropertyDecorator &
  StandardFieldDecorator &
  StandardAccessorDecorator;

/**
 * `tracked` as a decorator factory: `@tracked({ equals })`, or on classic
 * classes `tracked({ value })` / `tracked({ initializer })`.
 */
export function tracked(propertyDesc: TrackedDecoratorOptions): TrackedDecorator;
/**
 * `tracked` as a bare decorator: `@tracked foo = 1`.
 */
export function tracked(target: object, key: string): void;
export function tracked(
  target: object,
  key: string,
  desc: DecoratorPropertyDescriptor
): DecoratorPropertyDescriptor;
/**
 * `tracked` as a bare standard (stage 3) decorator: `@tracked foo = 1` or
 * `@tracked accessor foo = 1`.
 */
export function tracked(value: undefined, context: ClassFieldDecoratorContext): void;
export function tracked<This, Value>(
  value: ClassAccessorDecoratorTarget<This, Value>,
  context: ClassAccessorDecoratorContext<This, Value>
): void;
/**
 * `tracked` as a standalone reactive value, usable outside of classes:
 * `const count = tracked(0)`.
 */
export function tracked<Value>(
  initialValue: Value,
  options?: TrackedValueOptions<Value>
): TrackedValue<Value>;
export function tracked(
  ...args: any[]
): TrackedDecorator | DecoratorPropertyDescriptor | TrackedValue<any> {
  if (isModernDecoratorArgs(args)) {
    // TODO: cast is a lie, keeping the public types unchanged for now
    return tracked2023(args) as unknown as DecoratorPropertyDescriptor;
  }

  assert(
    `@tracked can only be used directly as a native decorator. If you're using tracked in classic classes, add parenthesis to call it like a function: tracked()`,
    !(isElementDescriptor(args.slice(0, 3)) && args.length === 5 && args[4] === true)
  );

  if (isElementDescriptor(args)) {
    /*
      Native-decorator form. The runtime invokes us with `(target, key, desc)`
      and consumes the returned `DecoratorPropertyDescriptor`. The public API is
      the decorated field itself — reading it consumes, assigning it dirties.

      ```js
      class Counter {
        @tracked count = 0;
      }
      ```
    */
    return descriptorForField(args);
  }

  if (args.length === 0 || (args.length === 1 && isDecoratorOptions(args[0]))) {
    /*
      Decorator-factory / classic-field form. Returns an
      `ExtendedMethodDecorator`. The public API is the resulting property on
      instances (get/set), with any default supplied by `value`/`initializer`.

      ```js
      class Counter {
        @tracked({ equals: (a, b) => a === b }) count = 0;
      }

      const Person = EmberObject.extend({
        name: tracked({ value: 'Zoey' }),
      });
      ```
    */
    return makeTrackedDecorator(args[0]);
  }

  let [initialValue, options] = args;

  assert(
    `tracked() may only receive an options object containing 'equals' or 'description' as its second argument, received ${options}`,
    options === undefined || (typeof options === 'object' && options !== null)
  );

  /*
    Standalone-value form. Returns a `TrackedValue` usable outside of classes.

    ```js
    const count = tracked(0);

    count.value;                // read (consumes), `Object.is`-based equality
    count.value = 1;            // write (dirties)
    count.get();                // function shorthand for reading
    count.set(2);               // returns `true` if the value changed
    count.update((n) => n + 1); // write from current, without consuming
    count.freeze();             // prevent further writes
    ```
  */
  return trackedValue(initialValue, options);
}

const DECORATOR_OPTION_KEYS = ['value', 'initializer', 'equals', 'description'];

function isDecoratorOptions(value: unknown): value is TrackedDecoratorOptions {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  let proto = Object.getPrototypeOf(value);

  if (proto !== Object.prototype && proto !== null) {
    return false;
  }

  return Object.keys(value).every((key) => DECORATOR_OPTION_KEYS.includes(key));
}

function makeTrackedDecorator(propertyDesc?: TrackedDecoratorOptions): TrackedDecorator {
  if (DEBUG && propertyDesc) {
    assert(
      `The options object passed to tracked() may only contain a 'value' or an 'initializer' property, not both. Received: [${Object.keys(
        propertyDesc
      )}]`,
      !('value' in propertyDesc && 'initializer' in propertyDesc)
    );

    assert(
      `The initializer passed to tracked must be a function. Received ${propertyDesc.initializer}`,
      !('initializer' in propertyDesc) || typeof propertyDesc.initializer === 'function'
    );

    assert(
      `The 'equals' option passed to tracked must be a function. Received ${propertyDesc.equals}`,
      !('equals' in propertyDesc) || typeof propertyDesc.equals === 'function'
    );

    assert(
      `The 'description' option passed to tracked must be a string. Received ${propertyDesc.description}`,
      !('description' in propertyDesc) || typeof propertyDesc.description === 'string'
    );
  }

  let initializer = propertyDesc ? propertyDesc.initializer : undefined;
  let value = propertyDesc ? propertyDesc.value : undefined;
  let hasInitialValue =
    propertyDesc !== undefined && ('value' in propertyDesc || 'initializer' in propertyDesc);
  let options = { equals: propertyDesc?.equals, description: propertyDesc?.description };

  let decorator = function (
    target: object,
    key: string,
    desc?: DecoratorPropertyDescriptor,
    _meta?: any,
    isClassicDecorator?: boolean
  ): DecoratorPropertyDescriptor {
    let decoratorArgs = Array.from(arguments);
    if (isModernDecoratorArgs(decoratorArgs)) {
      assert(
        `You attempted to set a default value for ${decoratorArgs[1].name?.toString()} with the @tracked({ value: 'default' }) syntax. You can only use this syntax with classic classes. For native classes, you can use class initializers: @tracked field = 'default';`,
        !hasInitialValue
      );
      // TODO: cast is a lie, keeping the public types unchanged for now
      return tracked2023(decoratorArgs, options) as unknown as DecoratorPropertyDescriptor;
    }

    assert(
      `You attempted to set a default value for ${key} with the @tracked({ value: 'default' }) syntax. You can only use this syntax with classic classes. For native classes, you can use class initializers: @tracked field = 'default';`,
      isClassicDecorator || !hasInitialValue
    );

    let fieldDesc = isClassicDecorator ? { initializer: initializer || (() => value) } : desc;

    return descriptorForField([target, key, fieldDesc], options);
  };

  setClassicDecorator(decorator);

  return decorator as TrackedDecorator;
}

if (DEBUG) {
  // Normally this isn't a classic decorator, but we want to throw a helpful
  // error in development so we need it to treat it like one
  setClassicDecorator(tracked);
}

function descriptorForField(
  [target, key, desc]: ElementDescriptor,
  options?: { equals?: (a: any, b: any) => boolean; description?: string }
): DecoratorPropertyDescriptor {
  assert(
    `You attempted to use @tracked on ${key}, but that element is not a class field. @tracked is only usable on class fields. Native getters and setters will autotrack add any tracked fields they encounter, so there is no need mark getters and setters with @tracked.`,
    !desc || (!desc.value && !desc.get && !desc.set)
  );

  let initializer: ((this: object) => unknown) | undefined = desc ? desc.initializer : undefined;
  let equals = options?.equals;
  let values = new WeakMap<object, TrackedValue<unknown>>();

  function get(this: object): unknown {
    let tracked = values.get(this);

    if (tracked === undefined) {
      tracked = trackedValue(
        typeof initializer === 'function' ? initializer.call(this) : undefined,
        ALWAYS_DIRTY
      );
      values.set(this, tracked);
    }

    let value = tracked.value;

    // Add the tag of the returned value if it is an array, since arrays
    // should always cause updates if they are consumed and then changed
    if (Array.isArray(value) || isEmberArray(value)) {
      consumeTag(tagFor(value, '[]'));
    }

    return value;
  }

  function set(this: object, newValue: unknown): void {
    if (
      equals !== undefined &&
      equals(
        untrack(() => get.call(this)),
        newValue
      )
    ) {
      return;
    }

    // Computed properties, observers and `tagFor` callers read the tag of
    // the key from the tag registry, not the tag of the `TrackedValue`.
    dirtyTagFor(this, key);

    let tracked = values.get(this);

    if (tracked === undefined) {
      // A first write does not run the initializer.
      values.set(this, trackedValue(newValue, ALWAYS_DIRTY));
    } else if (DEBUG) {
      let target = tracked;
      unwrap(debug.runWithUpdateTarget)(this, key, () => (target.value = newValue));
    } else {
      tracked.value = newValue;
    }

    dirtyTagFor(this, SELF_TAG);
  }

  TRACKED_INVALIDATORS.set(set, (obj) => values.get(obj)?.update(identity));

  let newDesc = {
    enumerable: true,
    configurable: true,
    isTracked: true,

    get,
    set,
  };

  COMPUTED_SETTERS.add(set);

  metaFor(target).writeDescriptors(key, new TrackedDescriptor(get, set));

  return newDesc;
}

export class TrackedDescriptor {
  constructor(
    private _get: () => unknown,
    private _set: (value: unknown) => void
  ) {
    CHAIN_PASS_THROUGH.add(this);
  }

  get(obj: object): unknown {
    return this._get.call(obj);
  }

  set(obj: object, _key: string, value: unknown): void {
    this._set.call(obj, value);
  }
}

/**
 * `this.items = this.items` must notify readers, as it did before
 * `@tracked` used `TrackedValue`. So no write is skipped as equal.
 * The `equals` option of `@tracked` is checked by the setter.
 */
const ALWAYS_DIRTY = { equals: () => false };

function identity<T>(value: T): T {
  return value;
}

function tracked2023(
  args: Parameters<Decorator>,
  options?: { equals?: (a: any, b: any) => boolean; description?: string }
) {
  const dec = identifyModernDecoratorArgs(args);
  switch (dec.kind) {
    case 'field':
      dec.context.addInitializer(function (this: any) {
        let initial = this[dec.context.name];
        Object.defineProperty(
          this,
          dec.context.name,
          descriptorForField(
            [this, dec.context.name as string, { initializer: () => initial }],
            options
          ) as any
        );
      });
      return;
    case 'accessor': {
      let equals = options?.equals;
      let key = dec.context.name;
      let storage = dec.value;

      /**
       * The storage holds the plain value until the first read.
       * An instance whose accessor is never read has no `TrackedValue`.
       *
       * A `TrackedValue` in the storage is always the one that this decorator
       * made: a value of the user that is a `TrackedValue` is wrapped at once.
       */
      let wrapIfTrackedValue = (value: unknown) =>
        value instanceof TrackedValue ? trackedValue(value, ALWAYS_DIRTY) : value;

      let get = function (this: object) {
        let stored = storage.get.call(this);
        let tracked: TrackedValue<unknown>;

        if (stored instanceof TrackedValue) {
          tracked = stored;
        } else {
          tracked = trackedValue(stored, ALWAYS_DIRTY);
          storage.set.call(this, tracked);
        }

        let value = tracked.value;

        if (Array.isArray(value) || isEmberArray(value)) {
          consumeTag(tagFor(value, '[]'));
        }
        return value;
      };

      let set = function (this: object, value: unknown) {
        let stored = storage.get.call(this);
        let isTracked = stored instanceof TrackedValue;

        if (
          equals !== undefined &&
          equals(isTracked ? untrack(() => (stored as TrackedValue<unknown>).value) : stored, value)
        ) {
          return;
        }

        dirtyTagFor(this, key);

        if (isTracked) {
          let tracked = stored as TrackedValue<unknown>;

          if (DEBUG) {
            unwrap(debug.runWithUpdateTarget)(this, key, () => (tracked.value = value));
          } else {
            tracked.value = value;
          }
        } else {
          storage.set.call(this, wrapIfTrackedValue(value));
        }

        dirtyTagFor(this, SELF_TAG);
      };

      TRACKED_INVALIDATORS.set(set, (obj) => {
        let stored = storage.get.call(obj);

        if (stored instanceof TrackedValue) {
          stored.update(identity);
        }
      });

      return { get, set, init: wrapIfTrackedValue };
    }
    default:
      throw new Error(`unimplemented: tracked on ${dec.kind} ${dec.context.name?.toString()}`);
  }
}
