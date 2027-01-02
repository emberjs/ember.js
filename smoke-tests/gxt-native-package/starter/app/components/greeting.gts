import Component from '@glimmer/component';

interface GreetingSignature {
  Args: { name: string };
}

export default class Greeting extends Component<GreetingSignature> {
  get name(): string {
    return this.args.name.toUpperCase();
  }

  <template>
    <h1 data-test-greeting>Hello, {{this.name}}!</h1>
  </template>
}
