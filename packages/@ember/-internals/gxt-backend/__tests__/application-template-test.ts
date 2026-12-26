/**
 * The application template across transitions, rendered by the compat outlets
 * (GXT_MODE).
 *
 * Glimmer renders the template of a route that stays active once: a
 * transition below it replaces the content of its `{{outlet}}` and updates
 * what changed in the rest of it. The helpers of the template are created
 * once and compute again when what they read changed, once for a change; its
 * elements and their modifiers stay.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  moduleFor,
  ApplicationTestCase,
  defineSimpleModifier,
  expectClassicComponentDeprecation,
  runTask,
} from 'internal-test-helpers';
import Component, { setComponentTemplate } from '@ember/component';
import Helper from '@ember/component/helper';
import type RouterService from '@ember/routing/router-service';
import { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';

moduleFor(
  'GXT compat: the application template across transitions',
  class extends ApplicationTestCase {
    async ['@test a helper that reads the router service computes once for a transition'](
      assert: QUnit['assert']
    ) {
      let created = 0;
      let seen: string[] = [];

      class Nav extends Helper {
        @service router!: RouterService;

        id = ++created;

        compute() {
          seen.push(`#${this.id} ${this.router.currentRouteName} ${this.router.currentURL}`);
          return this.router.currentRouteName;
        }
      }
      this.add('helper:nav', Nav);
      this.add('template:application', precompileTemplate('[{{nav}}]{{outlet}}'));
      this.add('template:a', precompileTemplate('a:{{outlet}}'));
      this.add('template:a.b', precompileTemplate('b'));
      this.add('template:a.c', precompileTemplate('c'));
      this.add('template:x', precompileTemplate('x'));
      this.router.map(function (this: any) {
        this.route('a', function (this: any) {
          this.route('b');
          this.route('c');
        });
        this.route('x');
      });

      await this.visit('/a/b');
      this.assertText('[a.b]a:b');
      assert.deepEqual(seen, ['#1 a.b /a/b'], 'once for the first render');

      await this.visit('/a/c');
      // another child route under the same parent
      this.assertText('[a.c]a:c');
      assert.deepEqual(seen, ['#1 a.b /a/b', '#1 a.c /a/c'], 'once for a sibling route');

      await this.visit('/x');
      // another route at the top
      this.assertText('[x]x');
      assert.deepEqual(
        seen,
        ['#1 a.b /a/b', '#1 a.c /a/c', '#1 x /x'],
        'once for a route at the top, in the same helper instance'
      );
      assert.strictEqual(created, 1, 'the helper is created once');
    }

    async ['@test a helper that reads two tracked values computes once when both change'](
      assert: QUnit['assert']
    ) {
      class State {
        @tracked first = 1;
        @tracked second = 1;
      }
      let state = new State();
      let computed = 0;

      this.add(
        'helper:sum',
        class extends Helper {
          compute() {
            computed++;
            return state.first + state.second;
          }
        }
      );
      this.add('template:application', precompileTemplate('{{sum}}:{{outlet}}'));
      this.add('template:index', precompileTemplate('index'));
      this.add('template:x', precompileTemplate('x'));
      this.router.map(function (this: any) {
        this.route('x');
      });

      await this.visit('/');
      this.assertText('2:index');
      assert.strictEqual(computed, 1, 'once for the first render');

      runTask(() => {
        state.first = 2;
        state.second = 3;
      });
      // both values changed in one run loop
      this.assertText('5:index');
      assert.strictEqual(computed, 2, 'once for the two changes');

      await this.visit('/x');
      // a transition changes nothing the helper read
      this.assertText('5:x');
      assert.strictEqual(computed, 2, 'not for a transition');
    }

    async ['@test the elements and modifiers of the application template stay through a transition'](
      assert: QUnit['assert']
    ) {
      let log: string[] = [];

      this.add(
        'modifier:logged',
        defineSimpleModifier((_element: Element, [name]: [string]) => {
          log.push(`inserted ${name}`);
          return () => log.push(`removed ${name}`);
        })
      );
      this.add(
        'template:application',
        precompileTemplate('<div id="app" {{logged "application"}}>app:{{outlet}}</div>')
      );
      this.add('template:a', precompileTemplate('<p {{logged "a"}}>a</p>'));
      this.add('template:x', precompileTemplate('<p {{logged "x"}}>x</p>'));
      this.router.map(function (this: any) {
        this.route('a');
        this.route('x');
      });

      await this.visit('/a');
      this.assertText('app:a');
      let element = this.element!.querySelector('#app');
      assert.deepEqual(log, ['inserted a', 'inserted application'], 'the first render');

      await this.visit('/x');
      this.assertText('app:x');
      assert.strictEqual(this.element!.querySelector('#app'), element, 'the element is the same');
      assert.deepEqual(
        log.filter((line) => line.endsWith(' application')),
        ['inserted application'],
        'its modifier is installed once'
      );
      assert.true(log.includes('inserted x'), 'the modifier of the new route is installed');
    }

    async ['@test a component of the application template keeps its instance beside one of its class in a child route'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let created = 0;

      class XTag extends Component {
        serial = ++created;
      }
      setComponentTemplate(precompileTemplate('{{this.serial}}={{this.label}}'), XTag);

      this.add('component:x-tag', XTag);
      this.add('template:application', precompileTemplate('{{x-tag label="app"}}|{{outlet}}'));
      this.add('template:a', precompileTemplate('{{x-tag label="a"}}'));
      this.add('template:x', precompileTemplate('{{x-tag label="x"}}'));
      this.router.map(function (this: any) {
        this.route('a');
        this.route('x');
      });

      await this.visit('/a');
      this.assertText('1=app|2=a');

      await this.visit('/x');
      let text = this.element!.textContent ?? '';
      assert.true(text.startsWith('1=app|'), `the application's component is the same: ${text}`);
      assert.true(text.endsWith('=x'), `the route's component has its own argument: ${text}`);
    }

    async ['@test a link of the application template keeps its route beside the links of a child route'](
      assert: QUnit['assert']
    ) {
      this.add(
        'template:application',
        precompileTemplate(
          '<LinkTo @route="a" id="app-a">A</LinkTo><LinkTo @route="x" id="app-x">X</LinkTo>|{{outlet}}'
        )
      );
      this.add('template:a', precompileTemplate('<LinkTo @route="x" id="a-x">to x</LinkTo>'));
      this.add('template:x', precompileTemplate('<LinkTo @route="x" id="x-x">here</LinkTo>'));
      this.router.map(function (this: any) {
        this.route('a');
        this.route('x');
      });

      let link = (id: string) => this.element!.querySelector(`[id="${id}"]`) as HTMLAnchorElement;

      await this.visit('/a');
      assert.strictEqual(link('app-a').getAttribute('href'), '/a', 'the first link');
      assert.true(link('app-a').classList.contains('active'), 'the first link is active');
      assert.strictEqual(link('a-x').getAttribute('href'), '/x', 'the link of the route');
      let first = link('app-a');

      await this.visit('/x');
      assert.strictEqual(link('app-a'), first, 'the first link is the same element');
      assert.strictEqual(
        link('app-a').getAttribute('href'),
        '/a',
        'the first link keeps its route'
      );
      assert.false(link('app-a').classList.contains('active'), 'the first link is not active');
      assert.strictEqual(link('app-x').getAttribute('href'), '/x', 'the second link');
      assert.true(link('app-x').classList.contains('active'), 'the second link is active');
      assert.strictEqual(link('x-x').getAttribute('href'), '/x', 'the link of the new route');
      assert.strictEqual(link('a-x'), null, 'the link of the route that was left is gone');
    }
  }
);
