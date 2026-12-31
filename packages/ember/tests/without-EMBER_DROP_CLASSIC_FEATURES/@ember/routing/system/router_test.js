import HashLocation from '@ember/routing/hash-location';
import HistoryLocation from '@ember/routing/history-location';
import NoneLocation from '@ember/routing/none-location';
import Router from '@ember/routing/router';
import { runDestroy, buildOwner, moduleFor, AbstractTestCase } from 'internal-test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let owner;

  function createRouter({ settings = {}, options = {} } = {}) {
    let CustomRouter = class extends Router {};
    let router = new CustomRouter(owner);
    for (let setting in settings) {
      router[setting] = settings[setting];
    }

    if (!options.disableSetup) {
      router.setupRouter();
    }

    return router;
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Ember Router',
    class extends AbstractTestCase {
      constructor() {
        super();
        owner = buildOwner();

        //register the HashLocation (the default)
        owner.register('location:hash', HashLocation);
        owner.register('location:history', HistoryLocation);
        owner.register('location:none', NoneLocation);
      }

      teardown() {
        runDestroy(owner);
        owner = null;
      }

      ['@test should destroy its location upon destroying the routers owner.'](assert) {
        let router = createRouter();
        let location = router.get('location');

        runDestroy(owner);

        assert.ok(location.isDestroyed, 'location should be destroyed');
      }

      ['@test should instantiate its location with its `rootURL`'](assert) {
        let router = createRouter({
          settings: {
            rootURL: '/rootdir/',
          },
        });

        let location = router.get('location');

        assert.equal(location.get('rootURL'), '/rootdir/');
      }
    }
  );
}
