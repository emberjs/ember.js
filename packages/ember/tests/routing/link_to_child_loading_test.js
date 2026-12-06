import { RSVP } from '@ember/-internals/runtime';
import Route from '@ember/routing/route';
import { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';
import { moduleFor, ApplicationTestCase, runLoopSettled } from 'internal-test-helpers';

moduleFor(
  'Route - generating URLs while a transition is in flight',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      this.router.map(function () {
        this.route('other');
        this.route('projects', { path: '/projects/:project_id' }, function () {
          this.route('list');
          this.route('item', { path: '/item/:item_id' }, function () {
            this.route('files');
          });
        });
      });

      // `projects.list` takes `project_id` from the current route.
      this.add(
        'template:projects',
        precompileTemplate('<LinkTo @route="projects.list" id="list-link">List</LinkTo>{{outlet}}')
      );
      this.add('template:projects.item', precompileTemplate('<p id="item">item</p>'));
    }

    // Each route in `deferreds` waits for its deferred before resolving.
    slowModels(deferreds) {
      for (let [name, deferred] of Object.entries(deferreds)) {
        this.add(
          `route:${name}`,
          class extends Route {
            model(params) {
              return deferred.promise.then(() => params);
            }
          }
        );
      }
    }

    href(id) {
      return this.element.querySelector(`#${id}`).getAttribute('href');
    }

    async ['@test on the first visit'](assert) {
      let item = RSVP.defer();
      this.slowModels({ 'projects.item': item });

      let visit = this.visit('/projects/1/item/2');
      await runLoopSettled();
      assert.strictEqual(this.href('list-link'), '/projects/1/list', 'while the child loads');

      item.resolve();
      await visit;
      assert.strictEqual(this.currentURL, '/projects/1/item/2');
      assert.strictEqual(this.href('list-link'), '/projects/1/list');
    }

    async ['@test coming from a route without the param'](assert) {
      let item = RSVP.defer();
      this.slowModels({ 'projects.item': item });

      await this.visit('/other');
      let visit = this.visit('/projects/1/item/2');
      await runLoopSettled();
      assert.strictEqual(this.href('list-link'), '/projects/1/list', 'while the child loads');

      item.resolve();
      await visit;
      assert.strictEqual(this.currentURL, '/projects/1/item/2');
      assert.strictEqual(this.href('list-link'), '/projects/1/list');
    }

    async ['@test in the application template while the parent loads'](assert) {
      let projects = RSVP.defer();
      this.slowModels({ projects });
      this.add(
        'template:application',
        precompileTemplate('<LinkTo @route="projects.list" id="app-link">List</LinkTo>{{outlet}}')
      );

      let visit = this.visit('/projects/1/item/2');
      await runLoopSettled();
      assert.strictEqual(this.href('app-link'), '/projects/1/list', 'while the parent loads');

      projects.resolve();
      await visit;
      assert.strictEqual(this.href('app-link'), '/projects/1/list');
    }

    async ['@test in templates rendered for a new parent model'](assert) {
      let files = RSVP.defer();
      this.slowModels({ 'projects.item.files': files });
      this.add(
        'template:projects.item',
        precompileTemplate('<LinkTo @route="projects.item" id="item-link">Item</LinkTo>{{outlet}}')
      );

      await this.visit('/projects/1/list');
      let visit = this.visit('/projects/2/item/5/files');
      await runLoopSettled();
      assert.strictEqual(this.href('item-link'), '/projects/2/item/5', 'while the child loads');

      files.resolve();
      await visit;
      assert.strictEqual(this.href('item-link'), '/projects/2/item/5');
    }

    async ['@test urlFor from a hook still uses the current route for its params'](assert) {
      let url;
      this.add(
        'route:other',
        class extends Route {
          @service router;

          model() {
            url = this.router.urlFor('projects.list');
          }
        }
      );

      await this.visit('/projects/1/item/2');
      await this.visit('/other');
      assert.strictEqual(url, '/projects/1/list');
    }
  }
);
