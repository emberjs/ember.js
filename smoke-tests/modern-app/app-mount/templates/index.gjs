import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { hash } from '@ember/helper';
import { on } from '@ember/modifier';

export default class Index extends Component {
  @tracked name = 'Zoey';

  rename = () => {
    this.name = 'Tomster';
  };

  <template>
    <h1 data-test-title>Mount app</h1>
    <button type="button" data-test-rename {{on "click" this.rename}}>Rename</button>
    <div data-test-mounted>{{mount "chat" model=(hash name=this.name)}}</div>
  </template>
}
