/**
 * The route levels below the application template across transitions,
 * rendered by the compat outlets (GXT_MODE).
 *
 * Glimmer renders the template of a route that stays active once: a
 * transition below it replaces the content of its `{{outlet}}` and updates
 * what changed in the rest of it. What a route that is exited rendered is
 * destroyed: its helpers and modifiers, and its components.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  moduleFor,
  ApplicationTestCase,
  defineSimpleModifier,
  expectClassicComponentDeprecation,
  runLoopSettled,
  runTask,
} from 'internal-test-helpers';
import { setOnerror } from '@ember/-internals/error-handling';
import Component, { setComponentTemplate } from '@ember/component';
import Helper from '@ember/component/helper';
import Controller from '@ember/controller';
import Route from '@ember/routing/route';
import type RouterService from '@ember/routing/router-service';
import { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';

moduleFor(
  'GXT compat: the route levels across transitions',
  class extends ApplicationTestCase {
    constructor(assert: QUnit['assert']) {
      super(assert);

      this.router.map(function (this: any) {
        this.route('a', function (this: any) {
          this.route('b');
          this.route('c');
        });
        this.route('x');
      });
      this.add('template:application', precompileTemplate('app:{{outlet}}'));
      this.add('template:x', precompileTemplate('x'));
    }

    // Waits until the run loops and the timers a transition schedules are done.
    async settled() {
      for (let turn = 0; turn < 3; turn++) {
        await runLoopSettled();
        await new Promise((done) => setTimeout(done, 0));
      }
    }

    async ['@test a parent route keeps its elements, its helper and its modifier when its child route changes'](
      assert: QUnit['assert']
    ) {
      let created = 0;
      let seen: string[] = [];
      let log: string[] = [];

      class Nav extends Helper {
        @service router!: RouterService;

        id = ++created;

        compute() {
          seen.push(`#${this.id} ${this.router.currentRouteName}`);
          return this.router.currentRouteName;
        }
      }
      this.add('helper:nav', Nav);
      this.add(
        'modifier:logged',
        defineSimpleModifier((_element: Element, [name]: [string]) => {
          log.push(`inserted ${name}`);
          return () => log.push(`removed ${name}`);
        })
      );
      this.add(
        'template:a',
        precompileTemplate('<div id="a" {{logged "a"}}>[{{nav}}]{{outlet}}</div>')
      );
      this.add('template:a.b', precompileTemplate('b'));
      this.add('template:a.c', precompileTemplate('c'));

      await this.visit('/a/b');
      this.assertText('app:[a.b]b');
      let element = this.element!.querySelector('#a');

      await this.visit('/a/c');
      // another child route under the same parent
      this.assertText('app:[a.c]c');
      assert.strictEqual(this.element!.querySelector('#a'), element, 'the element is the same');
      assert.deepEqual(seen, ['#1 a.b', '#1 a.c'], 'the helper computes once for the transition');
      assert.strictEqual(created, 1, 'the helper is created once');
      assert.deepEqual(log, ['inserted a'], 'the modifier is installed once and stays');
    }

    async ['@test a parent route renders its new model in place when its child route changes too'](
      assert: QUnit['assert']
    ) {
      this.router.map(function (this: any) {
        this.route('post', { path: '/post/:id' }, function (this: any) {
          this.route('b');
          this.route('c');
        });
      });
      this.add(
        'route:post',
        class extends Route {
          model(params: { id: string }) {
            return { id: params.id };
          }
        }
      );
      this.add(
        'template:post',
        precompileTemplate('<p id="post">{{@model.id}}:{{this.model.id}}</p>{{outlet}}')
      );
      this.add('template:post.b', precompileTemplate('b'));
      this.add('template:post.c', precompileTemplate('c'));

      await this.visit('/post/1/b');
      this.assertText('app:1:1b');
      let element = this.element!.querySelector('#post');

      await this.visit('/post/2/c');
      this.assertText('app:2:2c');
      assert.strictEqual(this.element!.querySelector('#post'), element, 'the element is the same');

      await this.visit('/post/3/c');
      // only the model of the parent route changes
      this.assertText('app:3:3c');
      assert.strictEqual(this.element!.querySelector('#post'), element, 'the element is the same');
    }

    async ['@test the modifiers of a route that is exited are destroyed'](assert: QUnit['assert']) {
      let log: string[] = [];

      this.add(
        'modifier:logged',
        defineSimpleModifier((_element: Element, [name]: [string]) => {
          log.push(`inserted ${name}`);
          return () => log.push(`removed ${name}`);
        })
      );
      this.add('template:a', precompileTemplate('<p {{logged "a"}}>a</p>{{outlet}}'));
      this.add('template:a.b', precompileTemplate('<i {{logged "b"}}>b</i>'));
      this.add('template:a.c', precompileTemplate('<i {{logged "c"}}>c</i>'));

      await this.visit('/a/b');
      this.assertText('app:ab');
      assert.deepEqual(log, ['inserted a', 'inserted b'], 'the first render');

      log.length = 0;
      await this.visit('/a/c');
      this.assertText('app:ac');
      assert.deepEqual(
        log,
        ['inserted c', 'removed b'],
        'the child route is exited, after the next one rendered'
      );

      log.length = 0;
      await this.visit('/x');
      this.assertText('app:x');
      assert.deepEqual(
        log,
        ['removed a', 'removed c'],
        'the parent route and its child route are exited'
      );
    }

    async ['@test a helper of a route that is exited is destroyed and computes no more'](
      assert: QUnit['assert']
    ) {
      class State {
        @tracked value = 1;
      }
      let state = new State();
      let computed = 0;
      let destroyed = 0;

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
      this.add('template:a', precompileTemplate('a:{{outlet}}'));
      this.add('template:a.b', precompileTemplate('[{{seen}}]'));
      this.add('template:a.c', precompileTemplate('c'));

      await this.visit('/a/b');
      this.assertText('app:a:[1]');
      assert.strictEqual(computed, 1, 'once for the first render');

      await this.visit('/a/c');
      this.assertText('app:a:c');
      assert.strictEqual(destroyed, 1, 'the helper is destroyed with its route');

      runTask(() => {
        state.value = 2;
      });
      assert.strictEqual(computed, 1, 'it does not compute for a change after its route is exited');
    }

    async ['@test a component of a route that is exited is destroyed, and one of its parent route stays'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let created = 0;
      let log: string[] = [];

      class XTag extends Component {
        declare label: string;

        serial = ++created;

        willDestroyElement() {
          let where = this.element?.isConnected ? 'in the document' : 'removed';
          log.push(`willDestroyElement ${this.label} ${where}`);
          return this;
        }

        willDestroy() {
          log.push(`willDestroy ${this.label}`);
          super.willDestroy();
        }
      }
      setComponentTemplate(precompileTemplate('{{this.serial}}={{this.label}}'), XTag);

      this.add('component:x-tag', XTag);
      this.add('template:a', precompileTemplate('{{x-tag label="a"}}|{{outlet}}'));
      this.add('template:a.b', precompileTemplate('{{x-tag label="b"}}'));
      this.add('template:a.c', precompileTemplate('{{x-tag label="c"}}'));

      await this.visit('/a/b');
      this.assertText('app:1=a|2=b');

      await this.visit('/a/c');
      // a new instance for the new route, beside the instance of the parent route
      this.assertText('app:1=a|3=c');
      assert.deepEqual(
        log,
        ['willDestroyElement b in the document', 'willDestroy b'],
        'the component of the child route is destroyed'
      );

      log.length = 0;
      await this.visit('/x');
      this.assertText('app:x');
      assert.deepEqual(
        log,
        [
          'willDestroyElement a in the document',
          'willDestroyElement c in the document',
          'willDestroy a',
          'willDestroy c',
        ],
        'the components of both routes are destroyed, the parent route first'
      );
    }

    async ['@test an outlet that the new model of its route reveals renders the level below that route']() {
      this.router.map(function (this: any) {
        this.route('post', { path: '/post/:id' }, function (this: any) {
          this.route('b');
          this.route('c');
        });
      });
      this.add(
        'route:post',
        class extends Route {
          model(params: { id: string }) {
            return { id: params.id, open: params.id !== '1' };
          }
        }
      );
      this.add(
        'template:post',
        precompileTemplate('<p>{{@model.id}}</p>{{#if @model.open}}[{{outlet}}]{{/if}}')
      );
      this.add('template:post.b', precompileTemplate('b'));
      this.add('template:post.c', precompileTemplate('c'));

      await this.visit('/post/1/b');
      this.assertText('app:1');

      await this.visit('/post/2/c');
      // the update of the route's template connects its outlet
      this.assertText('app:2[c]');

      await this.visit('/post/3/b');
      // that outlet follows the next transition
      this.assertText('app:3[b]');

      await this.visit('/post/1/c');
      this.assertText('app:1');

      await this.visit('/post/2/b');
      this.assertText('app:2[b]');
    }

    async ['@test closing a block around an outlet destroys what the outlet rendered, and opening it renders the route again'](
      assert: QUnit['assert']
    ) {
      class State {
        @tracked value = 1;
      }
      let state = new State();
      let computed = 0;
      let destroyed = 0;
      let log: string[] = [];

      class AController extends Controller {
        @tracked open = true;
      }
      this.add('controller:a', AController);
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
      this.add('template:a', precompileTemplate('a:{{#if this.open}}{{outlet}}{{/if}}'));
      this.add('template:a.b', precompileTemplate('<i {{logged "b"}}>[{{seen}}]</i>'));

      await this.visit('/a/b');
      this.assertText('app:a:[1]');
      let controller = this.applicationInstance!.lookup('controller:a') as AController;

      runTask(() => (controller.open = false));
      await this.settled();
      this.assertText('app:a:');
      assert.strictEqual(destroyed, 1, 'the helper of the route is destroyed');
      assert.deepEqual(log, ['inserted b', 'removed b'], 'the modifier of the route is destroyed');

      runTask(() => (state.value = 2));
      assert.strictEqual(computed, 1, 'the helper does not compute after the block closed');

      runTask(() => (controller.open = true));
      // the new outlet renders the level below its route
      this.assertText('app:a:[2]');
      assert.deepEqual(log, ['inserted b', 'removed b', 'inserted b'], 'the route renders anew');
    }

    async ['@test what the teardown of a route that is exited throws reaches the transition, and the next route renders'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let log: string[] = [];
      let errors: string[] = [];

      this.add(
        'component:foo-bar',
        class extends Component {
          destroy(): never {
            super.destroy();
            throw new Error('the teardown failed');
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
      this.add('template:a', precompileTemplate('a:{{outlet}}'));
      this.add('template:a.b', precompileTemplate('{{foo-bar}}<i {{logged "b"}}>b</i>'));
      this.add('template:a.c', precompileTemplate('<i {{logged "c"}}>c</i>'));

      await this.visit('/a/b');
      this.assertText('app:a:b');

      // The error of a run loop, as an application's `Ember.onerror` gets it.
      setOnerror((error: Error) => errors.push(error.message));
      try {
        await this.visit('/a/c');
      } finally {
        setOnerror(undefined);
      }
      assert.deepEqual(errors, ['the teardown failed'], 'the error is reported once');
      // the route that was exited is gone, and the next one is rendered
      this.assertText('app:a:c');
      assert.deepEqual(
        log,
        ['inserted b', 'inserted c', 'removed b'],
        'the modifier of the route that was exited is destroyed'
      );

      await this.visit('/x');
      this.assertText('app:x');
      assert.deepEqual(
        log,
        ['inserted b', 'inserted c', 'removed b', 'removed c'],
        'the next transition tears down what the route rendered'
      );
    }

    async ['@test a parent route stays rendered while a loading substate renders below it'](
      assert: QUnit['assert']
    ) {
      let finishLoading!: (model: object) => void;
      let loading = new Promise<object>((resolve) => (finishLoading = resolve));
      let log: string[] = [];

      this.add(
        'modifier:logged',
        defineSimpleModifier((_element: Element, [name]: [string]) => {
          log.push(`inserted ${name}`);
          return () => log.push(`removed ${name}`);
        })
      );
      this.add(
        'route:a.b',
        class extends Route {
          model() {
            return loading;
          }
        }
      );
      this.add('template:a', precompileTemplate('<div id="a" {{logged "a"}}>a:{{outlet}}</div>'));
      this.add('template:a.b', precompileTemplate('<i {{logged "b"}}>b</i>'));
      this.add('template:a.c', precompileTemplate('<i {{logged "c"}}>c</i>'));
      this.add('template:a.loading', precompileTemplate('<i {{logged "loading"}}>loading</i>'));

      await this.visit('/a/c');
      this.assertText('app:a:c');
      let element = this.element!.querySelector('#a');

      let router = this.applicationInstance!.lookup('service:router') as RouterService;
      let transition = router.transitionTo('a.b');
      await this.settled();

      this.assertText('app:a:loading');
      assert.strictEqual(this.element!.querySelector('#a'), element, 'the element is the same');

      finishLoading({});
      await transition;
      await this.settled();

      this.assertText('app:a:b');
      assert.strictEqual(this.element!.querySelector('#a'), element, 'the element is the same');
      assert.deepEqual(
        log,
        [
          'inserted c',
          'inserted a',
          'inserted loading',
          'removed c',
          'inserted b',
          'removed loading',
        ],
        'each level below is rendered once and destroyed once'
      );
    }

    async ['@test a route that is entered again renders anew, and what it rendered before is destroyed once'](
      assert: QUnit['assert']
    ) {
      let created = 0;
      let destroyed: string[] = [];
      let log: string[] = [];

      this.add(
        'helper:seen',
        class extends Helper {
          id = ++created;

          compute() {
            return `#${this.id}`;
          }

          willDestroy() {
            destroyed.push(`#${this.id}`);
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
      this.add('template:a', precompileTemplate('a:{{outlet}}'));
      this.add('template:a.b', precompileTemplate('<i {{logged "b"}}>[{{seen}}]</i>'));
      this.add('template:a.c', precompileTemplate('c'));

      await this.visit('/a/b');
      this.assertText('app:a:[#1]');

      await this.visit('/a/c');
      this.assertText('app:a:c');
      assert.deepEqual(destroyed, ['#1'], 'the helper is destroyed with its route');

      await this.visit('/a/b');
      this.assertText('app:a:[#2]');
      assert.deepEqual(destroyed, ['#1'], 'nothing else is destroyed');
      assert.deepEqual(log, ['inserted b', 'removed b', 'inserted b'], 'the modifier is new');

      await this.visit('/x');
      assert.deepEqual(destroyed, ['#1', '#2'], 'each helper is destroyed once');
      assert.deepEqual(
        log,
        ['inserted b', 'removed b', 'inserted b', 'removed b'],
        'each modifier is destroyed once'
      );
    }
  }
);

moduleFor(
  'GXT compat: the route levels of an application without a template',
  class extends ApplicationTestCase {
    async ['@test what a route rendered is destroyed when another route replaces it'](
      assert: QUnit['assert']
    ) {
      class State {
        @tracked value = 1;
      }
      let state = new State();
      let computed = 0;
      let destroyed = 0;
      let log: string[] = [];

      this.router.map(function (this: any) {
        this.route('one');
        this.route('two');
      });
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
      this.add('template:one', precompileTemplate('<i {{logged "one"}}>[{{seen}}]</i>'));
      this.add('template:two', precompileTemplate('<i {{logged "two"}}>two</i>'));

      await this.visit('/one');
      this.assertText('[1]');

      await this.visit('/two');
      this.assertText('two');
      assert.strictEqual(destroyed, 1, 'the helper of the first route is destroyed');
      assert.deepEqual(log, ['inserted one', 'inserted two', 'removed one'], 'and its modifier');

      runTask(() => (state.value = 2));
      assert.strictEqual(computed, 1, 'the helper computes no more');
    }
  }
);
