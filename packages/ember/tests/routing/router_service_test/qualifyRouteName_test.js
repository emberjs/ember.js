import Controller from '@ember/controller';
import Route from '@ember/routing/route';
import RouterService from '@ember/routing/router-service';
import { precompileTemplate } from '@ember/template-compilation';
import { RouterTestCase, moduleFor, runLoopSettled } from 'internal-test-helpers';

const ALIASES = { kid: 'parent.child', sis: 'parent.sister' };

moduleFor(
  'Router Service - qualifyRouteName',
  class extends RouterTestCase {
    constructor() {
      super(...arguments);

      this.names = [];
      let { names } = this;

      this.add(
        'service:router',
        class extends RouterService {
          qualifyRouteName(routeName) {
            names.push(routeName);

            return ALIASES[routeName] ?? routeName;
          }
        }
      );
    }

    async ['@test the methods that take a route name use it'](assert) {
      let sisterModels = 0;

      this.add(
        'route:parent.sister',
        class extends Route {
          model() {
            sisterModels++;
          }
        }
      );

      await this.visit('/');

      assert.equal(this.routerService.urlFor('kid'), '/child');

      await this.routerService.transitionTo('kid');

      assert.equal(this.routerService.currentRouteName, 'parent.child');
      assert.true(this.routerService.isActive('kid'));
      assert.false(this.routerService.isActive('sis'));

      await this.routerService.replaceWith('sis');

      assert.equal(this.routerService.currentRouteName, 'parent.sister');
      assert.equal(sisterModels, 1);

      await this.routerService.refresh('sis');

      assert.equal(sisterModels, 2);
    }

    async ['@test isActive uses it with query params'](assert) {
      this.add(
        'controller:parent.child',
        class extends Controller {
          queryParams = ['sort'];
          sort = 'asc';
        }
      );

      await this.visit('/child?sort=desc');

      assert.true(this.routerService.isActive('kid', this.buildQueryParams({ sort: 'desc' })));
      assert.false(this.routerService.isActive('kid', this.buildQueryParams({ sort: 'asc' })));
    }

    async ['@test refresh asserts with the name it was given']() {
      await this.visit('/');

      expectAssertion(() => {
        this.routerService.refresh('kid');
      }, 'The route "kid" is currently not active');
    }

    async ['@test URLs and transitions with only query params do not use it'](assert) {
      this.add(
        'controller:parent.child',
        class extends Controller {
          queryParams = ['sort'];
          sort = 'asc';
        }
      );

      await this.visit('/child');
      this.names.length = 0;

      await this.routerService.transitionTo({ queryParams: { sort: 'desc' } });

      assert.equal(this.routerService.currentURL, '/child?sort=desc');

      await this.routerService.transitionTo('/sister');

      assert.equal(this.routerService.currentRouteName, 'parent.sister');
      assert.deepEqual(this.names, []);
    }

    async ['@test <LinkTo> uses it'](assert) {
      this.add(
        'template:parent',
        precompileTemplate(`
          {{outlet}}
          <LinkTo @route='kid' id='kid-link'>Kid</LinkTo>
          <LinkTo @route='parent' @current-when='sis' id='sis-link'>Parent</LinkTo>
        `)
      );

      let link = (id) => this.element.querySelector(`#${id}`);

      await this.visit('/');

      assert.equal(link('kid-link').getAttribute('href'), '/child');

      await this.click('#kid-link');

      assert.equal(this.routerService.currentRouteName, 'parent.child');
      assert.true(link('kid-link').classList.contains('active'));
      assert.false(link('sis-link').classList.contains('active'));

      await this.routerService.transitionTo('sis');
      await runLoopSettled();

      assert.true(link('sis-link').classList.contains('active'));
    }
  }
);
