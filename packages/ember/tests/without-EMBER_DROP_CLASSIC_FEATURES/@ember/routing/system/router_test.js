import HashLocation from '@ember/routing/hash-location';
import HistoryLocation from '@ember/routing/history-location';
import NoneLocation from '@ember/routing/none-location';
import Router, { triggerEvent } from '@ember/routing/router';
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

  function classicRouteInfo(name, route) {
    if (route === undefined) {
      return { name };
    }

    return {
      name,
      manager: {
        capabilities: { classicInterop: true },
        invokeAction(bucket, eventName, args) {
          let actionHandler = bucket.route.actions?.[eventName];
          if (!actionHandler) {
            return undefined;
          }
          return actionHandler.apply(bucket.route, args) === true;
        },
      },
      bucket: { route },
    };
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Ember Router - route actions',
    class extends AbstractTestCase {
      ['@test Router#triggerEvent allows actions to bubble when returning true'](assert) {
        assert.expect(2);

        let routeInfos = [
          classicRouteInfo('application', {
            actions: {
              loading() {
                assert.ok(false, 'loading not handled by application route');
              },
            },
          }),
          classicRouteInfo('about', {
            actions: {
              loading() {
                assert.ok(true, 'loading handled by about route');
                return false;
              },
            },
          }),
          classicRouteInfo('about.me', {
            actions: {
              loading() {
                assert.ok(true, 'loading handled by about.me route');
                return true;
              },
            },
          }),
        ];

        triggerEvent(routeInfos, false, ['loading']);
      }

      ['@test Router#triggerEvent ignores handlers that have not loaded yet'](assert) {
        assert.expect(1);

        let routeInfos = [
          classicRouteInfo('about', {
            actions: {
              loading() {
                assert.ok(true, 'loading handled by about route');
              },
            },
          }),
          classicRouteInfo('about.me', undefined),
        ];

        triggerEvent(routeInfos, false, ['loading']);
      }
    }
  );
}
