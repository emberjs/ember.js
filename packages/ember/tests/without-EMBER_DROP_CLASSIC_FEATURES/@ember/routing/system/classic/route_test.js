import { runDestroy, moduleFor, AbstractTestCase } from 'internal-test-helpers';
import EmberRoute from '@ember/routing/route';

/*
  `Route#send` is classic API. The `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` build flag
  removes it, so these tests run only in builds without the flag.
*/
if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Route (classic)',
    class extends AbstractTestCase {
      ['@test .send just calls an action if the router is absent'](assert) {
        assert.expect(7);
        let route = class extends EmberRoute {
          actions = {
            returnsTrue(foo, bar) {
              assert.equal(foo, 1);
              assert.equal(bar, 2);
              assert.equal(this, route);
              return true;
            },

            returnsFalse() {
              assert.ok(true, 'returnsFalse was called');
              return false;
            },
          };
        }.create();

        assert.equal(route.send('returnsTrue', 1, 2), true);
        assert.equal(route.send('returnsFalse'), false);
        assert.equal(route.send('nonexistent', 1, 2, 3), undefined);

        runDestroy(route);
      }

      ['@test .send just calls an action if the routers internal router property is absent'](
        assert
      ) {
        assert.expect(7);
        let route = class extends EmberRoute {
          router = {};
          actions = {
            returnsTrue(foo, bar) {
              assert.equal(foo, 1);
              assert.equal(bar, 2);
              assert.equal(this, route);
              return true;
            },

            returnsFalse() {
              assert.ok(true, 'returnsFalse was called');
              return false;
            },
          };
        }.create();

        assert.equal(true, route.send('returnsTrue', 1, 2));
        assert.equal(false, route.send('returnsFalse'));
        assert.equal(undefined, route.send('nonexistent', 1, 2, 3));

        runDestroy(route);
      }

      ['@test .send asserts if called on a destroyed route']() {
        let route = EmberRoute.create();
        route.routeName = 'rip-alley';
        runDestroy(route);

        expectAssertion(() => {
          route.send('trigger-me-dead');
        }, "Attempted to call .send() with the action 'trigger-me-dead' on the destroyed route 'rip-alley'.");
      }
    }
  );
}
