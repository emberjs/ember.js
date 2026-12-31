import { service } from '@ember/service';
import { action, computed } from '@ember/object';
import Component from '@glimmer/component';
import Route from '@ember/routing/route';
import { get } from '@ember/object';
import { RouterTestCase, moduleFor } from 'internal-test-helpers';
import { RSVP } from '@ember/-internals/runtime';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let results = [];
  let ROUTE_NAMES = ['index', 'child', 'sister', 'brother', 'loading'];

  let InstrumentedRoute = class extends Route {
    @service('router')
    routerService;

    constructor(owner) {
      super(owner);
      let service = get(this, 'routerService');
      service.on('routeWillChange', (transition) => {
        results.push([
          `${service.currentRouteName} - ${service.currentRoute?.name}`,
          `${this.routeName} routeWillChange: ${transition.from && transition.from.name} - ${
            transition.to.name
          }`,
          service.currentURL,
        ]);
      });
      service.on('routeDidChange', (transition) => {
        results.push([
          `${service.currentRouteName} - ${service.currentRoute?.name}`,
          `${this.routeName} routeDidChange: ${transition.from && transition.from.name} - ${
            transition.to.name
          }`,
          service.currentURL,
        ]);
      });
    }

    activate() {
      let service = get(this, 'routerService');
      results.push([
        `${service.currentRouteName} - ${service.currentRoute?.name}`,
        `${this.routeName} activate`,
        service.currentURL,
      ]);
    }

    redirect() {
      let service = get(this, 'routerService');
      results.push([
        `${service.currentRouteName} - ${service.currentRoute?.name}`,
        `${this.routeName} redirect`,
        service.currentURL,
      ]);
    }

    beforeModel() {
      let service = get(this, 'routerService');
      results.push([
        `${service.currentRouteName} - ${service.currentRoute?.name}`,
        `${this.routeName} beforeModel`,
        service.currentURL,
      ]);
    }

    model() {
      let service = get(this, 'routerService');
      results.push([
        `${service.currentRouteName} - ${service.currentRoute?.name}`,
        `${this.routeName} model`,
        service.currentURL,
      ]);
      return new RSVP.Promise((resolve) => {
        setTimeout(resolve, 200);
      });
    }

    afterModel() {
      let service = get(this, 'routerService');
      results.push([
        `${service.currentRouteName} - ${service.currentRoute?.name}`,
        `${this.routeName} afterModel`,
        service.currentURL,
      ]);
    }

    @action
    willTransition(transition) {
      let service = get(this, 'routerService');
      results.push([
        `${service.currentRouteName} - ${service.currentRoute?.name}`,
        `${this.routeName} willTransition: ${transition.from && transition.from.name} - ${
          transition.to.name
        }`,
        service.currentURL,
      ]);
      return true;
    }

    @action
    didTransition() {
      let service = get(this, 'routerService');
      results.push([
        `${service.currentRouteName} - ${service.currentRoute?.name}`,
        `${this.routeName} didTransition`,
        service.currentURL,
      ]);
      return true;
    }
  };

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Router Service - currentURL | currentRouteName | currentRoute.name',
    class extends RouterTestCase {
      constructor() {
        super(...arguments);

        results = [];

        let currentUrlTemplate = precompileTemplate('{{current-url}}');

        ROUTE_NAMES.forEach((name) => {
          let routeName = `parent.${name}`;
          this.add(`route:${routeName}`, class extends InstrumentedRoute {});
          this.add(`template:${routeName}`, currentUrlTemplate);
        });

        let CurrenURLComponent = class extends Component {
          @service('router')
          routerService;

          get currentURL() {
            return this.routerService.currentURL;
          }

          get currentRouteName() {
            return this.routerService.currentRouteName;
          }

          get currentRoute() {
            return this.routerService.currentRoute;
          }
        };

        this.add(
          'component:current-url',
          setComponentTemplate(
            precompileTemplate(
              '{{this.currentURL}}-{{this.currentRouteName}}-{{this.currentRoute.name}}'
            ),
            CurrenURLComponent
          )
        );
      }

      ['@test RouterService#currentURL is correctly set for top level route'](assert) {
        assert.expect(1);

        return this.visit('/').then(() => {
          assert.equal(this.routerService.currentURL, '/');
        });
      }

      ['@test RouterService#currentURL is correctly set for child route'](assert) {
        assert.expect(1);

        return this.visit('/child').then(() => {
          assert.equal(this.routerService.currentURL, '/child');
        });
      }

      ['@test RouterService#currentURL is correctly set after transition'](assert) {
        assert.expect(1);

        return this.visit('/child')
          .then(() => {
            return this.routerService.transitionTo('parent.sister');
          })
          .then(() => {
            assert.equal(this.routerService.currentURL, '/sister');
          });
      }

      ['@test RouterService#currentURL is correctly set on each transition'](assert) {
        assert.expect(3);

        return this.visit('/child')
          .then(() => {
            assert.equal(this.routerService.currentURL, '/child');

            return this.visit('/sister');
          })
          .then(() => {
            assert.equal(this.routerService.currentURL, '/sister');

            return this.visit('/brother');
          })
          .then(() => {
            assert.equal(this.routerService.currentURL, '/brother');
          });
      }

      ['@test RouterService#currentURL is not set during model lifecycle hooks until routeDidChange'](
        assert
      ) {
        assert.expect(2);

        return this.visit('/')
          .then(() => {
            assert.deepEqual(results, [
              ['null - undefined', 'parent.index routeWillChange: null - parent.index', null],
              ['null - undefined', 'parent.index beforeModel', null],
              ['null - undefined', 'parent.index model', null],
              ['null - undefined', 'parent.loading activate', null],
              ['null - undefined', 'parent.loading routeWillChange: null - parent.loading', null],
              ['null - undefined', 'parent.index routeWillChange: null - parent.loading', null],
              ['parent.loading - parent.loading', 'parent.index afterModel', '/'],
              ['parent.loading - parent.loading', 'parent.index redirect', '/'],
              ['parent.loading - parent.loading', 'parent.index activate', '/'],
              ['parent.loading - parent.loading', 'parent.index didTransition', '/'],
              [
                'parent.index - parent.index',
                'parent.loading routeDidChange: null - parent.index',
                '/',
              ],
              [
                'parent.index - parent.index',
                'parent.index routeDidChange: null - parent.index',
                '/',
              ],
            ]);

            results = [];

            return this.visit('/child');
          })
          .then(() => {
            assert.deepEqual(results, [
              [
                'parent.index - parent.index',
                'parent.index willTransition: parent.index - parent.child',
                '/',
              ],
              [
                'parent.index - parent.index',
                'parent.child routeWillChange: parent.index - parent.child',
                '/',
              ],
              [
                'parent.index - parent.index',
                'parent.loading routeWillChange: parent.index - parent.child',
                '/',
              ],
              [
                'parent.index - parent.index',
                'parent.index routeWillChange: parent.index - parent.child',
                '/',
              ],
              ['parent.index - parent.index', 'parent.child beforeModel', '/'],
              ['parent.index - parent.index', 'parent.child model', '/'],
              ['parent.index - parent.index', 'parent.loading activate', '/'],
              [
                'parent.index - parent.index',
                'parent.child routeWillChange: parent.index - parent.loading',
                '/',
              ],
              [
                'parent.index - parent.index',
                'parent.loading routeWillChange: parent.index - parent.loading',
                '/',
              ],
              [
                'parent.index - parent.index',
                'parent.index routeWillChange: parent.index - parent.loading',
                '/',
              ],
              ['parent.loading - parent.loading', 'parent.child afterModel', '/child'],
              ['parent.loading - parent.loading', 'parent.child redirect', '/child'],
              ['parent.loading - parent.loading', 'parent.child activate', '/child'],
              ['parent.loading - parent.loading', 'parent.child didTransition', '/child'],
              [
                'parent.child - parent.child',
                'parent.child routeDidChange: parent.index - parent.child',
                '/child',
              ],
              [
                'parent.child - parent.child',
                'parent.loading routeDidChange: parent.index - parent.child',
                '/child',
              ],
              [
                'parent.child - parent.child',
                'parent.index routeDidChange: parent.index - parent.child',
                '/child',
              ],
            ]);
          });
      }

      async ['@test a computed property can depend on RouterService#currentURL'](assert) {
        await this.visit('/');

        let routerService = this.routerService;

        class Watcher {
          routerService = routerService;

          @computed('routerService.currentURL')
          get currentURL() {
            return this.routerService.currentURL;
          }
        }

        let watcher = new Watcher();

        assert.strictEqual(watcher.currentURL, '/');

        await this.visit('/child');

        assert.strictEqual(watcher.currentURL, '/child');
      }

      async ['@test a computed property can depend on the private routing service'](assert) {
        await this.visit('/');

        let routing = this.applicationInstance.lookup('service:-routing');

        class Watcher {
          routing = routing;

          @computed('routing.currentRouteName')
          get currentRouteName() {
            return this.routing.currentRouteName;
          }

          @computed('routing.currentPath')
          get currentPath() {
            return this.routing.currentPath;
          }

          @computed('routing.currentState')
          get currentState() {
            return this.routing.currentState;
          }

          @computed('routing.targetState')
          get targetState() {
            return this.routing.targetState;
          }
        }

        let watcher = new Watcher();
        let { currentState, targetState } = watcher;

        assert.strictEqual(watcher.currentRouteName, 'parent.index');
        assert.strictEqual(watcher.currentPath, 'parent.index');

        await this.visit('/child');

        assert.strictEqual(watcher.currentRouteName, 'parent.child');
        assert.strictEqual(watcher.currentPath, 'parent.child');
        assert.notStrictEqual(watcher.currentState, currentState);
        assert.notStrictEqual(watcher.targetState, targetState);
      }

      ['@test RouterService#currentURL is correctly set with component after consecutive visits'](
        assert
      ) {
        assert.expect(3);

        return this.visit('/')
          .then(() => {
            this.assertText('/-parent.index-parent.index');

            return this.visit('/child');
          })
          .then(() => {
            this.assertText('/child-parent.child-parent.child');

            return this.visit('/');
          })
          .then(() => {
            this.assertText('/-parent.index-parent.index');
          });
      }
    }
  );
}
