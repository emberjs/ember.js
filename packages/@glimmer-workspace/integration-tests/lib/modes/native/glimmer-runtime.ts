/**
 * What the tests import from `@glimmer/runtime`, in the gxt-native build: the build's
 * `@glimmer/runtime` entry, and `normalizeProperty`, which that entry leaves out (Glimmer's rule
 * for whether a binding is an attribute or a property; the tests read the DOM back with it).
 */
export * from '@glimmer/runtime';
export { normalizeProperty } from '@glimmer/runtime/lib/dom/props';
