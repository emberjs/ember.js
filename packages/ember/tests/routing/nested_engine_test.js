import { moduleFor, ApplicationTestCase, ModuleBasedTestResolver } from 'internal-test-helpers';
import Component from '@glimmer/component';
import Engine, { getEngineParent } from '@ember/engine';
import { setComponentTemplate } from '@glimmer/manager';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'Nested engines',
  class extends ApplicationTestCase {
    constructor() {
      super(...arguments);

      this.owners = {};
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
    }

    // An engine whose application template records the owner it renders with,
    // and which registers `engines` and `registrations` with itself.
    engine(name, template, { engines = {}, registrations = {} } = {}) {
      let owners = this.owners;
      let application = setComponentTemplate(
        template,
        class extends Component {
          constructor(owner, args) {
            super(owner, args);
            owners[name] = owner;
          }
        }
      );

      return class extends Engine {
        Resolver = ModuleBasedTestResolver;

        init() {
          super.init(...arguments);
          this.register('template:application', application);
          for (let [key, value] of Object.entries(registrations)) {
            this.register(key, value);
          }
          for (let [child, ChildEngine] of Object.entries(engines)) {
            this.register(`engine:${child}`, ChildEngine);
          }
        }
      };
    }

    parentOf(name) {
      let parent = getEngineParent(this.owners[name]);
      if (parent === this.applicationInstance) {
        return 'application';
      }
      return Object.keys(this.owners).find((key) => this.owners[key] === parent);
    }

    // `blog` mounts `comments` in its route map.
    mountCommentsInBlog() {
      this.add('route-map:blog', function () {
        this.mount('comments');
      });
      this.router.map(function () {
        this.mount('blog');
      });
    }

    async ['@test a routeless engine is built by the engine that mounts it'](assert) {
      let Comments = this.engine('comments', precompileTemplate('comments'));
      this.add(
        'engine:blog',
        this.engine('blog', precompileTemplate('blog:{{mount "comments"}}'), {
          engines: { comments: Comments },
        })
      );
      this.router.map(function () {
        this.mount('blog');
      });

      await this.visit('/blog');
      assert.strictEqual(this.element.textContent, 'app:blog:comments');
      assert.strictEqual(this.parentOf('comments'), 'blog');
    }

    async ['@test a routable engine is built by the engine that mounts it'](assert) {
      let Comments = this.engine('comments', precompileTemplate('comments'));
      this.add(
        'engine:blog',
        this.engine('blog', precompileTemplate('blog:{{outlet}}'), {
          engines: { comments: Comments },
        })
      );
      this.mountCommentsInBlog();

      await this.visit('/blog/comments');
      assert.strictEqual(this.element.textContent, 'app:blog:comments');
      assert.strictEqual(this.parentOf('comments'), 'blog');
    }

    async ['@test a routable engine registered only on the application is built by the application'](
      assert
    ) {
      this.add('engine:comments', this.engine('comments', precompileTemplate('comments')));
      this.add('engine:blog', this.engine('blog', precompileTemplate('blog:{{outlet}}')));
      this.mountCommentsInBlog();

      await this.visit('/blog/comments');
      assert.strictEqual(this.element.textContent, 'app:blog:comments');
      assert.strictEqual(this.parentOf('comments'), 'application');
    }

    async ['@test a routable engine registered on the application too is still built by the engine that mounts it'](
      assert
    ) {
      let Comments = this.engine('comments', precompileTemplate('comments'));
      this.add('engine:comments', Comments);
      this.add(
        'engine:blog',
        this.engine('blog', precompileTemplate('blog:{{outlet}}'), {
          engines: { comments: Comments },
        })
      );
      this.mountCommentsInBlog();

      await this.visit('/blog/comments');
      assert.strictEqual(this.element.textContent, 'app:blog:comments');
      assert.strictEqual(this.parentOf('comments'), 'blog');
    }

    async ['@test a nested routable engine renders its own routes'](assert) {
      let Comments = this.engine('comments', precompileTemplate('comments:{{outlet}}'), {
        registrations: { 'template:thread': precompileTemplate('thread') },
      });
      this.add(
        'engine:blog',
        this.engine('blog', precompileTemplate('blog:{{outlet}}'), {
          engines: { comments: Comments },
        })
      );
      // The router builds its whole map at boot, so route maps stay on the application.
      this.add('route-map:comments', function () {
        this.route('thread');
      });
      this.mountCommentsInBlog();

      await this.visit('/blog/comments/thread');
      assert.strictEqual(this.element.textContent, 'app:blog:comments:thread');
      assert.strictEqual(this.parentOf('comments'), 'blog');
    }

    async ['@test a routable engine two levels deep is built by its parent'](assert) {
      let Replies = this.engine('replies', precompileTemplate('replies'));
      let Comments = this.engine('comments', precompileTemplate('comments:{{outlet}}'), {
        engines: { replies: Replies },
      });
      this.add(
        'engine:blog',
        this.engine('blog', precompileTemplate('blog:{{outlet}}'), {
          engines: { comments: Comments },
        })
      );
      this.add('route-map:comments', function () {
        this.mount('replies');
      });
      this.mountCommentsInBlog();

      await this.visit('/blog/comments/replies');
      assert.strictEqual(this.element.textContent, 'app:blog:comments:replies');
      assert.strictEqual(this.parentOf('comments'), 'blog');
      assert.strictEqual(this.parentOf('replies'), 'comments');
    }

    async ['@test an engine mounted by the application and by another engine gets a parent per mount'](
      assert
    ) {
      let Comments = this.engine('comments', precompileTemplate('comments'));
      this.add('engine:comments', Comments);
      this.add(
        'engine:blog',
        this.engine('blog', precompileTemplate('blog:{{outlet}}'), {
          engines: { comments: Comments },
        })
      );
      this.add('route-map:blog', function () {
        this.mount('comments');
      });
      this.router.map(function () {
        this.mount('comments');
        this.mount('blog');
      });

      await this.visit('/comments');
      assert.strictEqual(this.element.textContent, 'app:comments');
      assert.strictEqual(this.parentOf('comments'), 'application');
      let topLevel = this.owners.comments;

      await this.visit('/blog/comments');
      assert.strictEqual(this.element.textContent, 'app:blog:comments');
      assert.strictEqual(this.parentOf('comments'), 'blog');
      assert.notStrictEqual(this.owners.comments, topLevel, 'each mount has its own instance');
    }
  }
);
