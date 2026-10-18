/**
 * Helper values invoked dynamically (compat, GXT_MODE).
 *
 * Glimmer semantics:
 * - an argument holds its value as it is: a function is not called when the
 *   argument is read, and a curried helper is not invoked;
 * - a helper definition passed as an argument is a value; the template that
 *   receives it invokes it with the arguments of its own call
 *   (`{{@value 123}}`, `(@value 123)`);
 * - `(helper definition a b=1)` is the definition curried with those
 *   arguments. Invoking the curried value passes the curried positional
 *   arguments first, then the invocation's, and the named arguments of both
 *   (the invocation's win);
 * - a dynamic helper invocation owns the helper instance it creates: when the
 *   value it renders (`{{@helper}}`) is another definition or no helper, the
 *   instance is destroyed, as it is when the invocation's block is.
 *
 * The components render through the public `renderComponent`, with strict-mode
 * templates and tracked arguments, as the `[integration]` harness renders them.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { AbstractStrictTestCase, assertHTML, buildOwner, moduleFor } from 'internal-test-helpers';
import templateOnly from '@ember/component/template-only';
import { capabilities as helperCapabilities, setHelperManager } from '@ember/helper';
import type Owner from '@ember/owner';
import { trackedObject } from '@ember/reactive/collections';
import { renderComponent, renderSettled } from '@ember/renderer';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { associateDestroyableChild, destroy, registerDestructor } from '@glimmer/destroyable';
import GlimmerComponent from '@glimmer/component';

interface HelperArgs {
  positional: unknown[];
  named: Record<string, unknown>;
}

// A function helper called with the positional arguments (the `[integration]`
// harness's `defineSimpleHelper`).
class FunctionHelperManager {
  capabilities = helperCapabilities('3.23', { hasValue: true });

  createHelper(fn: (...args: unknown[]) => unknown, args: HelperArgs) {
    return { fn, args };
  }

  getValue({ fn, args }: { fn: (...args: unknown[]) => unknown; args: HelperArgs }) {
    return fn(...args.positional);
  }
}
const FUNCTION_HELPER_MANAGER = new FunctionHelperManager();

function defineSimpleHelper<T extends Function>(fn: T): T {
  return setHelperManager(() => FUNCTION_HELPER_MANAGER, fn);
}

// A class-based helper with a destroyable instance (the `[integration]`
// harness's `TestHelper`).
abstract class InstanceHelper {
  constructor(public args: HelperArgs) {
    registerDestructor(this, () => this.willDestroy());
  }

  abstract value(): unknown;

  willDestroy() {}
}

class InstanceHelperManager {
  capabilities = helperCapabilities('3.23', { hasValue: true, hasDestroyable: true });

  createHelper(Definition: new (args: HelperArgs) => InstanceHelper, args: HelperArgs) {
    return new Definition(args);
  }

  getValue(instance: InstanceHelper) {
    return instance.value();
  }

  getDestroyable(instance: InstanceHelper) {
    return instance;
  }
}
const INSTANCE_HELPER_MANAGER = new InstanceHelperManager();
setHelperManager(() => INSTANCE_HELPER_MANAGER, InstanceHelper);

function defineComponent(template: object): object {
  return setComponentTemplate(template as any, templateOnly());
}

class DynamicHelperTestCase extends AbstractStrictTestCase {
  owner: Owner;

  constructor(assert: QUnit['assert']) {
    super(assert);
    this.owner = buildOwner({});
    associateDestroyableChild(this, this.owner);
  }

  get element(): Element {
    return document.querySelector('#qunit-fixture')!;
  }

  async afterEach() {
    destroy(this);
    await renderSettled();
  }

  async renderRoot(component: object, args: Record<string, unknown> = {}): Promise<void> {
    let result = renderComponent(component, { owner: this.owner, into: this.element, args });
    registerDestructor(this, () => result.destroy());
    await renderSettled();
  }
}

moduleFor(
  'GXT dynamic helper invocation: arguments',
  class extends DynamicHelperTestCase {
    async '@test an argument that is a function without parameters is passed as it is'() {
      let greet = () => 'hi';
      let call = (fn: unknown) =>
        typeof fn === 'function' ? `${String(fn())}!` : `no function: ${String(fn)}`;
      let Foo = defineComponent(
        precompileTemplate('[{{call @fn}}]', { strictMode: true, scope: () => ({ call }) })
      );
      class Kind extends GlimmerComponent<{ Args: { fn: unknown; helper: unknown } }> {
        get kinds() {
          // A curried helper is a function here and an object on the Glimmer
          // VM: only that it is passed is stated.
          return `${typeof this.args.fn},${this.args.helper == null ? 'none' : 'passed'}`;
        }
      }
      setComponentTemplate(
        precompileTemplate('[{{this.kinds}}]', { strictMode: true }) as any,
        Kind
      );
      let add = defineSimpleHelper((a: number, b: number) => a + b);
      let Bar = defineComponent(
        precompileTemplate('<Foo @fn={{greet}}/><Kind @fn={{greet}} @helper={{helper add 1}}/>', {
          strictMode: true,
          scope: () => ({ greet, add, Foo, Kind }),
        })
      );

      await this.renderRoot(Bar);
      assertHTML('[hi!][function,passed]');
    }

    async '@test a helper passed as an argument is invoked with the arguments of the call'() {
      let plusOne = defineSimpleHelper((value = 0) => (value as number) + 1);
      let Foo = defineComponent(precompileTemplate('{{@value 123}}', { strictMode: true }));
      let Bar = defineComponent(
        precompileTemplate('<Foo @value={{plusOne}}/>', {
          strictMode: true,
          scope: () => ({ plusOne, Foo }),
        })
      );

      await this.renderRoot(Bar);
      assertHTML('124');
    }

    async '@test a helper passed as an argument reads an argument of the call that changes'() {
      let plusOne = defineSimpleHelper((value = 0) => (value as number) + 1);
      let Foo = defineComponent(
        precompileTemplate('[{{@value @n}}][{{@value @n by=1}}]', { strictMode: true })
      );
      let Bar = defineComponent(
        precompileTemplate('<Foo @value={{plusOne}} @n={{@n}}/>', {
          strictMode: true,
          scope: () => ({ plusOne, Foo }),
        })
      );
      let args = trackedObject<Record<string, unknown>>({ n: 1 });

      await this.renderRoot(Bar, args);
      assertHTML('[2][2]');

      args['n'] = 41;
      await renderSettled();
      assertHTML('[42][42]');
    }

    async '@test a helper passed as an argument is invoked with arguments as a sub-expression'() {
      let plusOne = defineSimpleHelper((value = 0) => (value as number) + 1);
      let show = defineSimpleHelper((value: unknown) => `<${String(value)}>`);
      let Foo = defineComponent(
        precompileTemplate('{{show (@value 123)}}', { strictMode: true, scope: () => ({ show }) })
      );
      let Bar = defineComponent(
        precompileTemplate('<Foo @value={{plusOne}}/>', {
          strictMode: true,
          scope: () => ({ plusOne, Foo }),
        })
      );

      await this.renderRoot(Bar);
      assertHTML('&lt;124&gt;');
    }
  }
);

moduleFor(
  'GXT dynamic helper invocation: instances',
  class extends DynamicHelperTestCase {
    async '@test the instance of a curried helper is destroyed when the definition changes'(
      assert: QUnit['assert']
    ) {
      let destroyed: string[] = [];
      class Hello extends InstanceHelper {
        value() {
          return `Hello, ${String(this.args.positional[0])}!`;
        }

        override willDestroy() {
          destroyed.push('Hello');
        }
      }
      class Goodbye extends InstanceHelper {
        value() {
          return `Goodbye, ${String(this.args.positional[0])}!`;
        }

        override willDestroy() {
          destroyed.push('Goodbye');
        }
      }
      let Foo = defineComponent(precompileTemplate('{{@helper}}', { strictMode: true }));
      let Bar = defineComponent(
        precompileTemplate('<Foo @helper={{helper @helper "world"}}/>', {
          strictMode: true,
          scope: () => ({ Foo }),
        })
      );
      let args = trackedObject<Record<string, unknown>>({ helper: Hello });

      await this.renderRoot(Bar, args);
      assertHTML('Hello, world!');
      assert.deepEqual(destroyed, [], 'nothing is destroyed by the render');

      args['helper'] = Goodbye;
      await renderSettled();
      assertHTML('Goodbye, world!');
      assert.deepEqual(destroyed, ['Hello'], 'the instance of the first definition is destroyed');

      args['helper'] = undefined;
      await renderSettled();
      assertHTML('');
      assert.deepEqual(destroyed, ['Hello', 'Goodbye'], 'the instance of the second is destroyed');
    }
  }
);

// A helper whose value lists the arguments it was invoked with.
class ArgsHelperManager {
  capabilities = helperCapabilities('3.23', { hasValue: true });

  createHelper(_definition: object, args: HelperArgs) {
    return args;
  }

  getValue(args: HelperArgs) {
    let named = Object.keys(args.named)
      .sort()
      .map((key) => `${key}=${String(args.named[key])}`);
    return `${args.positional.join(',')}|${named.join(',')}`;
  }
}
const ARGS_HELPER_MANAGER = new ArgsHelperManager();

function defineArgsHelper(): object {
  return setHelperManager(() => ARGS_HELPER_MANAGER, {});
}

moduleFor(
  'GXT dynamic helper invocation: curried helpers',
  class extends DynamicHelperTestCase {
    async '@test a curried helper passed as an argument is invoked with more arguments'() {
      let add = defineSimpleHelper((a: number, b: number) => a + b);
      let Foo = defineComponent(precompileTemplate('{{@value 2}}', { strictMode: true }));
      let Bar = defineComponent(
        precompileTemplate('<Foo @value={{helper add 1}}/>', {
          strictMode: true,
          scope: () => ({ add, Foo }),
        })
      );

      await this.renderRoot(Bar);
      assertHTML('3');
    }

    async '@test a curried helper gets the curried arguments, then the arguments of the call'() {
      let list = defineArgsHelper();
      let Foo = defineComponent(
        precompileTemplate('[{{@value "c" y=@y z=3}}][{{@value}}][{{@value x=0}}]', {
          strictMode: true,
        })
      );
      let Bar = defineComponent(
        precompileTemplate('<Foo @value={{helper (helper list "a" x=1) "b" y=2}} @y={{@y}}/>', {
          strictMode: true,
          scope: () => ({ list, Foo }),
        })
      );
      let args = trackedObject<Record<string, unknown>>({ y: 20 });

      await this.renderRoot(Bar, args);
      assertHTML('[a,b,c|x=1,y=20,z=3][a,b|x=1,y=2][a,b|x=0,y=2]');

      args['y'] = 21;
      await renderSettled();
      assertHTML('[a,b,c|x=1,y=21,z=3][a,b|x=1,y=2][a,b|x=0,y=2]');
    }

    async '@test a curried helper is invoked with more arguments as a sub-expression'() {
      let add = defineSimpleHelper((a: number, b: number) => a + b);
      let show = defineSimpleHelper((value: unknown) => `<${String(value)}>`);
      let Foo = defineComponent(
        precompileTemplate('{{show (@value 2)}}', { strictMode: true, scope: () => ({ show }) })
      );
      let Bar = defineComponent(
        precompileTemplate('<Foo @value={{helper add 1}}/>', {
          strictMode: true,
          scope: () => ({ add, Foo }),
        })
      );

      await this.renderRoot(Bar);
      assertHTML('&lt;3&gt;');
    }
  }
);
