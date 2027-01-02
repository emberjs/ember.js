import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { hash } from '@ember/helper';

// `on` and the comparison helpers `gt`, `gte`, `lt`, `lte` and `neq` are
// keywords here: a strict-mode template has them without an import. The gxt
// compiler passes such a keyword to Ember by its name, in an app that has no
// template in loose mode and so no resolution by name.
export default class Index extends Component {
  @tracked name = 'Zoey';

  rename = () => {
    this.name = 'Tomster';
  };

  <template>
    <h1 data-test-title>Mount app</h1>
    <button type="button" data-test-rename {{on "click" this.rename}}>Rename</button>
    <p data-test-length>{{if (gt this.name.length 4) "long" "short"}}</p>
    <p data-test-compare>
      {{if (gte this.name.length 5) "gte" "-"}}
      {{if (lt this.name.length 5) "lt" "-"}}
      {{if (lte this.name.length 4) "lte" "-"}}
      {{if (neq this.name "Zoey") "neq" "-"}}
    </p>
    <div data-test-mounted>{{mount "chat" model=(hash name=this.name)}}</div>
  </template>
}
