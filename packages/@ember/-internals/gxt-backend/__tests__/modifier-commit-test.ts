/**
 * Modifiers are installed when the render that created their element commits
 * (compat, GXT_MODE).
 *
 * Glimmer installs the modifiers of a render at its commit: a modifier finds
 * its element in the document, with its content, and the modifiers are
 * installed in the order their elements close. That holds for the first
 * render of a root and for what a later render adds (a block that opens, a
 * row of a list, another component).
 *
 * The tests state what the compat backend does. Where that is not what the
 * Glimmer VM does (checked on the classic test page), it is compat's own:
 *
 * - its order: the modifier of the body of an `{{#in-element}}` is installed
 *   after those around the block (the VM installs it where its element
 *   closes: `x, y, z, p`), and the modifiers of a block that opens later are
 *   installed before the insert hook of the block's component (the VM runs
 *   the hook first, as it does on a first render);
 * - a compat tolerance: after an install threw, the other modifiers of the
 *   render are installed (the VM installs none of them);
 * - a compat tolerance: a run loop that renders, run by the constructor of a
 *   component of another render (the VM fails with "Maximum call stack size
 *   exceeded").
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  moduleFor,
  RenderingTestCase,
  defineSimpleModifier,
  expectClassicComponentDeprecation,
  runTask,
} from 'internal-test-helpers';
import Component, { setComponentTemplate } from '@ember/component';
import templateOnly from '@ember/component/template-only';
import { captureRenderTree } from '@ember/debug';
import { set } from '@ember/object';
import { renderComponent } from '@ember/renderer';
import { run } from '@ember/runloop';
import { precompileTemplate } from '@ember/template-compilation';
import GlimmerComponent from '@glimmer/component';
import type { Arguments, CapturedRenderNode } from '@glimmer/interfaces';
import { modifierCapabilities, setModifierManager } from '@glimmer/manager';

// A modifier that logs what its manager does with it.
function loggingModifier(log: string[]): object {
  return setModifierManager(
    () => ({
      capabilities: modifierCapabilities('3.22'),
      createModifier() {
        return {};
      },
      installModifier(_state: unknown, _element: Element, args: Arguments) {
        log.push(`install ${args.positional[0]}`);
      },
      updateModifier(_state: unknown, args: Arguments) {
        log.push(`update ${args.positional[0]}`);
      },
      destroyModifier() {
        log.push('destroy');
      },
    }),
    function logging() {}
  );
}

// Every node of the tree as `name`, a modifier as `modifier:name`.
function names(nodes: CapturedRenderNode[]): string[] {
  return nodes.flatMap((node) => [
    node.type === 'component' ? node.name : `${node.type}:${node.name}`,
    ...names(node.children),
  ]);
}

moduleFor(
  'GXT compat: modifiers are installed when a render commits',
  class extends RenderingTestCase {
    log: string[] = [];
    seen: object;

    constructor(assert: QUnit['assert']) {
      super(assert);

      let log = this.log;
      this.seen = defineSimpleModifier((element: Element, [name]: [string]) => {
        log.push(`${name} ${element.isConnected ? 'in' : 'out'} [${element.textContent}]`);
        return () => log.push(`${name} removed`);
      });
      this.owner.register('modifier:seen', this.seen);
    }

    // A template-only component whose template uses the `seen` modifier.
    define(name: string, template: string): void {
      this.owner.register(
        `component:${name}`,
        setComponentTemplate(precompileTemplate(template), templateOnly())
      );
    }

    ['@test a modifier of a first render finds its element in the document, with its content'](
      assert: QUnit['assert']
    ) {
      this.render('<div {{seen "outer"}}><p {{seen "inner"}}>text</p><b>!</b></div>');

      assert.deepEqual(this.log, ['inner in [text]', 'outer in [text!]']);
    }

    ['@test a modifier of a block that opens later finds its element in the document'](
      assert: QUnit['assert']
    ) {
      this.render('{{#if this.show}}<div {{seen "block"}}><b>x</b></div>{{/if}}', { show: false });
      assert.deepEqual(this.log, []);

      runTask(() => set(this.context, 'show', true));

      assert.deepEqual(this.log, ['block in [x]']);

      runTask(() => set(this.context, 'show', false));

      assert.deepEqual(this.log, ['block in [x]', 'block removed'], 'it is destroyed once');
    }

    ['@test a modifier of a row that is added later finds its element in the document'](
      assert: QUnit['assert']
    ) {
      this.render(
        '<ul>{{#each this.items as |item|}}<li {{seen item}}><b>{{item}}</b></li>{{/each}}</ul>',
        { items: ['a'] }
      );
      assert.deepEqual(this.log, ['a in [a]']);

      runTask(() => set(this.context, 'items', ['a', 'b']));

      assert.deepEqual(this.log, ['a in [a]', 'b in [b]']);
    }

    ['@test a modifier of a component that replaces another finds its element in the document'](
      assert: QUnit['assert']
    ) {
      this.define('x-one', '<div {{seen "one"}}><b>1</b></div>');
      this.define('x-two', '<div {{seen "two"}}><b>2</b></div>');

      this.render('{{component this.name}}', { name: 'x-one' });
      assert.deepEqual(this.log, ['one in [1]']);

      runTask(() => set(this.context, 'name', 'x-two'));

      this.assertText('2');
      assert.deepEqual(
        this.log.filter((line) => !line.endsWith(' removed')),
        ['one in [1]', 'two in [2]']
      );
    }

    ['@test a modifier of a `renderComponent` render finds its element in the document'](
      assert: QUnit['assert']
    ) {
      let seen = this.seen;
      let Root = setComponentTemplate(
        precompileTemplate('<div {{seen "root"}}><b>r</b></div>', {
          strictMode: true,
          scope: () => ({ seen }),
        }),
        templateOnly()
      );
      let target = document.createElement('div');
      document.querySelector('#qunit-fixture')!.append(target);

      let result = renderComponent(Root, { owner: this.owner, into: target });
      try {
        assert.deepEqual(this.log, ['root in [r]']);
      } finally {
        result.destroy();
        target.remove();
      }
    }

    ['@test the modifiers of a component, its child and its sibling are installed in the order their elements close'](
      assert: QUnit['assert']
    ) {
      this.define('x-child', '<div {{seen "child"}}>c</div>');
      this.define('x-sibling', '<div {{seen "sibling"}}>s</div>');
      this.define('x-parent', '<div {{seen "parent"}}><XChild /><XSibling /></div>');

      this.render('{{#if this.show}}<XParent />{{/if}}', { show: true });

      assert.deepEqual(this.log, ['child in [c]', 'sibling in [s]', 'parent in [cs]']);

      runTask(() => set(this.context, 'show', false));

      assert.deepEqual(
        this.log.slice(3).sort(),
        ['child removed', 'parent removed', 'sibling removed'],
        'each one is destroyed once'
      );
    }

    ['@test the modifiers of the body of an {{#in-element}} are ordered with what is around its destination'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      this.owner.register(
        'component:x-classic',
        setComponentTemplate(
          precompileTemplate(
            '<i {{seen "x"}}></i>{{#in-element @destination}}<i {{seen "y"}}>y</i>{{/in-element}}<i {{seen "z"}}></i>'
          ),
          class extends Component {}
        )
      );
      // After everything the test renders.
      let destination = document.createElement('div');
      document.body.append(destination);

      try {
        this.render('<XClassic @destination={{this.destination}} {{seen "p"}} />', {
          destination,
        });

        assert.strictEqual(destination.textContent, 'y');
        assert.deepEqual(this.log, ['x in []', 'z in []', 'p in []', 'y in [y]']);
      } finally {
        destination.remove();
      }
    }

    ['@test the insert hook of a component of a first render runs before the modifiers are installed'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let log = this.log;
      this.owner.register(
        'component:x-hook',
        setComponentTemplate(
          precompileTemplate('<i {{seen "inner"}}></i>'),
          class extends Component {
            didInsertElement() {
              log.push('hook');
              return this;
            }
          }
        )
      );

      this.render('<XHook /><b {{seen "sibling"}}></b>');

      assert.deepEqual(log, ['hook', 'inner in []', 'sibling in []']);
    }

    // A sync installs the modifiers of a block at the end of the pass that
    // rendered it, and runs the insert hooks after its passes (compile.ts
    // `_gxtRevalidationPass`).
    ['@test the modifiers of a block that opens later are installed before the insert hook of its component runs'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let log = this.log;
      this.owner.register(
        'component:x-hook',
        setComponentTemplate(
          precompileTemplate('<i {{seen "inner"}}></i>'),
          class extends Component {
            didInsertElement() {
              log.push('hook');
              return this;
            }
          }
        )
      );

      this.render('{{#if this.show}}<XHook /><b {{seen "sibling"}}></b>{{/if}}', { show: false });
      runTask(() => set(this.context, 'show', true));

      assert.deepEqual(log, ['inner in []', 'sibling in []', 'hook']);
    }

    ['@test a modifier is updated, not installed again, when its argument changes'](
      assert: QUnit['assert']
    ) {
      let log = this.log;
      this.owner.register('modifier:logging', loggingModifier(log));

      this.render('<div {{logging this.value}}></div>', { value: 1 });
      assert.deepEqual(log, ['install 1']);

      runTask(() => set(this.context, 'value', 2));

      assert.deepEqual(log, ['install 1', 'update 2']);
    }

    ['@test a modifier forwarded to a classic component is updated, not installed again'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let log = this.log;
      this.owner.register('modifier:logging', loggingModifier(log));
      this.owner.register(
        'component:x-classic',
        setComponentTemplate(precompileTemplate('[{{@title}}]'), class extends Component {})
      );

      this.render('<XClassic @title={{this.title}} {{logging this.value}} />', {
        title: 'one',
        value: 1,
      });
      this.assertText('[one]');
      assert.deepEqual(log, ['install 1']);

      runTask(() => set(this.context, 'title', 'two'));

      this.assertText('[two]');
      assert.deepEqual(log, ['install 1'], 'the component rendered again');

      runTask(() => set(this.context, 'value', 2));

      assert.deepEqual(log, ['install 1', 'update 2'], 'the argument changed');
    }

    ['@test what an install throws in a sync is thrown by the sync, and the block stays rendered'](
      assert: QUnit['assert']
    ) {
      this.owner.register(
        'modifier:boom',
        defineSimpleModifier(() => {
          throw new Error('the install failed');
        })
      );

      this.render('{{#if this.show}}<i {{boom}}>x</i><b {{seen "sibling"}}>y</b>{{/if}}', {
        show: false,
      });

      assert.throws(() => runTask(() => set(this.context, 'show', true)), /the install failed/);

      this.assertText('xy');
      assert.deepEqual(this.log, ['sibling in [y]'], 'the other modifiers are installed');
    }

    ['@test what an install throws in a `renderComponent` render is thrown by it'](
      assert: QUnit['assert']
    ) {
      let boom = defineSimpleModifier(() => {
        throw new Error('the install failed');
      });
      let Root = setComponentTemplate(
        precompileTemplate('<i {{boom}}>x</i>', { strictMode: true, scope: () => ({ boom }) }),
        templateOnly()
      );
      let target = document.createElement('div');
      document.querySelector('#qunit-fixture')!.append(target);

      try {
        assert.throws(
          () => renderComponent(Root, { owner: this.owner, into: target }),
          /the install failed/
        );
      } finally {
        target.remove();
      }
    }

    ['@test a value that is no Error thrown by an install is thrown as it is, and the root stays rendered'](
      assert: QUnit['assert']
    ) {
      let thrown = { not: 'an error' };
      let caught: unknown;
      this.owner.register(
        'modifier:throws',
        defineSimpleModifier(() => {
          throw thrown;
        })
      );

      try {
        this.render('<p {{throws}}>text</p><b {{seen "sibling"}}></b>');
      } catch (error) {
        caught = error;
      }

      assert.strictEqual(caught, thrown, 'the value is thrown');
      this.assertText('text');
      assert.deepEqual(this.log, ['sibling in []'], 'the other modifiers are installed');
    }

    ['@test a sync that runs during the render of another root installs the modifiers of what it rendered'](
      assert: QUnit['assert']
    ) {
      let log = this.log;
      let seen = this.seen;

      this.render('{{#if this.show}}<div {{seen "block"}}>x</div>{{/if}}', { show: false });
      let context = this.context;

      class Opener extends GlimmerComponent {
        constructor(owner: any, args: any) {
          super(owner, args);
          run(() => set(context, 'show', true));
          log.push('constructed');
        }
      }
      setComponentTemplate(
        precompileTemplate('<b {{seen "root"}}></b>', {
          strictMode: true,
          scope: () => ({ seen }),
        }),
        Opener
      );
      let target = document.createElement('div');
      document.querySelector('#qunit-fixture')!.append(target);

      let result = renderComponent(Opener, { owner: this.owner, into: target });
      try {
        assert.deepEqual(log, ['block in [x]', 'constructed', 'root in []']);
      } finally {
        result.destroy();
        target.remove();
      }
    }

    ['@test the debug render tree lists no modifier that is not installed yet'](
      assert: QUnit['assert']
    ) {
      expectClassicComponentDeprecation();
      let owner = this.owner;
      let inHook: string[] = [];
      this.owner.register(
        'component:x-probe',
        class extends Component {
          didInsertElement() {
            inHook = names(captureRenderTree(owner));
            return this;
          }
        }
      );
      let Root = setComponentTemplate(
        precompileTemplate('<div {{seen "root"}}></div><XProbe />'),
        templateOnly()
      );
      let target = document.createElement('div');
      document.querySelector('#qunit-fixture')!.append(target);

      let result = renderComponent(Root, { owner: this.owner, into: target });
      try {
        assert.false(inHook.includes('modifier:'), 'in an insert hook, before the commit');
        assert.true(
          names(captureRenderTree(owner)).some((name) => /^modifier:./.test(name)),
          'once installed'
        );
      } finally {
        result.destroy();
        target.remove();
      }
    }
  }
);
