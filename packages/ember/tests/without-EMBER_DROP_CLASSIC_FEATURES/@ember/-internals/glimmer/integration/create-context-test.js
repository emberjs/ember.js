import { moduleFor, runTask, expectClassicComponentDeprecation } from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { createContext } from '@ember/helper';
import { ClassicRenderingTestCase } from '../../../../../../../@ember/-internals/glimmer/tests/utils/classic-rendering-test-case';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: RFC #1200 -- createContext: classic root',
      class extends ClassicRenderingTestCase {
        '@test Provide and value work under a classic root'() {
          expectClassicComponentDeprecation();

          let ctx = createContext();

          this.render(
            '<this.ctx.Provide @value={{this.name}}>{{this.ctx.value}}</this.ctx.Provide>',
            {
              ctx,
              name: 'classic',
            }
          );
          this.assertText('classic');

          runTask(() => this.context.set('name', 'updated'));
          this.assertText('updated');
        }
      }
    );
  }
}
