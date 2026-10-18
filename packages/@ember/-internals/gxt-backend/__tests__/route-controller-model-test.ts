/**
 * `this.model` in the template of a route below the application, rendered by
 * the compat outlets (GXT_MODE).
 *
 * The `this` of a route template is the route's controller, so `this.model`
 * is the controller's `model`: what the route's `setupController` gives it,
 * or what the controller's class defines it to be. `@model` is the route's
 * model. Rendering the template writes nothing to the controller.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { moduleFor, ApplicationTestCase } from 'internal-test-helpers';
import Controller from '@ember/controller';
import Route from '@ember/routing/route';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';

interface Post {
  id: string;
}

class PostRoute extends Route {
  model(params: { id: string }): Post {
    return { id: params.id };
  }
}

moduleFor(
  'GXT compat: the model of a route below the application',
  class extends ApplicationTestCase {
    constructor(assert: QUnit['assert']) {
      super(assert);

      this.router.map(function (this: any) {
        this.route('post', { path: '/post/:id' });
      });
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add(
        'template:post',
        precompileTemplate('<p id="post">{{@model.id}}:{{this.model}}</p>')
      );
    }

    async ['@test a `model` the controller defines as a getter without a setter is `this.model`'](
      assert: QUnit['assert']
    ) {
      this.add(
        'route:post',
        class extends PostRoute {
          setupController(controller: Controller, model: unknown) {
            (controller as Controller & { post: Post }).post = model as Post;
          }
        }
      );
      class PostController extends Controller {
        @tracked post: Post | undefined;

        get model() {
          return `own ${this.post?.id}`;
        }
      }
      this.add('controller:post', PostController);

      await this.visit('/post/1');
      this.assertText('app:1:own 1');
      let element = this.element!.querySelector('#post');

      await this.visit('/post/2');
      // the same route with another model
      this.assertText('app:2:own 2');
      assert.strictEqual(this.element!.querySelector('#post'), element, 'the element is the same');
    }

    async ['@test a `model` the controller defines as `@tracked` is `this.model`'](
      assert: QUnit['assert']
    ) {
      this.add(
        'route:post',
        class extends PostRoute {
          setupController(controller: Controller, model: unknown) {
            controller.model = `own ${(model as Post).id}`;
          }
        }
      );
      class PostController extends Controller {
        @tracked model: unknown;
      }
      this.add('controller:post', PostController);

      await this.visit('/post/1');
      this.assertText('app:1:own 1');
      let element = this.element!.querySelector('#post');

      await this.visit('/post/2');
      // the same route with another model
      this.assertText('app:2:own 2');
      assert.strictEqual(this.element!.querySelector('#post'), element, 'the element is the same');
    }

    async ['@test the `model` of a controller is what its route sets it to'](
      assert: QUnit['assert']
    ) {
      this.add(
        'route:post',
        class extends PostRoute {
          setupController(controller: Controller, model: unknown) {
            controller.set('model', `own ${(model as Post).id}`);
          }
        }
      );

      await this.visit('/post/1');
      this.assertText('app:1:own 1');
      let element = this.element!.querySelector('#post');

      await this.visit('/post/2');
      // the same route with another model
      this.assertText('app:2:own 2');
      assert.strictEqual(this.element!.querySelector('#post'), element, 'the element is the same');
    }

    async ['@test rendering a route template does not run the setter of the `model` of its controller'](
      assert: QUnit['assert']
    ) {
      let written: object[] = [];
      this.add('route:post', PostRoute);
      class PostController extends Controller {
        @tracked post: Post | undefined;

        get model() {
          return this.post?.id;
        }

        set model(value: unknown) {
          written.push(this);
          this.post = value as Post;
        }
      }
      this.add('controller:post', PostController);

      await this.visit('/post/1');
      this.assertText('app:1:1');

      await this.visit('/post/2');
      // the same route with another model
      this.assertText('app:2:2');

      let controller = this.applicationInstance!.lookup('controller:post');
      assert.ok(written.length > 0, 'the route sets the model of its controller');
      assert.strictEqual(
        written.filter((target) => target !== controller).length,
        0,
        'the setter runs with the controller as `this`'
      );
    }
  }
);
