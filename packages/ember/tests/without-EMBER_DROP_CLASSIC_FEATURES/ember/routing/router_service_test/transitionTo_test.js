import Service, { service } from '@ember/service';
import Component from '@glimmer/component';
import Route from '@ember/routing/route';
import NoneLocation from '@ember/routing/none-location';
import Controller from '@ember/controller';
import { action, get, set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { RouterTestCase, moduleFor } from 'internal-test-helpers';
import { settled } from '@ember/test-helpers';
import { InternalTransition as Transition } from 'router_js';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Router Service - transitionTo',
    class extends RouterTestCase {
      constructor() {
        super(...arguments);

        let testCase = this;
        testCase.state = [];

        this.add(
          'location:test',
          class extends NoneLocation {
            setURL(path) {
              testCase.state.push(path);
              set(this, 'path', path);
            }

            replaceURL(path) {
              testCase.state.splice(testCase.state.length - 1, 1, path);
              set(this, 'path', path);
            }
          }
        );
      }

      get routerOptions() {
        return {
          location: 'test',
        };
      }

      ['@test RouterService#transitionTo returns a Transition'](assert) {
        assert.expect(1);

        let transition;

        return this.visit('/').then(() => {
          transition = this.routerService.transitionTo('parent.child');

          assert.ok(transition instanceof Transition);

          return transition;
        });
      }

      ['@test RouterService#transitionTo with basic route updates location'](assert) {
        assert.expect(1);

        return this.visit('/')
          .then(() => {
            return this.routerService.transitionTo('parent.child');
          })
          .then(() => {
            return this.routerService.transitionTo('parent.sister');
          })
          .then(() => {
            return this.routerService.transitionTo('parent.brother');
          })
          .then(() => {
            assert.deepEqual(this.state, ['/', '/child', '/sister', '/brother']);
          });
      }

      ['@test RouterService#transitionTo transitioning back to previously visited route updates location'](
        assert
      ) {
        assert.expect(1);

        return this.visit('/')
          .then(() => {
            return this.routerService.transitionTo('parent.child');
          })
          .then(() => {
            return this.routerService.transitionTo('parent.sister');
          })
          .then(() => {
            return this.routerService.transitionTo('parent.brother');
          })
          .then(() => {
            return this.routerService.transitionTo('parent.sister');
          })
          .then(() => {
            assert.deepEqual(this.state, ['/', '/child', '/sister', '/brother', '/sister']);
          });
      }

      async ['@test RouterService#transitionTo with basic route'](assert) {
        assert.expect(1);

        let componentInstance;

        this.add('template:parent.index', precompileTemplate('{{foo-bar}}'));

        this.add(
          'component:foo-bar',
          setComponentTemplate(
            precompileTemplate(`foo-bar`),
            class extends Component {
              @service('router')
              routerService;
              constructor(owner, args) {
                super(owner, args);
                componentInstance = this;
              }
              @action
              transitionToSister() {
                get(this, 'routerService').transitionTo('parent.sister');
              }
            }
          )
        );

        await this.visit('/');

        componentInstance.transitionToSister();
        await settled();

        assert.equal(this.routerService.currentRouteName, 'parent.sister');
      }

      async ['@test RouterService#transitionTo with basic route using URL'](assert) {
        assert.expect(1);

        let componentInstance;

        this.add('template:parent.index', precompileTemplate('{{foo-bar}}'));

        this.add(
          'component:foo-bar',
          setComponentTemplate(
            precompileTemplate(`foo-bar`),
            class extends Component {
              @service('router')
              routerService;
              constructor(owner, args) {
                super(owner, args);
                componentInstance = this;
              }
              @action
              transitionToSister() {
                get(this, 'routerService').transitionTo('/sister');
              }
            }
          )
        );

        await this.visit('/');

        componentInstance.transitionToSister();
        await settled();

        assert.equal(this.routerService.currentRouteName, 'parent.sister');
      }

      async ['@test RouterService#transitionTo with dynamic segment'](assert) {
        assert.expect(3);

        let componentInstance;
        let dynamicModel = { id: 1, contents: 'much dynamicism' };

        this.add('template:parent.index', precompileTemplate('{{foo-bar}}'));
        this.add('template:dynamic', precompileTemplate('{{@model.contents}}'));

        this.add(
          'component:foo-bar',
          setComponentTemplate(
            precompileTemplate(`foo-bar`),
            class extends Component {
              @service('router')
              routerService;
              constructor(owner, args) {
                super(owner, args);
                componentInstance = this;
              }
              @action
              transitionToDynamic() {
                get(this, 'routerService').transitionTo('dynamic', dynamicModel);
              }
            }
          )
        );

        await this.visit('/');

        componentInstance.transitionToDynamic();
        await settled();

        assert.equal(this.routerService.currentRouteName, 'dynamic');
        assert.equal(this.routerService.currentURL, '/dynamic/1');
        this.assertText('much dynamicism');
      }

      async ['@test RouterService#transitionTo with dynamic segment and model hook'](assert) {
        assert.expect(3);

        let componentInstance;
        let dynamicModel = { id: 1, contents: 'much dynamicism' };

        this.add(
          'route:dynamic',
          class extends Route {
            model() {
              return dynamicModel;
            }
          }
        );

        this.add('template:parent.index', precompileTemplate('{{foo-bar}}'));
        this.add('template:dynamic', precompileTemplate('{{@model.contents}}'));

        this.add(
          'component:foo-bar',
          setComponentTemplate(
            precompileTemplate(`foo-bar`),
            class extends Component {
              @service('router')
              routerService;
              constructor(owner, args) {
                super(owner, args);
                componentInstance = this;
              }
              @action
              transitionToDynamic() {
                get(this, 'routerService').transitionTo('dynamic', 1);
              }
            }
          )
        );

        await this.visit('/');

        componentInstance.transitionToDynamic();
        await settled();

        assert.equal(this.routerService.currentRouteName, 'dynamic');
        assert.equal(this.routerService.currentURL, '/dynamic/1');
        this.assertText('much dynamicism');
      }

      ['@test RouterService#transitionTo with basic query params removes query param defaults'](
        assert
      ) {
        assert.expect(1);

        this.add(
          'controller:parent.child',
          class extends Controller {
            queryParams = ['sort'];

            sort = 'ASC';
          }
        );

        let queryParams = this.buildQueryParams({ sort: 'ASC' });

        return this.visit('/')
          .then(() => {
            return this.routerService.transitionTo('parent.child', queryParams);
          })
          .then(() => {
            assert.equal(this.routerService.currentURL, '/child');
          });
      }

      ['@test RouterService#transitionTo passing only queryParams works'](assert) {
        assert.expect(2);

        this.add(
          'controller:parent.child',
          class extends Controller {
            queryParams = ['sort'];
          }
        );

        let queryParams = this.buildQueryParams({ sort: 'DESC' });

        return this.visit('/')
          .then(() => {
            return this.routerService.transitionTo('parent.child');
          })
          .then(() => {
            assert.equal(this.routerService.currentURL, '/child');
          })
          .then(() => {
            return this.routerService.transitionTo(queryParams);
          })
          .then(() => {
            assert.equal(this.routerService.currentURL, '/child?sort=DESC');
          });
      }

      ['@test RouterService#transitionTo with unspecified query params'](assert) {
        assert.expect(1);

        this.add(
          'controller:parent.child',
          class extends Controller {
            queryParams = ['sort', 'page', 'category', 'extra'];

            sort = 'ASC';

            page = null;

            category = undefined;
          }
        );

        let queryParams = this.buildQueryParams({ sort: 'DESC' });

        return this.visit('/')
          .then(() => {
            return this.routerService.transitionTo('parent.child', queryParams);
          })
          .then(() => {
            assert.equal(this.routerService.currentURL, '/child?sort=DESC');
          });
      }

      ['@test RouterService#transitionTo with aliased query params uses the original provided key'](
        assert
      ) {
        assert.expect(1);

        this.add(
          'controller:parent.child',
          class extends Controller {
            queryParams = [
              {
                cont_sort: 'url_sort',
              },
            ];

            cont_sort = 'ASC';
          }
        );

        let queryParams = this.buildQueryParams({ url_sort: 'DESC' });

        return this.visit('/')
          .then(() => {
            return this.routerService.transitionTo('parent.child', queryParams);
          })
          .then(() => {
            assert.equal(this.routerService.currentURL, '/child?url_sort=DESC');
          });
      }

      ['@test RouterService#transitionTo with aliased query params uses the original provided key when controller property name'](
        assert
      ) {
        assert.expect(1);

        this.add(
          'controller:parent.child',
          class extends Controller {
            queryParams = [
              {
                cont_sort: 'url_sort',
              },
            ];

            cont_sort = 'ASC';
          }
        );

        let queryParams = this.buildQueryParams({ cont_sort: 'ASC' });

        return this.visit('/').then(() => {
          expectAssertion(() => {
            return this.routerService.transitionTo('parent.child', queryParams);
          }, 'You passed the `cont_sort` query parameter during a transition into parent.child, please update to url_sort');
        });
      }

      ['@test RouterService#transitionTo with aliased query params uses the original provided key also when scoped'](
        assert
      ) {
        assert.expect(1);

        this.add(
          'route:parent',
          class extends Route {
            @service
            router;
            beforeModel() {
              // in this call `url_sort` will be scoped (`parent.child:url_sort`)
              // when passed into `_hydrateUnsuppliedQueryParams`
              this.router.transitionTo('parent.child', {
                queryParams: { url_sort: 'ASC' },
              });
            }
          }
        );

        this.add(
          'route:parent.child',
          class extends Route {
            queryParams = {
              cont_sort: { as: 'url_sort' },
            };

            cont_sort = 'ASC';
          }
        );

        return this.visit('/').then(() => {
          assert.equal(this.routerService.currentURL, '/child?url_sort=ASC');
        });
      }

      ['@test RouterService#transitionTo with application query params when redirecting form a different route'](
        assert
      ) {
        assert.expect(1);

        this.add(
          'route:parent.child',
          class extends Route {
            @service
            router;
            beforeModel() {
              this.router.transitionTo('parent');
            }
          }
        );
        this.add(
          'controller:parent',
          class extends Controller {
            queryParams = ['url_sort'];
          }
        );

        return this.visit('/child?url_sort=a').then(() => {
          assert.equal(this.routerService.currentURL, '/?url_sort=a');
        });
      }

      async ['@test Redirecting to same route with query params from beforeModel works via transition'](
        assert
      ) {
        assert.expect(2);

        this.add(
          'route:parent.child',
          class extends Route {
            @service
            router;

            beforeModel(transition) {
              if (!transition.to.queryParams.bar) {
                return this.router.transitionTo('parent.child', {
                  queryParams: { bar: '1' },
                });
              }
            }
          }
        );

        this.add(
          'controller:parent.child',
          class extends Controller {
            queryParams = ['bar'];

            bar = null;
          }
        );

        await this.visit('/');
        await this.routerService.transitionTo('parent.child').followRedirects();

        assert.equal(
          this.routerService.currentURL,
          '/child?bar=1',
          'redirected to self with query param'
        );

        assert.equal(this.routerService.currentRouteName, 'parent.child');
      }

      async ['@test Redirecting to same route with query params from beforeModel works via direct visit'](
        assert
      ) {
        assert.expect(2);

        this.add(
          'route:parent.child',
          class extends Route {
            @service
            router;

            beforeModel(transition) {
              if (!transition.to.queryParams.bar) {
                return this.router.transitionTo('parent.child', {
                  queryParams: { bar: '1' },
                });
              }
            }
          }
        );

        this.add(
          'controller:parent.child',
          class extends Controller {
            queryParams = ['bar'];

            bar = null;
          }
        );

        await this.visit('/child');

        assert.equal(
          this.routerService.currentURL,
          '/child?bar=1',
          'redirected to self with query param'
        );

        assert.equal(this.routerService.currentRouteName, 'parent.child');
      }

      async ['@test RouterService#transitionTo supports query params from a service during beforeModel'](
        assert
      ) {
        assert.expect(3);

        let router = this.router;
        router.dslCallbacks.length = 0;
        router.map(function () {
          this.route('parent');

          this.route('child', function () {});
        });

        this.add(
          'controller:parent',
          class extends Controller {
            queryParams = ['foo'];
            foo = null;
          }
        );

        this.add(
          'service:parent',
          class extends Service {
            @service
            router;

            transitionToParent() {
              return this.router.transitionTo('parent', {
                queryParams: {
                  foo: 'bar',
                },
              });
            }
          }
        );

        this.add(
          'route:child.index',
          class extends Route {
            @service
            parent;

            beforeModel() {
              return this.parent.transitionToParent();
            }
          }
        );

        await this.visit('/child');

        assert.equal(
          this.routerService.currentRouteName,
          'parent',
          'redirects to the target route'
        );

        let currentURL = this.routerService.currentURL;

        assert.equal(currentURL, '/parent?foo=bar', 'uses the query param in the final URL');

        let controller = this.controllerFor('parent');

        assert.equal(controller.foo, 'bar', 'sets the controller query param');
      }

      async ['@test RouterService#transitionTo with route name and unchanged application query params does not abort or re-run application model hook'](
        assert
      ) {
        assert.expect(3);

        let applicationModelHookCallCount = 0;

        this.add(
          'route:application',
          class extends Route {
            queryParams = {
              filter: {
                refreshModel: true,
              },
              sort: {
                refreshModel: true,
              },
            };

            model() {
              applicationModelHookCallCount++;
              return {};
            }
          }
        );

        this.add(
          'controller:application',
          class extends Controller {
            queryParams = ['filter', 'sort'];

            filter = '';

            sort = '';
          }
        );

        await this.visit('/?filter=&sort=');

        assert.equal(
          applicationModelHookCallCount,
          1,
          'application model hook called on initial visit'
        );

        await this.routerService.transitionTo('parent.child');

        assert.equal(
          this.routerService.currentRouteName,
          'parent.child',
          'transitioned to child route'
        );

        assert.equal(
          applicationModelHookCallCount,
          1,
          'application model hook not re-run when transitioning with unchanged sticky query params'
        );
      }

      async ['@test RouterService#transitionTo with URL string and unchanged application query params does not abort or re-run application model hook'](
        assert
      ) {
        assert.expect(3);

        let applicationModelHookCallCount = 0;

        this.add(
          'route:application',
          class extends Route {
            queryParams = {
              filter: {
                refreshModel: true,
              },
              sort: {
                refreshModel: true,
              },
            };

            model() {
              applicationModelHookCallCount++;
              return {};
            }
          }
        );

        this.add(
          'controller:application',
          class extends Controller {
            queryParams = ['filter', 'sort'];

            filter = '';

            sort = '';
          }
        );

        await this.visit('/?filter=&sort=');

        assert.equal(
          applicationModelHookCallCount,
          1,
          'application model hook called on initial visit'
        );

        await this.routerService.transitionTo('/child?filter=&sort=');

        assert.equal(
          this.routerService.currentRouteName,
          'parent.child',
          'transitioned to child route'
        );

        assert.equal(
          applicationModelHookCallCount,
          1,
          'application model hook not re-run when transitioning with unchanged query params'
        );
      }
    }
  );
}
