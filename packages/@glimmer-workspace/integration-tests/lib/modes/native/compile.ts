import type { Nullable, Template, TemplateFactory } from '@glimmer/interfaces';
import type { PrecompileOptions, PrecompileOptionsWithLexicalScope } from '@glimmer/syntax';
import compile from 'internal-test-helpers/lib/compile';

/**
 * `../../compile` for the gxt-native build: the same two functions over the native runtime
 * compiler, which the build gives as the default export of `internal-test-helpers/lib/compile`
 * (`compile(source, options, scopeValues)`).
 *
 * That compiler runs no Glimmer AST plugins: a template compiled with `plugins.ast` throws.
 * `keywords` is ignored, as in `../../compile`.
 */
export function preprocess(
  templateSource: string,
  options?: PrecompileOptions,
  owner: object = {}
): Template {
  return createTemplate(templateSource, options)(owner);
}

export function createTemplate(
  templateSource: Nullable<string>,
  options: PrecompileOptions | PrecompileOptionsWithLexicalScope = {},
  scopeValues: Record<string, unknown> = {}
): TemplateFactory {
  if (options.plugins?.ast !== undefined && options.plugins.ast.length > 0) {
    throw new Error(
      'the gxt-native runtime compiler runs no Glimmer AST plugins (`registerPlugin`, `plugins.ast`)'
    );
  }
  let locals = 'locals' in options && options.locals ? options.locals : [];
  let moduleName = options.meta?.moduleName;
  return compile(
    templateSource as string,
    {
      ...(options.strictMode === undefined ? {} : { strictMode: options.strictMode }),
      ...(moduleName === undefined ? {} : { moduleName }),
    },
    {
      ...Object.fromEntries(locals.map((name) => [name, undefined])),
      ...scopeValues,
    }
  );
}
