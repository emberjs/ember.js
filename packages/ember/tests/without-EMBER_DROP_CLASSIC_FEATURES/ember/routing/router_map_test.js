import { moduleFor, ApplicationTestCase } from 'internal-test-helpers';
import Router from '@ember/routing/router';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Router.map',
    class extends ApplicationTestCase {
      ['@test Router.map returns an Ember Router class'](assert) {
        assert.expect(1);

        let ret = this.router.map(function () {
          this.route('hello');
        });

        assert.ok(Router.detect(ret));
      }
    }
  );
}
