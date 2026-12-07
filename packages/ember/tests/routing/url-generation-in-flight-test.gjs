import { module, test } from 'qunit';
import { setupApplicationTest } from 'ember-qunit';
import { currentURL, visit, waitFor } from '@ember/test-helpers';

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
    this.route('item', { path: '/item/:item_id' }, function () {
      this.route('files');
    });
  });
});

// `Promise.withResolvers` isn't in every browser these tests run in.
function defer() {
  let resolve;
  let promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

// A route whose model waits for `promise`.
function slowRoute(promise) {
  return class extends Route {
    model(params) {
      return promise.then(() => params);
    }
  };
}

module('Route - generating URLs while a transition is in flight', function (hooks) {
  setupApplicationTest(hooks);

  hooks.beforeEach(function () {
    this.owner.register('router:main', TestRouter);
    // `projects.list` takes `project_id` from the current route.
    this.owner.register(
      'template:projects',
      <template>
        <LinkTo @route='projects.list' id='list-link'>List</LinkTo>{{outlet}}
      </template>
    );
    this.owner.register(
      'template:projects.item',
      <template>
        <p>item</p>
      </template>
    );
  });

  test('on the first visit', async function (assert) {
    let item = defer();
    this.owner.register('route:projects.item', slowRoute(item.promise));

    let visiting = visit('/projects/1/item/2');
    await waitFor('#list-link');
    assert.dom('#list-link').hasAttribute('href', '/projects/1/list', 'while the child loads');

    item.resolve();
    await visiting;
    assert.strictEqual(currentURL(), '/projects/1/item/2');
    assert.dom('#list-link').hasAttribute('href', '/projects/1/list');
  });

  test('coming from a route without the param', async function (assert) {
    let item = defer();
    this.owner.register('route:projects.item', slowRoute(item.promise));

    await visit('/other');
    let visiting = visit('/projects/1/item/2');
    await waitFor('#list-link');
    assert.dom('#list-link').hasAttribute('href', '/projects/1/list', 'while the child loads');

    item.resolve();
    await visiting;
    assert.strictEqual(currentURL(), '/projects/1/item/2');
    assert.dom('#list-link').hasAttribute('href', '/projects/1/list');
  });

  test('in the application template while the parent loads', async function (assert) {
    let projects = defer();
    this.owner.register('route:projects', slowRoute(projects.promise));
    this.owner.register(
      'template:application',
      <template>
        <LinkTo @route='projects.list' id='app-link'>List</LinkTo>{{outlet}}
      </template>
    );

    let visiting = visit('/projects/1/item/2');
    await waitFor('#app-link');
    assert.dom('#app-link').hasAttribute('href', '/projects/1/list', 'while the parent loads');

    projects.resolve();
    await visiting;
    assert.dom('#app-link').hasAttribute('href', '/projects/1/list');
  });

  test('in templates rendered for a new parent model', async function (assert) {
    let files = defer();
    this.owner.register('route:projects.item.files', slowRoute(files.promise));
    this.owner.register(
      'template:projects.item',
      <template>
        <LinkTo @route='projects.item' id='item-link'>Item</LinkTo>{{outlet}}
      </template>
    );

    await visit('/projects/1/list');
    let visiting = visit('/projects/2/item/5/files');
    await waitFor('#item-link');
    assert.dom('#item-link').hasAttribute('href', '/projects/2/item/5', 'while the child loads');

    files.resolve();
    await visiting;
    assert.dom('#item-link').hasAttribute('href', '/projects/2/item/5');
  });

  test('urlFor from a hook still uses the current route for its params', async function (assert) {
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

    await visit('/projects/1/item/2');
    await visit('/other');
    assert.strictEqual(url, '/projects/1/list');
  });
});
