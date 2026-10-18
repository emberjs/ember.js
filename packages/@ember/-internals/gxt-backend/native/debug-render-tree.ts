// gxt NATIVE layer — the debug render tree of a renderer (`renderer:-dom`'s
// `debugRenderTree`, and that of each entry of upstream's `renderers` list,
// which `captureRenderTree` of `@ember/debug` reads).
//
// The tree exists while `ENV._DEBUG_RENDER_TREE` is on: always in a
// development build, and in a production build when the flag was set before
// Ember loaded (Ember Inspector sets it and reloads the page). What walks the
// rendered tree and makes Glimmer's `CapturedRenderNode`s of it is another
// module, native/render-tree.ts, with gxt's own capture: a development build
// has it from the start (native/renderer.ts), and a production build has it
// once something loads that module and calls its `installRenderTreeCapture()`
// — the package's Vite preset does for the module through which Ember
// Inspector loads Ember (`@embroider/legacy-inspector-support`), so the code
// is in the file that only the Inspector loads, and in no production bundle
// of an app that nothing inspects.
//
// What the renderer records while it renders, with the flag on, stays in the
// renderer: the modifiers of each element (native/modifier-manager.ts) and the
// names of the nodes (native/managers.ts).
import { ENV } from '@ember/-internals/environment';
import type { CapturedRenderNode } from '@lifeart/gxt';

/** What a capture reads of a render root (native/renderer.ts `NativeRenderRoot`). */
export interface CapturableRoot {
  readonly isTornDown: boolean;
  readonly root: object;
}

export type RenderTreeCapture = (
  roots: Iterable<CapturableRoot>,
  owner: object
) => CapturedRenderNode[];

let installed: RenderTreeCapture | null = null;

/** Make `capture` what a debug render tree captures with (native/render-tree.ts). */
export function setRenderTreeCapture(capture: RenderTreeCapture): void {
  installed = capture;
}

/**
 * The debug render tree of `owner`, whose render roots `roots()` returns.
 * Throws when the tree is off (the message of Glimmer's renderer, which is an
 * assertion there), and when it is on and nothing loaded the capture.
 */
export function debugRenderTree(
  roots: () => Iterable<CapturableRoot>,
  owner: object
): { capture(): CapturedRenderNode[] } {
  if (!ENV._DEBUG_RENDER_TREE) {
    throw new Error(
      'Attempted to access the DebugRenderTree, but it did not exist. Is the Ember Inspector open?'
    );
  }
  const capture = installed;
  if (capture === null) {
    throw new Error(
      'The debug render tree is on (`EmberENV._DEBUG_RENDER_TREE`), but the module that captures it is not loaded. A production build loads it by calling `installRenderTreeCapture()` of `@ember/-internals/gxt-backend/native/render-tree`; the Vite preset of the package does for `@embroider/legacy-inspector-support`.'
    );
  }
  return { capture: () => capture(roots(), owner) };
}
