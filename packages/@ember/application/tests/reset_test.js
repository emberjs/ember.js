import Controller from '@ember/controller';
import { isDestroying } from '@ember/destroyable';
import Router from '@ember/routing/router';
import { EventDispatcher } from '@ember/-internals/views';
import { registerDestructor } from '@ember/destroyable';
import { moduleFor, AutobootApplicationTestCase, runDestroy } from 'internal-test-helpers';
import { settled } from '@ember/test-helpers';

moduleFor(
  'Application - resetting',
  class extends AutobootApplicationTestCase {
    async ['@test Brings its own run-loop if not provided'](assert) {
      assert.expect(0);
      this.createApplication();
      await settled();
      this.application.reset();
    }

    async ['@test When an application is reset, new instances of controllers are generated'](
      assert
    ) {
      this.createApplication();
      this.add('controller:academic', class extends Controller {});
      await settled();

      let firstController = this.applicationInstance.lookup('controller:academic');
      let secondController = this.applicationInstance.lookup('controller:academic');

      this.application.reset();

      let thirdController = this.applicationInstance.lookup('controller:academic');

      assert.strictEqual(
        firstController,
        secondController,
        'controllers looked up in succession should be the same instance'
      );

      assert.ok(
        isDestroying(firstController),
        'controllers are destroyed when their application is reset'
      );

      assert.notStrictEqual(
        firstController,
        thirdController,
        'controllers looked up after the application is reset should not be the same instance'
      );
    }

    async ['@test When an application is reset, the eventDispatcher is destroyed and recreated'](
      assert
    ) {
      class FakeEventDispatcher extends EventDispatcher {
        constructor(owner) {
          super(owner);
          registerDestructor(this, () => assert.step('destroyed'));
        }

        setup(...args) {
          assert.step('setup');
          return super.setup(...args);
        }
      }

      this.createApplication();
      this.add('event_dispatcher:main', FakeEventDispatcher);

      assert.verifySteps([], 'not setup or destroyed yet');

      await settled();

      assert.verifySteps(['setup']);

      this.application.reset();

      assert.verifySteps(['destroyed', 'setup']);

      runDestroy(this.application);

      assert.verifySteps(['destroyed']);
    }

    async ['@test When an application is reset, the router URL is reset to `/`'](assert) {
      this.createApplication();

      this.add(
        'router:main',
        class extends Router {
          location = 'none';
        }
      );

      this.router.map(function () {
        this.route('one');
        this.route('two');
      });

      await settled();

      let initialRouter, initialApplicationController;
      return this.visit('/one')
        .then(() => {
          initialApplicationController = this.applicationInstance.lookup('controller:application');
          initialRouter = this.applicationInstance.lookup('router:main');
          let location = initialRouter.location;

          assert.equal(location.getURL(), '/one');
          assert.equal(initialRouter.currentPath, 'one');

          this.application.reset();

          return this.application._bootPromise;
        })
        .then(() => {
          let applicationController = this.applicationInstance.lookup('controller:application');
          assert.strictEqual(
            applicationController,
            undefined,
            'application controller no longer exists'
          );

          return this.visit('/one');
        })
        .then(() => {
          let applicationController = this.applicationInstance.lookup('controller:application');
          let router = this.applicationInstance.lookup('router:main');
          let location = router.location;

          assert.notEqual(initialRouter, router, 'a different router instance was created');
          assert.notEqual(
            initialApplicationController,
            applicationController,
            'a different application controller is created'
          );

          assert.equal(location.getURL(), '/one');
          assert.equal(router.currentPath, 'one');
        });
    }

    async ['@test When an application with advance/deferReadiness is reset, the app does correctly become ready after reset'](
      assert
    ) {
      let readyCallCount = 0;

      this.createApplication({
        ready() {
          readyCallCount++;
        },
      });

      this.application.deferReadiness();
      assert.equal(readyCallCount, 0, 'ready has not yet been called');

      await settled();
      this.application.advanceReadiness();
      await settled();

      assert.equal(readyCallCount, 1, 'ready was called once');

      this.application.reset();

      assert.equal(readyCallCount, 2, 'ready was called twice');
    }
  }
);
