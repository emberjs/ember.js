import { module, test } from 'qunit';
import { setupApplicationTest } from 'ember-qunit';
import { resetOnerror, settled, setupOnerror, visit, waitUntil } from '@ember/test-helpers';

import { LinkTo } from '@ember/routing';
import Route from '@ember/routing/route';
import Router from '@ember/routing/router';
import { service } from '@ember/service';

class TestRouter extends Router {
  location = 'none';
}

TestRouter.map(function () {
  this.route('other');
  this.route('projects', { path: '/projects/:project_id' }, function () {
    this.route('list');
    this.route('item', { path: '/item/:item_id' });
  });
});

function defer() {
  let resolve;
  let promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

// Long enough for the router's incremental render pass, which runs on a
// `later(0)` timer, to have run and rendered.
function waitForIncrementalRender() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

// Classic routes rendered once their whole transition had settled, after
// `setupController`, unless a loading substate was entered. The route manager
// work must not change that.
module('Route - classic routes render when the transition settles', function (hooks) {
  setupApplicationTest(hooks);

  let log;
  let item;

  function record(...parts) {
    log.push(parts.join(':'));
  }

  hooks.beforeEach(function () {
    log = [];
    item = { started: false, ...defer() };

    this.owner.register('router:main', TestRouter);

    this.owner.register(
      'route:projects',
      class extends Route {
        model(params) {
          return params;
        }

        setupController(controller, model) {
          super.setupController(controller, model);
          record('setupController', 'projects', model.project_id);
        }
      }
    );

    this.owner.register(
      'route:projects.item',
      class extends Route {
        model(params) {
          item.started = true;
          return item.promise.then(() => params);
        }
      }
    );

    this.owner.register(
      'template:application',
      <template>
        <div id='app'>{{outlet}}</div>
      </template>
    );
    this.owner.register(
      'template:other',
      <template>
        <div id='other'>other</div>
      </template>
    );
    this.owner.register(
      'template:projects',
      <template>
        <div id='projects'>
          {{record 'render' 'projects' @model.project_id @controller.model.project_id}}
          {{outlet}}
        </div>
      </template>
    );
    this.owner.register(
      'template:projects.item',
      <template>
        <div id='item'>item</div>
      </template>
    );
  });

  hooks.afterEach(async function () {
    item.resolve();
    await settled();
  });

  // Starts a visit whose `projects.item` model stays pending, and returns once
  // the router has had time to render the levels that resolved. The visit
  // promise is wrapped so that awaiting this function does not wait for it.
  async function visitWithPendingItem(url) {
    let visiting = visit(url);
    await waitUntil(() => item.started);
    await waitForIncrementalRender();
    return { visiting };
  }

  test('nothing renders on the first visit while a child model is pending', async function (assert) {
    let { visiting } = await visitWithPendingItem('/projects/1/item/2');

    assert.dom('#app').doesNotExist('the application template has not rendered');
    assert.dom('#projects').doesNotExist('the parent template has not rendered');

    item.resolve();
    await visiting;

    assert.dom('#projects').exists();
    assert.dom('#item').exists();
  });

  test('the previous route stays rendered while a child model is pending', async function (assert) {
    await visit('/other');
    let { visiting } = await visitWithPendingItem('/projects/1/item/2');

    assert.dom('#other').exists('the previous route is still rendered');
    assert.dom('#projects').doesNotExist('the parent template has not rendered');

    item.resolve();
    await visiting;

    assert.dom('#other').doesNotExist();
    assert.dom('#item').exists();
  });

  test('a route template first renders after its setupController', async function (assert) {
    let { visiting } = await visitWithPendingItem('/projects/1/item/2');
    item.resolve();
    await visiting;

    let projectsEntries = log.filter((entry) => entry.includes(':projects:'));
    assert.strictEqual(
      projectsEntries[0],
      'setupController:projects:1',
      'setupController ran before the first render'
    );
  });

  test('a route template never renders a model its controller does not have yet', async function (assert) {
    item.resolve();
    await visit('/projects/1/item/2');

    item = { started: false, ...defer() };
    let { visiting } = await visitWithPendingItem('/projects/2/item/3');
    item.resolve();
    await visiting;

    let renders = log.filter((entry) => entry.startsWith('render:'));
    assert.deepEqual(
      renders.filter((entry) => {
        let [, , argModel, controllerModel] = entry.split(':');
        return argModel !== controllerModel;
      }),
      [],
      '@model and @controller.model always matched'
    );
    assert.strictEqual(renders.at(-1), 'render:projects:2:2');
  });

  test('currentRouteName does not change until the transition settles', async function (assert) {
    let router = this.owner.lookup('service:router');

    await visit('/other');
    let { visiting } = await visitWithPendingItem('/projects/1/item/2');

    assert.strictEqual(router.currentRouteName, 'other', 'currentRouteName while pending');
    assert.strictEqual(router.currentURL, '/other', 'currentURL while pending');

    item.resolve();
    await visiting;

    assert.strictEqual(router.currentRouteName, 'projects.item');
    assert.strictEqual(router.currentURL, '/projects/1/item/2');
  });

  test('urlFor in a hook takes implicit params from the settled routes', async function (assert) {
    let url;
    this.owner.register(
      'route:other',
      class extends Route {
        @service router;

        model() {
          url = this.router.urlFor('projects.list');
        }
      }
    );

    item.resolve();
    await visit('/projects/1/item/2');
    await visit('/other');

    assert.strictEqual(url, '/projects/1/list');
  });

  // https://github.com/emberjs/ember.js/issues/21841
  module('a LinkTo that takes a dynamic segment from the current route', function (hooks) {
    // Collected so that a render error fails one test instead of stopping
    // the run.
    let errors;

    hooks.beforeEach(function () {
      errors = [];
      setupOnerror((error) => errors.push(error.message));

      this.owner.register(
        'template:projects',
        <template>
          <div id='projects'><LinkTo
              @route='projects.list'
              id='list-link'
            >List</LinkTo>{{outlet}}</div>
        </template>
      );
    });

    hooks.afterEach(function () {
      resetOnerror();
    });

    test('on the first visit', async function (assert) {
      let { visiting } = await visitWithPendingItem('/projects/1/item/2');

      assert.dom('#list-link').doesNotExist('the parent template has not rendered');

      item.resolve();
      await visiting;

      assert.deepEqual(errors, [], 'no errors were thrown');
      assert.dom('#list-link').hasAttribute('href', '/projects/1/list');
    });

    test('coming from a route without the dynamic segment', async function (assert) {
      await visit('/other');
      let { visiting } = await visitWithPendingItem('/projects/1/item/2');

      assert.dom('#list-link').doesNotExist('the parent template has not rendered');

      item.resolve();
      await visiting;

      assert.deepEqual(errors, [], 'no errors were thrown');
      assert.dom('#list-link').hasAttribute('href', '/projects/1/list');
    });
  });
});
