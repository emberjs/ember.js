import Router from '@ember/routing/router';
import NoneLocation from '@ember/routing/none-location';
import EmberObject from '@ember/object';
import { getOwner } from '@ember/owner';
import { isDestroyed, registerDestructor } from '@ember/destroyable';
import { createCache, getValue } from '@glimmer/validator';
import {
  AbstractTestCase,
  ApplicationTestCase,
  buildOwner,
  moduleFor,
  runDestroy,
} from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run these modules.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: Router',
    class extends AbstractTestCase {
      constructor() {
        super(...arguments);
        this.owner = buildOwner();
        this.owner.register('location:none', NoneLocation);
      }

      teardown() {
        runDestroy(this.owner);
      }

      ['@test Router does not extend EmberObject'](assert) {
        let base = Object.getPrototypeOf(Router.prototype);

        assert.strictEqual(Object.getPrototypeOf(base), Object.prototype, 'one private base');
        assert.notOk(new Router(this.owner) instanceof EmberObject);
        assert.strictEqual(Router.extend, undefined);
        assert.strictEqual(Router.reopen, undefined);
      }

      ['@test create() assigns its properties after the class fields'](assert) {
        this.owner.register(
          'router:main',
          class extends Router {
            location = 'none';
            rootURL = '/field/';
          }
        );

        let router = this.owner.factoryFor('router:main').create({ rootURL: '/prop/' });

        assert.strictEqual(router.rootURL, '/prop/', 'the property replaces the class field');
        assert.strictEqual(router.location, 'none', 'a class field without a property stays');
      }

      ['@test the owner passes itself to the constructor'](assert) {
        let { owner } = this;

        class TestRouter extends Router {
          constructor(owner) {
            super(owner);
            assert.step('constructor');
            assert.strictEqual(getOwner(this), owner, 'the owner is set in the constructor');
          }
        }

        owner.register('router:test', TestRouter);
        owner.lookup('router:test');

        assert.verifySteps(['constructor']);
      }

      ['@test the defaults are on the prototype, so that subclasses can override them'](assert) {
        let { owner } = this;

        class TestRouter extends Router {
          location = 'none';
        }

        owner.register('router:test', TestRouter);
        let router = owner.lookup('router:test');

        assert.strictEqual(Router.prototype.location, 'hash');
        assert.strictEqual(router.rootURL, '/');

        router.setupRouter();

        assert.true(router.location instanceof NoneLocation);
      }

      ['@test a destructor runs once when the owner is destroyed'](assert) {
        let { owner } = this;

        class TestRouter extends Router {
          constructor(owner) {
            super(owner);
            registerDestructor(this, () => assert.step('destructor'));
          }
        }

        owner.register('router:test', TestRouter);
        let router = owner.lookup('router:test');

        assert.verifySteps([]);

        runDestroy(owner);

        assert.verifySteps(['destructor']);
        assert.true(isDestroyed(router));
      }

      ['@test the container does not call willDestroy'](assert) {
        let { owner } = this;

        class TestRouter extends Router {
          willDestroy() {
            assert.step('willDestroy');
          }
        }

        owner.register('router:test', TestRouter);
        let router = owner.lookup('router:test');

        runDestroy(owner);

        assert.verifySteps([]);
        assert.true(isDestroyed(router));
      }

      ['@test a router has no destroy or willDestroy method'](assert) {
        let router = new Router(this.owner);

        assert.false('destroy' in router);
        assert.false('willDestroy' in router);
      }

      ['@test destroying the owner resets the router'](assert) {
        let { owner } = this;

        class TestRouter extends Router {
          location = 'none';
        }

        owner.register('router:test', TestRouter);
        let router = owner.lookup('router:test');

        assert.true(router.setupRouter());

        runDestroy(owner);

        assert.false(router._didSetupRouter);
      }
    }
  );

  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: Router in an application',
    class extends ApplicationTestCase {
      async ['@test url is reactive'](assert) {
        this.router.map(function () {
          this.route('posts');
        });

        await this.visit('/');

        let router = this.applicationInstance.lookup('router:main');
        let url = createCache(() => {
          assert.step(`url ${router.url}`);
        });

        getValue(url);
        getValue(url);

        await this.visit('/posts');

        getValue(url);
        getValue(url);

        assert.verifySteps(['url /', 'url /posts']);
      }
    }
  );
}
