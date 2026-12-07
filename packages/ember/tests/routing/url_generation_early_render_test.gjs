import { module, test } from 'qunit';
import { setupApplicationTest } from 'ember-qunit';
import { currentURL, resetOnerror, setupOnerror, visit, waitFor } from '@ember/test-helpers';

import { setOwner } from '@ember/owner';
import { LinkTo, routeCapabilities, setRouteManager } from '@ember/routing';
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

const PioneerOutlet = <template><@Component @context={{@context}} @outlet={{@outlet}} /></template>;
const PassThrough = <template>{{outlet}}</template>;

// Each test sets the components the routes render, by route name.
let invokables;

// A minimal non-classic route manager. A route's context is whatever its
// `model` returns.
class PioneerRouteManager {
  capabilities = routeCapabilities('1.0');

  constructor(owner) {
    this.owner = owner;
  }

  createRoute(RouteClass, { name }) {
    return { name, route: new RouteClass(this.owner) };
  }

  getDestroyable() {
    return null;
  }

  getRouteWrapper() {
    return PioneerOutlet;
  }

  willEnter() {}

  async enter(bucket, state) {
    let info = state.to.find((routeInfo) => routeInfo.name === bucket.name);
    return bucket.route.model(info?.params ?? {});
  }

  didEnter() {}
  willExit() {}
  exit() {}
  didExit() {}

  async getInvokable(bucket) {
    return invokables[bucket.name] ?? PassThrough;
  }
}

class PioneerRoute {
  constructor(owner) {
    setOwner(this, owner);
  }

  model(params) {
    return params;
  }
}

setRouteManager((owner) => new PioneerRouteManager(owner), PioneerRoute);

function defer() {
  let resolve;
  let promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

function slowRoute(promise) {
  return class extends PioneerRoute {
    model(params) {
      return promise.then(() => params);
    }
  };
}

const ROUTE_NAMES = [
  'application',
  'other',
  'projects',
  'projects.index',
  'projects.list',
  'projects.item',
  'projects.item.index',
  'projects.item.files',
];

// Non-classic routes can render before their transition settles, so their
// templates generate URLs before the router's settled state has their routes.
// Classic routes never render early; see classic_route_timing_test.gjs.
module('Route - generating URLs from routes that rendered early', function (hooks) {
  setupApplicationTest(hooks);

  // Collected so that a render error fails one test instead of stopping
  // the run.
  let errors;

  hooks.beforeEach(function () {
    errors = [];
    setupOnerror((error) => errors.push(error.message));

    invokables = {
      projects: <template>
        <LinkTo @route='projects.list' id='list-link'>List</LinkTo>{{outlet}}
      </template>,
      'projects.item': <template>
        <p>item</p>{{outlet}}
      </template>,
    };

    this.owner.register('router:main', TestRouter);
    for (let name of ROUTE_NAMES) {
      this.owner.register(`route:${name}`, class extends PioneerRoute {});
    }
  });

  hooks.afterEach(function () {
    resetOnerror();
  });

  test('on the first visit', async function (assert) {
    let item = defer();
    this.owner.register('route:projects.item', slowRoute(item.promise));

    let visiting = visit('/projects/1/item/2');
    await waitFor('#list-link');
    assert.deepEqual(errors, [], 'no errors while the child loads');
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
    assert.deepEqual(errors, [], 'no errors while the child loads');
    assert.dom('#list-link').hasAttribute('href', '/projects/1/list', 'while the child loads');

    item.resolve();
    await visiting;
    assert.strictEqual(currentURL(), '/projects/1/item/2');
    assert.dom('#list-link').hasAttribute('href', '/projects/1/list');
  });

  test('in the application template while the parent loads', async function (assert) {
    let projects = defer();
    this.owner.register('route:projects', slowRoute(projects.promise));
    invokables.application = <template>
      <LinkTo @route='projects.list' id='app-link'>List</LinkTo>{{outlet}}
    </template>;

    let visiting = visit('/projects/1/item/2');
    await waitFor('#app-link');
    assert.deepEqual(errors, [], 'no errors while the parent loads');
    assert.dom('#app-link').hasAttribute('href', '/projects/1/list', 'while the parent loads');

    projects.resolve();
    await visiting;
    assert.dom('#app-link').hasAttribute('href', '/projects/1/list');
  });

  test('in templates rendered for a new parent model', async function (assert) {
    let files = defer();
    this.owner.register('route:projects.item.files', slowRoute(files.promise));
    invokables['projects.item'] = <template>
      <LinkTo @route='projects.item' id='item-link'>Item</LinkTo>{{outlet}}
    </template>;

    await visit('/projects/1/list');
    let visiting = visit('/projects/2/item/5/files');
    await waitFor('#item-link');
    assert.deepEqual(errors, [], 'no errors while the child loads');
    assert.dom('#item-link').hasAttribute('href', '/projects/2/item/5', 'while the child loads');

    files.resolve();
    await visiting;
    assert.dom('#item-link').hasAttribute('href', '/projects/2/item/5');
  });

  test('urlFor from a hook still uses the current route for its params', async function (assert) {
    let url;
    this.owner.register(
      'route:other',
      class extends PioneerRoute {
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
