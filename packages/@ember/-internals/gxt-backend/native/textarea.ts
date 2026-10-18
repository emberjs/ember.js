// gxt NATIVE layer — `Textarea` of `@ember/component` (the native barrel,
// native/component.ts).
//
// The component is Ember's own: the classic class
// (`@ember/-internals/glimmer/lib/components/textarea`, with `AbstractInput`
// and `InternalComponent`), whose template is native/templates/textarea.gts.
// What the native build adds is where `@value` writes to: see
// settable-arguments.ts.
//
// Nothing registers it by name: a module that imports it has it, and an app
// that imports it nowhere has none of its code.
import ClassicTextarea from '@ember/-internals/glimmer/lib/components/textarea';
import { withSettableArguments } from './settable-arguments';

export default withSettableArguments(ClassicTextarea, ['value']);
