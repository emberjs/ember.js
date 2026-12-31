import { run } from '@ember/runloop';
import { moduleFor, AutobootApplicationTestCase } from 'internal-test-helpers';

moduleFor(
  'Application - resetting inside a run loop',
  class extends AutobootApplicationTestCase {
    ['@test Does not bring its own run loop if one is already provided'](assert) {
      assert.expect(3);

      let didBecomeReady = false;

      run(() => this.createApplication());

      run(() => {
        this.application.ready = () => {
          didBecomeReady = true;
        };

        this.application.reset();

        this.application.deferReadiness();
        assert.ok(!didBecomeReady, 'app is not ready');
      });

      assert.ok(!didBecomeReady, 'app is not ready');
      run(this.application, 'advanceReadiness');
      assert.ok(didBecomeReady, 'app is ready');
    }
  }
);
