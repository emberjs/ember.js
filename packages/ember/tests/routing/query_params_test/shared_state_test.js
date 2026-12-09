import Controller from '@ember/controller';
import Service, { service } from '@ember/service';
import { settled } from '@ember/test-helpers';
import { QueryParamTestCase, moduleFor } from 'internal-test-helpers';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'Query Params - shared service state',
  class extends QueryParamTestCase {
    boot() {
      this.setupApplication();
      return this.visitApplication();
    }

    setupApplication() {
      this.router.map(function () {
        this.route('home', { path: '/' });
        this.route('dashboard');
      });

      this.add(
        'service:filters',
        class extends Service {
          shared = true;
        }
      );

      this.add(
        'controller:home',
        class extends Controller {
          @service
          filters;
        }
      );

      this.add(
        'controller:dashboard',
        class extends Controller {
          @service
          filters;

          queryParams = [{ 'filters.shared': 'shared' }];
        }
      );

      this.add(
        'template:application',
        precompileTemplate(`<LinkTo @route="home">Home</LinkTo> <div> {{outlet}} </div>`)
      );
      this.add(
        'template:home',
        precompileTemplate(
          `<LinkTo @route='dashboard'>Dashboard</LinkTo><Input @type="checkbox" id='filters-checkbox' checked={{mut this.filters.shared}} />`
        )
      );
      this.add('template:dashboard', precompileTemplate(`<LinkTo @route="home">Home</LinkTo>`));
    }
    visitApplication() {
      return this.visit('/');
    }

    async ['@test can modify shared state before transition'](assert) {
      assert.expect(1);

      await this.boot();
      this.$input = document.getElementById('filters-checkbox');

      // click the checkbox once to set filters.shared to false
      this.$input.click();
      await settled();

      await this.visit('/dashboard');
      assert.ok(true, 'expecting navigating to dashboard to succeed');
    }

    async ['@test can modify shared state back to the default value before transition'](assert) {
      assert.expect(1);

      await this.boot();
      this.$input = document.getElementById('filters-checkbox');

      // click the checkbox twice to set filters.shared to false and back to true
      this.$input.click();
      await settled();
      this.$input.click();
      await settled();

      await this.visit('/dashboard');
      assert.ok(true, 'expecting navigating to dashboard to succeed');
    }
  }
);
