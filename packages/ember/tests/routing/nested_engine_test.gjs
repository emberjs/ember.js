import { module, test } from 'qunit';
import { setupApplicationTest } from 'ember-qunit';
import { visit } from '@ember/test-helpers';

import Component from '@glimmer/component';
import Engine, { getEngineParent } from '@ember/engine';
import Router from '@ember/routing/router';

module('Nested engines', function (hooks) {
  setupApplicationTest(hooks);

  let application;
  let owners;

  // An engine whose application template records the owner it renders with.
  // `modules` adds the engine's other modules, such as child engines.
  function engine(name, Template, modules = {}) {
    class Application extends Component {
      constructor(owner, args) {
        super(owner, args);
        owners[name] = owner;
      }

      <template><Template /></template>
    }

    return class extends Engine {
      modules = {
        './templates/application.js': Application,
        ...modules,
      };
    };
  }

  function parentOf(name) {
    let parent = getEngineParent(owners[name]);
    if (parent === application) {
      return 'application';
    }
    return Object.keys(owners).find((key) => owners[key] === parent);
  }

  function map(callback) {
    class TestRouter extends Router {
      location = 'none';
    }
    TestRouter.map(callback);
    application.register('router:main', TestRouter);
  }

  // `blog` mounts `comments` in its route map.
  function mountCommentsInBlog() {
    application.register('route-map:blog', function () {
      this.mount('comments');
    });
    map(function () {
      this.mount('blog');
    });
  }

  hooks.beforeEach(function () {
    application = this.owner;
    owners = {};
    application.register('template:application', <template>app:{{outlet}}</template>);
  });

  test('a routeless engine is instantiated by the engine that mounts it', async function (assert) {
    let Comments = engine('comments', <template>comments</template>);
    application.register(
      'engine:blog',
      engine(
        'blog',
        <template>blog:{{mount 'comments'}}</template>,
        {
          './engines/comments.js': Comments,
        }
      )
    );
    map(function () {
      this.mount('blog');
    });

    await visit('/blog');
    assert.dom().hasText('app:blog:comments');
    assert.strictEqual(parentOf('comments'), 'blog');
  });

  test('a routable engine is instantiated by the engine that mounts it', async function (assert) {
    let Comments = engine('comments', <template>comments</template>);
    application.register(
      'engine:blog',
      engine(
        'blog',
        <template>blog:{{outlet}}</template>,
        {
          './engines/comments.js': Comments,
        }
      )
    );
    mountCommentsInBlog();

    await visit('/blog/comments');
    assert.dom().hasText('app:blog:comments');
    assert.strictEqual(parentOf('comments'), 'blog');
  });

  test('a routable engine registered only on the application is instantiated by the application', async function (assert) {
    application.register('engine:comments', engine('comments', <template>comments</template>));
    application.register('engine:blog', engine('blog', <template>blog:{{outlet}}</template>));
    mountCommentsInBlog();

    await visit('/blog/comments');
    assert.dom().hasText('app:blog:comments');
    assert.strictEqual(parentOf('comments'), 'application');
  });

  test('a routable engine registered on the application too is still instantiated by the engine that mounts it', async function (assert) {
    let Comments = engine('comments', <template>comments</template>);
    application.register('engine:comments', Comments);
    application.register(
      'engine:blog',
      engine(
        'blog',
        <template>blog:{{outlet}}</template>,
        {
          './engines/comments.js': Comments,
        }
      )
    );
    mountCommentsInBlog();

    await visit('/blog/comments');
    assert.dom().hasText('app:blog:comments');
    assert.strictEqual(parentOf('comments'), 'blog');
  });

  test('a nested routable engine renders its own routes', async function (assert) {
    let Comments = engine(
      'comments',
      <template>comments:{{outlet}}</template>,
      {
        './templates/thread.js': <template>thread</template>,
      }
    );
    application.register(
      'engine:blog',
      engine(
        'blog',
        <template>blog:{{outlet}}</template>,
        {
          './engines/comments.js': Comments,
        }
      )
    );
    // The router builds its whole map at boot, so route maps stay on the application.
    application.register('route-map:comments', function () {
      this.route('thread');
    });
    mountCommentsInBlog();

    await visit('/blog/comments/thread');
    assert.dom().hasText('app:blog:comments:thread');
    assert.strictEqual(parentOf('comments'), 'blog');
  });

  test('a routable engine two levels deep is instantiated by its parent', async function (assert) {
    let Replies = engine('replies', <template>replies</template>);
    let Comments = engine(
      'comments',
      <template>comments:{{outlet}}</template>,
      {
        './engines/replies.js': Replies,
      }
    );
    application.register(
      'engine:blog',
      engine(
        'blog',
        <template>blog:{{outlet}}</template>,
        {
          './engines/comments.js': Comments,
        }
      )
    );
    application.register('route-map:comments', function () {
      this.mount('replies');
    });
    mountCommentsInBlog();

    await visit('/blog/comments/replies');
    assert.dom().hasText('app:blog:comments:replies');
    assert.strictEqual(parentOf('comments'), 'blog');
    assert.strictEqual(parentOf('replies'), 'comments');
  });

  test('an engine mounted by the application and by another engine gets a parent per mount', async function (assert) {
    let Comments = engine('comments', <template>comments</template>);
    application.register('engine:comments', Comments);
    application.register(
      'engine:blog',
      engine(
        'blog',
        <template>blog:{{outlet}}</template>,
        {
          './engines/comments.js': Comments,
        }
      )
    );
    application.register('route-map:blog', function () {
      this.mount('comments');
    });
    map(function () {
      this.mount('comments');
      this.mount('blog');
    });

    await visit('/comments');
    assert.dom().hasText('app:comments');
    assert.strictEqual(parentOf('comments'), 'application');
    let topLevel = owners.comments;

    await visit('/blog/comments');
    assert.dom().hasText('app:blog:comments');
    assert.strictEqual(parentOf('comments'), 'blog');
    assert.notStrictEqual(owners.comments, topLevel, 'each mount has its own instance');
  });

  test('a host route and an engine whose templates are the same component render it with their own owner', async function (assert) {
    let rendered = [];

    class Shared extends Component {
      constructor(owner, args) {
        super(owner, args);
        rendered.push(owner);
      }

      <template>shared</template>
    }

    application.register('template:index', Shared);
    application.register(
      'engine:blog',
      class extends Engine {
        modules = { './templates/application.js': Shared };
      }
    );
    map(function () {
      this.mount('blog');
    });

    await visit('/');
    assert.dom().hasText('app:shared');

    await visit('/blog');
    assert.dom().hasText('app:shared');
    assert.strictEqual(rendered.length, 2, 'the engine renders the component again');
    assert.strictEqual(rendered[0].mountPoint, undefined, 'the host route gets the host owner');
    assert.strictEqual(rendered[1].mountPoint, 'blog', 'the engine route gets the engine owner');
  });
});
