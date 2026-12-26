import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { hash } from '@ember/helper';
import { on } from '@ember/modifier';
import Counter from '../components/counter.gjs';
import Greeting from '../components/greeting.gts';

export default class Index extends Component {
  @tracked name = 'Zoey';

  rename = () => {
    this.name = 'Tomster';
  };

  <template>
    <Greeting @name='Ember' />
    <Counter />
    <button type='button' data-test-rename {{on 'click' this.rename}}>Rename</button>
    {{mount 'chat' model=(hash name=this.name)}}
  </template>
}
