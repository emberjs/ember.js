import { moduleFor, expectClassicComponentDeprecation } from 'internal-test-helpers';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { Component as EmberComponent } from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { ClassicRenderingTestCase } from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/classic-rendering-test-case';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{yield}} helper (classic component)',
      class extends ClassicRenderingTestCase {
        // INUR not need with no data update
        ['@test yield should not introduce a view'](assert) {
          expectClassicComponentDeprecation();

          let ParentCompComponent = class extends EmberComponent {
            isParentComponent = true;
          };

          let ChildCompComponent = class extends EmberComponent {
            didReceiveAttrs() {
              super.didReceiveAttrs();
              let parentView = this.get('parentView');

              assert.ok(parentView.get('isParentComponent'));
            }
          };

          this.owner.register(
            'component:parent-comp',
            setComponentTemplate(precompileTemplate('{{yield}}'), ParentCompComponent)
          );
          this.owner.register('component:child-comp', ChildCompComponent);

          this.render('{{#parent-comp}}{{child-comp}}{{/parent-comp}}');
        }
      }
    );
  }
}
