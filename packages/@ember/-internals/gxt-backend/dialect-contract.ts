/**
 * What the Ember dialect transforms of the compat runtime compile
 * (ast-transforms.ts) and the compat render layer agree on: the names the
 * transforms write into a template and the render layer reads when the
 * template renders, and the registry of HTML comments.
 *
 * This module imports nothing. The render layer imports it, and the
 * transforms do: the transforms themselves come with the runtime compiler
 * (runtime-compiler-install.ts), so an app that compiles no template at
 * runtime ships this module and none of them.
 */

// The `{{on}}` → `{{on-ext}}` rewrite contract: `gxtOnModifierTransform` (ast-transforms.ts)
// rewrites `{{on …}}` to this modifier name, and compile.ts registers the same
// name as an alias for the `on` modifier (`_ensureOnExtAlias`). The hyphen
// guarantees no collision with user modifiers.
export const _GXT_ON_EXT_ALIAS = 'on-ext';

// ── HTML-comment registry ─────────────────────────────────────────────────
// `gxtHtmlCommentTransform` (ast-transforms.ts) registers each `<!-- ... -->`
// body under a unique plain-ASCII token (`registerGxtComment`) and emits
// `(__gxtCommentLookup "<token>")`; the `__gxtCommentLookup` resolver in
// compile.ts reads it back at render time via `lookupGxtComment` (so
// curly-brace-containing comment bodies never go through the GXT parser). The
// counter monotonically increments so each token is unique within the process.
const _gxtCommentRegistry: Record<string, string> = Object.create(null);
let _gxtCommentCounter = 0;

/** Registers the literal source of an HTML comment; returns its token. */
export function registerGxtComment(source: string): string {
  const token = `__gxtCmt_${++_gxtCommentCounter}`;
  _gxtCommentRegistry[token] = source;
  return token;
}

/** Resolve a registry token back to its literal HTML-comment source (or ''). */
export function lookupGxtComment(token: unknown): string {
  const key = typeof token === 'string' ? token : String(token ?? '');
  return _gxtCommentRegistry[key] || '';
}

/**
 * The keywords a strict-mode scope can shadow in block position, each with the
 * scope name compile.ts binds the scope's value to for
 * `gxtShadowedKeywordTransform` (ast-transforms.ts).
 */
export const GXT_SHADOWED_KEYWORD_ALIASES: Readonly<Record<string, string>> = {
  if: 'GxtShadowedIfBinding',
  unless: 'GxtShadowedUnlessBinding',
  each: 'GxtShadowedEachBinding',
  'each-in': 'GxtShadowedEachInBinding',
  let: 'GxtShadowedLetBinding',
  with: 'GxtShadowedWithBinding',
  input: 'GxtShadowedInputBinding',
  textarea: 'GxtShadowedTextareaBinding',
};

/** The attribute of an `<ember-outlet>` whose template has no `@outlet`, and its value. */
export const OUTLET_SOURCE_ATTRIBUTE = 'data-outlet';
export const OUTLET_FROM_SCOPE = 'scope';

// The internal argument `gxtAngleBracketDynamicTransform` (ast-transforms.ts) gives an angle-bracket
// invocation through a path; its value is the path. `$_dc_ember`
// (ember-gxt-wrappers.ts) reads it and drops it from the component's arguments
// (an `_`-prefixed key).
export const GXT_ANGLE_BRACKET_KEY = '__gxtAngleBracket__';

/**
 * The named-argument marker of a block scope (`gxtBlockParamsTransform`, ast-transforms.ts): the
 * `$_dc` invocation whose arguments carry it is the block of a by-name
 * component invocation, not a component (compile.ts `$_dc` returns a
 * `GxtBlockScope` for it).
 */
export const GXT_BLOCK_SCOPE_KEY = '__gxtBlockScope__';

// The named-argument key that carries a helper call's site id (see
// `gxtHelperCallSiteTransform`, ast-transforms.ts); `$_maybeHelper_ember` takes it out of the
// call's named arguments before anything else reads them.
export const GXT_HELPER_SITE_KEY = '__gxtSite';
