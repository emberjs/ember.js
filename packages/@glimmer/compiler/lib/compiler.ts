import type { Nullable, SerializedTemplateBlock, TemplateJavascript } from '@glimmer/interfaces';
import type {
  PrecompileOptions,
  PrecompileOptionsWithLexicalScope,
  TemplateIdFn,
} from '@glimmer/syntax/lib/parser/tokenizer-event-handlers';
import { LOCAL_TRACE_LOGGING } from '@glimmer/local-debug-flags';
import * as src from '@glimmer/syntax/lib/source/api';
import { normalize } from '@glimmer/syntax/lib/v2/normalize';
import { LOCAL_LOGGER } from '@glimmer/util';

import pass0 from './passes/1-normalization/index';
import { visit as pass2 } from './passes/2-encoding/index';

declare function require(id: 'crypto'): Crypto;
declare function require(id: string): unknown;

interface Crypto {
  createHash(alg: 'sha1'): {
    update(src: string, encoding: 'utf8'): void;
    digest(encoding: 'base64'): string;
  };
}

export const defaultId: TemplateIdFn = (() => {
  /* prettier-ignore */
  const req = (
    // @ts-expect-error using node API here, but only here
    typeof module === 'object' && typeof module.require === 'function'
      ? // @ts-expect-error using node API here, but only here
        module.require
      : (globalThis as any).require
  ) as typeof require | undefined;

  if (req) {
    try {
      const crypto = req('crypto');

      const idFn: TemplateIdFn = (src) => {
        const hash = crypto.createHash('sha1');
        hash.update(src, 'utf8');
        // trim to 6 bytes of data (2^48 - 1)
        return hash.digest('base64').substring(0, 8);
      };

      idFn('test');

      return idFn;
    } catch {
      // do nothing
    }
  }

  return function idFn() {
    return null;
  };
})();

const defaultOptions: PrecompileOptions = {
  id: defaultId,
};

/*
 * Compile a template string into its JSON-serializable wire-format block and
 * list of referenced lexical scope names.
 *
 * @method precompileJSON
 * @param {string} string a Glimmer template string
 * @return {[SerializedTemplateBlock, string[]]} compiled block and used locals
 */
export function precompileJSON(
  string: Nullable<string>,
  options: PrecompileOptions | PrecompileOptionsWithLexicalScope = defaultOptions
): [block: SerializedTemplateBlock, usedLocals: string[]] {
  const source = new src.Source(string ?? '', options.meta?.moduleName);
  const [ast, locals] = normalize(source, { lexicalScope: () => false, ...options });
  const block = pass0(source, ast, options.strictMode ?? false).mapOk((pass2In) => {
    return pass2(pass2In);
  });

  if (LOCAL_TRACE_LOGGING) {
    LOCAL_LOGGER.debug(`Template ->`, block);
  }

  if (block.isOk) {
    return [block.value, locals];
  } else {
    throw block.reason;
  }
}

/*
 * Compile a string into a template javascript string.
 *
 * Example usage:
 *     import { precompile } from '@glimmer/compiler';
 *     import { templateFactory } from 'glimmer-runtime';
 *     let templateJs = precompile("Howdy {{name}}");
 *     // Note: JSON.parse works when no lexical scope function is emitted
 *     let factory = templateFactory(JSON.parse(templateJs));
 *     let template = factory.create(env);
 *
 * @method precompile
 * @param {string} string a Glimmer template string
 * @return {string} a template javascript string
 */
export function precompile(
  source: string,
  options: PrecompileOptions | PrecompileOptionsWithLexicalScope = defaultOptions
): TemplateJavascript {
  const [block, usedLocals] = precompileJSON(source, options);

  const moduleName = options.meta?.moduleName;
  const idFn = options.id || defaultId;
  const blockJSON = JSON.stringify(block);
  const id: unknown = idFn(JSON.stringify(options.meta) + blockJSON);

  const fields: string[] = [];

  if (id !== undefined) {
    fields.push(`"id":${JSON.stringify(id)}`);
  }

  fields.push(`"block":${JSON.stringify(blockJSON)}`);
  fields.push(`"moduleName":${JSON.stringify(moduleName ?? '(unknown template module)')}`);

  if (usedLocals.length > 0) {
    const scopeEntries = usedLocals.map((name) => {
      // Reserved words like "this" can't use shorthand property syntax
      if (name === 'this') {
        return `"this":this`;
      }
      return name;
    });
    const scopeFn = `()=>({${scopeEntries.join(',')}})`;
    fields.push(`"scope":${scopeFn}`);
  }

  fields.push(`"isStrictMode":${JSON.stringify(options.strictMode ?? false)}`);

  return `{${fields.join(',')}}`;
}

export type { PrecompileOptions };
