import { moduleFor, RenderingTestCase } from 'internal-test-helpers';
import { setComponentTemplate } from '@glimmer/manager';
import templateOnlyComponent from '@ember/component/template-only';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'non-strict-mode-templates: Components test: template-only components (using `templateOnlyComponent()`)',
  class extends RenderingTestCase {
    ['@test it can render a component when template was not registered']() {
      let ComponentClass = templateOnlyComponent();
      setComponentTemplate(precompileTemplate('hello'), ComponentClass);

      this.owner.register('component:foo-bar', ComponentClass);

      this.render('{{foo-bar}}');

      this.assertInnerHTML('hello');

      this.assertStableRerender();
    }

    ['@test setComponentTemplate takes precedence over registered layout']() {
      let ComponentClass = templateOnlyComponent();
      setComponentTemplate(precompileTemplate('hello'), ComponentClass);

      this.owner.register('component:foo-bar', ComponentClass);

      this.render('{{foo-bar}}');

      this.assertInnerHTML('hello');

      this.assertStableRerender();
    }
  }
);
