import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { service } from '@ember/service';
import { on } from '@ember/modifier';

export default class Counter extends Component {
  @service clicks;
  @tracked count = 0;

  increment = () => {
    this.count++;
    this.clicks.add();
  };

  <template>
    <p data-test-count>Count: {{this.count}}</p>
    <p data-test-total>Total: {{this.clicks.total}}</p>
    <button type="button" data-test-increment {{on "click" this.increment}}>+1</button>
  </template>
}
