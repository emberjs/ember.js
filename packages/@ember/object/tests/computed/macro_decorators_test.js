import { moduleFor, AbstractTestCase } from 'internal-test-helpers';
import { alias } from '@ember/-internals/metal';

moduleFor(
  'computed macros - decorators - assertions',
  class extends AbstractTestCase {
    ['@test alias throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @alias foo;
        }

        new Foo();
      }, /You attempted to use @alias/);
    }
  }
);
