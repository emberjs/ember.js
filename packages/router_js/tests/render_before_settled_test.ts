import type { Dict } from '../lib/core';
import type InternalTransition from '../lib/transition';
import type { ClassicRoute } from './test_helpers';
import { associateManagement, createHandler, managementFor, TestRouter } from './test_helpers';

// Records each route list the router publishes before a transition settles,
// and counts the other renders it asks for.
class RecordingRouter extends TestRouter {
  routes: Dict<ClassicRoute> = {};
  published: string[][] = [];
  otherRenders = 0;

  getRoute(name: string) {
    return managementFor(this.routes[name] ?? (this.routes[name] = createHandler(name)));
  }

  // No custom serializers, so a model serializes by the `_id` convention.
  getSerializer() {
    return undefined;
  }

  protected override scheduleOutletUpdate(immediate = false): void {
    if (immediate) {
      this.otherRenders++;
    } else {
      this.published.push((this.currentRouteInfos ?? []).map((routeInfo) => routeInfo.name));
    }
  }
}

function defer() {
  let resolve!: (value?: unknown) => void;
  let promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}

async function waitUntil(check: () => boolean) {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('waitUntil timed out');
}

// A manager without classic interop whose `enter` returns the route's `load`.
const nonClassicManager = {
  capabilities: { classicInterop: false },
  willEnter() {},
  enter(bucket: { route: { load?: () => Promise<unknown> } }) {
    return bucket.route.load?.() ?? Promise.resolve(undefined);
  },
  didEnter() {},
  willExit() {},
  exit() {},
  didExit() {},
  getInvokable() {
    return Promise.resolve({});
  },
};

function nonClassicRoute(name: string, load?: () => Promise<unknown>): ClassicRoute {
  let route = { name, routeName: name, load } as unknown as ClassicRoute;
  associateManagement(route, nonClassicManager as never, { route } as never);
  return route;
}

function classicRoute(name: string, model?: (params: Dict<unknown>) => unknown): ClassicRoute {
  return createHandler(name, model ? { model } : {});
}

QUnit.module('Router - rendering before a transition settles', function (hooks) {
  let router: RecordingRouter;
  let pending: ReturnType<typeof defer>;

  hooks.beforeEach(function () {
    pending = defer();
    router = new RecordingRouter();
    router.map(function (match) {
      match('/').to('app', function (match) {
        match('/other').to('other');
        match('/elsewhere').to('elsewhere', function (match) {
          match('/inner').to('inner');
        });
        match('/parent/:parent_id').to('parent', function (match) {
          match('/child').to('child', function (match) {
            match('/grandchild').to('grandchild');
          });
          match('/sibling').to('sibling');
        });
        match('/a/:a_id').to('a', function (match) {
          match('/b/:b_id').to('b', function (match) {
            match('/c').to('c');
          });
        });
      });
    });
  });

  hooks.afterEach(function () {
    pending.resolve();
  });

  // Starts a transition whose `grandchild` stays pending, and returns once
  // every route above it has resolved. The transition is wrapped because it
  // is thenable, so returning it bare would wait for it to settle.
  async function transitionWithPendingGrandchild(url: string) {
    let transition = router.handleURL(url) as unknown as InternalTransition<unknown>;
    await waitUntil(() => transition.resolveIndex === 3);
    return { transition };
  }

  QUnit.test('classic routes do not render early', async function (assert) {
    router.routes = {
      app: classicRoute('app'),
      other: classicRoute('other'),
      parent: classicRoute('parent', (params) => params),
      child: classicRoute('child'),
      grandchild: classicRoute('grandchild', () => pending.promise),
    };

    await router.handleURL('/other');
    router.published = [];

    let { transition } = await transitionWithPendingGrandchild('/parent/1/child/grandchild');
    assert.deepEqual(router.published, [], 'nothing was published while grandchild was pending');

    pending.resolve();
    await transition;
  });

  QUnit.test(
    'non-classic routes render early under a classic route that has not changed',
    async function (assert) {
      router.routes = {
        app: classicRoute('app'),
        other: classicRoute('other'),
        parent: nonClassicRoute('parent'),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild', () => pending.promise),
      };

      await router.handleURL('/other');
      router.published = [];

      let { transition } = await transitionWithPendingGrandchild('/parent/1/child/grandchild');
      assert.deepEqual(
        router.published,
        [
          ['app', 'parent'],
          ['app', 'parent', 'child'],
        ],
        'parent and child were published while grandchild was pending'
      );

      pending.resolve();
      await transition;
    }
  );

  QUnit.test(
    'non-classic routes do not render early under a classic route that is entering',
    async function (assert) {
      router.routes = {
        app: classicRoute('app'),
        other: classicRoute('other'),
        parent: classicRoute('parent', (params) => params),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild', () => pending.promise),
      };

      await router.handleURL('/other');
      router.published = [];

      let { transition } = await transitionWithPendingGrandchild('/parent/1/child/grandchild');
      assert.deepEqual(router.published, [], 'child was not published under the entering parent');

      pending.resolve();
      await transition;
    }
  );

  QUnit.test(
    'non-classic routes do not render early on a first visit under a classic root',
    async function (assert) {
      router.routes = {
        app: classicRoute('app'),
        parent: nonClassicRoute('parent'),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild', () => pending.promise),
      };

      let { transition } = await transitionWithPendingGrandchild('/parent/1/child/grandchild');
      assert.deepEqual(router.published, [], 'nothing was published under the entering root');

      pending.resolve();
      await transition;
    }
  );

  QUnit.test(
    'non-classic routes do not render early under a classic route whose model changes',
    async function (assert) {
      let models: Dict<object> = { 1: { id: 1 }, 2: { id: 2 } };

      router.routes = {
        app: classicRoute('app'),
        parent: classicRoute('parent', (params) => models[params['parent_id'] as string]),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild', () => Promise.resolve()),
      };

      await router.handleURL('/parent/1/child/grandchild');

      router.routes['grandchild'] = nonClassicRoute('grandchild', () => pending.promise);
      router.published = [];

      let { transition } = await transitionWithPendingGrandchild('/parent/2/child/grandchild');
      assert.deepEqual(router.published, [], 'child was not published under the changed parent');

      pending.resolve();
      await transition;
    }
  );

  QUnit.test(
    'routes left from the previous page are not published below an early render',
    async function (assert) {
      router.routes = {
        app: classicRoute('app'),
        parent: classicRoute('parent', (params) => params),
        child: classicRoute('child'),
        grandchild: classicRoute('grandchild'),
        elsewhere: nonClassicRoute('elsewhere'),
        inner: nonClassicRoute('inner', () => pending.promise),
      };

      await router.handleURL('/parent/1/child/grandchild');
      router.published = [];

      let transition = router.handleURL(
        '/elsewhere/inner'
      ) as unknown as InternalTransition<unknown>;
      await waitUntil(() => transition.resolveIndex === 2);

      assert.deepEqual(router.published, [['app', 'elsewhere']]);

      pending.resolve();
      await transition;
    }
  );

  QUnit.test(
    'generate takes implicit params from routes that rendered early',
    async function (assert) {
      router.routes = {
        app: classicRoute('app'),
        other: classicRoute('other'),
        parent: nonClassicRoute('parent'),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild', () => pending.promise),
      };

      await router.handleURL('/other');

      let { transition } = await transitionWithPendingGrandchild('/parent/7/child/grandchild');
      assert.strictEqual(
        router.generate('grandchild'),
        '/parent/7/child/grandchild',
        'while grandchild is pending'
      );

      pending.resolve();
      await transition;

      assert.strictEqual(
        router.generate('grandchild'),
        '/parent/7/child/grandchild',
        'once settled'
      );
    }
  );

  QUnit.test(
    'generate takes params for levels that have not rendered from the transition',
    async function (assert) {
      let parentLoad = defer();
      router.routes = {
        app: nonClassicRoute('app'),
        parent: nonClassicRoute('parent', () => parentLoad.promise),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild'),
      };

      let transition = router.handleURL('/parent/7/child/grandchild');
      await waitUntil(() => router.published.length === 1);

      assert.deepEqual(router.published, [['app']], 'only app has rendered');
      assert.strictEqual(router.generate('grandchild'), '/parent/7/child/grandchild');

      parentLoad.resolve();
      await transition;
    }
  );

  QUnit.test(
    'generate serializes a model the transition is entering a level with',
    async function (assert) {
      let parentLoad = defer();
      router.routes = {
        app: nonClassicRoute('app'),
        parent: nonClassicRoute('parent', () => parentLoad.promise),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild'),
      };

      let transition = router.transitionTo('grandchild', { id: 9 });
      await waitUntil(() => router.published.length === 1);

      assert.deepEqual(router.published, [['app']], 'only app has rendered');
      assert.strictEqual(router.generate('grandchild'), '/parent/9/child/grandchild');

      parentLoad.resolve();
      await transition;
    }
  );

  QUnit.test(
    'generate uses the settled state once a new transition settles',
    async function (assert) {
      router.routes = {
        app: classicRoute('app'),
        other: classicRoute('other'),
        parent: nonClassicRoute('parent'),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild', () => pending.promise),
      };

      await router.handleURL('/other');
      let { transition } = await transitionWithPendingGrandchild('/parent/7/child/grandchild');
      pending.resolve();
      await transition;

      router.routes['grandchild'] = nonClassicRoute('grandchild', () => Promise.resolve());
      await router.handleURL('/parent/8/child/grandchild');

      assert.strictEqual(router.generate('grandchild'), '/parent/8/child/grandchild');
    }
  );

  QUnit.test('every non-classic route renders early from the root', async function (assert) {
    router.routes = {
      app: nonClassicRoute('app'),
      parent: nonClassicRoute('parent'),
      child: nonClassicRoute('child'),
      grandchild: nonClassicRoute('grandchild', () => pending.promise),
    };

    let { transition } = await transitionWithPendingGrandchild('/parent/1/child/grandchild');
    assert.deepEqual(router.published, [['app'], ['app', 'parent'], ['app', 'parent', 'child']]);

    pending.resolve();
    await transition;
  });

  QUnit.test(
    'aborting a transition puts back the routes it rendered early',
    async function (assert) {
      router.routes = {
        app: nonClassicRoute('app'),
        other: nonClassicRoute('other'),
        parent: nonClassicRoute('parent'),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild', () => pending.promise),
      };

      await router.handleURL('/other');
      router.otherRenders = 0;

      let { transition } = await transitionWithPendingGrandchild('/parent/2/child/grandchild');
      transition.catch(() => {});
      transition.abort();

      assert.deepEqual(
        (router.currentRouteInfos ?? []).map((routeInfo) => routeInfo.name),
        ['app', 'other'],
        'the settled routes are back'
      );
      assert.strictEqual(router.otherRenders, 1, 'a render was scheduled');
      assert.throws(
        () => router.generate('grandchild'),
        /parent_id/,
        'generate uses the settled routes'
      );
    }
  );

  QUnit.test(
    'a transition that replaces one that rendered early publishes over its routes',
    async function (assert) {
      router.routes = {
        app: nonClassicRoute('app'),
        parent: nonClassicRoute('parent'),
        child: nonClassicRoute('child'),
        grandchild: nonClassicRoute('grandchild'),
      };

      await router.handleURL('/parent/1/child/grandchild');

      router.routes['grandchild'] = nonClassicRoute('grandchild', () => pending.promise);
      let { transition: first } = await transitionWithPendingGrandchild(
        '/parent/2/child/grandchild'
      );
      first.catch(() => {});

      // The second transition shares `parent` 1 with the settled routes, but
      // the screen shows `parent` 2 from the first transition.
      let sibling = defer();
      router.routes['sibling'] = nonClassicRoute('sibling', () => sibling.promise);
      router.published = [];

      let second = router.handleURL('/parent/1/sibling') as unknown as InternalTransition<unknown>;
      await waitUntil(() => second.resolveIndex === 2);

      assert.deepEqual(router.published, [['app', 'parent']]);
      assert.deepEqual(
        router.currentRouteInfos?.[1]?.params,
        { parent_id: '1' },
        'parent 1 replaced parent 2 on screen'
      );

      sibling.resolve();
      await second;
    }
  );

  QUnit.test('generate does not mix the routes of two transitions', async function (assert) {
    let firstB = defer();
    let secondA = defer();
    router.routes = {
      app: nonClassicRoute('app'),
      other: nonClassicRoute('other'),
      a: nonClassicRoute('a'),
      b: nonClassicRoute('b', () => firstB.promise),
      c: nonClassicRoute('c'),
    };

    await router.handleURL('/other');

    // The first transition renders `a` 2 early, then waits on `b`.
    let first = router.handleURL('/a/2/b/5/c') as unknown as InternalTransition<unknown>;
    first.catch(() => {});
    await waitUntil(() => first.resolveIndex === 2);
    assert.deepEqual(router.published[router.published.length - 1], ['app', 'a']);

    // A second transition replaces it before it renders anything new.
    router.routes['a'] = nonClassicRoute('a', () => secondA.promise);
    let second = router.handleURL('/a/3/b/7/c') as unknown as InternalTransition<unknown>;
    await waitUntil(() => second.resolveIndex === 1);

    let url: string | undefined;
    try {
      url = router.generate('c');
    } catch {
      url = undefined;
    }
    assert.notStrictEqual(url, '/a/2/b/7/c', 'not `a` from one transition and `b` from the other');

    secondA.resolve();
    firstB.resolve();
    await second;
  });
});
