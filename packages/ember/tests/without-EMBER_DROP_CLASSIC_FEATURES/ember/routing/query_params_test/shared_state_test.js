import Controller from '@ember/controller';
import Service, { service } from '@ember/service';
import { run } from '@ember/runloop';
import { QueryParamTestCase, moduleFor } from 'internal-test-helpers';
import { precompileTemplate } from '@ember/template-compilation';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Query Params - shared service state',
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

      ['@test can modify shared state before transition'](assert) {
        assert.expect(1);

        return this.boot().then(() => {
          this.$input = document.getElementById('filters-checkbox');

          // click the checkbox once to set filters.shared to false
          run(this.$input, 'click');

          return this.visit('/dashboard').then(() => {
            assert.ok(true, 'expecting navigating to dashboard to succeed');
          });
        });
      }

      ['@test can modify shared state back to the default value before transition'](assert) {
        assert.expect(1);

        return this.boot().then(() => {
          this.$input = document.getElementById('filters-checkbox');

          // click the checkbox twice to set filters.shared to false and back to true
          run(this.$input, 'click');
          run(this.$input, 'click');

          return this.visit('/dashboard').then(() => {
            assert.ok(true, 'expecting navigating to dashboard to succeed');
          });
        });
      }
    }
  );
}
