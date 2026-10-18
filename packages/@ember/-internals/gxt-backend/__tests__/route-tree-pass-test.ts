/**
 * The modifiers of a route tree rendered by the compat outlets (GXT_MODE).
 *
 * Glimmer renders the route tree in one pass and installs its modifiers when
 * the pass commits: a modifier on an element of a route's template finds the
 * content of its element in the document, the routes below it included, and
 * the modifiers are installed in the order their elements close.
 *
 * The tests state what the compat outlets do. Where that is not what the
 * Glimmer VM does (checked on the classic test page), it is compat's own:
 *
 * - its order: the modifiers of a root rendered during a route render are
 *   installed when that root has rendered (the VM installs them after those
 *   of the route tree);
 * - a compat tolerance: after the install or the creation of a modifier
 *   threw, the other modifiers are installed and the routes stay rendered
 *   (the VM installs none of the others, and the level whose modifier could
 *   not be created is missing).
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
import templateOnly from '@ember/component/template-only';
import Controller from '@ember/controller';
import { captureRenderTree } from '@ember/debug';
import { element } from '@ember/helper';
import { renderComponent } from '@ember/renderer';
import Route from '@ember/routing/route';
import type RouterService from '@ember/routing/router-service';
import { precompileTemplate } from '@ember/template-compilation';
import type { CapturedRenderNode } from '@glimmer/interfaces';
import { modifierCapabilities, setModifierManager } from '@glimmer/manager';
import { tracked } from '@glimmer/tracking';

// A modifier that throws when its manager creates it or installs it.
function failingModifier(at: 'create' | 'install'): object {
  let fail = (step: string) => {
    if (step === at) throw new Error('the install failed');
  };
  return setModifierManager(
    () => ({
      capabilities: modifierCapabilities('3.22'),
      createModifier() {
        fail('create');
        return {};
      },
      installModifier() {
        fail('install');
      },
      updateModifier() {},
      destroyModifier() {},
    }),
    function boom() {}
  );
}

// The nodes as `name`, a modifier as `modifier:name`.
function shape(nodes: CapturedRenderNode[]): string[] {
  return nodes.map((node) => (node.type === 'component' ? node.name : `${node.type}:${node.name}`));
}

moduleFor(
  'GXT compat: the route tree renders in one pass',
  class extends ApplicationTestCase {
    log: string[] = [];
    seen: object;

    constructor(assert: QUnit['assert']) {
      super(assert);

      let log = this.log;
      this.router.map(function (this: any) {
        this.route('a', function (this: any) {
          this.route('b');
        });
        this.route('x');
      });
      this.seen = defineSimpleModifier((element: Element, [name]: [string]) => {
        log.push(`${name} ${element.isConnected ? 'in' : 'out'} [${element.textContent}]`);
        return () => log.push(`${name} removed`);
      });
      this.add('modifier:seen', this.seen);
      this.add(
        'template:application',
        precompileTemplate(
          '<div id="app" {{seen "app"}}>app:{{outlet}}</div><i {{seen "after"}}></i>'
        )
      );
      this.add(
        'template:a',
        precompileTemplate('<p {{seen "before"}}>-</p><div id="a" {{seen "a"}}>a:{{outlet}}</div>')
      );
      this.add('template:a.b', precompileTemplate('<i {{seen "b"}}>b</i>'));
      this.add('template:x', precompileTemplate('<i {{seen "x"}}>x</i>'));
    }

    // Waits until the run loops and the timers a transition schedules are done.
    async settled() {
      for (let turn = 0; turn < 3; turn++) {
        await runLoopSettled();
        await new Promise((done) => setTimeout(done, 0));
      }
    }

    async ['@test a modifier of a route finds the routes below it in its element'](
      assert: QUnit['assert']
    ) {
      await this.visit('/a/b');

      this.assertText('app:-a:b');
      assert.deepEqual(
        this.log,
        ['before in [-]', 'b in [b]', 'a in [a:b]', 'app in [app:-a:b]', 'after in []'],
        'the modifiers are installed once the tree is in the document, in the order their elements close'
      );
    }

    async ['@test a modifier of a route finds a loading substate below it in its element'](
      assert: QUnit['assert']
    ) {
      let finishLoading!: (model: object) => void;
      let loading = new Promise<object>((resolve) => (finishLoading = resolve));

      this.add(
        'route:a.b',
        class extends Route {
          model() {
            return loading;
          }
        }
      );
      this.add('template:a.loading', precompileTemplate('<i {{seen "loading"}}>loading</i>'));

      let visit = this.visit('/a/b');
      await this.settled();

      this.assertText('app:-a:loading');
      assert.deepEqual(
        this.log,
        [
          'before in [-]',
          'loading in [loading]',
          'a in [a:loading]',
          'app in [app:-a:loading]',
          'after in []',
        ],
        'the substate is rendered when the modifiers of the routes above it are installed'
      );

      finishLoading({});
      await visit;
      await this.settled();

      this.assertText('app:-a:b');
      assert.deepEqual(
        this.log.slice(5),
        ['b in [b]', 'loading removed'],
        'the routes above the substate keep their modifiers'
      );
    }

    async ['@test a modifier of a route that is entered finds the routes below it in its element'](
      assert: QUnit['assert']
    ) {
      await this.visit('/x');
      assert.deepEqual(this.log, ['x in [x]', 'app in [app:x]', 'after in []']);

      await this.visit('/a/b');

      this.assertText('app:-a:b');
      assert.deepEqual(
        this.log.slice(3),
        ['before in [-]', 'b in [b]', 'a in [a:b]', 'x removed'],
        'the modifiers of the routes that are entered are installed once they are all rendered'
      );
    }

    async ['@test a modifier of a route is updated and destroyed as one installed with its element'](
      assert: QUnit['assert']
    ) {
      let log = this.log;
      let clicks = 0;

      class AController extends Controller {
        @tracked label = 'one';

        count = () => {
          clicks++;
        };
      }
      this.add('controller:a', AController);
      this.add(
        'modifier:labelled',
        defineSimpleModifier((element: Element, [label]: [string]) => {
          log.push(`labelled ${label} [${element.textContent}]`);
          return () => log.push(`unlabelled ${label}`);
        })
      );
      this.add(
        'template:a',
        precompileTemplate(
          '<button id="a" {{labelled this.label}} {{on "click" this.count}}>a:{{outlet}}</button>'
        )
      );

      await this.visit('/a/b');
      assert.deepEqual(log, ['b in [b]', 'labelled one [a:b]', 'app in [app:a:b]', 'after in []']);

      let controller = this.applicationInstance!.lookup('controller:a') as AController;
      runTask(() => (controller.label = 'two'));
      assert.deepEqual(
        log.slice(4),
        ['unlabelled one', 'labelled two [a:b]'],
        'the modifier is updated when its argument changes'
      );

      (this.element!.querySelector('#a') as HTMLElement).click();
      assert.strictEqual(clicks, 1, 'the listener of `on` is installed');

      let router = this.applicationInstance!.lookup('service:router') as RouterService;
      await router.transitionTo('x');
      await this.settled();

      this.assertText('app:x');
      assert.deepEqual(
        log.slice(6),
        ['x in [x]', 'b removed', 'unlabelled two'],
        'the modifier is destroyed with its route'
      );
    }

    async ['@test the modifiers of the elements a component builds are installed with the others, in order'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      this.add(
        'component:x-classic',
        setComponentTemplate(precompileTemplate('[{{yield}}]'), class extends Component {})
      );
      this.add(
        'template:x',
        precompileTemplate(
          '<span {{seen "first"}}></span><XClassic {{seen "classic"}} /><LinkTo @route="x" {{seen "link"}}>to-x</LinkTo><i {{seen "last"}}></i>'
        )
      );

      await this.visit('/x');

      this.assertText('app:[]to-x');
      assert.deepEqual(this.log, [
        'first in []',
        'classic in [[]]',
        'link in [to-x]',
        'last in []',
        'app in [app:[]to-x]',
        'after in []',
      ]);
    }

    async ['@test a modifier of a component around an outlet finds the route below in its element'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      this.add(
        'component:x-classic',
        setComponentTemplate(precompileTemplate('[{{yield}}]'), class extends Component {})
      );
      this.add(
        'template:a',
        precompileTemplate('<XClassic {{seen "classic"}}>a:{{outlet}}</XClassic>')
      );

      await this.visit('/a/b');

      this.assertText('app:[a:b]');
      assert.deepEqual(this.log, [
        'b in [b]',
        'classic in [[a:b]]',
        'app in [app:[a:b]]',
        'after in []',
      ]);
    }

    async ['@test the modifiers of a component invocation are installed before the own ones of its element'](
      assert: QUnit['assert']
    ) {
      let seen = this.seen;
      this.add(
        'component:box-it',
        setComponentTemplate(
          precompileTemplate('<div ...attributes {{seen "own"}}>box</div>', {
            strictMode: true,
            scope: () => ({ seen }),
          }),
          templateOnly()
        )
      );
      this.add(
        'template:x',
        precompileTemplate('<BoxIt {{seen "forwarded"}} /><i {{seen "last"}}></i>')
      );

      await this.visit('/x');

      this.assertText('app:box');
      assert.deepEqual(this.log, [
        'forwarded in [box]',
        'own in [box]',
        'last in []',
        'app in [app:box]',
        'after in []',
      ]);
    }

    async ['@test a modifier of an element of the `element` helper is installed with the others'](
      assert: QUnit['assert']
    ) {
      let seen = this.seen;
      this.add(
        'template:x',
        precompileTemplate(
          '{{#let (element "section") as |Tag|}}<Tag {{seen "section"}}>e</Tag>{{/let}}<i {{seen "last"}}></i>',
          { strictMode: true, scope: () => ({ element, seen }) }
        )
      );

      await this.visit('/x');

      this.assertText('app:e');
      assert.deepEqual(this.log, ['section in [e]', 'last in []', 'app in [app:e]', 'after in []']);
    }

    async ['@test an outlet in a block that opens later renders the route below, with its modifiers'](
      assert: QUnit['assert']
    ) {
      class AController extends Controller {
        @tracked open = false;
      }
      this.add('controller:a', AController);
      this.add(
        'template:a',
        precompileTemplate('<div id="a" {{seen "a"}}>a:{{#if this.open}}{{outlet}}{{/if}}</div>')
      );

      await this.visit('/a/b');
      this.assertText('app:a:');
      assert.deepEqual(this.log, ['a in [a:]', 'app in [app:a:]', 'after in []']);

      let controller = this.applicationInstance!.lookup('controller:a') as AController;
      runTask(() => (controller.open = true));

      this.assertText('app:a:b');
      assert.deepEqual(this.log.slice(3), ['b in [b]'], 'the modifier of the route below');
    }

    async ['@test a root rendered during a route render installs its modifiers when it has rendered'](
      assert: QUnit['assert']
    ) {
      let log = this.log;
      let marked = defineSimpleModifier((_element: Element, [name]: [string]) => {
        log.push(name);
      });
      let Foo = setComponentTemplate(precompileTemplate('foo'), templateOnly());
      let Root = setComponentTemplate(
        precompileTemplate('<div {{marked "root"}}>r</div><Foo />', {
          strictMode: true,
          scope: () => ({ marked, Foo }),
        }),
        templateOnly()
      );
      let target = document.createElement('div');
      document.querySelector('#qunit-fixture')!.append(target);
      let result: { destroy(): void } | undefined;
      let renderRoot = () => {
        if (result === undefined) {
          result = renderComponent(Root, { owner: this.applicationInstance!, into: target });
          log.push('rendered');
        }
      };
      this.add(
        'helper:render-root',
        class extends Helper {
          compute() {
            renderRoot();
            return '';
          }
        }
      );
      this.add('template:x', precompileTemplate('<i {{seen "x"}}>x</i>{{render-root}}'));

      await this.visit('/x');

      try {
        assert.strictEqual(target.textContent, 'rfoo');
        assert.deepEqual(
          log,
          ['root', 'rendered', 'x in [x]', 'app in [app:x]', 'after in []'],
          'the modifier of the root is installed when the root has rendered'
        );
        let root = captureRenderTree(this.applicationInstance!).find((node) =>
          node.children.some((child) => child.type === 'modifier')
        );
        assert.deepEqual(
          shape(root?.children ?? []),
          ['modifier:marked', 'Foo'],
          'its node in the debug render tree is before the nodes of what follows its element'
        );
      } finally {
        result?.destroy();
        target.remove();
      }
    }

    // A modifier in the template of `a.b` fails when it is created or
    // installed, on the first visit (the application's render commits) or on a
    // transition (the render of the level commits).
    async installFails(at: 'create' | 'install', first: boolean) {
      let assert = this.assert;
      let log = this.log;
      let errors: string[] = [];
      let renders = 0;

      this.add('modifier:boom', failingModifier(at));
      this.add(
        'helper:count',
        class extends Helper {
          compute() {
            renders++;
            return '';
          }
        }
      );
      this.add(
        'route:a.b',
        class extends Route {
          model() {
            return {};
          }
        }
      );
      this.add(
        'template:a.b',
        precompileTemplate('<i {{boom}}>b</i><u {{seen "u"}}></u>{{count}}')
      );

      if (!first) {
        await this.visit('/x');
        log.length = 0;
      }

      // The error of a run loop, as an application's `Ember.onerror` gets it.
      setOnerror((error: Error) => errors.push(error.message));
      try {
        await this.visit('/a/b');
      } catch (error) {
        errors.push(`thrown: ${(error as Error).message}`);
      } finally {
        setOnerror(undefined);
      }

      assert.deepEqual(errors, ['the install failed'], 'the error is reported once');
      this.assertText('app:-a:b');
      assert.deepEqual(
        log.filter((line) => !line.startsWith('x ')),
        first
          ? ['before in [-]', 'u in []', 'a in [a:b]', 'app in [app:-a:b]', 'after in []']
          : ['before in [-]', 'u in []', 'a in [a:b]'],
        'the other modifiers are installed'
      );
      assert.strictEqual(renders, 1, 'the route is rendered once');

      let installed = log.length;
      let router = this.applicationInstance!.lookup('service:router') as RouterService;
      await router.refresh('a.b');
      await this.settled();

      this.assertText('app:-a:b');
      assert.strictEqual(renders, 1, 'the route stays rendered when it is set up again');
      assert.deepEqual(log.slice(installed), [], 'and so do its modifiers');

      await this.visit('/x');

      this.assertText('app:x');
      assert.deepEqual(
        log
          .slice(installed)
          .filter((line) => line.endsWith(' removed') && !line.startsWith('x '))
          .sort(),
        ['a removed', 'before removed', 'u removed'],
        'the modifiers that were installed are destroyed with their routes'
      );
    }

    async ['@test what the install of a modifier throws on the first visit is reported, and the routes stay rendered']() {
      await this.installFails('install', true);
    }

    async ['@test what the creation of a modifier throws on the first visit is reported, and the routes stay rendered']() {
      await this.installFails('create', true);
    }

    async ['@test what the install of a modifier throws on a transition is reported, and the routes stay rendered']() {
      await this.installFails('install', false);
    }

    async ['@test what the creation of a modifier throws on a transition is reported, and the routes stay rendered']() {
      await this.installFails('create', false);
    }

    async ['@test the insert hooks of the components of a route tree run before its modifiers are installed'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let log = this.log;
      this.add(
        'component:x-hook',
        setComponentTemplate(
          precompileTemplate('<u {{seen "inner"}}></u>'),
          class extends Component {
            didInsertElement() {
              log.push('hook');
              return this;
            }
          }
        )
      );
      this.add('template:a.b', precompileTemplate('<XHook /><i {{seen "b"}}>b</i>'));

      await this.visit('/x');
      log.length = 0;
      await this.visit('/a/b');

      this.assertText('app:-a:b');
      assert.deepEqual(
        log,
        ['hook', 'before in [-]', 'inner in []', 'b in [b]', 'a in [a:b]', 'x removed'],
        'on a transition'
      );
    }

    async ['@test the insert hooks of the components of the first route tree run before its modifiers are installed'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let log = this.log;
      this.add(
        'component:x-hook',
        setComponentTemplate(
          precompileTemplate('<u {{seen "inner"}}></u>'),
          class extends Component {
            didInsertElement() {
              log.push('hook');
              return this;
            }
          }
        )
      );
      this.add('template:a.b', precompileTemplate('<XHook /><i {{seen "b"}}>b</i>'));

      await this.visit('/a/b');

      assert.deepEqual(log, [
        'hook',
        'before in [-]',
        'inner in []',
        'b in [b]',
        'a in [a:b]',
        'app in [app:-a:b]',
        'after in []',
      ]);
    }

    async ['@test what an install throws when an outlet connects outside of a render is reported'](
      assert: QUnit['assert']
    ) {
      let failing = false;
      this.add(
        'modifier:fragile',
        defineSimpleModifier(() => {
          if (failing) throw new Error('the install failed');
        })
      );
      this.add('template:a.b', precompileTemplate('<i {{fragile}}>b</i><u {{seen "u"}}></u>'));

      await this.visit('/a/b');
      this.assertText('app:-a:b');
      this.log.length = 0;

      // A custom element reports what its callback throws to the window.
      let errors: string[] = [];
      let outlet = this.element!.querySelector('#a ember-outlet')!;
      let parent = outlet.parentNode!;
      let onerror = window.onerror;
      window.onerror = (_message, _source, _line, _column, error) => {
        errors.push(String(error?.message));
        return true;
      };
      failing = true;
      try {
        outlet.remove();
        parent.append(outlet);
      } finally {
        failing = false;
        window.onerror = onerror;
      }

      assert.deepEqual(errors, ['the install failed'], 'the error is reported once');
      this.assertText('app:-a:b');
      assert.true(this.log.includes('u in []'), 'the other modifiers of the route are installed');
    }
  }
);
