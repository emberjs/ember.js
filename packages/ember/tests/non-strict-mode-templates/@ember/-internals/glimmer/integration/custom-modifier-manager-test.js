import { DEBUG } from '@glimmer/env';
import { moduleFor, RenderingTestCase, defineSimpleModifier } from 'internal-test-helpers';

moduleFor(
  'non-strict-mode-templates: Basic Custom Modifier Manager: 3.22',
  class extends RenderingTestCase {
    '@test Can resolve a modifier'() {
      this.registerModifier(
        'replace',
        defineSimpleModifier((element, [text]) => (element.innerHTML = text ?? 'Hello, world!'))
      );

      // BUG: this should work according to the RFC
      // this.render(
      //   '[<div {{modifier "replace"}}>Nope</div>][<div {{modifier (modifier "replace") "wow"}}>Nope</div>]'
      // );
      this.render(
        '[<div {{(modifier "replace")}}>Nope</div>][<div {{(modifier "replace") "wow"}}>Nope</div>]'
      );
      this.assertText('[Hello, world!][wow]');
      this.assertStableRerender();
    }

    '@test Cannot dynamically resolve a modifier'(assert) {
      this.registerModifier(
        'replace',
        defineSimpleModifier((element) => (element.innerHTML = 'Hello, world!'))
      );

      if (DEBUG) {
        expectAssertion(
          () =>
            this.render(
              // BUG: this should work according to the RFC
              // '<div {{modifier this.name}}>Nope</div>',
              '<div {{(modifier this.name)}}>Nope</div>',
              { name: 'replace' }
            ),
          /Passing a dynamic string to the `\(modifier\)` keyword is disallowed\./
        );
      } else {
        assert.expect(0);
      }
    }
  }
);
