import { getOwner } from '@ember/-internals/owner';
import { assert } from '@ember/debug';
import { DEBUG } from '@glimmer/env';
import { computed } from './computed';
import type {
  DecoratorPropertyDescriptor,
  ElementDescriptor,
  ExtendedMethodDecorator,
} from './decorator';
import { descriptorForDecorator, isElementDescriptor, setClassicDecorator } from './decorator';
import { defineProperty } from './properties';
import {
  type Decorator,
  identifyModernDecoratorArgs,
  type InjectionDecorator,
  isModernDecoratorArgs,
} from './decorator-util';

export let DEBUG_INJECTION_FUNCTIONS: WeakMap<Function, any>;

if (DEBUG) {
  DEBUG_INJECTION_FUNCTIONS = new WeakMap();
}

/**
 @module ember
 @private
 */

/**
  Read-only property that returns the result of a container lookup.

  @class InjectedProperty
  @namespace Ember
  @constructor
  @param {String} type The container type the property will lookup
  @param {String} nameOrDesc (optional) The name the property will lookup, defaults
         to the property's name
  @private
*/
// Decorator factory (with args)
// (Also matches non-decorator form, types may be incorrect for this.)
function inject(type: string, name: string): InjectionDecorator;
// Non-decorator
function inject(type: string): InjectionDecorator;
// Decorator (without args)
function inject(type: string, ...args: [ElementDescriptor[0], ElementDescriptor[1]]): void;
function inject(type: string, ...args: ElementDescriptor): DecoratorPropertyDescriptor;
// Catch-all for service and controller injections
function inject(
  type: string,
  ...args: [] | [name: string] | ElementDescriptor | [value: unknown, context: DecoratorContext]
): InjectionDecorator | DecoratorPropertyDescriptor | void;
function inject(
  type: string,
  ...args: [] | [name: string] | ElementDescriptor | [value: unknown, context: DecoratorContext]
): InjectionDecorator | DecoratorPropertyDescriptor | void {
  assert('a string type must be provided to inject', typeof type === 'string');
  let decoratorArgs: ElementDescriptor | Parameters<Decorator> | undefined;
  let name: string | undefined;

  if (isModernDecoratorArgs(args) || isElementDescriptor(args)) {
    decoratorArgs = args;
  } else if (typeof args[0] === 'string') {
    name = args[0];
  }

  let getInjection = function (this: any, propertyName: string) {
    let owner = getOwner(this) || this.container; // fallback to `container` for backwards compat

    assert(
      `Attempting to lookup an injected property on an object without a container, ensure that the object was instantiated via a container.`,
      Boolean(owner)
    );

    return owner.lookup(`${type}:${name || propertyName}`);
  };

  if (DEBUG) {
    DEBUG_INJECTION_FUNCTIONS.set(getInjection, {
      type,
      name,
    });
  }

  return injectWith(getInjection, decoratorArgs);
}

/**
  Builds the read-only injected property for a getter.

  `@ember/service` uses it for class keys, which do not go
  through `owner.lookup`.

  @private
*/
export function injectWith(
  getInjection: (this: any, propertyName: string) => unknown,
  args?: ElementDescriptor | Parameters<Decorator>
): InjectionDecorator | DecoratorPropertyDescriptor | void {
  if (args && isModernDecoratorArgs(args)) {
    let dec = identifyModernDecoratorArgs(args);

    if (dec.kind !== 'field') {
      return inject2023(getInjection, args);
    }
  }

  let decorator = computed({
    get: getInjection,

    set(this: any, keyName: string, value: any) {
      defineProperty(this, keyName, null, value);
    },
  });

  if (args && isElementDescriptor(args)) {
    return decorator(args[0], args[1], args[2]);
  } else if (args) {
    // TODO: cast is a lie, keeping the public types unchanged for now
    return (decorator as unknown as (...args: unknown[]) => undefined)(...args);
  }

  /**
    The computed decorator has no case for stage 3 accessors,
    so `@service('name') accessor x` goes to `inject2023`.
    The wrapper shares the descriptor of the computed decorator,
    so `.extend({ x: service('name') })` still sees a computed property.
  */
  let injection = function INJECTION_DECORATOR(...decoratorArgs: unknown[]) {
    if (isModernDecoratorArgs(decoratorArgs) && decoratorArgs[1].kind !== 'field') {
      return inject2023(getInjection, decoratorArgs);
    }

    return (decorator as unknown as (...args: unknown[]) => unknown)(...decoratorArgs);
  } as unknown as ExtendedMethodDecorator;

  setClassicDecorator(injection, descriptorForDecorator(decorator)!);
  Object.setPrototypeOf(injection, Object.getPrototypeOf(decorator));

  // TODO: cast is a lie, keeping the public types unchanged for now
  return injection as unknown as InjectionDecorator;
}

// Fields go through the same computed-based path as legacy decorators; this
// handles `@service accessor foo` and errors on unsupported kinds.
function inject2023(
  getInjection: (this: any, propertyName: string) => unknown,
  args: Parameters<Decorator>
) {
  const dec = identifyModernDecoratorArgs(args);

  switch (dec.kind) {
    case 'accessor':
      return {
        get(this: object) {
          return getInjection.call(this, dec.context.name as string);
        },
        set(this: object, value: unknown) {
          Object.defineProperty(this, dec.context.name, { value });
        },
      };
    default:
      throw new Error(
        `The @service decorator does not support ${dec.kind} ${dec.context.name?.toString()}`
      );
  }
}

export default inject;
