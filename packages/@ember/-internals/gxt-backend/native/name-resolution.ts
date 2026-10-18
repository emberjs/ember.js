// gxt NATIVE layer — where the managers get resolution by name from.
//
// A name reaches the component, helper and modifier managers as a string
// from a loose-mode template (a free `<FooBar>`, `{{foo-bar}}`,
// `<div {{foo-bar}}>`, a `component` / `helper` / `modifier` keyword given a
// string). What resolves it (the registry lookups of classic Ember, its
// built-in names and Glimmer's errors) is native/by-name.ts, a module that the
// managers do not import: the gxt compiler imports it into the modules whose
// templates are loose (NATIVE_COMPILER_OPTIONS.byNameRuntime), and the runtime
// compiler has it. An app whose templates are all strict ships none of it.
//
// Until that module is loaded there are no names: resolving one throws an
// error that says so. The exceptions are the keywords that the gxt compiler
// passes by name in a strict-mode template too, when the template does not
// import them: the helpers `neq`, `gt`, `gte`, `lt` and `lte`
// (native/helper-manager.ts) and the modifier `on` (native/modifier-manager.ts).
import { DEBUG } from '@glimmer/env';

/** What native/by-name.ts installs. Each throws Glimmer's error for a miss. */
export interface NameResolution {
  component(owner: object, name: string): object;
  helper(owner: object | undefined, name: string): object;
  modifier(owner: object | undefined, name: string): object;
}

let installed: NameResolution | null = null;

export function setNameResolution(resolution: NameResolution): void {
  installed = resolution;
}

/** The installed resolution, or null while native/by-name.ts is not loaded. */
export function installedNameResolution(): NameResolution | null {
  return installed;
}

/** The error for a name of `kind` that arrives while nothing resolves names. */
export function noNameResolution(kind: 'component' | 'helper' | 'modifier', name: string): Error {
  return new Error(
    DEBUG
      ? `Attempted to resolve \`${name}\`, which was expected to be a ${kind}, by name, but the module that resolves names (\`@ember/-internals/gxt-backend/native/by-name\`) is not loaded. The gxt compiler imports it into a module whose template is in loose mode (its \`byNameRuntime\` option); a strict-mode template has no names, it gets a ${kind} as a value of its scope.`
      : `no resolution by name: ${kind} \`${name}\``
  );
}

/** The installed resolution, for the `name` of a `kind`; throws while there is none. */
export function nameResolution(
  kind: 'component' | 'helper' | 'modifier',
  name: string
): NameResolution {
  if (installed === null) throw noNameResolution(kind, name);
  return installed;
}
