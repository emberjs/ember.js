// gxt NATIVE layer — alias target for
// `@ember/-internals/glimmer/lib/templates/textarea`: the template of
// `<Textarea>` compiled ahead of time, in place of the classic
// `precompileTemplate` layout. The classic Textarea class
// (`components/textarea.ts`) registers it through InternalComponent's
// `opaquify`; the native component manager's internal-component adapter
// (native/managers.ts) renders it with `this` = the Textarea instance.
//
// The same element as the classic template: the default `id` and `class` come
// before `...attributes` (the invocation's `id` replaces the default, its
// classes are added), and `value` comes after it.
import { on } from '@ember/modifier/on';

export default <template><textarea
  id={{this.id}}
  class={{this.class}}
  ...attributes
  value={{this.value}}
  {{on 'change' this.change}}
  {{on 'input' this.input}}
  {{on 'keyup' this.keyUp}}
  {{on 'paste' this.valueDidChange}}
  {{on 'cut' this.valueDidChange}}
/></template>
