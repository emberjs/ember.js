import {
  moduleFor,
  RenderingTestCase,
  runTask,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { Component } from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Component willDestroyElement hook (classic component)',
      class extends RenderingTestCase {
        ['@test it calls willDestroyElement when removed by if'](assert) {
          expectClassicComponentDeprecation();

          let didInsertElementCount = 0;
          let willDestroyElementCount = 0;
          let FooBarComponent = class extends Component {
            didInsertElement() {
              didInsertElementCount++;
              assert.notEqual(this.element.parentNode, null, 'precond component is in DOM');
            }
            willDestroyElement() {
              willDestroyElementCount++;
              assert.notEqual(this.element.parentNode, null, 'has not been removed from DOM yet');
            }
          };

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(precompileTemplate('hello'), FooBarComponent)
          );

          this.render('{{#if this.switch}}{{foo-bar}}{{/if}}', { switch: true });

          assert.equal(didInsertElementCount, 1, 'didInsertElement was called once');

          this.assertComponentElement(this.firstChild, { content: 'hello' });

          runTask(() => set(this.context, 'switch', false));

          assert.equal(willDestroyElementCount, 1, 'willDestroyElement was called once');

          this.assertText('');
        }
      }
    );
  }
}
