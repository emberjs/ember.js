/**
 * Writes made while an update renders (compat, GXT_MODE).
 *
 * Glimmer semantics (base-renderer.ts `loopEnd`): a tracked write made in the
 * commit of a render (a modifier's install or update, a classic component's
 * `didUpdate` or `didRender`) makes the renderer invalid, and it renders again
 * before the run loop ends, as many times as it takes. Renders whose commit
 * keeps invalidating them stop after `ENV._RERENDER_LOOP_LIMIT` renders in a
 * row with "infinite rendering invalidation detected".
 *
 * A modifier is a destroyable child of its element's block: removing the block
 * destroys it, however many times it updated before.
 *
 * A compat tolerance (checked on the classic test page): after the "infinite
 * rendering invalidation detected" error the compat backend renders the next
 * change, which the last assertions of the two rerender-limit tests state. The
 * Glimmer VM renders nothing more for that root: its element is empty after
 * the error.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  defineSimpleModifier,
  moduleFor,
  RenderingTestCase,
  runTask,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';
import { ENV } from '@ember/-internals/environment';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import Component from '@glimmer/component';
import EmberComponent from '@ember/component';
import { tracked } from '@glimmer/tracking';
import { DEBUG } from '@glimmer/env';

declare const expectAssertion: (fn: () => unknown, expected?: RegExp | string) => void;

moduleFor(
  'GXT writes during an update',
  class extends RenderingTestCase {
    ['@test a tracked write in a modifier update is rendered in the same run loop']() {
      class ParityItem extends Component {
        @tracked isEven = true;

        isInstalled = false;

        // Sets state only on an update, like a classic `didUpdate` hook.
        updateIsEven = defineSimpleModifier((_element: Element, [value]: [number]) => {
          if (this.isInstalled) {
            this.isEven = value % 2 === 0;
          }
          this.isInstalled = true;
        });
      }
      this.owner.register(
        'component:parity-item',
        setComponentTemplate(
          precompileTemplate(
            '<li {{this.updateIsEven @item.value}}>{{#if this.isEven}}{{@item.value}}{{/if}}</li>'
          ),
          ParityItem
        )
      );
      let item = { value: 2 };
      this.render('[{{parity-item item=this.item}}]', { item });
      this.assertText('[2]');

      runTask(() => set(item, 'value', 3));
      this.assertText('[]');

      runTask(() => set(item, 'value', 4));
      this.assertText('[4]');
    }

    ['@test modifier installs that keep switching the branch stop at the rerender limit']() {
      class State {
        @tracked on = true;
      }
      let shared = new State();
      let armed = false;
      // The modifier of each branch switches to the other branch when it is
      // installed. Each render reads a new modifier definition, so every
      // render of a branch installs its modifier again.
      class ToggleBranch extends Component {
        state = shared;
        get turnOff() {
          return defineSimpleModifier(() => {
            if (armed) shared.on = false;
          });
        }
        get turnOn() {
          return defineSimpleModifier(() => {
            if (armed) shared.on = true;
          });
        }
      }
      this.owner.register(
        'component:toggle-branch',
        setComponentTemplate(
          precompileTemplate(
            '<p>{{#if this.state.on}}<b {{this.turnOff}}>on</b>{{else}}<i {{this.turnOn}}>off</i>{{/if}}</p>'
          ),
          ToggleBranch
        )
      );
      this.render('<ToggleBranch />');
      this.assertText('on');

      let limit = ENV._RERENDER_LOOP_LIMIT;
      ENV._RERENDER_LOOP_LIMIT = 10;
      armed = true;
      try {
        this.assert.throws(
          () => runTask(() => (shared.on = false)),
          /infinite rendering invalidation detected/
        );
      } finally {
        armed = false;
        ENV._RERENDER_LOOP_LIMIT = limit;
      }

      runTask(() => (shared.on = false));
      this.assertText('off');

      runTask(() => (shared.on = true));
      this.assertText('on');
    }

    ['@test a write in didUpdate is rendered in the same run loop, however many renders it takes']() {
      expectClassicComponentDeprecation();
      let context: object | undefined;
      // Each update raises the value its parent passes, up to 8.
      class BumpValue extends EmberComponent {
        declare value: number;

        didUpdate() {
          if (this.value < 8) set(context!, 'value', this.value + 1);
        }
      }
      this.owner.register(
        'component:bump-value',
        setComponentTemplate(precompileTemplate('{{this.value}}'), BumpValue)
      );
      this.render('{{bump-value value=this.value}}', { value: 1 });
      context = this.context;
      this.assertText('1');

      runTask(() => set(this.context, 'value', 2));
      this.assertText('8');
    }

    ['@test didUpdate writes that keep invalidating stop at the rerender limit']() {
      expectClassicComponentDeprecation();
      let context: object | undefined;
      let armed = false;
      // Each update raises the value its parent passes, while armed.
      class BumpValue extends EmberComponent {
        declare value: number;

        didUpdate() {
          if (armed) set(context!, 'value', this.value + 1);
        }
      }
      this.owner.register(
        'component:bump-value',
        setComponentTemplate(precompileTemplate('{{this.value}}'), BumpValue)
      );
      this.render('{{bump-value value=this.value}}', { value: 1 });
      context = this.context;
      this.assertText('1');

      let limit = ENV._RERENDER_LOOP_LIMIT;
      ENV._RERENDER_LOOP_LIMIT = 10;
      armed = true;
      try {
        this.assert.throws(
          () => runTask(() => set(this.context, 'value', 2)),
          /infinite rendering invalidation detected/
        );
      } finally {
        armed = false;
        ENV._RERENDER_LOOP_LIMIT = limit;
      }

      runTask(() => set(this.context, 'value', 100));
      this.assertText('100');
    }

    // Glimmer runs a modifier's install or update in a tracking frame: the
    // write of a value it read there is the backtracking assertion.
    ['@test a modifier that writes the value it read is the backtracking assertion'](
      assert: QUnit['assert']
    ) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      let record = defineSimpleModifier((_element: Element, [count]: [number]) => {
        if (count === 1) set(this.context, 'count', 2);
      });
      this.render('<p {{this.modifiers.record this.count}}>{{this.count}}</p>', {
        count: 0,
        modifiers: { record },
      });
      this.assertText('0');

      expectAssertion(
        () => runTask(() => set(this.context, 'count', 1)),
        /You attempted to update `count` on `[^`]*`, but it had already been used previously in the same computation[\S\s]*modifier\)/
      );
    }

    ['@test a modifier that writes the value it read as it is installed is the backtracking assertion'](
      assert: QUnit['assert']
    ) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      let record = defineSimpleModifier((_element: Element, [count]: [number]) => {
        if (count === 0) set(this.context, 'count', 1);
      });

      expectAssertion(
        () =>
          this.render('<p {{this.modifiers.record this.count}}>{{this.count}}</p>', {
            count: 0,
            modifiers: { record },
          }),
        /You attempted to update `count` on `[^`]*`, but it had already been used previously in the same computation[\S\s]*modifier\)/
      );
    }

    ['@test a modifier that writes an argument it did not read as it is installed does not assert'](
      assert: QUnit['assert']
    ) {
      let record = defineSimpleModifier((_element: Element, positional: unknown[]) => {
        if (positional[0] === 0) set(this.context, 'b', 'written');
      });
      this.render('<p {{this.modifiers.record this.a this.b}}>installed</p>', {
        a: 0,
        b: 'start',
        modifiers: { record },
      });
      this.assertText('installed');
      assert.strictEqual((this.context as { b?: string }).b, 'written');
    }

    // Glimmer's arguments are lazy: a modifier consumes the arguments its hook
    // reads, and neither the others nor what the template read to choose it.
    ['@test a modifier that writes an argument it did not read does not assert']() {
      let record = defineSimpleModifier((_element: Element, positional: unknown[]) => {
        if (positional[0] === 1) set(this.context, 'b', 'written');
      });
      this.render('<p {{this.modifiers.record this.a this.b}}>{{this.b}}</p>', {
        a: 0,
        b: 'start',
        modifiers: { record },
      });
      this.assertText('start');

      runTask(() => set(this.context, 'a', 1));
      this.assertText('written');
    }

    ['@test a modifier that writes what its invocation read to choose it does not assert']() {
      let record = defineSimpleModifier((_element: Element, positional: unknown[]) => {
        if (positional[0] === 1) set(this.context, 'on', 'still');
      });
      this.render('<p {{(if this.on this.modifiers.record) this.x}}>{{this.on}}</p>', {
        on: 'yes',
        x: 0,
        modifiers: { record },
      });
      this.assertText('yes');

      runTask(() => set(this.context, 'x', 1));
      this.assertText('still');
    }

    ['@test a modifier that updated several times is destroyed with its block']() {
      let steps: string[] = [];
      let record = defineSimpleModifier((_element: Element, [count]: [number]) => {
        steps.push(`run ${count}`);
        return () => steps.push(`destroy ${count}`);
      });
      this.render(
        '{{#if this.show}}<p {{this.modifiers.record this.count}}>{{this.count}}</p>{{/if}}',
        { show: true, count: 0, modifiers: { record } }
      );
      this.assertText('0');

      runTask(() => set(this.context, 'count', 1));
      this.assertText('1');
      runTask(() => set(this.context, 'count', 2));
      this.assertText('2');
      this.assert.ok(steps.includes('run 2'), `the modifier updated: ${steps.join(', ')}`);

      runTask(() => set(this.context, 'show', false));
      this.assertText('');
      let runs = steps.filter((step) => step.startsWith('run')).length;
      let destroys = steps.filter((step) => step.startsWith('destroy')).length;
      this.assert.strictEqual(destroys, runs, `every run is torn down: ${steps.join(', ')}`);
    }
  }
);
