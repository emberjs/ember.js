import Controller from '@ember/controller';
import { set } from '@ember/object';
import Route from '@ember/routing/route';
import { QueryParamTestCase, moduleFor, runLoopSettled } from 'internal-test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Query Params - overlapping query param property names',
    class extends QueryParamTestCase {
      setupBase() {
        this.router.map(function () {
          this.route('parent', function () {
            this.route('child');
          });
        });

        return this.visit('/parent/child');
      }

      async ['@test can remap same-named qp props'](assert) {
        assert.expect(7);

        this.setMappedQPController('parent');
        this.setMappedQPController('parent.child', 'page', 'childPage');

        await this.setupBase();
        this.assertCurrentPath('/parent/child');

        let parentController = this.getController('parent');
        let parentChildController = this.getController('parent.child');

        await this.setAndFlush(parentController, 'page', 2);
        this.assertCurrentPath('/parent/child?parentPage=2');
        await this.setAndFlush(parentController, 'page', 1);
        this.assertCurrentPath('/parent/child');

        await this.setAndFlush(parentChildController, 'page', 2);
        this.assertCurrentPath('/parent/child?childPage=2');
        await this.setAndFlush(parentChildController, 'page', 1);
        this.assertCurrentPath('/parent/child');

        set(parentController, 'page', 2);
        set(parentChildController, 'page', 2);
        await runLoopSettled();

        this.assertCurrentPath('/parent/child?childPage=2&parentPage=2');

        set(parentController, 'page', 1);
        set(parentChildController, 'page', 1);
        await runLoopSettled();

        this.assertCurrentPath('/parent/child');
      }

      async ['@test query params can be either controller property or url key'](assert) {
        assert.expect(3);

        this.setMappedQPController('parent');

        await this.setupBase();
        this.assertCurrentPath('/parent/child');

        await this.transitionTo('parent.child', { queryParams: { page: 2 } });
        this.assertCurrentPath('/parent/child?parentPage=2');

        await this.transitionTo('parent.child', { queryParams: { parentPage: 3 } });
        this.assertCurrentPath('/parent/child?parentPage=3');
      }

      async ['@test query param matching a url key and controller property'](assert) {
        assert.expect(3);

        this.setMappedQPController('parent', 'page', 'parentPage');
        this.setMappedQPController('parent.child', 'index', 'page');

        await this.setupBase();
        await this.transitionTo('parent.child', { queryParams: { page: 2 } });
        this.assertCurrentPath('/parent/child?parentPage=2');

        await this.transitionTo('parent.child', { queryParams: { parentPage: 3 } });
        this.assertCurrentPath('/parent/child?parentPage=3');

        await this.transitionTo('parent.child', {
          queryParams: { index: 2, page: 2 },
        });
        this.assertCurrentPath('/parent/child?page=2&parentPage=2');
      }

      async ['@test query param matching same property on two controllers use the urlKey higher in the chain'](
        assert
      ) {
        assert.expect(4);

        this.setMappedQPController('parent', 'page', 'parentPage');
        this.setMappedQPController('parent.child', 'page', 'childPage');

        await this.setupBase();
        await this.transitionTo('parent.child', { queryParams: { page: 2 } });
        this.assertCurrentPath('/parent/child?parentPage=2');

        await this.transitionTo('parent.child', { queryParams: { parentPage: 3 } });
        this.assertCurrentPath('/parent/child?parentPage=3');

        await this.transitionTo('parent.child', {
          queryParams: { childPage: 2, page: 2 },
        });
        this.assertCurrentPath('/parent/child?childPage=2&parentPage=2');

        await this.transitionTo('parent.child', {
          queryParams: { childPage: 3, parentPage: 4 },
        });
        this.assertCurrentPath('/parent/child?childPage=3&parentPage=4');
      }

      async ['@test query params does not error when a query parameter exists for route instances that share a controller'](
        assert
      ) {
        assert.expect(1);

        let parentController = class extends Controller {
          queryParams = [{ page: 'page' }];
        };
        this.add('controller:parent', parentController);
        this.add(
          'route:parent.child',
          class extends Route {
            controllerName = 'parent';
          }
        );

        await this.setupBase('/parent');
        await this.transitionTo('parent.child', { queryParams: { page: 2 } });

        this.assertCurrentPath('/parent/child?page=2');
      }

      async ['@test query params in the same route hierarchy with the same url key get auto-scoped'](
        assert
      ) {
        assert.expect(1);

        this.setMappedQPController('parent');
        this.setMappedQPController('parent.child');

        await assert.rejectsAssertion(
          this.setupBase(),
          "You're not allowed to have more than one controller property map to the same query param key, but both `parent:page` and `parent.child:page` map to `parentPage`. You can fix this by mapping one of the controller properties to a different query param key via the `as` config option, e.g. `page: { as: 'other-page' }`"
        );
      }

      async ['@test Support shared but overridable query param defaults'](assert) {
        assert.expect(7);

        this.add(
          'controller:parent',
          class extends Controller {
            queryParams = ['page', { page: 'yespage' }];
            page = 1;
          }
        );

        this.add(
          'controller:parent.child',
          class extends Controller {
            queryParams = ['page'];
            page = 1;
          }
        );

        await this.setupBase();
        this.assertCurrentPath('/parent/child');

        let parentController = this.getController('parent');
        let parentChildController = this.getController('parent.child');

        await this.setAndFlush(parentChildController, 'page', 2);
        this.assertCurrentPath('/parent/child?page=2');
        assert.equal(parentController.page, 1);
        assert.equal(parentChildController.page, 2);

        await this.setAndFlush(parentController, 'page', 2);
        this.assertCurrentPath('/parent/child?page=2&yespage=2');
        assert.equal(parentController.page, 2);
        assert.equal(parentChildController.page, 2);
      }
    }
  );
}
