import Helper from '@ember/component/helper';
import { expectTypeOf } from 'expect-type';

/**
  Glint adds its invoke types to class-based helpers with this kind of
  module augmentation, so the default export must stay a class declaration
  that the augmentation can merge with.
*/
declare const AUGMENTED: unique symbol;

declare module '@ember/component/helper' {
  export default interface Helper<S> {
    [AUGMENTED]: S;
  }
}

interface GreetingSignature {
  Args: { Positional: [name: string] };
  Return: string;
}

class Greeting extends Helper<GreetingSignature> {
  compute([name]: [string]): string {
    return `Hello, ${name}`;
  }
}

expectTypeOf<Greeting[typeof AUGMENTED]>().toEqualTypeOf<GreetingSignature>();
