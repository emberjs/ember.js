// gxt NATIVE layer — the `{{debugger}}` statement: Glimmer's debugger callback
// (`setDebuggerCallback`), each time the statement renders, with the
// template's self — `null` for a template-only component (no instance), which
// selects the template-only hint — and gxt's `get(path)`.
//
// An entry of the native dist of its own, which registers the gxt `debugger`
// host hook when it is evaluated. No module of the dist's app closure imports
// it: the gxt compiler imports it into the modules whose templates have the
// statement (NATIVE_COMPILER_OPTIONS.debuggerRuntime), and
// native/runtime-compile.ts imports it for templates compiled at runtime.
import { registerHostHooks } from '@lifeart/gxt';
import { instanceOfNode } from './managers';
import { getDebuggerCallback } from './runtime-helpers';

function debuggerHook(self: unknown, get: (path: string) => unknown): void {
  const context =
    self !== null && typeof self === 'object' && instanceOfNode(self) === null ? null : self;
  getDebuggerCallback()(context, get);
}

registerHostHooks({ debugger: debuggerHook });
