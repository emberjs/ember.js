/**
 * Routes whose route manager provides its own wrapper (`getRouteWrapper()`,
 * RFC 1169), rendered by the compat outlets (GXT_MODE).
 *
 * Upstream's outlet invokes a level's wrapper with `@Component` (the route's
 * invokable), `@bucket`, `@context` (the route's model) and `@outlet` (the
 * next level). For a classic route the invokable renders the route's template
 * with the `@controller` the wrapper passes as `this`, and with none when the
 * wrapper passes none. These tests cover what the route-manager suite does
 * not: a new model on the same route, the template's `this`, and a route
 * without a template.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  moduleFor,
  ApplicationTestCase,
  defineSimpleModifier,
  runTask,
} from 'internal-test-helpers';
import { ClassicRouteManager } from '@ember/-internals/routing/route-managers/classic/manager';
import { setComponentTemplate } from '@ember/component';
import Helper from '@ember/component/helper';
import templateOnly from '@ember/component/template-only';
import Controller from '@ember/controller';
import { action, set } from '@ember/object';
import { setRouteManager } from '@ember/routing';
import Route from '@ember/routing/route';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';

const WrapOutlet = setComponentTemplate(
  precompileTemplate('wrap(<@Component @model={{@context}} @outlet={{@outlet}} />)', {
    strictMode: true,
  }),
  templateOnly()
);

class WrapperRouteManager extends ClassicRouteManager {
  getRouteWrapper(): object {
    return WrapOutlet;
  }
}

class WrappedRoute extends Route {}
setRouteManager((owner) => new WrapperRouteManager(owner), WrappedRoute);

// A wrapper that passes the route's controller, as the classic one does.
const WrapWithController = setComponentTemplate(
  precompileTemplate(
    'wrap({{#if @bucket.hasRenderState}}<@Component @model={{@context}} @controller={{@bucket.controller}} @outlet={{@outlet}} />{{/if}})',
    { strictMode: true }
  ),
  templateOnly()
);

class ControllerWrapperRouteManager extends ClassicRouteManager {
  getRouteWrapper(): object {
    return WrapWithController;
  }
}

class ControllerWrappedRoute extends Route {}
setRouteManager((owner) => new ControllerWrapperRouteManager(owner), ControllerWrappedRoute);

moduleFor(
  'GXT route manager wrappers',
  class extends ApplicationTestCase {
    async ['@test a wrapped route renders the new model of its dynamic segment']() {
      this.add(
        'route:post',
        class extends WrappedRoute {
          model({ id }: { id: string }) {
            return { id };
          }
        }
      );
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:post', precompileTemplate('post:{{@model.id}}'));
      this.router.map(function (this: any) {
        this.route('post', { path: '/post/:id' });
      });

      await this.visit('/post/1');
      this.assertText('app:wrap(post:1)');

      await this.visit('/post/2');
      // the wrapper received the new model
      this.assertText('app:wrap(post:2)');

      await this.visit('/post/1');
      // and the first one again
      this.assertText('app:wrap(post:1)');
    }

    async ['@test the `this` of a wrapped route template is the `@controller` its wrapper passes'](
      assert: any
    ) {
      class IndexController extends Controller {
        @tracked count = 0;
        name = 'a';

        @action
        bump() {
          this.count++;
        }
      }
      this.add('controller:index', IndexController);
      this.add('route:index', class extends ControllerWrappedRoute {});
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add(
        'template:index',
        precompileTemplate(
          '<button id="bump" {{on "click" this.bump}}>bump</button>{{this.name}}:{{this.count}}'
        )
      );

      await this.visit('/');
      this.assertText('app:wrap(bumpa:0)');

      runTask(() => (this.element!.querySelector('#bump') as HTMLButtonElement).click());
      // an action of the template updates the controller
      this.assertText('app:wrap(bumpa:1)');

      const controller = this.applicationInstance!.lookup('controller:index') as IndexController;
      assert.strictEqual(controller.count, 1, 'the action ran with the controller as this');

      runTask(() => set(controller, 'name', 'b'));
      // a controller property set with set() re-renders
      this.assertText('app:wrap(bumpb:1)');
    }

    async ['@test a wrapped route template has no `this` when its wrapper passes no `@controller`']() {
      this.add(
        'controller:index',
        class extends Controller {
          name = 'a';
        }
      );
      this.add('route:index', class extends WrappedRoute {});
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:index', precompileTemplate('[{{this.name}}]'));

      await this.visit('/');
      this.assertText('app:wrap([])');
    }

    async ['@test a wrapped route without a template renders the next level']() {
      this.add('route:parent', class extends WrappedRoute {});
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:parent.child', precompileTemplate('child'));
      this.router.map(function (this: any) {
        this.route('parent', function (this: any) {
          this.route('child');
        });
      });

      await this.visit('/parent/child');
      this.assertText('app:wrap(child)');

      await this.visit('/parent');
      // the child level tore down
      this.assertText('app:wrap()');
    }

    async ['@test a classic route template renders the next level with <@outlet />']() {
      this.add('template:application', precompileTemplate('app:<@outlet />'));
      this.add('template:index', precompileTemplate('index'));

      await this.visit('/');
      this.assertText('app:index');
    }

    async ['@test each outlet of a template renders the new model of a wrapped route']() {
      this.add(
        'route:post',
        class extends WrappedRoute {
          model({ id }: { id: string }) {
            return { id };
          }
        }
      );
      this.add('template:application', precompileTemplate('{{outlet}}|{{outlet}}'));
      this.add('template:post', precompileTemplate('post:{{@model.id}}'));
      this.router.map(function (this: any) {
        this.route('post', { path: '/post/:id' });
      });

      await this.visit('/post/1');
      this.assertText('wrap(post:1)|wrap(post:1)');

      await this.visit('/post/2');
      this.assertText('wrap(post:2)|wrap(post:2)');
    }

    async ['@test a modifier of a wrapped route finds the route below it in its element'](
      assert: QUnit['assert']
    ) {
      let seen: string[] = [];

      this.add('route:application', class extends WrappedRoute {});
      this.add(
        'modifier:seen',
        defineSimpleModifier((element: Element) => {
          seen.push(`${element.isConnected ? 'in' : 'out'} [${element.textContent}]`);
        })
      );
      this.add(
        'template:application',
        precompileTemplate('<div id="app" {{seen}}>app:{{outlet}}</div>')
      );
      this.add('template:b', precompileTemplate('b'));
      this.router.map(function (this: any) {
        this.route('b');
      });

      await this.visit('/b');

      this.assertText('wrap(app:b)');
      assert.deepEqual(seen, ['in [app:b]'], 'the route below is rendered when it is installed');
    }

    async ['@test what a route below a wrapped application route rendered is destroyed when the route is exited'](
      assert: QUnit['assert']
    ) {
      class State {
        @tracked value = 1;
      }
      let state = new State();
      let computed = 0;
      let destroyed = 0;
      let log: string[] = [];

      this.add('route:application', class extends WrappedRoute {});
      this.add(
        'helper:seen',
        class extends Helper {
          compute() {
            computed++;
            return state.value;
          }

          willDestroy() {
            destroyed++;
            super.willDestroy();
          }
        }
      );
      this.add(
        'modifier:logged',
        defineSimpleModifier((_element: Element, [name]: [string]) => {
          log.push(`inserted ${name}`);
          return () => log.push(`removed ${name}`);
        })
      );
      this.add(
        'template:application',
        precompileTemplate('<div id="app" {{logged "app"}}>app:{{outlet}}</div>')
      );
      this.add('template:b', precompileTemplate('<i {{logged "b"}}>[{{seen}}]</i>'));
      this.add('template:c', precompileTemplate('<i {{logged "c"}}>c</i>'));
      this.router.map(function (this: any) {
        this.route('b');
        this.route('c');
      });

      await this.visit('/b');
      this.assertText('wrap(app:[1])');
      let element = this.element!.querySelector('#app');

      await this.visit('/c');
      this.assertText('wrap(app:c)');
      assert.strictEqual(this.element!.querySelector('#app'), element, 'the application stays');
      assert.strictEqual(destroyed, 1, 'the helper of the route is destroyed');
      assert.deepEqual(
        log,
        ['inserted b', 'inserted app', 'inserted c', 'removed b'],
        'the modifier of the route is destroyed, and the application keeps its own'
      );

      runTask(() => (state.value = 2));
      assert.strictEqual(computed, 1, 'the helper computes no more');
    }
  }
);
