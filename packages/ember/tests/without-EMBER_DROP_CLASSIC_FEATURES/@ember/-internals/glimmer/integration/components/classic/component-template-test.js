import {
  moduleFor,
  RenderingTestCase,
  runTask,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';
import { setComponentTemplate } from '@glimmer/manager';
import { precompileTemplate } from '@ember/template-compilation';
import { Component as EmberComponent } from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Components test: setComponentTemplate (classic component)',
      class extends RenderingTestCase {
        '@test templates set with setComponentTemplate are inherited (EmberObject.extend())'() {
          expectClassicComponentDeprecation();

          let Parent = setComponentTemplate(
            precompileTemplate('hello'),
            class extends EmberComponent {}
          );

          this.owner.register('component:foo-bar', class extends Parent {});

          this.render('<FooBar />');

          this.assertComponentElement(this.firstChild, { content: 'hello' });

          runTask(() => this.rerender());

          this.assertComponentElement(this.firstChild, { content: 'hello' });
        }
      }
    );
  }
}
