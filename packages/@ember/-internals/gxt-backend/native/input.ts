// gxt NATIVE layer — `Input` of `@ember/component` (the native barrel,
// native/component.ts).
//
// The component is Ember's own: the classic class
// (`@ember/-internals/glimmer/lib/components/input`, with `AbstractInput` and
// `InternalComponent`), whose template is native/templates/input.gts. What
// the native build adds is where `@value` and `@checked` write to: see
// settable-arguments.ts.
//
// Nothing registers it by name: a module that imports it has it, and an app
// that imports it nowhere has none of its code.
import ClassicInput from '@ember/-internals/glimmer/lib/components/input';
import { withSettableArguments } from './settable-arguments';

export default withSettableArguments(ClassicInput, ['value', 'checked']);
