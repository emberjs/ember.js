/**
 * When a `<LinkTo>` computes its href (compat, GXT_MODE).
 *
 * Glimmer keeps the value of the link's `href={{this.href}}` until a tag the
 * computation consumed changes: an argument, the router's `currentState`, a
 * property of a model the route serializes. The router generates a URL from
 * the routes it has entered, also in the middle of a transition, so when the
 * href is computed shows: a link that takes a dynamic segment from the current
 * route keeps its href in a loading substate below a parent whose segment
 * changed, and gets the new one when the transition completes.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { moduleFor, ApplicationTestCase, runLoopSettled, runTask } from 'internal-test-helpers';
import Controller from '@ember/controller';
import NoneLocation from '@ember/routing/none-location';
import Route from '@ember/routing/route';
import type RouterService from '@ember/routing/router-service';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';

class Post {
  @tracked id: string;

  constructor(id: string) {
    this.id = id;
  }
}

class ApplicationController extends Controller {
  @tracked count = 0;
  @tracked post = new Post('1');
}

// The URLs the router generated, as its location formats each of them.
let generated: string[] = [];

moduleFor(
  'GXT compat: when a LinkTo computes its href',
  class extends ApplicationTestCase {
    constructor(assert: QUnit['assert']) {
      super(assert);

      generated = [];
      this.add(
        'location:recording',
        class extends NoneLocation {
          formatURL(url: string) {
            generated.push(url);
            return super.formatURL(url);
          }
        }
      );
      this.add('controller:application', ApplicationController);
      this.router.map(function (this: any) {
        this.route('post', { path: '/post/:post_id' });
        this.route('p', { path: '/p/:p_id' }, function (this: any) {
          this.route('m');
          this.route('n');
        });
      });
    }

    get routerOptions() {
      return { location: 'recording' };
    }

    get applicationController(): ApplicationController {
      return this.applicationInstance!.lookup('controller:application') as ApplicationController;
    }

    href(id: string): string | null {
      return this.element!.querySelector(`[id="${id}"]`)!.getAttribute('href');
    }

    // Waits until the run loops and the timers a transition schedules are done.
    async settled() {
      for (let turn = 0; turn < 3; turn++) {
        await runLoopSettled();
        await new Promise((done) => setTimeout(done, 0));
      }
    }

    async ['@test a change the href did not read generates no URL'](assert: QUnit['assert']) {
      this.add(
        'template:application',
        precompileTemplate(
          '<LinkTo @route="post" @model={{this.post}} id="post-link">post</LinkTo>[{{this.count}}]{{outlet}}'
        )
      );

      await this.visit('/');
      assert.strictEqual(this.href('post-link'), '/post/1');

      generated = [];
      runTask(() => this.applicationController.count++);
      this.assertText('post[1]');
      assert.deepEqual(generated, [], 'for a tracked value the link does not read');
      assert.strictEqual(this.href('post-link'), '/post/1');
    }

    async ['@test a change the href read generates the URL again'](assert: QUnit['assert']) {
      this.add(
        'template:application',
        precompileTemplate(
          '<LinkTo @route="post" @model={{this.post}} id="post-link">post</LinkTo>{{outlet}}'
        )
      );

      await this.visit('/');
      assert.strictEqual(this.href('post-link'), '/post/1');

      runTask(() => (this.applicationController.post.id = '2'));
      assert.strictEqual(this.href('post-link'), '/post/2', 'a property the route serializes');

      runTask(() => (this.applicationController.post = new Post('3')));
      assert.strictEqual(this.href('post-link'), '/post/3', 'another model');
    }

    async ['@test a link without a model keeps its href in a loading substate below a changed dynamic segment'](
      assert: QUnit['assert']
    ) {
      let finishLoading!: (model: object) => void;
      let loading = new Promise<object>((resolve) => (finishLoading = resolve));

      this.add('template:application', precompileTemplate('{{outlet}}'));
      this.add(
        'template:p',
        precompileTemplate(
          '<LinkTo @route="p.m" id="m-link">m</LinkTo><LinkTo @route="p.n" id="n-link">n</LinkTo>[{{@model.p_id}}]{{outlet}}'
        )
      );
      this.add('template:p.m', precompileTemplate('m'));
      this.add('template:p.n', precompileTemplate('n'));
      this.add('template:p.loading', precompileTemplate('loading'));
      this.add(
        'route:p',
        class extends Route {
          model(params: { p_id: string }) {
            return { p_id: params.p_id };
          }
        }
      );
      this.add(
        'route:p.n',
        class extends Route {
          model() {
            return loading;
          }
        }
      );

      await this.visit('/p/1/m');
      this.assertText('mn[1]m');
      assert.strictEqual(this.href('m-link'), '/p/1/m');
      assert.strictEqual(this.href('n-link'), '/p/1/n');

      let router = this.applicationInstance!.lookup('service:router') as RouterService;
      let transition = router.transitionTo('p.n', '2');
      await this.settled();

      // the parent has its new model, the child is loading
      this.assertText('mn[2]loading');
      assert.strictEqual(router.currentURL, '/p/1/m', 'the URL of the route before');
      assert.strictEqual(this.href('m-link'), '/p/1/m', 'the href before, while the child loads');
      assert.strictEqual(this.href('n-link'), '/p/1/n', 'the href before, while the child loads');

      finishLoading({});
      await transition;
      await this.settled();

      this.assertText('mn[2]n');
      assert.strictEqual(router.currentURL, '/p/2/n');
      assert.strictEqual(
        this.href('m-link'),
        '/p/2/m',
        'the new href when the transition completes'
      );
      assert.strictEqual(
        this.href('n-link'),
        '/p/2/n',
        'the new href when the transition completes'
      );
    }
  }
);
