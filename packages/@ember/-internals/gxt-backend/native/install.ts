// gxt NATIVE layer — the one place the native layer wires itself into gxt.
// Imported for its side effect by native/renderer.ts (the module every Ember
// render path and the application registry load, the edge classic uses for its
// VM global context). Registers once; named imports only, so nothing else of
// gxt is retained.
import { DEBUG } from '@glimmer/env';
import { registerHostHooks, registerHostManagers } from '@lifeart/gxt';
import {
  getProp,
  installRenderLoop,
  normalizeAttrValue,
  scheduleRevalidate,
  toBool,
  trustedAttrValue,
} from './host-hooks';
import { helperManager } from './helper-manager';
import { componentManager, resolveComponentName } from './managers';
import { modifierManager } from './modifier-manager';
import { Outlet } from './outlet';
import { classifyContent, consumeEachSource, hostAssert } from './content';

let installed = false;

// gxt's item reference follow runtime (a yielded block and an `{{#in-element}}`
// of a `key="@index"` or `{{#each-in}}` row follow the item now at the row) is
// not installed here for every app: a template that keys a list by position
// or renders `{{#each-in}}` installs it from `@lifeart/gxt/item-references`
// where it is compiled, and the runtime compiler installs it for a template
// compiled at runtime (gxt `setupGlobalScope`).

// Three host hooks are not registered here either, each for the templates
// that need it: resolution by name for a loose-mode template
// (native/by-name.ts), the entries of an `{{#each-in}}` source
// (native/each-in.ts) and the `{{debugger}}` statement (native/debugger.ts).
// The gxt compiler imports the module into the modules whose templates use
// the feature (NATIVE_COMPILER_OPTIONS), and the runtime compiler imports the
// three, so an app whose templates use none ships none.

export function install(): void {
  if (installed) return;
  installed = true;
  registerHostHooks({
    scheduleRevalidate,
    toBool,
    normalizeAttrValue,
    // A trusting `style={{{value}}}` (gxt `$_trustAttr`): marked so the DEV
    // untrusted-style warning in normalizeAttrValue skips it (Glimmer's
    // TrustingDynamicAttribute). Production has no warning and no marker.
    trustedAttrValue: DEBUG ? trustedAttrValue : undefined,
    resolveComponentName,
    // `{{outlet}}` (`$_outlet(ctx)` under NATIVE_FLAGS.EMBER_OUTLET)
    outletComponent: Outlet,
    // Template property reads (every member segment of a `this.*` /
    // `@arg.*` / block-param path compiles to `$__tag(obj, "key")` under
    // NATIVE_FLAGS.EMBER_PROPERTY_TAGS): Glimmer's global-context getProp —
    // consumes tagFor(obj, key) (+ the `[]` tag of an array value) and honours
    // `unknownProperty`, so `set()` / `notifyPropertyChange()` on untracked
    // properties re-render. Metal's `_getProp` (host-hooks.ts).
    getProp,
    // Glimmer dynamic content: `{{value}}` renders trusted HTML /
    // components / helpers by what the value is.
    classifyContent,
    // `{{#each}}` sources: the `[]` tag classic's `(-track-array)` consumes
    // (an ArrayProxy's own), whatever expression the source is.
    consumeEachSource,
    // gxt's Glimmer-parity runtime assertions (in-element) via @ember/debug.
    assert: hostAssert,
  });
  registerHostManagers({
    component: componentManager as never,
    helper: helperManager as never,
    modifier: modifierManager as never,
  });
  installRenderLoop();
}

install();
