import Route from '@ember/routing/route';
import { moduleFor, ApplicationTestCase, defineSimpleModifier } from 'internal-test-helpers';

// v7.4.2 rendered a route once on its first visit.
let log = [];

function record(...parts) {
  log.push(parts.join(':'));
}

const rows = (model) => model.map((item) => ({ ...item }));

const inserted = defineSimpleModifier((element, [name]) => {
  record('inserted', name, element.querySelector('#error') ? 'with-error' : 'without-error');
});

moduleFor(
  'Route - the first visit renders each route once',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);
      log = [];

      this.router.map(function () {
        this.route('items');
        this.route('broken');
      });

      this.add(
        'route:items',
        class extends Route {
          model() {
            return [{ name: 'a' }, { name: 'b' }];
          }
        }
      );

      this.add(
        'route:broken',
        class extends Route {
          model() {
            return Promise.reject({ message: 'broken' });
          }
        }
      );

      this.add(
        'template:application',
        <template>
          <div id='app' {{inserted 'app'}}>{{outlet}}</div>
        </template>
      );

      this.add(
        'template:items',
        <template>
          {{record 'render' 'items' @model.length}}
          <ul>
            {{#each (rows @model) as |row|}}
              <li {{inserted row.name}}>{{row.name}}</li>
            {{/each}}
          </ul>
        </template>
      );

      this.add(
        'template:error',
        <template>
          <p id='error'>{{@model.message}}</p>
        </template>
      );
    }

    async ['@test a route template renders once'](assert) {
      await this.visit('/items');

      assert.deepEqual(
        log.filter((entry) => entry.startsWith('render:')),
        ['render:items:2'],
        'the template rendered once'
      );
    }

    async ['@test the rows of a list derived from @model are inserted once'](assert) {
      await this.visit('/items');

      assert.deepEqual(
        log.filter((entry) => entry.startsWith('inserted:') && !entry.startsWith('inserted:app')),
        ['inserted:a:without-error', 'inserted:b:without-error'],
        'each row was inserted once'
      );
      assert.strictEqual(this.element.querySelectorAll('li').length, 2);
    }

    async ['@test an error substate renders in the same pass as its parent'](assert) {
      await this.visit('/broken');

      assert.strictEqual(this.element.querySelector('#error')?.textContent, 'broken');
      assert.deepEqual(
        log,
        ['inserted:app:with-error'],
        'the error template was already rendered when the application template was inserted'
      );
    }
  }
);
