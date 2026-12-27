/**
@module ember
*/
import { defaultId, precompileJSON } from '@glimmer/compiler';
import type { SerializedTemplateWithLazyBlock, TemplateFactory } from '@glimmer/interfaces';
import { template } from '@ember/-internals/glimmer';
import type { EmberPrecompileOptions } from '../types';
import compileOptions from './compile-options';

function isArrayIndex(key: string): boolean {
  const num = Number(key);
  return Number.isInteger(num) && num >= 0 && num < 0xffffffff && String(num) === key;
}

/**
  Uses HTMLBars `compile` function to process a string into a compiled template.
  This is not present in production builds.
  @private
  @method compile
  @param {String} templateString This is the string to be compiled by HTMLBars.
  @param {Object} options This is an options hash to augment the compiler options.
*/
export default function compile(
  templateString: string,
  options: Partial<EmberPrecompileOptions> = {}
): TemplateFactory {
  if (!template) {
    throw new Error(
      'Cannot call `compile` with only the template compiler loaded. Please load `ember.debug.js` or `ember.prod.js` prior to calling `compile`.'
    );
  }

  const normalizedOptions = compileOptions(options);
  const [block, usedLocals] = precompileJSON(templateString, normalizedOptions);
  const blockJSON = JSON.stringify(block);
  const idFn = normalizedOptions.id || defaultId;

  let scope: (() => Record<string, unknown>) | null = null;

  // Resolve any referenced `locals` / `lexicalScope` bindings strictly against
  // `globalThis` without dynamic `new Function` evaluation (CSP-safe). Classic
  // script top-level `let`/`const`/`class` declarations that are not properties
  // of `globalThis` are intentionally not dynamically evaluated; callers needing
  // lexical bindings should use `template(..., { scope })` from
  // `@ember/template-compiler/runtime`.
  if (usedLocals.length > 0) {
    scope = () => {
      const reifiedScope = Object.create(null) as Record<string, unknown>;

      for (const name of usedLocals) {
        if (isArrayIndex(name)) {
          throw new SyntaxError(`Invalid lexical scope identifier: ${name}`);
        }

        if (name === 'this') {
          reifiedScope[name] = globalThis;
        } else if (name in globalThis) {
          reifiedScope[name] = (globalThis as Record<string, unknown>)[name];
        } else {
          throw new ReferenceError(`${name} is not defined`);
        }
      }

      return reifiedScope;
    };
  }

  const wire: SerializedTemplateWithLazyBlock = {
    id: idFn(JSON.stringify(normalizedOptions.meta) + blockJSON),
    block: blockJSON,
    moduleName: normalizedOptions.meta?.moduleName ?? '(unknown template module)',
    scope,
    isStrictMode: normalizedOptions.strictMode ?? false,
  };

  return template(wire);
}
