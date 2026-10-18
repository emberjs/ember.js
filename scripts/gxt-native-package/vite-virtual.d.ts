// `<package>/vite/virtual`: the type of the module that the Vite preset makes
// for an app made for @embroider/vite. Such an app lists it in the `types` of
// its tsconfig.json, where it had `@embroider/core/virtual`.

/**
 * The modules of the app by name (`<modulePrefix>/services/store`, …), which
 * the app passes to `ember-resolver` and `ember-load-initializers`.
 */
declare module '@embroider/virtual/compat-modules' {
  const compatModules: Record<string, Record<string, unknown>>;
  export default compatModules;
}
