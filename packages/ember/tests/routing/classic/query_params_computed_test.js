import Controller from '@ember/controller';
import { computed } from '@ember/object';
import { tracked } from '@glimmer/tracking';
import { QueryParamTestCase, moduleFor, runLoopSettled } from 'internal-test-helpers';

/*
  `computed` is classic API. The `EMBER_DROP_CLASSIC_FEATURES` build flag
  removes it, so these tests run only in builds without the flag.
*/
if (!import.meta.env?.EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'Query Params - computed (classic)',
    class extends QueryParamTestCase {
      async ['@test a computed that depends on a query param with a native getter updates on assignment'](
        assert
      ) {
        this.router.map(function () {
          this.route('home', { path: '/' });
        });

        this.add(
          'controller:home',
          class extends Controller {
            queryParams = ['sort'];
            @tracked _sort = 'name';

            get sort() {
              return this._sort;
            }

            set sort(value) {
              this._sort = value;
            }

            @computed('sort')
            get label() {
              return `sorted by ${this.sort}`;
            }
          }
        );

        await this.visitAndAssert('/');
        let controller = this.getController('home');
        assert.equal(controller.label, 'sorted by name');

        controller.sort = 'date';
        await runLoopSettled();
        assert.equal(controller.label, 'sorted by date');
        assert.equal(this.appRouter.location.path, '/?sort=date');
      }
    }
  );
}
