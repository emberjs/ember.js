import Component from '@ember/component';
import { expectTypeOf } from 'expect-type';

/**
  Glint adds its signature types to classic components with this kind of
  module augmentation, so the default export must stay a class declaration
  that the augmentation can merge with.
*/
declare const AUGMENTED: unique symbol;

declare module '@ember/component' {
  export default interface Component<S> {
    [AUGMENTED]: S;
  }
}

interface GreetingSignature {
  Args: { name: string };
  Element: HTMLDivElement;
}

class Greeting extends Component<GreetingSignature> {}

expectTypeOf<Greeting[typeof AUGMENTED]>().toEqualTypeOf<GreetingSignature>();
