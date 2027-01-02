// gxt NATIVE layer — the RUNTIME template compiler. Alias target for
//   - `internal-test-helpers/lib/compile`  (default export `compile(source,
//     options, scopeValues)` → a TemplateFactory: RenderingTestCase /
//     ApplicationTestCase templates), and
//   - `@ember/template-compiler/runtime`    (`template(source, options)`: the
//     public runtime `<template>` compiler, strict mode by default).
//
// It compiles with the gxt runtime compiler under the SAME `NATIVE_FLAGS`
// object the AOT vite plugin uses (scripts/gxt-alias-map.mjs, so the two cannot
// drift) through gxt `compileTemplateSource`, which shares the AOT assembler's
// template-function wrapper: a template compiled here is the exact function the
// AOT build would emit for it. The source is evaluated with every free gxt
// runtime identifier bound to the export of the same name from `@lifeart/gxt` —
// the AOT import source — so nothing is installed on globalThis (no
// `setupGlobalScope`, no Map/Set patching).
//
// A template that uses `{{mount}}` calls `$_mount`, which an AOT module
// imports from native/mount.ts (the gxt compiler's `mountRuntime`); here the
// compiler lists it among the names the HOST binds (`hostNames`), and it is
// bound to that module's export.
//
// A template that calls the keyword `mut`, `readonly` or `unbound` calls the
// helpers of native/keywords.ts, which an AOT module imports from that module
// (the gxt compiler's `keywordRuntime`); here they are host names as well.
//
// NEVER part of an app closure: it pulls the gxt compiler + @glimmer/syntax.
// Only tests and explicit runtime compilation import it (`--assert-native`
// forbids the compiler chunks in the modern app).
//
// Template shapes:
//   - strict (`strictMode: true`, the runtime `template()` default): a
//     `$_tpl`-branded template-only component function, exactly like an AOT
//     `.gjs` `<template>`; `this` = the component (self === node);
//   - loose (`strictMode: false`, the test-helper `compile()` default): the same
//     function, marked LOOSE (template-factory.ts): a host renders it with a
//     self (`selfComponent`) — the test context, a route's controller.
import { DEBUG } from '@glimmer/env';
import * as gxtRuntime from '@lifeart/gxt';
import { $SELF, $_tpl } from '@lifeart/gxt';
import { compileTemplateSource, type TemplateSource } from '@lifeart/gxt/runtime-compiler';
// The ONE flag constant shared with the AOT vite plugin (vite.config.mjs).
import { NATIVE_DEBUG_FLAGS, NATIVE_FLAGS } from '../../../../../scripts/gxt-alias-map.mjs';
import LinkTo from '@ember/-internals/glimmer/lib/components/link-to';
// What an AOT module imports where its templates need it, for every template
// compiled at runtime: resolution by name (a loose template), the entries of
// an `{{#each-in}}` source and the `{{debugger}}` statement.
import './by-name';
import './debugger';
import './each-in';
import Input from './input';
import { $_mut, $_mutGet, $_readonly, $_set, $_setGet, $_unbound } from './keywords';
import { setComponentTemplate } from './manager-api';
import { $_mount } from './mount';
import { gt, gte, lt, lte, neq } from './runtime-helpers';
import {
  factoryForTemplate,
  markLooseTemplate,
  type GxtTemplate,
  type NativeTemplateFactory,
} from './template-factory';
import { templateOnlyComponent } from './template-only';
import Textarea from './textarea';

export { NATIVE_FLAGS };
// `@ember/template-compiler`'s RFC 1070 allowed-globals list (pure data; test
// modules iterate it).
export { ALLOWED_GLOBALS } from '@ember/template-compiler/lib/plugins/allowed-globals';

interface CompileOptions {
  strictMode?: boolean;
  moduleName?: string;
  meta?: { moduleName?: string };
  locals?: string[];
  [key: string]: unknown;
}

type Evaluator = (
  source: string,
  names: readonly string[],
  values: readonly unknown[]
) => GxtTemplate;

// Every gxt runtime identifier a template may reference → its `@lifeart/gxt`
// export. A missing export is a seam bug (the compiler emits a symbol the main
// entry does not provide): fail loudly, never bind `undefined`.
const RUNTIME = gxtRuntime as unknown as Record<string, unknown>;
const runtimeValuesCache = new Map<string, readonly unknown[]>();

function runtimeValues(names: readonly string[]): readonly unknown[] {
  const key = names.join(',');
  let values = runtimeValuesCache.get(key);
  if (values === undefined) {
    const missing = names.filter((name) => !(name in RUNTIME));
    if (missing.length > 0) {
      throw new Error(
        `native runtime compile: @lifeart/gxt does not export ${missing.join(', ')} (a symbol the gxt compiler emits under NATIVE_FLAGS)`
      );
    }
    values = names.map((name) => RUNTIME[name]);
    runtimeValuesCache.set(key, values);
  }
  return values;
}

// The names a template may reference that are Ember's own, not gxt's
// (`TemplateSource.hostNames`).
const HOST_VALUES: Readonly<Record<string, unknown>> = {
  $_mount,
  $_mut,
  $_mutGet,
  $_readonly,
  $_set,
  $_setGet,
  $_unbound,
};

function hostValues(names: readonly string[]): unknown[] {
  return names.map((name) => {
    if (!Object.prototype.hasOwnProperty.call(HOST_VALUES, name)) {
      throw new Error(
        `native runtime compile: the gxt compiler emitted \`${name}\`, a host name the native layer does not provide`
      );
    }
    return HOST_VALUES[name];
  });
}

function describeErrors(result: TemplateSource, moduleName: string): string {
  const details = result.errors
    .map((error) => {
      const e = error as { message?: string; line?: number; column?: number };
      return e.line !== undefined
        ? `${e.message} (${moduleName} @ L${e.line}:C${e.column})`
        : e.message;
    })
    .join('\n');
  return `Template compilation failed:\n${details}`;
}

const VALID_IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

function compileToFunction(
  templateSource: string,
  {
    moduleName,
    bindings,
    lexicalScope,
    strictMode,
    evaluate,
  }: {
    moduleName: string;
    bindings: readonly string[];
    lexicalScope?: (name: string) => boolean;
    /** `false`: a LOOSE template — free names resolve by name. */
    strictMode: boolean;
    evaluate: Evaluator;
  }
): GxtTemplate {
  const result = compileTemplateSource(templateSource, {
    // DEBUG: also the argument labels (the debug labels of helper / modifier
    // argument references).
    flags: DEBUG ? NATIVE_DEBUG_FLAGS : NATIVE_FLAGS,
    bindings: new Set(bindings),
    moduleName,
    lexicalScope,
    strictMode,
  });
  if (result.errors.length > 0) {
    throw new Error(describeErrors(result, moduleName));
  }
  const names = result.scopeNames;
  const hostNames = result.hostNames;
  if (hostNames.length === 0) return evaluate(result.source, names, runtimeValues(names));
  return evaluate(
    result.source,
    [...names, ...hostNames],
    [...runtimeValues(names), ...hostValues(hostNames)]
  );
}

// Bind the runtime identifiers + the lexical scope values as parameters of a
// fresh function whose body returns the template function.
function evaluateWithScope(scope: Record<string, unknown>): Evaluator {
  const scopeNames = Object.keys(scope);
  for (const name of scopeNames) {
    if (!VALID_IDENTIFIER.test(name)) {
      throw new Error(`native runtime compile: invalid scope name \`${name}\``);
    }
  }
  const scopeValues = scopeNames.map((name) => scope[name]);
  return (source, names, values) => {
    const shadowed = new Set(scopeNames);
    const runtimeNames = names.filter((name) => !shadowed.has(name));
    const runtimeVals = values.filter((_, i) => !shadowed.has(names[i]!));
    const make = new Function(...runtimeNames, ...scopeNames, `"use strict";\nreturn ${source};`);
    return make(...runtimeVals, ...scopeValues) as GxtTemplate;
  };
}

// Ember's built-in components that a loose-mode template names without
// importing them. Nothing registers them by name (an app ships only the ones
// it uses), so a loose template that has the tag gets the component as a
// value of its scope, as a strict-mode template that imports it has it.
const BUILT_INS: ReadonlyArray<readonly [name: string, tag: RegExp, definition: object]> = [
  ['Input', /<Input[\s/>]/, Input],
  ['Textarea', /<Textarea[\s/>]/, Textarea],
  ['LinkTo', /<LinkTo[\s/>]/, LinkTo],
];

// The scope of the loose-mode template `source`: `scope` and the built-in
// components whose tags the template has, unless `scope` has the name.
function looseScope(source: string, scope: Record<string, unknown>): Record<string, unknown> {
  let result = scope;
  for (const [name, tag, definition] of BUILT_INS) {
    if (!tag.test(source) || Object.prototype.hasOwnProperty.call(scope, name)) continue;
    if (result === scope) result = { ...scope };
    result[name] = definition;
  }
  return result;
}

// Ember's keyword helpers that the gxt compiler has no built-in for. A
// strict-mode template calls them without importing them: Ember's template
// compiler gives it the helper as a value of its scope (`auto-import-builtins`),
// and so does this one, unless the scope has the name. A loose-mode template
// finds them by name (native/resolver.ts).
const STRICT_KEYWORDS: Readonly<Record<string, unknown>> = { neq, gt, gte, lt, lte };
const STRICT_KEYWORD = /\b(?:neq|gte?|lte?)\b/;

// The keyword helpers a strict-mode template `source` gets: the ones whose
// names `isBound` does not report as names of the template's scope.
function strictKeywords(
  source: string,
  isBound: (name: string) => boolean
): Record<string, unknown> {
  const keywords: Record<string, unknown> = {};
  if (!STRICT_KEYWORD.test(source)) return keywords;
  for (const name of Object.keys(STRICT_KEYWORDS)) {
    if (!isBound(name)) keywords[name] = STRICT_KEYWORDS[name];
  }
  return keywords;
}

// The scope of the strict-mode template `source`: `scope` and the keyword
// helpers (see STRICT_KEYWORDS), unless `scope` has the name.
function strictScope(source: string, scope: Record<string, unknown>): Record<string, unknown> {
  const keywords = strictKeywords(source, (name) =>
    Object.prototype.hasOwnProperty.call(scope, name)
  );
  return Object.keys(keywords).length === 0 ? scope : { ...keywords, ...scope };
}

/**
 * `internal-test-helpers/lib/compile`: compile a template string to a native
 * TemplateFactory. Loose by default (`strictMode: false`, the classic test
 * helper default): `this` is the host-supplied self.
 */
export default function compile(
  templateSource: string,
  options: CompileOptions = {},
  scopeValues: Record<string, unknown> = {}
): NativeTemplateFactory {
  const moduleName = options.moduleName ?? options.meta?.moduleName ?? '(unknown template module)';
  const strictMode = options.strictMode === true;
  const scope = strictMode
    ? strictScope(templateSource, scopeValues)
    : looseScope(templateSource, scopeValues);
  const template = compileToFunction(templateSource, {
    moduleName,
    bindings: Object.keys(scope),
    strictMode,
    evaluate: evaluateWithScope(scope),
  });
  if (!strictMode) markLooseTemplate(template);
  return factoryForTemplate(template);
}

// ---------------------------------------------------------------- template()
interface TemplateOptions {
  strictMode?: boolean;
  moduleName?: string;
  component?: object;
  scope?: () => Record<string, unknown>;
  eval?: (source: string) => unknown;
}

// The implicit (`eval`) form: a name is lexical when the caller's eval can
// resolve it (`eval('name')` throws a ReferenceError otherwise).
function evalScope(userEval: (source: string) => unknown): (name: string) => boolean {
  return (name) => {
    if (!VALID_IDENTIFIER.test(name) || name === 'this' || name === 'arguments') return false;
    try {
      userEval(name);
      return true;
    } catch (error) {
      if (error instanceof ReferenceError || error instanceof SyntaxError) return false;
      throw error;
    }
  };
}

// `bound`: values the template gets besides the caller's scope, by name.
function evaluateWithEval(
  userEval: (source: string) => unknown,
  bound: Record<string, unknown>
): Evaluator {
  const boundNames = Object.keys(bound);
  const boundValues = boundNames.map((name) => bound[name]);
  return (source, names, values) => {
    const make = userEval(
      `(function (${[...names, ...boundNames].join(', ')}) { "use strict"; return ${source}; })`
    ) as (...args: unknown[]) => GxtTemplate;
    return make(...values, ...boundValues);
  };
}

/**
 * `@ember/template-compiler/runtime` `template()`: a runtime `<template>`.
 * Strict mode by default; lexical scope from `scope: () => ({…})` (explicit)
 * or the caller's `eval` (implicit). With `component`, the template becomes
 * that class's template; otherwise a template-only component.
 */
export function template(templateString: string, options: TemplateOptions = {}): object {
  const moduleName = options.moduleName ?? '(runtime template)';
  let compiled: GxtTemplate;
  let explicitThis: { value: unknown } | null = null;
  const strictMode = options.strictMode !== false;
  if (typeof options.eval === 'function') {
    const lexicalScope = evalScope(options.eval);
    const keywords = strictMode ? strictKeywords(templateString, lexicalScope) : {};
    compiled = compileToFunction(templateString, {
      moduleName,
      bindings: Object.keys(keywords),
      lexicalScope,
      strictMode,
      evaluate: evaluateWithEval(options.eval, keywords),
    });
  } else {
    let scope: Record<string, unknown> = Object.assign({}, options.scope?.());
    if (Object.prototype.hasOwnProperty.call(scope, 'this')) {
      // `scope: () => ({ this: state })`: the template's self is `state`.
      explicitThis = { value: scope['this'] };
      delete scope['this'];
    }
    scope = strictMode ? strictScope(templateString, scope) : looseScope(templateString, scope);
    compiled = compileToFunction(templateString, {
      moduleName,
      bindings: Object.keys(scope),
      strictMode,
      evaluate: evaluateWithScope(scope),
    });
  }
  if (explicitThis !== null) {
    const inner = compiled;
    const self = explicitThis.value;
    compiled = $_tpl(function ExplicitThisTemplate(this: Record<symbol, unknown>): unknown {
      this[$SELF] = self;
      return inner.apply(this, arguments as unknown as unknown[]);
    }) as GxtTemplate;
  }
  if (!strictMode) markLooseTemplate(compiled);
  const component = options.component ?? templateOnlyComponent(moduleName);
  if (DEBUG && typeof component !== 'object' && typeof component !== 'function') {
    throw new Error('template(): `component` must be a component class or definition');
  }
  return setComponentTemplate(factoryForTemplate(compiled), component);
}
