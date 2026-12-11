import { moduleFor, strip, expectClassicComponentDeprecation } from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { ClassicRenderingTestCase } from '../../../../../../../../@ember/-internals/glimmer/tests/utils/classic-rendering-test-case';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: {{-with-dynamic-var}} (classic root)',
      class extends ClassicRenderingTestCase {
        ['@test does not allow setting values other than outletState']() {
          expectClassicComponentDeprecation();

          expectAssertion(() => {
            this.render(strip`
            {{#-with-dynamic-vars foo="bar"}}
              {{-get-dynamic-var 'foo'}}
            {{/-with-dynamic-vars}}
          `);
          }, /Using `-with-dynamic-scope` is only supported for `outletState` \(you used `foo`\)./);
        }

        ['@test does not allow getting values other than outletState']() {
          expectClassicComponentDeprecation();

          expectAssertion(() => {
            this.render(`{{-get-dynamic-var 'foo'}}`);
          }, /Using `-get-dynamic-scope` is only supported for `outletState` \(you used `foo`\)./);
        }
      }
    );
  }
}
