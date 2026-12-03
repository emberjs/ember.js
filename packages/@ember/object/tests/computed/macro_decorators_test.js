import { moduleFor, AbstractTestCase } from 'internal-test-helpers';
import { alias } from '@ember/-internals/metal';
import {
  collect,
  empty,
  filter,
  filterBy,
  intersect,
  map,
  mapBy,
  max,
  min,
  notEmpty,
  setDiff,
  sort,
  sum,
  union,
  uniq,
  uniqBy,
} from '@ember/object/computed';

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

    ['@test collect throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @collect foo;
        }

        new Foo();
      }, /You attempted to use @collect/);
    }

    ['@test empty throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @empty foo;
        }

        new Foo();
      }, /You attempted to use @empty/);
    }

    ['@test filter throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @filter foo;
        }

        new Foo();
      }, /You attempted to use @filter/);
    }

    ['@test filterBy throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @filterBy foo;
        }

        new Foo();
      }, /You attempted to use @filterBy/);
    }

    ['@test intersect throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @intersect foo;
        }

        new Foo();
      }, /You attempted to use @intersect/);
    }

    ['@test map throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @map foo;
        }

        new Foo();
      }, /You attempted to use @map/);
    }

    ['@test mapBy throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @mapBy foo;
        }

        new Foo();
      }, /You attempted to use @mapBy/);
    }

    ['@test max throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @max foo;
        }

        new Foo();
      }, /You attempted to use @max/);
    }

    ['@test min throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @min foo;
        }

        new Foo();
      }, /You attempted to use @min/);
    }

    ['@test notEmpty throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @notEmpty foo;
        }

        new Foo();
      }, /You attempted to use @notEmpty/);
    }

    ['@test setDiff throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @setDiff foo;
        }

        new Foo();
      }, /You attempted to use @setDiff/);
    }

    ['@test sort throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @sort foo;
        }

        new Foo();
      }, /You attempted to use @sort/);
    }

    ['@test sum throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @sum foo;
        }

        new Foo();
      }, /You attempted to use @sum/);
    }

    ['@test union throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @union foo;
        }

        new Foo();
      }, /You attempted to use @uniq\/@union/);
    }

    ['@test uniq throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @uniq foo;
        }

        new Foo();
      }, /You attempted to use @uniq\/@union/);
    }

    ['@test uniqBy throws an error if used without parameters']() {
      expectAssertion(() => {
        class Foo {
          @uniqBy foo;
        }

        new Foo();
      }, /You attempted to use @uniqBy/);
    }
  }
);
