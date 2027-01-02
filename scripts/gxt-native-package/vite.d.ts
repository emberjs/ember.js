import type { Plugin } from 'vite';

export interface EmberGxtNativeOptions {
  /**
   * Which Ember dist and gxt compile mode to use. Default: `development` for
   * the dev server and `vite build --mode development`, `production` otherwise.
   * With `development`, the build runs with `NODE_ENV=development`.
   */
  mode?: 'development' | 'production';
}

/**
 * Resolves Ember's modules into this package's dist and compiles `.gjs` / `.gts`
 * / `precompileTemplate()` with the gxt compiler under the dist's own flags.
 * Vite's own transform of TypeScript is off, unless the config has options
 * for it (`oxc`; `esbuild` on Vite 7): the app's Babel compiles its `.js` /
 * `.ts` files.
 * On the dev server an edit of a module reloads the page (no module accepts
 * a hot update), and an edit of a style sheet replaces it in the page. The
 * packages that the app's own modules import are named for the dev server's
 * dependency pre-bundling, so that it has them before it serves a page.
 * For an app made for @embroider/vite, it also provides what the files of
 * such an app name: the module map `@embroider/virtual/compat-modules`
 * (typed by `<package>/vite/virtual`), imports of the app by its package
 * name, and the `{{content-for}}` tags and `/@embroider/virtual/…` URLs of its
 * HTML pages.
 */
export function emberGxtNative(options?: EmberGxtNativeOptions): Plugin[];
export default emberGxtNative;

/**
 * Babel plugin: answers the `appEmberSatisfies(range)` macro of
 * `@embroider/macros` with the Ember version of this package. List it before
 * the plugins of `buildMacros()`.
 */
export function appEmberSatisfiesMacro(
  babel: { types: unknown },
  options: unknown,
  dirname: string
): { name: string; visitor: Record<string, unknown> };

/**
 * The names of the v2 addons the app in `root` (default: the working
 * directory) loads: those among its `dependencies` and `devDependencies`, and
 * the v2 addons these depend on. The preset keeps them out of the dev
 * server's dependency pre-bundling; pass the list to the Babel block that
 * runs the plugins of `buildMacros()`.
 */
export function emberAddons(root?: string): string[];
