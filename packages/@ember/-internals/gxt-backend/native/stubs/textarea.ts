// gxt NATIVE layer — alias target for
// `@ember/-internals/glimmer/lib/components/textarea`. `<Textarea>` /
// `{{textarea}}` are a documented drop in the native build.
import { DROPPED_COMPONENT, documentedDrop } from '../not-implemented';

export default class Textarea {
  static toString(): string {
    return 'Textarea';
  }
  static [DROPPED_COMPONENT](): never {
    return documentedDrop('`<Textarea>`', 'Use a plain <textarea> with {{on "input"}} instead.');
  }
  constructor() {
    Textarea[DROPPED_COMPONENT]();
  }
}
