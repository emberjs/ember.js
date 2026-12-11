import Route from '@ember/routing/route';
import Controller from '@ember/controller';
import EmberObject from '@ember/object';
import { moduleFor, ApplicationTestCase, getTextOf } from 'internal-test-helpers';
import { run } from '@ember/runloop';
import { action, computed, set } from '@ember/object';
import { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  /* eslint-disable no-console */

  let originalConsoleError;

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Route - model loading',
    class extends ApplicationTestCase {
      constructor() {
        super(...arguments);
        this.add('template:home', precompileTemplate('<h3 class="hours">Hours</h3>'));
        this.add(
          'template:camelot',
          precompileTemplate('<section id="camelot"><h3>Is a silly place</h3></section>')
        );
        this.add(
          'template:homepage',
          precompileTemplate('<h3 id="troll">Megatroll</h3><p>{{this.name}}</p>')
        );

        this.router.map(function () {
          this.route('home', { path: '/' });
        });

        originalConsoleError = console.error;
      }

      teardown() {
        super.teardown();
        console.error = originalConsoleError;
      }

      async ['@test warn on URLs not included in the route set'](assert) {
        await this.visit('/');

        await assert.rejects(this.visit('/what-is-this-i-dont-even'), /\/what-is-this-i-dont-even/);
      }

      ['@test properties that autotrack the model update when the model changes'](assert) {
        assert.expect(2);

        this.router.map(function () {
          this.route('track', { path: '/track/:id' });
        });

        class HomeRoute extends Route {
          async model({ id }) {
            return { value: id };
          }
        }

        class HomeController extends Controller {
          get derivedProperty() {
            return this.model.value || 'value is unset';
          }
        }

        this.add('route:track', HomeRoute);
        this.add('controller:track', HomeController);
        this.add(
          'template:track',
          precompileTemplate('<h3 class="derivedProperty">{{this.derivedProperty}}</h3>')
        );

        return this.visit('/track/2')
          .then(() => {
            assert.equal(
              document.querySelector('h3').innerText,
              '2',
              'the derived property matches the id'
            );
          })
          .then(() => {
            return this.visit('/track/3').then(() => {
              assert.equal(
                document.querySelector('h3').innerText,
                '3',
                'the derived property matches the id'
              );
            });
          });
      }

      ['@test The Homepage with a `setupController` hook'](assert) {
        this.add(
          'template:home',
          precompileTemplate(
            `<ul>{{#each this.hours as |entry|}}
        <li>{{entry}}</li>
      {{/each}}
      </ul>
    `
          )
        );

        this.add(
          'route:home',
          class extends Route {
            setupController(controller) {
              controller.set('hours', [
                'Monday through Friday: 9am to 5pm',
                'Saturday: Noon to Midnight',
                'Sunday: Noon to 6pm',
              ]);
            }
          }
        );
        return this.visit('/').then(() => {
          let text = this.$('ul li:nth-child(3)').text();

          assert.equal(
            text,
            'Sunday: Noon to 6pm',
            'The template was rendered with the hours context'
          );
        });
      }

      [`@test The route controller is still set when overriding the setupController hook`](assert) {
        this.add(
          'route:home',
          class extends Route {
            setupController() {
              // no-op
              // importantly, we are not calling this._super
            }
          }
        );

        this.add('controller:home', class extends Controller {});

        return this.visit('/').then(() => {
          let homeRoute = this.applicationInstance.lookup('route:home');
          let homeController = this.applicationInstance.lookup('controller:home');

          assert.equal(
            homeRoute.controller,
            homeController,
            'route controller is the home controller'
          );
        });
      }

      ['@test the route controller can be specified via controllerName'](assert) {
        this.add('template:home', precompileTemplate('<p>{{this.myValue}}</p>'));
        this.add(
          'route:home',
          class extends Route {
            controllerName = 'myController';
          }
        );
        this.add(
          'controller:myController',
          class extends Controller {
            myValue = 'foo';
          }
        );

        return this.visit('/').then(() => {
          let homeRoute = this.applicationInstance.lookup('route:home');
          let myController = this.applicationInstance.lookup('controller:myController');
          let text = this.$('p').text();

          assert.equal(
            homeRoute.controller,
            myController,
            'route controller is set by controllerName'
          );
          assert.equal(
            text,
            'foo',
            'The homepage template was rendered with data from the custom controller'
          );
        });
      }

      [`@test The route controller specified via controllerName is used in render even when a controller with the routeName is available`](
        assert
      ) {
        this.router.map(function () {
          this.route('home', { path: '/' });
        });

        this.add('template:home', precompileTemplate('<p>home: {{this.myValue}}</p>'));

        this.add(
          'route:home',
          class extends Route {
            controllerName = 'myController';
          }
        );

        this.add(
          'controller:home',
          class extends Controller {
            myValue = 'home';
          }
        );

        this.add(
          'controller:myController',
          class extends Controller {
            myValue = 'myController';
          }
        );

        return this.visit('/').then(() => {
          let homeRoute = this.applicationInstance.lookup('route:home');
          let myController = this.applicationInstance.lookup('controller:myController');
          let text = this.$('p').text();

          assert.equal(
            homeRoute.controller,
            myController,
            'route controller is set by controllerName'
          );

          assert.equal(
            text,
            'home: myController',
            'The homepage template was rendered with data from the custom controller'
          );
        });
      }

      [`@test The Homepage with a 'setupController' hook modifying other controllers`](assert) {
        this.router.map(function () {
          this.route('home', { path: '/' });
        });

        this.add(
          'route:home',
          class extends Route {
            setupController(/* controller */) {
              this.controllerFor('home').set('hours', [
                'Monday through Friday: 9am to 5pm',
                'Saturday: Noon to Midnight',
                'Sunday: Noon to 6pm',
              ]);
            }
          }
        );

        this.add(
          'template:home',
          precompileTemplate('<ul>{{#each this.hours as |entry|}}<li>{{entry}}</li>{{/each}}</ul>')
        );

        return this.visit('/').then(() => {
          let text = this.$('ul li:nth-child(3)').text();

          assert.equal(
            text,
            'Sunday: Noon to 6pm',
            'The template was rendered with the hours context'
          );
        });
      }

      [`@test The Homepage with a computed model that does not get overridden`](assert) {
        this.router.map(function () {
          this.route('home', { path: '/' });
        });

        this.add(
          'controller:home',
          class extends Controller {
            @computed
            get model() {
              return [
                'Monday through Friday: 9am to 5pm',
                'Saturday: Noon to Midnight',
                'Sunday: Noon to 6pm',
              ];
            }
          }
        );

        this.add(
          'template:home',
          precompileTemplate(
            '<ul>{{#each this.model as |passage|}}<li>{{passage}}</li>{{/each}}</ul>'
          )
        );

        return this.visit('/').then(() => {
          let text = this.$('ul li:nth-child(3)').text();

          assert.equal(
            text,
            'Sunday: Noon to 6pm',
            'The template was rendered with the context intact'
          );
        });
      }

      [`@test The Homepage getting its controller context via model`](assert) {
        this.router.map(function () {
          this.route('home', { path: '/' });
        });

        this.add(
          'route:home',
          class extends Route {
            model() {
              return [
                'Monday through Friday: 9am to 5pm',
                'Saturday: Noon to Midnight',
                'Sunday: Noon to 6pm',
              ];
            }

            setupController(controller, model) {
              assert.equal(this.controllerFor('home'), controller);

              this.controllerFor('home').set('hours', model);
            }
          }
        );

        this.add(
          'template:home',
          precompileTemplate('<ul>{{#each this.hours as |entry|}}<li>{{entry}}</li>{{/each}}</ul>')
        );

        return this.visit('/').then(() => {
          let text = this.$('ul li:nth-child(3)').text();

          assert.equal(
            text,
            'Sunday: Noon to 6pm',
            'The template was rendered with the hours context'
          );
        });
      }

      [`@test The Specials Page getting its model by deserializing the params hash`](assert) {
        this.router.map(function () {
          this.route('home', { path: '/' });
          this.route('special', { path: '/specials/:menu_item_id' });
        });

        this.add(
          'route:special',
          class extends Route {
            model(params) {
              return EmberObject.create({
                menuItemId: params.menu_item_id,
              });
            }
          }
        );

        this.add('template:special', precompileTemplate('<p>{{@model.menuItemId}}</p>'));

        return this.visit('/specials/1').then(() => {
          let text = this.$('p').text();

          assert.equal(text, '1', 'The model was used to render the template');
        });
      }

      ['@test The Specials Page defaults to looking models up via `find`']() {
        let MenuItem = class extends EmberObject {
          static find(id) {
            return MenuItem.create({ id });
          }
        };
        this.add('model:menu_item', MenuItem);

        let SpecialRoute = class extends Route {
          model({ menu_item_id }) {
            return MenuItem.find(menu_item_id);
          }
        };

        this.add('route:special', SpecialRoute);

        this.router.map(function () {
          this.route('home', { path: '/' });
          this.route('special', { path: '/specials/:menu_item_id' });
        });

        this.add('template:special', precompileTemplate('{{@model.id}}'));

        return this.visit('/specials/1').then(() => {
          this.assertText('1', 'The model was used to render the template');
        });
      }

      ['@test Moving from one page to another triggers the correct callbacks'](assert) {
        assert.expect(3);

        this.router.map(function () {
          this.route('home', { path: '/' });
          this.route('special', { path: '/specials/:menu_item_id' });
        });

        let MenuItem = class extends EmberObject {
          static find(id) {
            return MenuItem.create({ id: id });
          }
        };
        this.add('model:menu_item', MenuItem);

        let SpecialRoute = class extends Route {
          model({ menu_item_id }) {
            return MenuItem.find(menu_item_id);
          }
        };
        this.add('route:special', SpecialRoute);

        this.add('template:home', precompileTemplate('<h3>Home</h3>'));
        this.add('template:special', precompileTemplate('<p>{{@model.id}}</p>'));

        return this.visit('/')
          .then(() => {
            this.assertText('Home', 'The app is now in the initial state');

            let promiseContext = MenuItem.create({ id: 1 });

            return this.visit('/specials/1', promiseContext);
          })
          .then(() => {
            assert.equal(this.currentURL, '/specials/1');
            this.assertText('1', 'The app is now transitioned');
          });
      }

      ['@test Nested callbacks are not exited when moving to siblings'](assert) {
        let rootSetup = 0;
        let rootModel = 0;
        let rootSerialize = 0;
        let menuItem;
        let rootElement;

        let MenuItem = class extends EmberObject {
          static find(id) {
            menuItem = MenuItem.create({ id: id });
            return menuItem;
          }
        };

        this.router.map(function () {
          this.route('root', { path: '/' }, function () {
            this.route('special', {
              path: '/specials/:menu_item_id',
              resetNamespace: true,
            });
          });
        });

        this.add(
          'route:root',
          class extends Route {
            model() {
              rootModel++;
              return super.model(...arguments);
            }

            setupController() {
              rootSetup++;
            }

            serialize() {
              rootSerialize++;
              return super.serialize(...arguments);
            }
          }
        );

        this.add('route:loading', class extends Route {});
        this.add('route:home', class extends Route {});
        this.add(
          'route:special',
          class extends Route {
            model({ menu_item_id }) {
              return MenuItem.find(menu_item_id);
            }

            setupController(controller, model) {
              set(controller, 'model', model);
            }
          }
        );

        this.add('template:root.index', precompileTemplate('<h3>Home</h3>'));
        this.add('template:special', precompileTemplate('<p>{{@model.id}}</p>'));
        this.add('template:loading', precompileTemplate('<p>LOADING!</p>'));

        return this.visit('/').then(() => {
          rootElement = document.getElementById('qunit-fixture');

          assert.equal(
            getTextOf(rootElement.querySelector('h3')),
            'Home',
            'The app is now in the initial state'
          );
          assert.equal(rootSetup, 1, 'The root setup was triggered');
          assert.equal(rootSerialize, 0, 'The root serialize was not called');
          assert.equal(rootModel, 1, 'The root model was called');

          let router = this.applicationInstance.lookup('router:main');
          let menuItem = MenuItem.create({ id: 1 });

          return router.transitionTo('special', menuItem).then(function () {
            assert.equal(rootSetup, 1, 'The root setup was not triggered again');
            assert.equal(rootSerialize, 0, 'The root serialize was not called');

            // TODO: Should this be changed?
            assert.equal(rootModel, 1, 'The root model was called again');

            assert.deepEqual(router.location.path, '/specials/1');
            assert.equal(router.currentPath, 'root.special');
          });
        });
      }

      ['@test Route inherits model from parent route'](assert) {
        assert.expect(9);

        this.router.map(function () {
          this.route('the-post', { path: '/posts/:post_id' }, function () {
            this.route('comments');

            this.route('shares', { path: '/shares/:share_id', resetNamespace: true }, function () {
              this.route('share');
            });
          });
        });

        let post1 = {};
        let post2 = {};
        let post3 = {};
        let share1 = {};
        let share2 = {};
        let share3 = {};

        let posts = {
          1: post1,
          2: post2,
          3: post3,
        };
        let shares = {
          1: share1,
          2: share2,
          3: share3,
        };

        this.add(
          'route:the-post',
          class extends Route {
            model(params) {
              return posts[params.post_id];
            }
          }
        );

        this.add(
          'route:the-post.comments',
          class extends Route {
            afterModel(post /*, transition */) {
              let parent_model = this.modelFor('the-post');

              assert.equal(post, parent_model);
            }
          }
        );

        this.add(
          'route:shares',
          class extends Route {
            model(params) {
              return shares[params.share_id];
            }
          }
        );

        this.add(
          'route:shares.share',
          class extends Route {
            afterModel(share /*, transition */) {
              let parent_model = this.modelFor('shares');

              assert.equal(share, parent_model);
            }
          }
        );

        return this.visit('/posts/1/comments')
          .then(() => {
            assert.ok(true, 'url: /posts/1/comments was handled');
            return this.visit('/posts/1/shares/1');
          })
          .then(() => {
            assert.ok(true, 'url: /posts/1/shares/1 was handled');
            return this.visit('/posts/2/comments');
          })
          .then(() => {
            assert.ok(true, 'url: /posts/2/comments was handled');
            return this.visit('/posts/2/shares/2');
          })
          .then(() => {
            assert.ok(true, 'url: /posts/2/shares/2 was handled');
            return this.visit('/posts/3/comments');
          })
          .then(() => {
            assert.ok(true, 'url: /posts/3/shares was handled');
            return this.visit('/posts/3/shares/3');
          })
          .then(() => {
            assert.ok(true, 'url: /posts/3/shares/3 was handled');
          });
      }

      ['@test Routes with { resetNamespace: true } inherits model from parent route'](assert) {
        assert.expect(6);

        this.router.map(function () {
          this.route('the-post', { path: '/posts/:post_id' }, function () {
            this.route('comments', { resetNamespace: true }, function () {});
          });
        });

        let post1 = {};
        let post2 = {};
        let post3 = {};

        let posts = {
          1: post1,
          2: post2,
          3: post3,
        };

        this.add(
          'route:the-post',
          class extends Route {
            model(params) {
              return posts[params.post_id];
            }
          }
        );

        this.add(
          'route:comments',
          class extends Route {
            afterModel(post /*, transition */) {
              let parent_model = this.modelFor('the-post');

              assert.equal(post, parent_model);
            }
          }
        );

        return this.visit('/posts/1/comments')
          .then(() => {
            assert.ok(true, '/posts/1/comments');
            return this.visit('/posts/2/comments');
          })
          .then(() => {
            assert.ok(true, '/posts/2/comments');
            return this.visit('/posts/3/comments');
          })
          .then(() => {
            assert.ok(true, '/posts/3/comments');
          });
      }

      ['@test It is possible to get the model from a parent route'](assert) {
        assert.expect(6);

        this.router.map(function () {
          this.route('the-post', { path: '/posts/:post_id' }, function () {
            this.route('comments', { resetNamespace: true });
          });
        });

        let post1 = {};
        let post2 = {};
        let post3 = {};
        let currentPost;

        let posts = {
          1: post1,
          2: post2,
          3: post3,
        };

        this.add(
          'route:the-post',
          class extends Route {
            model(params) {
              return posts[params.post_id];
            }
          }
        );

        this.add(
          'route:comments',
          class extends Route {
            model() {
              assert.equal(this.modelFor('the-post'), currentPost);
            }
          }
        );

        currentPost = post1;
        return this.visit('/posts/1/comments')
          .then(() => {
            assert.ok(true, '/posts/1/comments has been handled');
            currentPost = post2;
            return this.visit('/posts/2/comments');
          })
          .then(() => {
            assert.ok(true, '/posts/2/comments has been handled');
            currentPost = post3;
            return this.visit('/posts/3/comments');
          })
          .then(() => {
            assert.ok(true, '/posts/3/comments has been handled');
          });
      }

      ['@test Parent route context change'](assert) {
        let editCount = 0;
        let editedPostIds = [];

        this.add('template:application', precompileTemplate('{{outlet}}'));
        this.add('template:posts', precompileTemplate('{{outlet}}'));
        this.add('template:post', precompileTemplate('{{outlet}}'));
        this.add('template:post.index', precompileTemplate('showing'));
        this.add('template:post.edit', precompileTemplate('editing'));

        this.router.map(function () {
          this.route('posts', function () {
            this.route('post', { path: '/:postId', resetNamespace: true }, function () {
              this.route('edit');
            });
          });
        });

        this.add(
          'route:posts',
          class extends Route {
            @service
            router;

            @action
            showPost(context) {
              this.router.transitionTo('post', context);
            }
          }
        );

        this.add(
          'route:post',
          class extends Route {
            @service
            router;

            model(params) {
              return { id: params.postId };
            }

            serialize(model) {
              return { postId: model.id };
            }

            @action
            editPost() {
              this.router.transitionTo('post.edit');
            }
          }
        );

        this.add(
          'route:post.edit',
          class extends Route {
            model() {
              let postId = this.modelFor('post').id;
              editedPostIds.push(postId);
              return null;
            }

            setup() {
              super.setup(...arguments);
              editCount++;
            }
          }
        );

        return this.visit('/posts/1').then(() => {
          assert.ok(true, '/posts/1 has been handled');
          let router = this.applicationInstance.lookup('router:main');
          run(() => router.send('editPost'));
          run(() => router.send('showPost', { id: '2' }));
          run(() => router.send('editPost'));
          assert.equal(editCount, 2, 'set up the edit route twice without failure');
          assert.deepEqual(
            editedPostIds,
            ['1', '2'],
            'modelFor posts.post returns the right context'
          );
        });
      }

      ['@test ApplicationRoute with model does not proxy the currentPath'](assert) {
        // TODO: FIXME:
        let model = {};

        this.router.map(function () {
          this.route('index', { path: '/' });
        });

        this.add(
          'route:application',
          class extends Route {
            model() {
              return model;
            }
          }
        );

        return this.visit('/').then(() => {
          let routerService = this.applicationInstance.lookup('service:router');
          assert.equal(routerService.currentRouteName, 'index', 'currentPath is index');
          assert.equal(
            'currentPath' in model,
            false,
            'should have defined currentPath on controller'
          );
        });
      }

      ['@test Route model hook finds the same model as a manual find'](assert) {
        let post;
        let Post = class extends EmberObject {
          static find() {
            post = this;
            return {};
          }
        };
        this.add('model:post', Post);

        let PostRoute = class extends Route {
          model({ post_id }) {
            return Post.find(post_id);
          }
        };
        this.add('route:post', PostRoute);

        this.router.map(function () {
          this.route('post', { path: '/post/:post_id' });
        });

        return this.visit('/post/1').then(() => {
          assert.equal(Post, post);
        });
      }

      ['@test Routes can refresh themselves causing their model hooks to be re-run'](assert) {
        this.router.map(function () {
          this.route('parent', { path: '/parent/:parent_id' }, function () {
            this.route('child');
          });
        });

        let appcount = 0;
        this.add(
          'route:application',
          class extends Route {
            model() {
              ++appcount;
            }
          }
        );

        let parentcount = 0;
        this.add(
          'route:parent',
          class extends Route {
            model(params) {
              assert.equal(params.parent_id, '123');
              ++parentcount;
            }

            actions = {
              refreshParent() {
                this.refresh();
              },
            };
          }
        );

        let childcount = 0;
        this.add(
          'route:parent.child',
          class extends Route {
            model() {
              ++childcount;
            }
          }
        );

        let router;
        return this.visit('/')
          .then(() => {
            router = this.applicationInstance.lookup('router:main');
            assert.equal(appcount, 1);
            assert.equal(parentcount, 0);
            assert.equal(childcount, 0);
            return run(router, 'transitionTo', 'parent.child', '123');
          })
          .then(() => {
            assert.equal(appcount, 1);
            assert.equal(parentcount, 1);
            assert.equal(childcount, 1);
            return run(router, 'send', 'refreshParent');
          })
          .then(() => {
            assert.equal(appcount, 1);
            assert.equal(parentcount, 2);
            assert.equal(childcount, 2);
          });
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Route - model loading (afterModel model swapping)',
    class extends ApplicationTestCase {
      ['@test afterModel can swap the resolved model via transition.resolvedModels'](assert) {
        assert.expect(2);
        let swapped = { name: 'swapped' };

        this.router.map(function () {
          this.route('post');
        });

        this.add(
          'route:post',
          class extends Route {
            model() {
              return { name: 'original' };
            }
            afterModel(resolvedModel, transition) {
              assert.equal(
                resolvedModel.name,
                'original',
                'afterModel received the resolved model'
              );
              // Classic router.js contract: `model()`'s result is stashed in
              // `transition.resolvedModels` before afterModel runs, and re-read
              // afterwards — so afterModel may swap the model out.
              transition.resolvedModels['post'] = swapped;
            }
            setupController(controller, model) {
              assert.strictEqual(model, swapped, 'setupController received the swapped model');
            }
          }
        );

        return this.visit('/post');
      }
    }
  );
}
