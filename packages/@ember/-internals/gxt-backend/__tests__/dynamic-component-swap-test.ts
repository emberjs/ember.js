/**
 * What a dynamic component leaves behind when its definition changes (compat,
 * GXT_MODE).
 *
 * Glimmer semantics: when the value of a dynamic component invocation
 * (`<this.Current>`, `{{#component this.name}}`, a curried component bound
 * with `{{#let}}` or yielded in a hash) changes to another definition,
 * everything the old invocation rendered is destroyed: the old component, the
 * components of the block passed to it, the branch of an `{{#if}}` and the
 * rows of an `{{#each}}` written at the top of that block, and the modifiers.
 * Nothing of it follows a value it read: a later change of such a value
 * updates the new render only.
 *
 * The component of the old definition itself is covered by
 * dynamic-component-test.ts and by Ember's "Components test: dynamic
 * components" ("component helper destroys underlying component when it is
 * swapped out").
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';
import type Owner from '@ember/owner';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import Component from '@glimmer/component';

interface Log {
  made: string[];
  destroyed: string[];
}

function sorted(labels: string[]): string[] {
  return [...labels].sort();
}

// The block every test passes to the dynamic component.
const BLOCK =
  '{{#if this.shown}}<SwapItem @name="b" />{{/if}}' +
  '{{#each this.items as |item|}}<SwapItem @name={{item}} />{{/each}}' +
  '<SwapItem @name="a" /><button type="button" {{on "click" this.click}}>k</button>';

moduleFor(
  'GXT a dynamic component swap destroys the old render',
  class extends RenderingTestCase {
    // `component:swap-item` renders its name; `component:swap-first` and
    // `component:swap-second` render their block in an element of their own,
    // with the attributes and the modifiers of the invocation;
    // `component:swap-provider` yields a hash with the component `@current`
    // names. Each records its label in `log.made` when it is created and in
    // `log.destroyed` when it is destroyed. Returns the two definitions.
    registerComponents(log: Log) {
      let recorded = (fixed: string | null) =>
        class extends Component<{ name: string }> {
          label = fixed ?? this.args.name;
          constructor(owner: Owner, args: { name: string }) {
            super(owner, args);
            log.made.push(this.label);
          }
          willDestroy() {
            super.willDestroy();
            log.destroyed.push(this.label);
          }
        };
      let First = setComponentTemplate(
        precompileTemplate('<section class="shell" ...attributes>{{yield}}</section>'),
        recorded('First')
      );
      let Second = setComponentTemplate(
        precompileTemplate('<article class="shell" ...attributes>{{yield}}</article>'),
        recorded('Second')
      );
      this.owner.register('component:swap-first', First);
      this.owner.register('component:swap-second', Second);
      this.owner.register(
        'component:swap-item',
        setComponentTemplate(precompileTemplate('<i>{{@name}}</i>'), recorded(null))
      );
      this.owner.register(
        'component:swap-provider',
        setComponentTemplate(
          precompileTemplate('{{yield (hash shell=(component @current))}}'),
          class extends Component {}
        )
      );
      return { First, Second };
    }

    // Renders `template`, a dynamic invocation of `this.current` with `BLOCK`,
    // and swaps `this.current` from `first` to `second`, to nothing and back.
    // `invocationModifier`: the invocation has `{{on "click" this.click}}` too.
    assertSwap(
      template: string,
      log: Log,
      first: unknown,
      second: unknown,
      invocationModifier: boolean
    ) {
      let assert = this.assert;
      let clicks = 0;
      this.render(template, {
        current: first,
        shown: true,
        items: ['x', 'y'],
        click: () => clicks++,
      });

      let section = this.element.querySelector('section.shell') as HTMLElement;
      this.assertText('bxyak');
      assert.deepEqual(sorted(log.made), ['First', 'a', 'b', 'x', 'y']);
      assert.deepEqual(log.destroyed, []);
      let oldButton = section.querySelector('button') as HTMLElement;
      runTask(() => oldButton.click());
      assert.strictEqual(clicks, invocationModifier ? 2 : 1, 'the modifiers are installed');

      runTask(() => set(this.context, 'current', second));

      let article = this.element.querySelector('article.shell') as HTMLElement;
      assert.strictEqual(this.element.querySelector('section'), null, 'the old element is removed');
      this.assertText('bxyak');
      assert.strictEqual(article.querySelectorAll('i').length, 4);
      assert.strictEqual(this.element.querySelectorAll('i').length, 4);
      assert.deepEqual(
        sorted(log.made),
        ['First', 'Second', 'a', 'a', 'b', 'b', 'x', 'x', 'y', 'y'],
        'with new components'
      );
      assert.deepEqual(
        sorted(log.destroyed),
        ['First', 'a', 'b', 'x', 'y'],
        'the old component and the components of its block are destroyed'
      );

      let before = clicks;
      runTask(() => oldButton.click());
      runTask(() => section.click());
      assert.strictEqual(clicks, before, 'the modifiers of the old render are torn down');
      runTask(() => (article.querySelector('button') as HTMLElement).click());
      assert.strictEqual(
        clicks,
        before + (invocationModifier ? 2 : 1),
        'the modifiers of the new render are installed'
      );

      // Nothing of the old render is left to follow a value it read.
      runTask(() => set(this.context, 'shown', false));
      this.assertText('xyak');
      assert.strictEqual(log.destroyed.length, 6, 'one branch is removed');
      assert.strictEqual(log.made.length, 10);
      runTask(() => set(this.context, 'shown', true));
      this.assertText('bxyak');
      assert.strictEqual(log.made.length, 11, 'one branch is rendered');
      runTask(() => set(this.context, 'items', ['x', 'y', 'z']));
      this.assertText('bxyzak');
      assert.strictEqual(log.made.length, 12, 'one row is rendered');
      assert.strictEqual(log.destroyed.length, 6);
      runTask(() => set(this.context, 'items', ['z']));
      this.assertText('bzak');
      assert.strictEqual(log.destroyed.length, 8, 'two rows are removed');
      assert.strictEqual(this.element.querySelectorAll('i').length, 3);

      // No definition: nothing is rendered, and nothing follows the values.
      runTask(() => set(this.context, 'current', undefined));
      this.assertText('');
      assert.strictEqual(this.element.querySelector('.shell'), null);
      assert.strictEqual(log.destroyed.length, 12, 'everything rendered is destroyed');
      assert.deepEqual(sorted(log.destroyed), sorted(log.made));
      runTask(() => set(this.context, 'shown', false));
      runTask(() => set(this.context, 'items', ['p', 'q']));
      runTask(() => set(this.context, 'shown', true));
      this.assertText('');
      assert.strictEqual(log.made.length, 12, 'nothing is rendered without a definition');

      runTask(() => set(this.context, 'current', first));
      this.assertText('bpqak');
      assert.strictEqual(this.element.querySelectorAll('section.shell i').length, 4);
      assert.strictEqual(log.made.length, 17);
      assert.strictEqual(log.destroyed.length, 12);
    }

    ['@test <this.current> with a block']() {
      let log: Log = { made: [], destroyed: [] };
      let { First, Second } = this.registerComponents(log);
      this.assertSwap(
        `<this.current {{on "click" this.click}}>${BLOCK}</this.current>`,
        log,
        First,
        Second,
        true
      );
    }

    ['@test {{#component}} of a name with a block']() {
      let log: Log = { made: [], destroyed: [] };
      this.registerComponents(log);
      this.assertSwap(
        `{{#component this.current}}${BLOCK}{{/component}}`,
        log,
        'swap-first',
        'swap-second',
        false
      );
    }

    ['@test {{#component}} of a definition with a block']() {
      let log: Log = { made: [], destroyed: [] };
      let { First, Second } = this.registerComponents(log);
      this.assertSwap(
        `{{#component this.current}}${BLOCK}{{/component}}`,
        log,
        First,
        Second,
        false
      );
    }

    ['@test a curried component bound with {{#let}}']() {
      let log: Log = { made: [], destroyed: [] };
      this.registerComponents(log);
      this.assertSwap(
        `{{#let (component this.current) as |Current|}}<Current {{on "click" this.click}}>${BLOCK}</Current>{{/let}}`,
        log,
        'swap-first',
        'swap-second',
        true
      );
    }

    ['@test a curried component of a yielded hash']() {
      let log: Log = { made: [], destroyed: [] };
      this.registerComponents(log);
      this.assertSwap(
        `<SwapProvider @current={{this.current}} as |api|><api.shell {{on "click" this.click}}>${BLOCK}</api.shell></SwapProvider>`,
        log,
        'swap-first',
        'swap-second',
        true
      );
    }
  }
);
