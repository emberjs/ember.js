import { getOnerror, setOnerror } from '@ember/-internals/error-handling';
import { RSVP } from '@ember/-internals/runtime';
import Route from '@ember/routing/route';
import Controller from '@ember/controller';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';

import { moduleFor, ApplicationTestCase, defineSimpleModifier } from 'internal-test-helpers';
import { settled } from '@ember/test-helpers';

let counter;

function step(assert, expectedValue, description) {
  assert.equal(counter, expectedValue, 'Step ' + expectedValue + ': ' + description);
  counter++;
}

moduleFor(
  'Loading/Error Substates',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);
      counter = 1;

      this.add('template:application', precompileTemplate(`<div id="app">{{outlet}}</div>`));
      this.add('template:index', precompileTemplate('INDEX'));
    }

    getController(name) {
      return this.applicationInstance.lookup(`controller:${name}`);
    }

    async ['@test Slow promise from a child route of application enters nested loading state'](
      assert
    ) {
      let turtleDeferred = RSVP.defer();

      this.router.map(function () {
        this.route('turtle');
      });

      this.add(
        'route:application',
        class extends Route {
          setupController() {
            step(assert, 2, 'ApplicationRoute#setupController');
          }
        }
      );

      this.add(
        'route:turtle',
        class extends Route {
          model() {
            step(assert, 1, 'TurtleRoute#model');
            return turtleDeferred.promise;
          }
        }
      );
      this.add('template:turtle', precompileTemplate('TURTLE'));
      this.add('template:loading', precompileTemplate('LOADING'));

      let promise = this.visit('/turtle').then(() => {
        text = this.$('#app').text();
        assert.equal(
          text,
          'TURTLE',
          `turtle template has loaded and replaced the loading template`
        );
      });
      await settled();

      let text = this.$('#app').text();
      assert.equal(
        text,
        'LOADING',
        `The Loading template is nested in application template's outlet`
      );

      turtleDeferred.resolve();
      return promise;
    }

    async ['@test A loading substate renders in the same pass as the routes above it'](assert) {
      let deferred = RSVP.defer();
      let renderedWhenInserted;
      let inserted = defineSimpleModifier((element) => {
        renderedWhenInserted = element.textContent;
      });

      this.router.map(function () {
        this.route('turtle');
      });

      this.add(
        'template:application',
        precompileTemplate('<div id="app" {{inserted}}>{{outlet}}</div>', {
          strictMode: true,
          scope: () => ({ inserted }),
        })
      );
      this.add('template:turtle', precompileTemplate('TURTLE'));
      this.add('template:loading', precompileTemplate('LOADING'));
      this.add(
        'route:turtle',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );

      let promise = this.visit('/turtle');
      await settled();

      assert.equal(
        renderedWhenInserted,
        'LOADING',
        'the loading template was rendered when the application template was inserted'
      );

      deferred.resolve();
      await promise;

      assert.equal(this.$('#app').text(), 'TURTLE');
    }

    async ['@test An error substate renders in the same pass as the routes above it'](assert) {
      let renderedWhenInserted;
      let inserted = defineSimpleModifier((element) => {
        renderedWhenInserted = element.textContent;
      });

      this.router.map(function () {
        this.route('turtle');
      });

      this.add(
        'template:application',
        precompileTemplate('<div id="app" {{inserted}}>{{outlet}}</div>', {
          strictMode: true,
          scope: () => ({ inserted }),
        })
      );
      this.add('template:error', precompileTemplate('ERROR: {{@model.msg}}'));
      this.add(
        'route:turtle',
        class extends Route {
          model() {
            return RSVP.reject({ msg: 'did it broke?' });
          }
        }
      );

      await this.visit('/turtle');

      assert.equal(
        renderedWhenInserted,
        'ERROR: did it broke?',
        'the error template was rendered when the application template was inserted'
      );
    }

    async ['@test Loading substate template can access its controller via {{this}}'](assert) {
      // Regression test: substate routes enter via intermediate transitions
      // that skip the manager's willEnter, so the controller must be read
      // through the route rather than cached on the bucket at willEnter time.
      let turtleDeferred = RSVP.defer();

      this.router.map(function () {
        this.route('turtle');
      });

      this.add(
        'route:turtle',
        class extends Route {
          model() {
            return turtleDeferred.promise;
          }
        }
      );
      this.add('template:turtle', precompileTemplate('TURTLE'));
      this.add(
        'controller:loading',
        class extends Controller {
          message = 'WAIT';
        }
      );
      this.add('template:loading', precompileTemplate('{{this.message}}'));

      let promise = this.visit('/turtle').then(() => {
        assert.equal(
          this.$('#app').text(),
          'TURTLE',
          'turtle template has loaded and replaced the loading template'
        );
      });
      await settled();

      assert.equal(
        this.$('#app').text(),
        'WAIT',
        'the loading template rendered with its controller as {{this}}'
      );

      turtleDeferred.resolve();
      return promise;
    }

    async [`@test Slow promises returned from ApplicationRoute#model don't enter LoadingRoute`](
      assert
    ) {
      let appDeferred = RSVP.defer();

      this.add(
        'route:application',
        class extends Route {
          model() {
            return appDeferred.promise;
          }
        }
      );
      this.add(
        'route:loading',
        class extends Route {
          setupController() {
            assert.ok(false, `shouldn't get here`);
          }
        }
      );

      let promise = this.visit('/').then(() => {
        let text = this.$('#app').text();

        assert.equal(text, 'INDEX', `index template has been rendered`);
      });
      await settled();

      if (this.element) {
        assert.equal(this.element.textContent, '');
      }

      appDeferred.resolve();

      return promise;
    }

    [`@test Don't enter loading route unless either route or template defined`](assert) {
      let deferred = RSVP.defer();

      this.router.map(function () {
        this.route('dummy');
      });
      this.add(
        'route:dummy',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );
      this.add('template:dummy', precompileTemplate('DUMMY'));

      return this.visit('/').then(async () => {
        let promise = this.visit('/dummy').then(() => {
          let text = this.$('#app').text();

          assert.equal(text, 'DUMMY', `dummy template has been rendered`);
        });
        await settled();

        assert.ok(
          this.appRouter.currentPath !== 'loading',
          `
        loading state not entered
      `
        );
        deferred.resolve();

        return promise;
      });
    }

    ['@test Enter loading route only if loadingRoute is defined'](assert) {
      let deferred = RSVP.defer();

      this.router.map(function () {
        this.route('dummy');
      });

      this.add(
        'route:dummy',
        class extends Route {
          model() {
            step(assert, 1, 'DummyRoute#model');
            return deferred.promise;
          }
        }
      );
      this.add(
        'route:loading',
        class extends Route {
          setupController() {
            step(assert, 2, 'LoadingRoute#setupController');
          }
        }
      );
      this.add('template:dummy', precompileTemplate('DUMMY'));

      return this.visit('/').then(async () => {
        let promise = this.visit('/dummy').then(() => {
          let text = this.$('#app').text();

          assert.equal(text, 'DUMMY', `dummy template has been rendered`);
        });
        await settled();
        assert.equal(this.appRouter.currentPath, 'loading', `loading state entered`);
        deferred.resolve();

        return promise;
      });
    }

    ['@test Enter loading route with correct query parameters'](assert) {
      let deferred = RSVP.defer();

      this.router.map(function () {
        this.route('dummy');
      });

      this.add(
        'route:dummy',
        class extends Route {
          model() {
            step(assert, 1, 'DummyRoute#model');
            return deferred.promise;
          }
        }
      );

      this.add(
        'controller:application',
        class extends Controller {
          queryParams = ['qux'];

          qux = 'initial';
        }
      );

      this.add(
        'route:loading',
        class extends Route {
          setupController() {
            step(assert, 2, 'LoadingRoute#setupController');
          }
        }
      );
      this.add('template:dummy', precompileTemplate('DUMMY'));

      return this.visit('/?qux=updated').then(async () => {
        assert.equal(
          this.getController('application').qux,
          'updated',
          'the application controller has the correct qp value'
        );

        let promise = this.visit('/dummy?qux=updated').then(() => {
          let text = this.$('#app').text();

          assert.equal(text, 'DUMMY', `dummy template has been rendered`);
          assert.equal(
            this.getController('application').qux,
            'updated',
            'the application controller has the correct qp value'
          );
        });
        await settled();

        assert.equal(this.appRouter.currentPath, 'loading', `loading state entered`);
        assert.equal(
          this.currentURL,
          '/dummy?qux=updated',
          `during loading url reflect the correct state`
        );
        assert.equal(
          this.getController('application').qux,
          'updated',
          'the application controller has the correct qp value'
        );

        deferred.resolve();

        return promise;
      });
    }

    ['@test Enter child-loading route with correct query parameters'](assert) {
      assert.expect(8);
      let deferred = RSVP.defer();

      this.router.map(function () {
        this.route('parent', function () {
          this.route('child');
        });
      });

      this.add(
        'route:parent.child',
        class extends Route {
          model() {
            step(assert, 1, 'ChildRoute#model');
            return deferred.promise;
          }
        }
      );

      this.add(
        'controller:parent',
        class extends Controller {
          queryParams = ['qux'];

          qux = 'initial';
        }
      );

      this.add(
        'route:parent.child_loading',
        class extends Route {
          setupController() {
            step(assert, 2, 'ChildLoadingRoute#setupController');
          }
        }
      );
      this.add('template:parent', precompileTemplate('PARENT {{outlet}}'));

      this.add('template:parent.child', precompileTemplate('CHILD'));

      return this.visit('/parent?qux=updated').then(async () => {
        assert.equal(
          this.getController('parent').qux,
          'updated',
          'in the parent route, the parent controller has the correct qp value'
        );

        let promise = this.visit('/parent/child?qux=updated').then(() => {
          let text = this.$('#app').text();

          assert.equal(text, 'PARENT CHILD', `child template has been rendered`);
          assert.equal(
            this.getController('parent').qux,
            'updated',
            'after entered in the parent.child route, the parent controller has the correct qp value'
          );
        });
        await settled();

        assert.equal(
          this.appRouter.currentPath,
          'parent.child_loading',
          `child loading state entered`
        );

        assert.equal(
          this.currentURL,
          '/parent/child?qux=updated',
          `during child loading, url reflect the correct state`
        );

        assert.equal(
          this.getController('parent').qux,
          'updated',
          'in the child_loading route, the parent controller has the correct qp value'
        );

        deferred.resolve();

        return promise;
      });
    }

    async ['@test Slow promises returned from ApplicationRoute#model enter ApplicationLoadingRoute if present'](
      assert
    ) {
      let appDeferred = RSVP.defer();

      this.add(
        'route:application',
        class extends Route {
          model() {
            return appDeferred.promise;
          }
        }
      );
      let loadingRouteEntered = false;
      this.add(
        'route:application_loading',
        class extends Route {
          setupController() {
            loadingRouteEntered = true;
          }
        }
      );

      let promise = this.visit('/').then(() => {
        assert.equal(this.$('#app').text(), 'INDEX', 'index route loaded');
      });
      await settled();
      assert.ok(loadingRouteEntered, 'ApplicationLoadingRoute was entered');
      appDeferred.resolve();

      return promise;
    }

    async ['@test Slow promises returned from ApplicationRoute#model enter application_loading if template present'](
      assert
    ) {
      let appDeferred = RSVP.defer();

      this.add(
        'template:application_loading',
        precompileTemplate(
          `
      <div id="toplevel-loading">TOPLEVEL LOADING</div>
    `
        )
      );
      this.add(
        'route:application',
        class extends Route {
          model() {
            return appDeferred.promise;
          }
        }
      );

      let promise = this.visit('/').then(() => {
        let length = this.$('#toplevel-loading').length;
        text = this.$('#app').text();

        assert.equal(length, 0, `top-level loading view has been entirely removed from the DOM`);
        assert.equal(text, 'INDEX', 'index has fully rendered');
      });
      await settled();
      let text = this.$('#toplevel-loading').text();

      assert.equal(text, 'TOPLEVEL LOADING', 'still loading the top level');
      appDeferred.resolve();

      return promise;
    }

    ['@test Prioritized substate entry works with preserved-namespace nested routes'](assert) {
      let deferred = RSVP.defer();

      this.add('template:foo.bar_loading', precompileTemplate('FOOBAR LOADING'));
      this.add('template:foo.bar.index', precompileTemplate('YAY'));

      this.router.map(function () {
        this.route('foo', function () {
          this.route('bar', { path: '/bar' }, function () {});
        });
      });

      this.add(
        'route:foo.bar',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );

      return this.visit('/').then(async () => {
        let promise = this.visit('/foo/bar').then(() => {
          text = this.$('#app').text();

          assert.equal(text, 'YAY', 'foo.bar.index fully loaded');
        });
        await settled();
        let text = this.$('#app').text();

        assert.equal(
          text,
          'FOOBAR LOADING',
          `foo.bar_loading was entered (as opposed to something like foo/foo/bar_loading)`
        );
        deferred.resolve();

        return promise;
      });
    }

    ['@test Prioritized substate entry works with reset-namespace nested routes'](assert) {
      let deferred = RSVP.defer();

      this.add('template:bar_loading', precompileTemplate('BAR LOADING'));
      this.add('template:bar.index', precompileTemplate('YAY'));

      this.router.map(function () {
        this.route('foo', function () {
          this.route('bar', { path: '/bar', resetNamespace: true }, function () {});
        });
      });

      this.add(
        'route:bar',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );

      return this.visit('/').then(async () => {
        let promise = this.visit('/foo/bar').then(() => {
          text = this.$('#app').text();

          assert.equal(text, 'YAY', 'bar.index fully loaded');
        });
        await settled();

        let text = this.$('#app').text();

        assert.equal(
          text,
          'BAR LOADING',
          `foo.bar_loading was entered (as opposed to something likefoo/foo/bar_loading)`
        );
        deferred.resolve();

        return promise;
      });
    }

    async ['@test Prioritized loading substate entry works with preserved-namespace nested routes'](
      assert
    ) {
      let deferred = RSVP.defer();

      this.add('template:foo.bar_loading', precompileTemplate('FOOBAR LOADING'));
      this.add('template:foo.bar', precompileTemplate('YAY'));

      this.router.map(function () {
        this.route('foo', function () {
          this.route('bar');
        });
      });

      this.add(
        'route:foo.bar',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );

      let promise = this.visit('/foo/bar').then(() => {
        text = this.$('#app').text();

        assert.equal(text, 'YAY', 'foo.bar has rendered');
      });
      await settled();
      let text = this.$('#app').text();

      assert.equal(
        text,
        'FOOBAR LOADING',
        `foo.bar_loading was entered (as opposed to something like foo/foo/bar_loading)`
      );
      deferred.resolve();

      return promise;
    }

    async ['@test Prioritized error substate entry works with preserved-namespace nested routes'](
      assert
    ) {
      this.add('template:foo.bar_error', precompileTemplate('FOOBAR ERROR: {{@model.msg}}'));
      this.add('template:foo.bar', precompileTemplate('YAY'));

      this.router.map(function () {
        this.route('foo', function () {
          this.route('bar');
        });
      });

      this.add(
        'route:foo.bar',
        class extends Route {
          model() {
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
        }
      );

      await this.visit('/');

      await this.visit('/foo/bar');

      assert.equal(
        this.$('#app').text(),
        'FOOBAR ERROR: did it broke?',
        `foo.bar_error was entered (as opposed to something like foo/foo/bar_error)`
      );
    }

    async ['@test Prioritized loading substate entry works with auto-generated index routes'](
      assert
    ) {
      let deferred = RSVP.defer();
      this.add('template:foo.index_loading', precompileTemplate('FOO LOADING'));
      this.add('template:foo.index', precompileTemplate('YAY'));
      this.add('template:foo', precompileTemplate('{{outlet}}'));

      this.router.map(function () {
        this.route('foo', function () {
          this.route('bar');
        });
      });

      this.add(
        'route:foo.index',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );
      this.add(
        'route:foo',
        class extends Route {
          model() {
            return true;
          }
        }
      );

      let promise = this.visit('/foo').then(() => {
        text = this.$('#app').text();

        assert.equal(text, 'YAY', 'foo.index was rendered');
      });
      await settled();
      let text = this.$('#app').text();
      assert.equal(text, 'FOO LOADING', 'foo.index_loading was entered');

      deferred.resolve();

      return promise;
    }

    async ['@test Prioritized error substate entry works with auto-generated index routes'](
      assert
    ) {
      this.add('template:foo.index_error', precompileTemplate('FOO ERROR: {{@model.msg}}'));
      this.add('template:foo.index', precompileTemplate('YAY'));
      this.add('template:foo', precompileTemplate('{{outlet}}'));

      this.router.map(function () {
        this.route('foo', function () {
          this.route('bar');
        });
      });

      this.add(
        'route:foo.index',
        class extends Route {
          model() {
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
        }
      );
      this.add(
        'route:foo',
        class extends Route {
          model() {
            return true;
          }
        }
      );

      await this.visit('/');

      await this.visit('/foo');

      assert.equal(
        this.$('#app').text(),
        'FOO ERROR: did it broke?',
        'foo.index_error was entered'
      );
    }

    async ['@test Rejected promises returned from ApplicationRoute transition into top-level application_error'](
      assert
    ) {
      let reject = true;

      this.add('template:index', precompileTemplate('<div id="index">INDEX</div>'));
      this.add(
        'route:application',
        class extends Route {
          model() {
            if (reject) {
              return RSVP.reject({ msg: 'BAD NEWS BEARS' });
            } else {
              return {};
            }
          }
        }
      );

      this.add(
        'template:application_error',
        precompileTemplate(`<p id="toplevel-error">TOPLEVEL ERROR: {{@model.msg}}</p>`)
      );

      await this.visit('/');

      assert.equal(
        this.$('#toplevel-error').text(),
        'TOPLEVEL ERROR: BAD NEWS BEARS',
        'toplevel error rendered'
      );

      reject = false;

      await this.visit('/');

      assert.equal(this.$('#index').text(), 'INDEX', 'the index route resolved');
    }
  }
);

moduleFor(
  'Loading/Error Substates - nested routes',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      counter = 1;

      this.add('template:application', precompileTemplate(`<div id="app">{{outlet}}</div>`));
      this.add('template:index', precompileTemplate('INDEX'));
      this.add('template:grandma', precompileTemplate('GRANDMA {{outlet}}'));
      this.add('template:mom', precompileTemplate('MOM'));

      this.router.map(function () {
        this.route('grandma', function () {
          this.route('mom', { resetNamespace: true }, function () {
            this.route('sally');
            this.route('this-route-throws');
          });
          this.route('puppies');
        });
        this.route('memere', { path: '/memere/:seg' }, function () {});
      });
    }

    getController(name) {
      return this.applicationInstance.lookup(`controller:${name}`);
    }

    async ['@test ApplicationRoute#currentPath reflects loading state path'](assert) {
      await this.visit('/');

      let momDeferred = RSVP.defer();

      this.add('template:grandma.loading', precompileTemplate('GRANDMALOADING'));

      this.add(
        'route:mom',
        class extends Route {
          model() {
            return momDeferred.promise;
          }
        }
      );

      let promise = this.visit('/grandma/mom').then(() => {
        text = this.$('#app').text();

        assert.equal(text, 'GRANDMA MOM', `Grandma.mom loaded text is displayed`);
        assert.equal(
          this.appRouter.currentPath,
          'grandma.mom.index',
          `currentPath reflects final state`
        );
      });
      await settled();
      let text = this.$('#app').text();

      assert.equal(text, 'GRANDMA GRANDMALOADING', `Grandma.mom loading text displayed`);

      assert.equal(
        this.appRouter.currentPath,
        'grandma.loading',
        `currentPath reflects loading state`
      );

      momDeferred.resolve();

      return promise;
    }

    async [`@test Loading actions bubble to root but don't enter substates above pivot `](assert) {
      let sallyDeferred = RSVP.defer();
      let puppiesDeferred = RSVP.defer();
      let loadingActionCalls = 0;

      // Registered before the initial visit: the application route is
      // instantiated (and cached) during the first boot, so adding it later
      // would leave the action-less default instance in place.
      this.add(
        'route:application',
        class extends Route {
          @action
          loading() {
            loadingActionCalls++;
          }
        }
      );

      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            return sallyDeferred.promise;
          }
        }
      );

      this.add(
        'route:grandma.puppies',
        class extends Route {
          model() {
            return puppiesDeferred.promise;
          }
        }
      );

      await this.visit('/');

      let promise = this.visit('/grandma/mom/sally');
      await settled();
      assert.equal(
        this.appRouter.currentPath,
        'index',
        'no route renders while sally is pending, because there is no loading substate'
      );
      assert.ok(
        loadingActionCalls > 0,
        'loading action bubbled to ApplicationRoute during the slow transition'
      );

      sallyDeferred.resolve();
      await promise;

      assert.equal(this.appRouter.currentPath, 'grandma.mom.sally', 'transition completed');

      let callsBeforeSecondTransition = loadingActionCalls;
      let visit = this.visit('/grandma/puppies');
      await settled();
      assert.equal(
        this.appRouter.currentPath,
        'grandma.mom.sally',
        'still in initial state because the only loading state is above the pivot route'
      );
      assert.ok(
        loadingActionCalls > callsBeforeSecondTransition,
        'loading action bubbled to ApplicationRoute for the transition above the pivot'
      );

      puppiesDeferred.resolve();
      await visit;

      assert.equal(this.appRouter.currentPath, 'grandma.puppies', 'Finished transition');
    }

    async ['@test Default error event moves into nested route'](assert) {
      await this.visit('/');

      this.add('template:grandma.error', precompileTemplate('ERROR: {{@model.msg}}'));

      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            step(assert, 1, 'MomSallyRoute#model');
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
          @action
          error() {
            step(assert, 2, 'MomSallyRoute#actions.error');
            return true;
          }
        }
      );

      await this.visit('/grandma/mom/sally');

      step(assert, 3, 'App finished loading');

      assert.equal(this.$('#app').text(), 'GRANDMA ERROR: did it broke?', 'error bubbles');
      assert.equal(this.appRouter.currentPath, 'grandma.error', 'Initial route fully loaded');
    }

    async ['@test Entering the error substate again with a new error updates it'](assert) {
      await this.visit('/');

      let attempt = 0;
      let resets = [];

      this.add('template:grandma.error', precompileTemplate('ERROR: {{@model.msg}}'));
      this.add(
        'route:grandma.error',
        class extends Route {
          resetController(_controller, isExiting) {
            resets.push(isExiting);
          }
        }
      );
      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            attempt++;
            return RSVP.reject({ msg: `attempt ${attempt}` });
          }
        }
      );

      await this.visit('/grandma/mom/sally');

      assert.equal(this.$('#app').text(), 'GRANDMA ERROR: attempt 1');

      await this.visit('/grandma/mom/sally');

      assert.equal(
        this.$('#app').text(),
        'GRANDMA ERROR: attempt 2',
        'the substate shows the new error'
      );
      assert.equal(this.appRouter.currentPath, 'grandma.error', 'the substate is still current');
      assert.deepEqual(resets, [false], 'the substate is reset without exiting');
    }

    async ['@test A parent whose model changes while its child loads is set up with the new model'](
      assert
    ) {
      let deferred;
      let setups = [];

      this.add('template:memere', precompileTemplate('MEMERE {{@model.seg}} {{outlet}}'));
      this.add('template:memere.loading', precompileTemplate('LOADING'));
      this.add('template:memere.index', precompileTemplate('INDEX'));
      this.add(
        'route:memere',
        class extends Route {
          model(params) {
            return { seg: params.seg };
          }
          setupController(controller, model) {
            super.setupController(controller, model);
            setups.push(model.seg);
          }
        }
      );
      this.add(
        'route:memere.index',
        class extends Route {
          model() {
            return deferred?.promise;
          }
        }
      );

      await this.visit('/memere/1');

      assert.equal(this.$('#app').text(), 'MEMERE 1 INDEX');

      deferred = RSVP.defer();
      let promise = this.visit('/memere/2');
      await settled();

      assert.equal(this.$('#app').text(), 'MEMERE 2 LOADING', 'the parent stays while loading');
      assert.deepEqual(setups, ['1', '2'], 'the parent is set up with its new model');

      deferred.resolve();
      await promise;

      assert.equal(this.$('#app').text(), 'MEMERE 2 INDEX');
      assert.deepEqual(setups, ['1', '2'], 'the parent is set up once per model');
    }

    async ['@test A parent whose setup throws for its new model while its child loads enters the error substate'](
      assert
    ) {
      let deferred;
      let errors = [];
      let previousOnerror = getOnerror();
      setOnerror((error) => errors.push(error.message));

      this.add('template:memere', precompileTemplate('MEMERE {{@model.seg}} {{outlet}}'));
      this.add('template:memere.loading', precompileTemplate('LOADING'));
      this.add('template:memere.index', precompileTemplate('INDEX'));
      this.add('template:error', precompileTemplate('ERROR: {{@model.message}}'));
      this.add(
        'route:memere',
        class extends Route {
          model(params) {
            return { seg: params.seg };
          }
          setupController(controller, model) {
            super.setupController(controller, model);
            if (model.seg === '2') {
              throw new Error('boom');
            }
          }
        }
      );
      this.add(
        'route:memere.index',
        class extends Route {
          model() {
            return deferred?.promise;
          }
        }
      );

      try {
        await this.visit('/memere/1');

        deferred = RSVP.defer();
        let promise = this.visit('/memere/2');
        await settled();
        deferred.resolve();
        await promise;
      } finally {
        setOnerror(previousOnerror);
      }

      assert.equal(this.$('#app').text(), 'ERROR: boom', 'the error substate shows the error');
      assert.equal(this.appRouter.currentPath, 'error', 'the error substate is current');
      assert.deepEqual(errors, ['boom'], 'the failed setup while loading is reported');
    }

    async [`@test Non-bubbled errors that re-throw aren't swallowed`](assert) {
      await this.visit('/');

      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
          @action
          error(err) {
            // returns undefined which is falsey
            throw err;
          }
        }
      );

      await assert.rejects(
        this.visit('/grandma/mom/sally'),
        function (err) {
          return err.msg === 'did it broke?';
        },
        'it broke'
      );
    }

    async [`@test Handled errors that re-throw aren't swallowed`](assert) {
      await this.visit('/');

      let handledError;

      this.add(
        'route:mom.sally',
        class extends Route {
          @service
          router;
          model() {
            step(assert, 1, 'MomSallyRoute#model');
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
          @action
          error(err) {
            step(assert, 2, 'MomSallyRoute#actions.error');
            handledError = err;
            this.router.transitionTo('mom.this-route-throws');

            return false;
          }
        }
      );

      this.add(
        'route:mom.this-route-throws',
        class extends Route {
          model() {
            step(assert, 3, 'MomThisRouteThrows#model');
            throw handledError;
          }
        }
      );

      await assert.rejects(
        this.visit('/grandma/mom/sally'),
        function (err) {
          return err.msg === 'did it broke?';
        },
        `it broke`
      );
    }

    async ['@test errors that are bubbled are thrown at a higher level if not handled'](assert) {
      await this.visit('/');

      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            step(assert, 1, 'MomSallyRoute#model');
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
          @action
          error() {
            step(assert, 2, 'MomSallyRoute#actions.error');
            return true;
          }
        }
      );

      await assert.rejects(
        this.visit('/grandma/mom/sally'),
        function (err) {
          return err.msg == 'did it broke?';
        },
        'Correct error was thrown'
      );
    }

    async [`@test Handled errors that are thrown through rejection aren't swallowed`](assert) {
      await this.visit('/');

      let handledError;

      this.add(
        'route:mom.sally',
        class extends Route {
          @service
          router;
          model() {
            step(assert, 1, 'MomSallyRoute#model');
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
          @action
          error(err) {
            step(assert, 2, 'MomSallyRoute#actions.error');
            handledError = err;
            this.router.transitionTo('mom.this-route-throws');
            return false;
          }
        }
      );

      this.add(
        'route:mom.this-route-throws',
        class extends Route {
          model() {
            step(assert, 3, 'MomThisRouteThrows#model');
            return RSVP.reject(handledError);
          }
        }
      );

      await assert.rejects(
        this.visit('/grandma/mom/sally'),
        function (err) {
          return err.msg === 'did it broke?';
        },
        'it broke'
      );
    }

    async ['@test Default error events move into nested route, prioritizing more specifically named error routes - NEW'](
      assert
    ) {
      await this.visit('/');

      this.add('template:grandma.error', precompileTemplate('ERROR: {{@model.msg}}'));
      this.add('template:mom_error', precompileTemplate('MOM ERROR: {{@model.msg}}'));

      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            step(assert, 1, 'MomSallyRoute#model');
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
          @action
          error() {
            step(assert, 2, 'MomSallyRoute#actions.error');
            return true;
          }
        }
      );

      await this.visit('/grandma/mom/sally');

      step(assert, 3, 'Application finished booting');

      assert.equal(
        this.$('#app').text(),
        'GRANDMA MOM ERROR: did it broke?',
        'the more specifically named mome error substate was entered over the other error route'
      );

      assert.equal(this.appRouter.currentPath, 'grandma.mom_error', 'Initial route fully loaded');
    }

    async ['@test Slow promises waterfall on startup'](assert) {
      await this.visit('/');

      let grandmaDeferred = RSVP.defer();
      let sallyDeferred = RSVP.defer();

      this.add('template:loading', precompileTemplate('LOADING'));
      this.add('template:mom', precompileTemplate('MOM {{outlet}}'));
      this.add('template:mom.loading', precompileTemplate('MOMLOADING'));
      this.add('template:mom.sally', precompileTemplate('SALLY'));

      this.add(
        'route:grandma',
        class extends Route {
          model() {
            step(assert, 1, 'GrandmaRoute#model');
            return grandmaDeferred.promise;
          }
        }
      );

      this.add(
        'route:mom',
        class extends Route {
          model() {
            step(assert, 2, 'MomRoute#model');
            return {};
          }
        }
      );

      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            step(assert, 3, 'SallyRoute#model');
            return sallyDeferred.promise;
          }
          setupController() {
            step(assert, 4, 'SallyRoute#setupController');
          }
        }
      );

      let promise = this.visit('/grandma/mom/sally').then(() => {
        text = this.$('#app').text();

        assert.equal(text, 'GRANDMA MOM SALLY', `Sally template displayed`);
      });
      await settled();
      let text = this.$('#app').text();

      assert.equal(
        text,
        'LOADING',
        `The loading template is nested in application template's outlet`
      );

      grandmaDeferred.resolve();
      await settled();
      text = this.$('#app').text();

      assert.equal(
        text,
        'GRANDMA MOM MOMLOADING',
        `Mom's child loading route is displayed due to sally's slow promise`
      );

      sallyDeferred.resolve();

      return promise;
    }

    async ['@test Enter child loading state of pivot route'](assert) {
      await this.visit('/');

      let deferred = RSVP.defer();
      this.add('template:grandma.loading', precompileTemplate('GMONEYLOADING'));

      this.add(
        'route:mom.sally',
        class extends Route {
          setupController() {
            step(assert, 1, 'SallyRoute#setupController');
          }
        }
      );

      this.add(
        'route:grandma.puppies',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );

      await this.visit('/grandma/mom/sally');
      assert.equal(this.appRouter.currentPath, 'grandma.mom.sally', 'Initial route fully loaded');

      let promise = this.visit('/grandma/puppies').then(() => {
        assert.equal(this.appRouter.currentPath, 'grandma.puppies', 'Finished transition');
      });
      await settled();

      assert.equal(
        this.appRouter.currentPath,
        'grandma.loading',
        `in pivot route's child loading state`
      );

      deferred.resolve();

      return promise;
    }

    recordMomLifecycle() {
      let events = [];

      for (let name of ['mom', 'mom.sally']) {
        this.add(
          `route:${name}`,
          class extends Route {
            activate() {
              events.push(`${name} activate`);
            }

            resetController(_controller, isExiting) {
              events.push(`${name} resetController isExiting=${isExiting}`);
            }

            deactivate() {
              events.push(`${name} deactivate`);
            }
          }
        );
      }

      return events;
    }

    async ['@test Routes left through a loading substate exit'](assert) {
      let events = this.recordMomLifecycle();
      let deferred = RSVP.defer();
      this.add('template:grandma.loading', precompileTemplate('GMONEYLOADING'));
      this.add(
        'route:grandma.puppies',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );

      await this.visit('/grandma/mom/sally');
      events.length = 0;

      let promise = this.visit('/grandma/puppies');
      await settled();
      assert.equal(this.appRouter.currentPath, 'grandma.loading', 'in the loading substate');

      let expected = [
        'mom.sally resetController isExiting=true',
        'mom.sally deactivate',
        'mom resetController isExiting=true',
        'mom deactivate',
      ];
      assert.deepEqual(events, expected, 'the replaced routes exit when the substate is entered');

      deferred.resolve();
      await promise;

      assert.equal(this.appRouter.currentPath, 'grandma.puppies', 'finished the transition');
      assert.deepEqual(events, expected, 'the replaced routes exit only once');
    }

    async ['@test Returning to a route left through a loading substate enters it again'](assert) {
      let events = this.recordMomLifecycle();
      let deferred = RSVP.defer();
      this.add('template:grandma.loading', precompileTemplate('GMONEYLOADING'));
      this.add(
        'route:grandma.puppies',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );

      await this.visit('/grandma/mom/sally');
      events.length = 0;

      this.visit('/grandma/puppies').catch(() => {});
      await settled();
      assert.equal(this.appRouter.currentPath, 'grandma.loading', 'in the loading substate');

      await this.visit('/grandma/mom/sally');
      assert.equal(this.appRouter.currentPath, 'grandma.mom.sally', 'back on the first route');
      assert.deepEqual(
        events,
        [
          'mom.sally resetController isExiting=true',
          'mom.sally deactivate',
          'mom resetController isExiting=true',
          'mom deactivate',
          'mom activate',
          'mom.sally activate',
        ],
        'the routes exit before they enter again'
      );

      deferred.resolve();
      await settled();
      assert.equal(
        this.appRouter.currentPath,
        'grandma.mom.sally',
        'the abandoned transition stays abandoned'
      );
    }

    async ['@test Routes left through an error substate exit'](assert) {
      let events = this.recordMomLifecycle();
      this.add('template:grandma.error', precompileTemplate('ERROR: {{@model.msg}}'));
      this.add(
        'route:grandma.puppies',
        class extends Route {
          model() {
            return RSVP.reject({ msg: 'did it broke?' });
          }
        }
      );

      await this.visit('/grandma/mom/sally');
      events.length = 0;
      await this.visit('/grandma/puppies');

      assert.equal(this.appRouter.currentPath, 'grandma.error', 'in the error substate');
      assert.deepEqual(
        events,
        [
          'mom.sally resetController isExiting=true',
          'mom.sally deactivate',
          'mom resetController isExiting=true',
          'mom deactivate',
        ],
        'the replaced routes exit once, leaf-first'
      );
    }

    async leaveForARouteThatThrowsIn(hook, assert) {
      let events = this.recordMomLifecycle();
      this.add('template:grandma.error', precompileTemplate('ERROR: {{@model.message}}'));
      this.add(
        'route:grandma.puppies',
        class extends Route {
          [hook]() {
            throw new Error('did it broke?');
          }
        }
      );

      await this.visit('/grandma/mom/sally');
      events.length = 0;
      await this.visit('/grandma/puppies').catch(() => {});

      // The routes exit twice, as they did in v7.4.2. They exit for the
      // transition. When the hook throws, the router makes them its current
      // routes again without entering them, so entering the error substate
      // exits them a second time. See the V742-PARITY-BUG note on putting the
      // old state back in `settleRoutes` in router_js.
      assert.equal(this.appRouter.currentPath, 'grandma.error', 'in the error substate');
      assert.deepEqual(
        events,
        [
          'mom.sally resetController isExiting=true',
          'mom.sally deactivate',
          'mom resetController isExiting=true',
          'mom deactivate',
          'mom.sally resetController isExiting=true',
          'mom.sally deactivate',
          'mom resetController isExiting=true',
          'mom deactivate',
        ],
        'the routes left behind exit twice, leaf-first'
      );
    }

    async ['@test Routes left for a route whose activate throws exit twice, as in v7.4.2'](assert) {
      await this.leaveForARouteThatThrowsIn('activate', assert);
    }

    async ['@test Routes left for a route whose setupController throws exit twice, as in v7.4.2'](
      assert
    ) {
      await this.leaveForARouteThatThrowsIn('setupController', assert);
    }

    async [`@test Error events that aren't bubbled don't throw application assertions`](assert) {
      await this.visit('/');

      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            step(assert, 1, 'MomSallyRoute#model');
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
          @action
          error(err) {
            step(assert, 2, 'MomSallyRoute#actions.error');
            assert.equal(err.msg, 'did it broke?', `it didn't break`);
            return false;
          }
        }
      );

      return this.visit('/grandma/mom/sally');
    }

    ['@test Handled errors that bubble can be handled at a higher level'](assert) {
      let handledError;

      this.add(
        'route:mom',
        class extends Route {
          @action
          error(err) {
            step(assert, 3, 'MomRoute#actions.error');
            assert.equal(
              err,
              handledError,
              `error handled and rebubbled is handleable at higher route`
            );
          }
        }
      );

      this.add(
        'route:mom.sally',
        class extends Route {
          model() {
            step(assert, 1, 'MomSallyRoute#model');
            return RSVP.reject({
              msg: 'did it broke?',
            });
          }
          @action
          error(err) {
            step(assert, 2, 'MomSallyRoute#actions.error');
            handledError = err;
            return true;
          }
        }
      );

      return this.visit('/grandma/mom/sally');
    }

    async ['@test Setting a query param during a slow transition should work'](assert) {
      await this.visit('/');

      let deferred = RSVP.defer();
      this.add('template:memere.loading', precompileTemplate('MMONEYLOADING'));

      this.add(
        'route:grandma',
        class extends Route {
          @service
          router;
          beforeModel() {
            this.router.transitionTo('memere', 1);
          }
        }
      );

      this.add(
        'controller:memere',
        class extends Controller {
          queryParams = ['test'];
          @tracked test = 1;
        }
      );

      this.add(
        'route:memere',
        class extends Route {
          queryParams = {
            test: { defaultValue: 1 },
          };
        }
      );

      this.add(
        'route:memere.index',
        class extends Route {
          model() {
            return deferred.promise;
          }
        }
      );

      let promise = this.visit('/grandma').then(() => {
        assert.equal(this.appRouter.currentPath, 'memere.index', 'Transition should be complete');
      });
      await settled();
      let memereController = this.getController('memere');

      assert.equal(this.appRouter.currentPath, 'memere.loading', 'Initial route should be loading');

      memereController.test = 3;

      assert.equal(
        this.appRouter.currentPath,
        'memere.loading',
        'Initial route should still be loading'
      );

      assert.equal(memereController.test, 3, 'Controller query param value should have changed');
      deferred.resolve();

      return promise;
    }
  }
);
