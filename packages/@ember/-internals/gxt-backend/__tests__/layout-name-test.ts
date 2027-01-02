/**
 * The template of a classic component with a `layoutName` (compat, GXT_MODE).
 *
 * Glimmer semantics (Ember's curly component manager): a component without a
 * template of its own and without a `layout` renders the template registered
 * as `template:<layoutName>`, and asserts when there is none. No other name is
 * tried: a template registered as `template:components/<layoutName>` is not
 * the component's.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  expectClassicComponentDeprecation,
  moduleFor,
  RenderingTestCase,
} from 'internal-test-helpers';
import Component from '@ember/component';
import { precompileTemplate } from '@ember/template-compilation';
import { DEBUG } from '@glimmer/env';

declare const expectAssertion: (fn: () => unknown, expected?: RegExp | string) => void;

class Named extends Component {
  layoutName = 'foo-layout';
}

moduleFor(
  'GXT classic components: layoutName',
  class extends RenderingTestCase {
    ["@test the template registered as template:<layoutName> is the component's"]() {
      expectClassicComponentDeprecation();
      this.owner.register('component:x-named', class extends Named {});
      this.owner.register('template:foo-layout', precompileTemplate('[by name]'));

      this.render('{{x-named}}');
      this.assertText('[by name]');
    }

    ['@test a layoutName that names no template asserts'](assert: QUnit['assert']) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      expectClassicComponentDeprecation();
      this.owner.register('component:x-named', class extends Named {});
      this.owner.register('template:components/foo-layout', precompileTemplate('[not this one]'));

      expectAssertion(() => this.render('{{x-named}}'), /Layout `foo-layout` not found!/);
    }
  }
);
