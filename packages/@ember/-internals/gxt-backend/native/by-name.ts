// gxt NATIVE layer — resolution by name, for the templates that have names:
// loose-mode templates (native/resolver.ts has what resolves one).
//
// An entry of the native dist of its own, which registers when it is
// evaluated: the lookups that the component, helper and modifier managers
// resolve a name with (native/name-resolution.ts), and the gxt host hooks of
// a loose template (`resolveComponentOrHelper` for an ambiguous
// `{{foo-bar}}`, and in a development build `looseBuiltins`). No module of
// the dist's app closure imports it: the gxt compiler imports it into the
// modules whose templates are loose (NATIVE_COMPILER_OPTIONS.byNameRuntime),
// and native/runtime-compile.ts imports it for templates compiled at runtime.
import type { InternalOwner } from '@ember/-internals/owner';
import { DEBUG } from '@glimmer/env';
import { registerHostHooks } from '@lifeart/gxt';
import { setNameResolution } from './name-resolution';
import { documentedDrop } from './not-implemented';
import {
  assertLooseBuiltins,
  componentNotFound,
  helperNotFound,
  lookupComponent,
  lookupHelper,
  lookupModifier,
  modifierNotFound,
  resolveComponentOrHelper,
} from './resolver';
import ClassicComponentStub from './stubs/component';

setNameResolution({
  component(owner, name) {
    const definition = lookupComponent(owner as InternalOwner, name);
    if (definition === null) throw componentNotFound(name);
    if (
      typeof definition === 'function' &&
      (definition as { prototype?: unknown }).prototype instanceof ClassicComponentStub
    ) {
      // a classic `@ember/component` subclass registered by name
      documentedDrop(
        'Classic `@ember/component` Component',
        'Use @glimmer/component (or a template-only component) instead.'
      );
    }
    return definition;
  },
  helper(owner, name) {
    const definition = lookupHelper(owner as InternalOwner | undefined, name);
    if (definition === null) throw helperNotFound(name);
    return definition;
  },
  modifier(owner, name) {
    const definition = lookupModifier(owner as InternalOwner | undefined, name);
    if (definition === null) throw modifierNotFound(name);
    return definition;
  },
});

registerHostHooks({
  // Loose-mode ambiguous append (a content-position `{{name …}}` in a loose
  // template compiles to `$_looseAppend` under
  // NATIVE_FLAGS.EMBER_LOOSE_COMPONENTS): component, else helper.
  resolveComponentOrHelper,
  // Loose-mode built-ins gxt lowers itself (`array` / `fn` / `hash` /
  // `unique-id`): the classic resolver's overwritten-built-in assertion.
  looseBuiltins: DEBUG ? assertLooseBuiltins : undefined,
});
