import Controller, { inject as injectController } from '@ember/controller';
import Service, { service } from '@ember/service';
import EmberObject, { get } from '@ember/object';
import { setOwner } from '@ember/-internals/owner';
import {
  runDestroy,
  buildOwner,
  expectDeprecation,
  moduleFor,
  ApplicationTestCase,
  AbstractTestCase,
  runTask,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { action } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Controller model',
    class extends ApplicationTestCase {
      async '@test model is tracked'() {
        this.add(
          'controller:index',
          class extends Controller {
            constructor() {
              super(...arguments);
              this.model = 0;
            }

            get derived() {
              return this.model + 1;
            }

            @action
            update() {
              this.model++;
            }
          }
        );

        this.add(
          'template:index',
          precompileTemplate('<button {{on "click" this.update}}>{{this.derived}}</button>')
        );

        await this.visit('/');

        this.assertText('1');

        runTask(() => this.$('button').click());
        this.assertText('2');
      }

      async '@test model can be observed with sync observers'(assert) {
        let observerRunCount = 0;

        this.add(
          'controller:index',
          class extends Controller {
            constructor() {
              super(...arguments);
              this.model = 0;

              this.addObserver('model', this, () => observerRunCount++, true);
            }

            @action
            update() {
              this.model++;
            }
          }
        );

        this.add(
          'template:index',
          precompileTemplate('<button {{on "click" this.update}}>{{this.model}}</button>')
        );

        await this.visit('/');
        runTask(() => this.$('button').click());
        assert.equal(observerRunCount, 1, 'observer ran exactly once');
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Controller event handling',
    class extends AbstractTestCase {
      [`${testUnless(
        DEPRECATIONS.DEPRECATE_TARGET_ACTION_SUPPORT.isRemoved
      )} @test Action can be handled by a function on actions object`](assert) {
        assert.expect(2);

        expectDeprecation(
          /Calling `\.send\(\)` on/,
          DEPRECATIONS.DEPRECATE_TARGET_ACTION_SUPPORT.isEnabled
        );

        let TestController = Controller.extend({
          actions: {
            poke() {
              assert.ok(true, 'poked');
            },
          },
        });
        let controller = TestController.create();
        controller.send('poke');
      }

      [`${testUnless(
        DEPRECATIONS.DEPRECATE_TARGET_ACTION_SUPPORT.isRemoved
      )} @test A handled action can be bubbled to the target for continued processing`](assert) {
        assert.expect(3);

        expectDeprecation(
          /Calling `\.send\(\)` on/,
          DEPRECATIONS.DEPRECATE_TARGET_ACTION_SUPPORT.isEnabled
        );

        let owner = buildOwner();

        let TestController = Controller.extend({
          actions: {
            poke() {
              assert.ok(true, 'poked 1');
              return true;
            },
          },
        });

        owner.register('controller:index', TestController);

        let controller = TestController.create({
          target: Controller.extend({
            actions: {
              poke() {
                assert.ok(true, 'poked 2');
              },
            },
          }).create(),
        });

        setOwner(controller, owner);

        controller.send('poke');

        runDestroy(owner);
      }

      [`${testUnless(
        DEPRECATIONS.DEPRECATE_TARGET_ACTION_SUPPORT.isRemoved
      )} @test Action can be handled by a superclass' actions object`](assert) {
        assert.expect(5);

        expectDeprecation(
          /Calling `\.send\(\)` on/,
          DEPRECATIONS.DEPRECATE_TARGET_ACTION_SUPPORT.isEnabled
        );

        let SuperController = Controller.extend({
          actions: {
            foo() {
              assert.ok(true, 'foo');
            },
            bar(msg) {
              assert.equal(msg, 'HELLO');
            },
          },
        });

        let IndexController = SuperController.extend(
          {
            actions: {
              bar(msg) {
                assert.equal(msg, 'HELLO');
                this._super(msg);
              },
            },
          },
          {
            actions: {
              baz() {
                assert.ok(true, 'baz');
              },
            },
          }
        );

        let controller = IndexController.create({});
        controller.send('foo');
        controller.send('bar', 'HELLO');
        controller.send('baz');
      }

      [`${testUnless(
        DEPRECATIONS.DEPRECATE_TARGET_ACTION_SUPPORT.isRemoved
      )} @test .send asserts if called on a destroyed controller`]() {
        expectDeprecation(
          /Calling `\.send\(\)` on/,
          DEPRECATIONS.DEPRECATE_TARGET_ACTION_SUPPORT.isEnabled
        );

        let owner = buildOwner();

        owner.register(
          'controller:application',
          class extends Controller {
            toString() {
              return 'controller:rip-alley';
            }
          }
        );

        let controller = owner.lookup('controller:application');
        runDestroy(owner);

        expectAssertion(() => {
          controller.send('trigger-me-dead');
        }, "Attempted to call .send() with the action 'trigger-me-dead' on the destroyed object 'controller:rip-alley'.");
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Controller deprecations -> Controller Content -> Model Alias',
    class extends AbstractTestCase {
      ['@test `content` is not moved to `model` when `model` is unset'](assert) {
        assert.expect(2);
        let controller;

        ignoreDeprecation(function () {
          controller = class extends Controller {
            content = 'foo-bar';
          }.create();
        });

        assert.notEqual(controller.get('model'), 'foo-bar', 'model is set properly');
        assert.equal(controller.get('content'), 'foo-bar', 'content is not set properly');
      }

      ['@test specifying `content` (without `model` specified) does not result in deprecation'](
        assert
      ) {
        assert.expect(2);
        expectNoDeprecation();

        let controller = class extends Controller {
          content = 'foo-bar';
        }.create();

        assert.equal(get(controller, 'content'), 'foo-bar');
      }

      ['@test specifying `content` (with `model` specified) does not result in deprecation'](
        assert
      ) {
        assert.expect(3);
        expectNoDeprecation();

        let controller = class extends Controller {
          content = 'foo-bar';
          model = 'blammo';
        }.create();

        assert.equal(get(controller, 'content'), 'foo-bar');
        assert.equal(get(controller, 'model'), 'blammo');
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Controller deprecations -> Controller injected properties',
    class extends AbstractTestCase {
      ['@test defining a controller on a non-controller should fail assertion']() {
        let owner = buildOwner();

        expectAssertion(function () {
          let AnObject = class extends EmberObject {
            @injectController('bar')
            foo;
          };

          owner.register('controller:bar', class extends EmberObject {});
          owner.register('foo:main', AnObject);

          owner.lookup('foo:main');
        }, /Defining `foo` as an injected controller property on a non-controller \(`foo:main`\) is not allowed/);

        runDestroy(owner);
      }

      ['@test controllers can be injected into controllers'](assert) {
        let owner = buildOwner();

        owner.register(
          'controller:post',
          class extends Controller {
            @injectController('posts')
            postsController;
          }
        );

        owner.register('controller:posts', class extends Controller {});

        let postController = owner.lookup('controller:post');
        let postsController = owner.lookup('controller:posts');

        assert.equal(
          postsController,
          postController.get('postsController'),
          'controller.posts is injected'
        );

        runDestroy(owner);
      }

      ['@test services can be injected into controllers'](assert) {
        let owner = buildOwner();

        owner.register(
          'controller:application',
          class extends Controller {
            @service('auth')
            authService;
          }
        );

        owner.register('service:auth', class extends Service {});

        let appController = owner.lookup('controller:application');
        let authService = owner.lookup('service:auth');

        assert.equal(authService, appController.get('authService'), 'service.auth is injected');

        runDestroy(owner);
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Controller Injections',
    class extends AbstractTestCase {
      ['@test works with native decorators'](assert) {
        let owner = buildOwner();

        class MainController extends Controller {}

        class IndexController extends Controller {
          @injectController('main') main;
        }

        owner.register('controller:main', MainController);
        owner.register('controller:index', IndexController);

        let index = owner.lookup('controller:index');

        assert.ok(index.main instanceof Controller, 'controller injected correctly');

        runDestroy(owner);
      }

      ['@test uses the decorated property key if not provided'](assert) {
        let owner = buildOwner();

        class MainController extends Controller {}

        class IndexController extends Controller {
          @injectController main;
        }

        owner.register('controller:main', MainController);
        owner.register('controller:index', IndexController);

        let index = owner.lookup('controller:index');

        assert.ok(index.main instanceof Controller, 'controller injected correctly');

        runDestroy(owner);
      }
    }
  );
}
