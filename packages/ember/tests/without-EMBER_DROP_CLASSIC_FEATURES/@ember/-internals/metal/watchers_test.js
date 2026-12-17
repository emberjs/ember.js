import { notifyPropertyChange } from '@ember/object';
import { watchProperty } from '@ember/-internals/metal/lib/watchers';
import { tracked } from '@glimmer/tracking';
import { moduleFor, AbstractTestCase, runLoopSettled, runTask } from 'internal-test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  class Post {
    @tracked tags = [];
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: watchProperty',
    class extends AbstractTestCase {
      async ['@test it sees changes inside of an array'](assert) {
        let post = new Post();

        watchProperty(post, 'tags', () => assert.step(`tags ${post.tags}`));

        runTask(() => {
          post.tags.push('a');
          notifyPropertyChange(post.tags, '[]');
        });
        await runLoopSettled();

        assert.verifySteps(['tags a']);
      }
    }
  );
}
