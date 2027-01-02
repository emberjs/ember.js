// gxt NATIVE layer — alias target for
// `@ember/-internals/glimmer/lib/templates/input`: the template of `<Input>`
// compiled ahead of time, in place of the classic `precompileTemplate` layout.
// The classic Input class (`components/input.ts`) registers it through
// InternalComponent's `opaquify`; the native component manager's
// internal-component adapter (native/managers.ts) renders it with `this` = the
// Input instance.
//
// The same element as the classic template, attribute for attribute and in the
// same order: the default `id` and `class` come before `...attributes` (the
// invocation's `id` replaces the default, its classes are added), and `type`,
// `checked` and `value` come after it (the invocation's attributes do not
// replace them).
import { on } from '@ember/modifier/on';

export default <template><input
  id={{this.id}}
  class={{this.class}}
  ...attributes
  type={{this.type}}
  checked={{this.checked}}
  value={{this.value}}
  {{on 'change' this.change}}
  {{on 'input' this.input}}
  {{on 'keyup' this.keyUp}}
  {{on 'paste' this.valueDidChange}}
  {{on 'cut' this.valueDidChange}}
/></template>
