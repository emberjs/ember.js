import { DEBUG } from '@glimmer/env';
import { moduleFor, RenderingTestCase } from 'internal-test-helpers';
import { helper } from '@ember/component/helper';

// The `{{action}}` helper and modifier were removed in Ember 6.0. `action` is an ordinary name
// now: it is not a keyword, and templates are not rewritten to pass `this` to it.
moduleFor(
  'non-strict-mode-templates: `action` is not a keyword',
  class extends RenderingTestCase {
    ['@test in loose mode, a `helper:action` receives only the arguments written']() {
      this.owner.register(
        'helper:action',
        helper((params) => `${params.length}: ${params.join(', ')}`)
      );

      this.render('{{if true (action "save" "now")}}');
      this.assertText('2: save, now');
    }

    ['@test in loose mode, an unresolved `{{action}}` is an ordinary resolution error'](assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      assert.throws(() => {
        this.render('{{action "save"}}');
      }, /Attempted to resolve `action`, which was expected to be a component or helper, but nothing was found/);
    }
  }
);
