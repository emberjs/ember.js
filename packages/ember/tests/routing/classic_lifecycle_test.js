import Controller from '@ember/controller';
import { action } from '@ember/object';
import { getOwner } from '@ember/owner';
import Route from '@ember/routing/route';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';
import { moduleFor, ApplicationTestCase, runLoopSettled } from 'internal-test-helpers';
import { defer, reject } from 'rsvp';

// What v7.4.2, the last release before the route manager, logged for each
// test below. Captured by running this file against the v7.4.2 tag.
const V742 = {
  'first visit': [
    'routeWillChange null -> a.b',
    'application beforeModel',
    'application model',
    'application afterModel',
    'application redirect',
    'a beforeModel',
    'a model',
    'a afterModel',
    'a redirect',
    'a.b beforeModel',
    'a.b model',
    'a.b afterModel',
    'a.b redirect',
    'application activate',
    'application setupController',
    'a activate',
    'a setupController',
    'a.b activate',
    'a.b setupController',
    'a.b didTransition',
    'a didTransition',
    'application didTransition',
    'routeDidChange null -> a.b',
    'current a.b /a/b',
    'rendered app:a:b',
  ],
  'nested to nested': [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> x.y',
    'x beforeModel',
    'x model',
    'x afterModel',
    'x redirect',
    'x.y beforeModel',
    'x.y model',
    'x.y afterModel',
    'x.y redirect',
    'a.b resetController isExiting=true',
    'a.b deactivate',
    'a resetController isExiting=true',
    'a deactivate',
    'x activate',
    'x setupController',
    'x.y activate',
    'x.y setupController',
    'x.y didTransition',
    'x didTransition',
    'application didTransition',
    'setURL /x/y',
    'routeDidChange a.b -> x.y',
    'transition resolved',
    'current x.y /x/y',
    'rendered app:x:y',
  ],
  'sibling under a shared parent': [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> a.c',
    'a.c beforeModel',
    'a.c model',
    'a.c afterModel',
    'a.c redirect',
    'a.b resetController isExiting=true',
    'a.b deactivate',
    'a.c activate',
    'a.c setupController',
    'a.c didTransition',
    'a didTransition',
    'application didTransition',
    'setURL /a/c',
    'routeDidChange a.b -> a.c',
    'transition resolved',
    'current a.c /a/c',
    'rendered app:a:c',
  ],
  'same route with a new dynamic segment': [
    'a.d willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.d -> a.d',
    'a.d beforeModel',
    'a.d model',
    'a.d afterModel',
    'a.d redirect',
    'a.d resetController isExiting=false',
    'a.d setupController',
    'a.d didTransition',
    'a didTransition',
    'application didTransition',
    'setURL /a/d/2',
    'routeDidChange a.d -> a.d',
    'transition resolved',
    'current a.d /a/d/2',
    'rendered app:a:d2',
  ],
  'parent with a new dynamic segment and a different child': [
    'p.m willTransition',
    'p willTransition',
    'application willTransition',
    'routeWillChange p.m -> p.n',
    'p beforeModel',
    'p model',
    'p afterModel',
    'p redirect',
    'p.n beforeModel',
    'p.n model',
    'p.n afterModel',
    'p.n redirect',
    'p.m resetController isExiting=true',
    'p.m deactivate',
    'p resetController isExiting=false',
    'p setupController',
    'p.n activate',
    'p.n setupController',
    'p.n didTransition',
    'p didTransition',
    'application didTransition',
    'setURL /p/2/n',
    'routeDidChange p.m -> p.n',
    'transition resolved',
    'current p.n /p/2/n',
    'rendered app:p2:n',
  ],
  'parent with a new dynamic segment and the same child': [
    'p.m willTransition',
    'p willTransition',
    'application willTransition',
    'routeWillChange p.m -> p.m',
    'p beforeModel',
    'p model',
    'p afterModel',
    'p redirect',
    'p.m beforeModel',
    'p.m model',
    'p.m afterModel',
    'p.m redirect',
    'p.m resetController isExiting=false',
    'p resetController isExiting=false',
    'p setupController',
    'p.m setupController',
    'p.m didTransition',
    'p didTransition',
    'application didTransition',
    'setURL /p/2/m',
    'routeDidChange p.m -> p.m',
    'transition resolved',
    'current p.m /p/2/m',
    'rendered app:p2:m',
  ],
  'query param with refreshModel': [
    'q willTransition',
    'application willTransition',
    'routeWillChange q -> q',
    'routeWillChange q -> q',
    'q beforeModel',
    'q model',
    'q afterModel',
    'q redirect',
    'q resetController isExiting=false',
    'q setupController',
    'q didTransition',
    'application didTransition',
    'setURL /q?page=2',
    'routeDidChange q -> q',
    'transition resolved',
    'current q /q?page=2',
    'rendered app:q2',
  ],
  'redirect from beforeModel': [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> redirector',
    'redirector beforeModel',
    'routeWillChange a.b -> x.y',
    'x beforeModel',
    'x model',
    'x afterModel',
    'x redirect',
    'x.y beforeModel',
    'x.y model',
    'x.y afterModel',
    'x.y redirect',
    'a.b resetController isExiting=true',
    'a.b deactivate',
    'a resetController isExiting=true',
    'a deactivate',
    'x activate',
    'x setupController',
    'x.y activate',
    'x.y setupController',
    'x.y didTransition',
    'x didTransition',
    'application didTransition',
    'setURL /x/y',
    'routeDidChange a.b -> x.y',
    'transition rejected TransitionAborted',
    'current x.y /x/y',
    'rendered app:x:y',
  ],
  'redirect from the redirect hook': [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> redirector',
    'redirector beforeModel',
    'redirector model',
    'redirector afterModel',
    'redirector redirect',
    'routeWillChange a.b -> x.y',
    'x beforeModel',
    'x model',
    'x afterModel',
    'x redirect',
    'x.y beforeModel',
    'x.y model',
    'x.y afterModel',
    'x.y redirect',
    'a.b resetController isExiting=true',
    'a.b deactivate',
    'a resetController isExiting=true',
    'a deactivate',
    'x activate',
    'x setupController',
    'x.y activate',
    'x.y setupController',
    'x.y didTransition',
    'x didTransition',
    'application didTransition',
    'setURL /x/y',
    'routeDidChange a.b -> x.y',
    'transition rejected TransitionAborted',
    'current x.y /x/y',
    'rendered app:x:y',
  ],
  'abort from willTransition': [
    'a.b willTransition',
    'routeWillChange a.b -> a.b (aborted)',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> x.y (aborted)',
    'routeDidChange a.b -> a.b (aborted)',
    'transition rejected TransitionAborted',
    'current a.b /a/b',
    'rendered app:a:b',
  ],
  'loading substate': [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> slow',
    'slow beforeModel',
    'slow model',
    'slow loading',
    'application loading',
    'a.b resetController isExiting=true',
    'a.b deactivate',
    'a resetController isExiting=true',
    'a deactivate',
    'loading activate',
    'loading setupController',
    'routeWillChange a.b -> loading (intermediate)',
    'current loading /a/b',
    'rendered app:loading',
    '--- the slow model resolves ---',
    'slow afterModel',
    'slow redirect',
    'loading resetController isExiting=true',
    'loading deactivate',
    'slow activate',
    'slow setupController',
    'slow didTransition',
    'application didTransition',
    'setURL /slow',
    'routeDidChange a.b -> slow',
    'transition resolved',
    'current slow /slow',
    'rendered app:slow',
  ],
  'error substate': [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> broken',
    'broken beforeModel',
    'broken model',
    'broken error',
    'application error',
    'a.b resetController isExiting=true',
    'a.b deactivate',
    'a resetController isExiting=true',
    'a deactivate',
    'error activate',
    'error setupController',
    'routeWillChange a.b -> error (intermediate)',
    'routeDidChange a.b -> broken (aborted)',
    'transition resolved',
    'current error /a/b',
    'rendered app:error',
  ],
  refresh: [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> a.b',
    'a beforeModel',
    'a model',
    'a afterModel',
    'a redirect',
    'a.b beforeModel',
    'a.b model',
    'a.b afterModel',
    'a.b redirect',
    'a.b resetController isExiting=false',
    'a resetController isExiting=false',
    'a setupController',
    'a.b setupController',
    'a.b didTransition',
    'a didTransition',
    'application didTransition',
    'setURL /a/b',
    'routeDidChange a.b -> a.b',
    'transition resolved',
    'current a.b /a/b',
    'rendered app:a:b',
  ],
  'new transition from a loading substate': [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> slow',
    'slow beforeModel',
    'slow model',
    'slow loading',
    'application loading',
    'a.b resetController isExiting=true',
    'a.b deactivate',
    'a resetController isExiting=true',
    'a deactivate',
    'loading activate',
    'loading setupController',
    'routeWillChange a.b -> loading (intermediate)',
    'current loading /a/b',
    'rendered app:loading',
    '--- a new transition starts ---',
    'routeWillChange loading -> x.y',
    'x beforeModel',
    'x model',
    'x afterModel',
    'x redirect',
    'x.y beforeModel',
    'x.y model',
    'x.y afterModel',
    'x.y redirect',
    'loading resetController isExiting=true',
    'loading deactivate',
    'x activate',
    'x setupController',
    'x.y activate',
    'x.y setupController',
    'x.y didTransition',
    'x didTransition',
    'application didTransition',
    'setURL /x/y',
    'routeDidChange loading -> x.y',
    'transition resolved',
    'current x.y /x/y',
    'rendered app:x:y',
    '--- the slow model resolves ---',
    'first transition rejected TransitionAborted',
    'current x.y /x/y',
    'rendered app:x:y',
  ],
  'new transition from an error substate': [
    'a.b willTransition',
    'a willTransition',
    'application willTransition',
    'routeWillChange a.b -> broken',
    'broken beforeModel',
    'broken model',
    'broken error',
    'application error',
    'a.b resetController isExiting=true',
    'a.b deactivate',
    'a resetController isExiting=true',
    'a deactivate',
    'error activate',
    'error setupController',
    'routeWillChange a.b -> error (intermediate)',
    'routeDidChange a.b -> broken (aborted)',
    'transition resolved',
    'current error /a/b',
    'rendered app:error',
    '--- a new transition starts ---',
    'error willTransition',
    'application willTransition',
    'routeWillChange error -> x.y',
    'x beforeModel',
    'x model',
    'x afterModel',
    'x redirect',
    'x.y beforeModel',
    'x.y model',
    'x.y afterModel',
    'x.y redirect',
    'error resetController isExiting=true',
    'error deactivate',
    'x activate',
    'x setupController',
    'x.y activate',
    'x.y setupController',
    'x.y didTransition',
    'x didTransition',
    'application didTransition',
    'setURL /x/y',
    'routeDidChange error -> x.y',
    'transition resolved',
    'current x.y /x/y',
    'rendered app:x:y',
  ],
};

const ROUTES = [
  'application',
  'a',
  'a.b',
  'a.c',
  'a.d',
  'x',
  'x.y',
  'p',
  'p.m',
  'p.n',
  'q',
  'redirector',
  'slow',
  'broken',
  'loading',
  'error',
];

// A classic route that logs each hook and action as `<route name> <hook>`.
function recordingRoute(test, name) {
  let log = (entry) => test.log.push(`${name} ${entry}`);

  let redirectFrom = (route, hook) => {
    if (name === 'redirector' && test.redirectFrom === hook) {
      getOwner(route).lookup('service:router').transitionTo('x.y');
    }
  };

  return class extends Route {
    beforeModel() {
      log('beforeModel');
      redirectFrom(this, 'beforeModel');
    }

    model(params) {
      log('model');
      if (name === 'slow') {
        return test.slow.promise;
      }
      if (name === 'broken') {
        return reject({ message: 'broken' });
      }
      return { ...params };
    }

    afterModel() {
      log('afterModel');
    }

    redirect() {
      log('redirect');
      redirectFrom(this, 'redirect');
    }

    activate() {
      log('activate');
    }

    setupController() {
      super.setupController(...arguments);
      log('setupController');
    }

    resetController(_controller, isExiting) {
      log(`resetController isExiting=${isExiting}`);
    }

    deactivate() {
      log('deactivate');
    }

    @action
    willTransition(transition) {
      log('willTransition');
      if (test.abortFrom === name) {
        transition.abort();
      }
      return true;
    }

    @action
    didTransition() {
      log('didTransition');
      return true;
    }

    @action
    loading() {
      log('loading');
      return true;
    }

    @action
    error() {
      log('error');
      return true;
    }
  };
}

moduleFor(
  'Classic route lifecycle - the same as v7.4.2',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      this.log = [];
      this.slow = defer();
      this.redirectFrom = undefined;
      this.abortFrom = undefined;

      for (let name of ROUTES) {
        let RecordingRoute = recordingRoute(this, name);
        if (name === 'q') {
          RecordingRoute = class extends RecordingRoute {
            queryParams = { page: { refreshModel: true } };
          };
        }
        this.add(`route:${name}`, RecordingRoute);
      }

      this.add(
        'controller:q',
        class extends Controller {
          queryParams = ['page'];
          @tracked page = '1';
        }
      );

      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:a', precompileTemplate('a:{{outlet}}'));
      this.add('template:a.b', precompileTemplate('b'));
      this.add('template:a.c', precompileTemplate('c'));
      this.add('template:a.d', precompileTemplate('d{{@model.d_id}}'));
      this.add('template:x', precompileTemplate('x:{{outlet}}'));
      this.add('template:x.y', precompileTemplate('y'));
      this.add('template:p', precompileTemplate('p{{@model.p_id}}:{{outlet}}'));
      this.add('template:p.m', precompileTemplate('m'));
      this.add('template:p.n', precompileTemplate('n'));
      this.add('template:q', precompileTemplate('q{{this.page}}'));
      this.add('template:redirector', precompileTemplate('redirector'));
      this.add('template:slow', precompileTemplate('slow'));
      this.add('template:broken', precompileTemplate('broken'));
      this.add('template:loading', precompileTemplate('loading'));
      this.add('template:error', precompileTemplate('error'));

      this.router.map(function () {
        this.route('a', function () {
          this.route('b');
          this.route('c');
          this.route('d', { path: '/d/:d_id' });
        });
        this.route('x', function () {
          this.route('y');
        });
        this.route('p', { path: '/p/:p_id' }, function () {
          this.route('m');
          this.route('n');
        });
        this.route('q');
        this.route('redirector');
        this.route('slow');
        this.route('broken');
      });
    }

    get routerService() {
      return this.applicationInstance.lookup('service:router');
    }

    // Builds the application instance and logs the router service events, so
    // the first visit is recorded too.
    async boot() {
      await this._ensureInstance();

      let describe = (transition) => {
        let from = transition.from?.name ?? 'null';
        let to = transition.to?.name ?? 'null';
        let aborted = transition.isAborted ? ' (aborted)' : '';
        let intermediate = transition.isIntermediate ? ' (intermediate)' : '';
        return `${from} -> ${to}${aborted}${intermediate}`;
      };

      this.routerService.on('routeWillChange', (transition) => {
        this.log.push(`routeWillChange ${describe(transition)}`);
      });
      this.routerService.on('routeDidChange', (transition) => {
        this.log.push(`routeDidChange ${describe(transition)}`);
      });
    }

    // Visits the starting URL, drops what that visit logged, and starts to log
    // URL updates.
    async startAt(url) {
      await this.boot();
      await this.visit(url);

      let { location } = this.appRouter;
      for (let method of ['setURL', 'replaceURL']) {
        let original = location[method];
        if (original !== undefined) {
          location[method] = (path) => {
            this.log.push(`${method} ${path}`);
            return original.call(location, path);
          };
        }
      }

      this.log.length = 0;
    }

    // How a transition ended, as text for the log.
    transitionOutcome(transition) {
      return transition.then(
        () => 'resolved',
        (reason) => `rejected ${reason?.name ?? reason?.message ?? reason}`
      );
    }

    // Waits for the run loop to finish, then logs where the router is and what
    // is rendered.
    async settle() {
      await runLoopSettled();
      this.log.push(
        `current ${this.routerService.currentRouteName} ${this.routerService.currentURL}`,
        `rendered ${this.element.textContent}`
      );
    }

    // Starts a transition, waits for it to end, and logs how it ended.
    async navigate(...args) {
      let outcome = await this.transitionOutcome(this.routerService.transitionTo(...args));
      this.log.push(`transition ${outcome}`);
      await this.settle();
    }

    async waitForRoute(name) {
      for (let attempt = 0; attempt < 200; attempt++) {
        if (this.routerService.currentRouteName === name) {
          return;
        }
        await new Promise((done) => setTimeout(done, 5));
      }
      throw new Error(`the router never reached ${name}`);
    }

    check(assert, name) {
      assert.deepEqual([...this.log], V742[name], `${name} logs what v7.4.2 logged`);
    }

    async ['@test first visit'](assert) {
      await this.boot();
      await this.visit('/a/b');
      await this.settle();

      this.check(assert, 'first visit');
    }

    async ['@test nested to nested'](assert) {
      await this.startAt('/a/b');
      await this.navigate('x.y');

      this.check(assert, 'nested to nested');
    }

    async ['@test sibling under a shared parent'](assert) {
      await this.startAt('/a/b');
      await this.navigate('a.c');

      this.check(assert, 'sibling under a shared parent');
    }

    async ['@test same route with a new dynamic segment'](assert) {
      await this.startAt('/a/d/1');
      await this.navigate('a.d', '2');

      this.check(assert, 'same route with a new dynamic segment');
    }

    async ['@test parent with a new dynamic segment and a different child'](assert) {
      await this.startAt('/p/1/m');
      await this.navigate('p.n', '2');

      this.check(assert, 'parent with a new dynamic segment and a different child');
    }

    async ['@test parent with a new dynamic segment and the same child'](assert) {
      await this.startAt('/p/1/m');
      await this.navigate('p.m', '2');

      this.check(assert, 'parent with a new dynamic segment and the same child');
    }

    async ['@test query param with refreshModel'](assert) {
      await this.startAt('/q');
      await this.navigate('q', { queryParams: { page: '2' } });

      this.check(assert, 'query param with refreshModel');
    }

    async ['@test redirect from beforeModel'](assert) {
      this.redirectFrom = 'beforeModel';

      await this.startAt('/a/b');
      await this.navigate('redirector');

      this.check(assert, 'redirect from beforeModel');
    }

    async ['@test redirect from the redirect hook'](assert) {
      this.redirectFrom = 'redirect';

      await this.startAt('/a/b');
      await this.navigate('redirector');

      this.check(assert, 'redirect from the redirect hook');
    }

    async ['@test abort from willTransition'](assert) {
      this.abortFrom = 'a.b';

      await this.startAt('/a/b');
      await this.navigate('x.y');

      this.check(assert, 'abort from willTransition');
    }

    async ['@test loading substate'](assert) {
      await this.startAt('/a/b');

      let toSlow = this.transitionOutcome(this.routerService.transitionTo('slow'));
      await this.waitForRoute('loading');
      await this.settle();

      this.log.push('--- the slow model resolves ---');
      this.slow.resolve({});
      this.log.push(`transition ${await toSlow}`);
      await this.settle();

      this.check(assert, 'loading substate');
    }

    async ['@test error substate'](assert) {
      await this.startAt('/a/b');
      await this.navigate('broken');

      this.check(assert, 'error substate');
    }

    async ['@test refresh'](assert) {
      await this.startAt('/a/b');

      let outcome = await this.transitionOutcome(this.routerService.refresh('a'));
      this.log.push(`transition ${outcome}`);
      await this.settle();

      this.check(assert, 'refresh');
    }

    async ['@test new transition from a loading substate'](assert) {
      await this.startAt('/a/b');

      let toSlow = this.transitionOutcome(this.routerService.transitionTo('slow'));
      await this.waitForRoute('loading');
      await this.settle();

      this.log.push('--- a new transition starts ---');
      await this.navigate('x.y');

      // v7.4.2 settles the replaced transition only once its model resolves.
      this.log.push('--- the slow model resolves ---');
      this.slow.resolve({});
      this.log.push(`first transition ${await toSlow}`);
      await this.settle();

      this.check(assert, 'new transition from a loading substate');
    }

    async ['@test new transition from an error substate'](assert) {
      await this.startAt('/a/b');
      await this.navigate('broken');

      this.log.push('--- a new transition starts ---');
      await this.navigate('x.y');

      this.check(assert, 'new transition from an error substate');
    }
  }
);
