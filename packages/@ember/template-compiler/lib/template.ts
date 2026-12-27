import { assert } from '@ember/debug';
import templateOnly, { type TemplateOnlyComponent } from '@ember/component/template-only';
import {
  defaultId,
  precompile as glimmerPrecompile,
  precompileJSON,
} from '@glimmer/compiler/lib/compiler';
import type { SerializedTemplateWithLazyBlock } from '@glimmer/interfaces';
import { setComponentTemplate } from '@glimmer/manager/lib/public/template';
import templateFactory from '@glimmer/opcode-compiler/lib/template';
import compileOptions, { keywords, RUNTIME_KEYWORDS_NAME } from './compile-options';
import type { EmberPrecompileOptions } from './types';

type ComponentClass = abstract new (...args: any[]) => object;

/**
 * All possible options passed to `template()` may specify a `moduleName`.
 */
export interface BaseTemplateOptions {
  moduleName?: string;
  /**
   * Whether the template should be treated as a strict-mode template. Defaults
   * to `true`.
   */
  strictMode?: boolean;
}

/**
 * When using `template` in a class, you call it in a `static` block and pass
 * the class as the `component` option.
 *
 * ```ts
 * class MyComponent extends Component {
 *   static {
 *     template('{{this.greeting}}, {{@place}}!',
 *       { component: this },
 *       // explicit or implicit option goes here
 *     );
 *   }
 * }
 * ```
 *
 * For the full explicit form, see {@linkcode ExplicitClassOptions}. For the
 * full implicit form, see {@linkcode ImplicitClassOptions}.
 */
export interface BaseClassTemplateOptions<C extends ComponentClass> extends BaseTemplateOptions {
  component: C;
}

/**
 * When using `template` outside of a class (i.e. a "template-only component"), you can pass
 * a `scope` option that explicitly provides the lexical scope for the template.
 *
 * This is called the "explicit form".
 *
 * ```ts
 * const greeting = 'Hello';
 * const HelloWorld = template('{{greeting}} World!', { scope: () => ({ greeting }) });
 * ```
 */
export interface ExplicitTemplateOnlyOptions extends BaseTemplateOptions {
  scope(): Record<string, unknown>;
}

/**
 * When using `template` *inside* a class (see
 * {@linkcode BaseClassTemplateOptions}), you can pass a `scope` option that
 * explicitly provides the lexical scope for the template, just like a template-only
 * component (see {@linkcode ExplicitTemplateOnlyOptions}).
 *
 * ```ts
 * class MyComponent extends Component {
 *   static {
 *     template('{{this.greeting}}, {{@place}}!',
 *       { component: this },
 *       // explicit or implicit option goes here
 *     );
 *   }
 * }
 * ```
 *
 * ## The Scope Function's `instance` Parameter
 *
 * However, the explicit `scope` function in a *class* also takes an `instance` option
 * that provides access to the component's instance.
 *
 * Once it's supported in Handlebars, this will make it possible to represent private
 * fields when using the explicit form.
 *
 * ```ts
 * class MyComponent extends Component {
 *   static {
 *     template('{{this.#greeting}}, {{@place}}!',
 *       { component: this },
 *       scope: (instance) => ({ '#greeting': instance.#greeting }),
 *     );
 *   }
 * }
 * ```
 */
export interface ExplicitClassOptions<
  C extends ComponentClass,
> extends BaseClassTemplateOptions<C> {
  scope(instance?: InstanceType<C>): Record<string, unknown>;
}

/**
 * The *implicit* form of the `template` function takes an `eval` option that
 * allows the runtime compiler to evaluate local template variables without
 * needing to maintain an explicit list of the local variables used in the
 * template scope.
 *
 * The eval options *must* be passed in the following form:
 *
 * ```ts
 * {
 *   eval() { return eval(arguments[0]) }
 * }
 * ```
 *
 * ## Requirements of the `eval` Option
 *
 * **The syntactic form presented above is the only form you should use when
 * passing an `eval` option.**
 *
 * This is _required_ if you want your code to be compatible with the
 * compile-time implementation of `@ember/template-compiler`. While the runtime
 * compiler offers a tiny bit of additional wiggle room, you still need to follow
 * very strict rules.
 *
 * We don't recommend trying to memorize the rules. Instead, we recommend using
 * the snippet presented above and supported by the compile-time implementation.
 *
 * ### The Technical Requirements of the `eval` Option
 *
 * The `eval` function is passed a single parameter that is a JavaScript
 * identifier. This will be extended in the future to support private fields.
 *
 * Since keywords in JavaScript are contextual (e.g. `await` and `yield`), the
 * parameter might be a keyword. The `@ember/template-compiler/runtime` expects
 * the function to throw a `SyntaxError` if the identifier name is not valid in
 * the current scope. (The direct `eval` function takes care of this out of the
 * box.)
 *
 * Requirements:
 *
 * 1. The `eval` method must receive its parameter as `arguments[0]`, which
 *    ensures that the variable name passed to `eval()` is not shadowed by the
 *    function's parameter name.
 * 2. The `eval` option must be a function or concise method, and not an arrow.
 *    This is because arrows do not have their own `arguments`, which breaks
 *    (1).
 * 3. The `eval` method must call "*direct* `eval`", and not an alias of `eval`.
 *    Direct `eval` evaluates the code in the scope it was called from, while
 *    aliased versions of `eval` (including `new Function`) evaluate the code in
 *    the global scope.
 * 4. The `eval` method must return the result of calling "direct `eval`".
 *
 * The easiest way to achieve these requirements is to use the exact syntax
 * presented above. This is *also* the only way to be compatible
 *
 * ## Rationale
 *
 * This is useful for two reasons:
 *
 * 1. This form is a useful _intermediate_ form for the compile-time toolchain.
 *    It allows the content-tag preprocessor to convert the `<template>` syntax
 *    into valid JavaScript without needing to involve full-fledged lexical
 *    analysis.
 * 2. This form is a convenient form for manual prototyping when using the
 *    runtime compiler directly. While it requires some extra typing relative to
 *    `<template>`, it's a mechanical 1:1 transformation of the syntax.
 *
 * In practice, implementations that use a runtime compiler (for example, a
 * playground running completely in the browser) should probably use the
 * `content-tag` preprocessor to convert the template into the implicit form,
 * and then rely on `@ember/template-compiler/runtime` to evaluate the template.
 */
export interface ImplicitEvalOption {
  // the real type is (value: string) => unknown, but RFC #0921 specifies that
  // the syntax is `eval() { return eval(arguments[1]) }`, which won't type
  // check. If we need to verify this, a linter rule would probably be more
  // helpful than types because of the peculiarity of the pattern.
  eval(): unknown;
}

/**
 * When using `template` outside of a class (i.e. a "template-only component"), you can pass
 * an `eval` option that _implicitly_ provides the lexical scope for the template.
 *
 * This is called the "implicit form".
 *
 * ```ts
 * const greeting = 'Hello';
 * const HelloWorld = template('{{greeting}} World!', {
 *   eval() { return arguments[0] }
 * });
 * ```
 *
 * For more details on the requirements of the `eval` option, see {@linkcode ImplicitEvalOption}.
 */
export type ImplicitTemplateOnlyOptions = BaseTemplateOptions & ImplicitEvalOption;

/**
 * When using `template` inside of a class, you can pass an `eval` option that
 * _implicitly_ provides the lexical scope for the template, just as you can
 * with a {@linkcode ImplicitTemplateOnlyOptions | template-only component}.
 *
 * This is called the "implicit form".
 *
 * ```ts
 * class MyComponent extends Component {
 *   static {
 *     template('{{this.greeting}}, {{@place}}!',
 *       { component: this },
 *       eval() { return arguments[0] }
 *     );
 *   }
 * }
 * ```
 *
 * ## Note  on Private Fields
 *
 * The current implementation of `@ember/template-compiler` does not support
 * private fields, but once the Handlebars parser adds support for private field
 * syntax and it's implemented in the Glimmer compiler, the implicit form should
 * be able to support them.
 */
export type ImplicitClassOptions<C extends ComponentClass> = BaseClassTemplateOptions<C> &
  ImplicitEvalOption;

export function template(
  templateString: string,
  options?: ExplicitTemplateOnlyOptions | ImplicitTemplateOnlyOptions
): TemplateOnlyComponent;

export function template<C extends ComponentClass>(
  templateString: string,
  options: ExplicitClassOptions<C> | ImplicitClassOptions<C> | BaseClassTemplateOptions<C>
): C;
export function template(
  templateString: string,
  providedOptions?: BaseTemplateOptions | BaseClassTemplateOptions<any>
): object {
  const options: Partial<EmberPrecompileOptions> = { strictMode: true, ...providedOptions };

  assert(
    'Cannot pass both `eval` and `scope` options to `template()`.',
    !(options.eval && options.scope)
  );

  let wire: SerializedTemplateWithLazyBlock;
  let component: object;

  if (options.eval) {
    const evaluate = buildImplicitEvaluator(options.eval);
    const optionsForCompile = { ...options };
    delete optionsForCompile.scope;
    const normalizedOptions = compileOptions(optionsForCompile);
    component = normalizedOptions.component ?? templateOnly();

    const source = glimmerPrecompile(templateString, normalizedOptions);
    wire = evaluate(`(${source})`) as SerializedTemplateWithLazyBlock;
  } else {
    let ownScope: Record<string, unknown> | undefined;
    const optionsForCompile = { ...options };

    if ('scope' in optionsForCompile && optionsForCompile.scope === undefined) {
      delete optionsForCompile.scope;
    } else if (typeof optionsForCompile.scope === 'function') {
      const rawScope = optionsForCompile.scope();
      ownScope = normalizeExplicitScope(rawScope);
      optionsForCompile.scope = () => ownScope!;
    }

    const normalizedOptions = compileOptions(optionsForCompile);
    component = normalizedOptions.component ?? templateOnly();

    wire = compileWithoutEval(templateString, normalizedOptions, ownScope);
  }

  const compiledTemplate = templateFactory(wire);

  setComponentTemplate(compiledTemplate, component);

  return component;
}

/**
 * Builds the source wireformat JSON block for the implicit eval() form.
 */
function buildImplicitEvaluator(userEval: NonNullable<EmberPrecompileOptions['eval']>) {
  // Wrap the compiled source in a function that receives the keywords
  // container as a parameter. The user's eval evaluates this in the
  // caller's scope, so local variables (like `handleClick`) are captured
  // via closure, while `__keywords__` comes from the function parameter.
  return (source: string) => {
    let wrapperFn = userEval(`(function(${RUNTIME_KEYWORDS_NAME}){ return (${source}); })`) as (
      ...args: unknown[]
    ) => unknown;

    return wrapperFn(keywords);
  };
}

/**
 * Compiles a template directly to its wireformat object without dynamic code
 * evaluation (`new Function`), avoiding CSP `unsafe-eval` requirements and
 * code injection via non-identifier scope keys.
 */
function compileWithoutEval(
  templateString: string,
  normalizedOptions: EmberPrecompileOptions,
  ownScope: Record<string, unknown> | undefined
): SerializedTemplateWithLazyBlock {
  const [block, usedLocals] = precompileJSON(templateString, normalizedOptions);
  const blockJSON = JSON.stringify(block);
  const idFn = normalizedOptions.id || defaultId;
  const id = idFn(JSON.stringify(normalizedOptions.meta) + blockJSON);
  const moduleName = normalizedOptions.meta?.moduleName ?? '(unknown template module)';

  let scope: (() => Record<string, unknown>) | null = null;

  if (usedLocals.length > 0) {
    const reifiedScope = Object.create(null) as Record<string, unknown>;

    for (const name of usedLocals) {
      if (ownScope !== undefined && name in ownScope) {
        reifiedScope[name] = ownScope[name];
      } else if (name === RUNTIME_KEYWORDS_NAME) {
        reifiedScope[name] = keywords;
      } else {
        throw new ReferenceError(`${name} is not defined`);
      }
    }

    scope = () => reifiedScope;
  }

  return {
    id,
    block: blockJSON,
    moduleName,
    scope,
    isStrictMode: normalizedOptions.strictMode ?? false,
  };
}

function isArrayIndex(key: string): boolean {
  const num = Number(key);
  return Number.isInteger(num) && num >= 0 && num < 0xffffffff && String(num) === key;
}

/**
 * Copies own enumerable non-array-index properties into a null-prototype
 * record so compiler lexical-scope membership (`variable in scope`) matches
 * runtime materialization exactly:
 * - Inherited properties (such as `Object.prototype.toString`) are excluded.
 * - Integer array-index keys are excluded because `Object.keys`/`Object.values`
 *   reorder them ahead of string keys, which would shift Glimmer's positional
 *   lexical slots.
 */
function normalizeExplicitScope(rawScope: Record<string, unknown>): Record<string, unknown> {
  const normalized = Object.create(null) as Record<string, unknown>;

  for (const key of Object.keys(rawScope)) {
    if (isArrayIndex(key)) {
      continue;
    }

    // Re-verify own enumerable descriptor on each iteration so an earlier
    // getter deleting a later own property cannot fall through to the
    // prototype chain.
    const descriptor = Object.getOwnPropertyDescriptor(rawScope, key);
    if (descriptor && descriptor.enumerable) {
      normalized[key] =
        'get' in descriptor && descriptor.get ? descriptor.get.call(rawScope) : descriptor.value;
    }
  }

  return normalized;
}
