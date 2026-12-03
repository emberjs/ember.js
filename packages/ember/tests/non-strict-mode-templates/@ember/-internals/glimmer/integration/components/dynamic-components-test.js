import { DEBUG } from '@glimmer/env';
import { moduleFor, RenderingTestCase } from 'internal-test-helpers';

moduleFor(
  'non-strict-mode-templates: Components test: dynamic components',
  class extends RenderingTestCase {
    ['@test it throws a useful assertion for an invalid dynamic component value in non-strict mode'](
      assert
    ) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      assert.throws(() => {
        this.render('{{component this.componentName}}', {
          componentName: { name: 'not-a-component' },
        });
      }, /The `{{component}}` helper received an invalid value\. It expects a component definition or a string component name\./);
    }
  }
);
