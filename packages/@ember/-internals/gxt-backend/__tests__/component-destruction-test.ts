/**
 * Components destroyed with the block they render in (compat, GXT_MODE).
 *
 * Glimmer semantics: a component is a destroyable child of the block it is
 * rendered in (`@glimmer/runtime` `associateDestroyable`). Tearing a block down
 * (an `{{#if}}` branch, an `{{#each}}` row) destroys the components rendered in
 * it and in the blocks rendered in it, a yielded block's included, in the order
 * they were created. Their managers' scheduled destructors (a Glimmer
 * component's `willDestroy`, scheduled into the `actions` queue) run before the
 * run loop that tore the block down ends. The classic components of a block,
 * tagless ones included, run willDestroyElement and willClearRender, then
 * didDestroyElement, then willDestroy, each step for all of them. A component
 * that stays rendered is not destroyed: not when the `{{#if}}` block its
 * template starts with renders its other branch either, which replaces the
 * component's first node. It keeps rendering its arguments.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  moduleFor,
  RenderingTestCase,
  runTask,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import Component from '@glimmer/component';
import ClassicComponent from '@ember/component';

moduleFor(
  'GXT components are destroyed with their block',
  class extends RenderingTestCase {
    // `component:{name}`: a Glimmer component rendering `template` whose
    // `willDestroy` records its `@id`.
    registerRecorded(name: string, template: string, destroyed: unknown[]) {
      this.owner.register(
        `component:${name}`,
        setComponentTemplate(
          precompileTemplate(template),
          class extends Component<{ id: unknown }> {
            willDestroy() {
              super.willDestroy();
              destroyed.push(this.args.id);
            }
          }
        )
      );
    }

    ['@test a component in a block of a yielded block is destroyed in the run loop that removes the outer block']() {
      let destroyed: unknown[] = [];
      this.owner.register(
        'component:outer-box',
        setComponentTemplate(precompileTemplate('<div>{{yield}}</div>'), class extends Component {})
      );
      this.registerRecorded('inner-item', '{{@id}}', destroyed);

      this.render(
        '{{#if this.show}}{{#outer-box}}{{#if this.inner}}{{inner-item id=1}}{{/if}}{{inner-item id=2}}{{/outer-box}}{{/if}}',
        { show: true, inner: true }
      );
      this.assertText('12');

      runTask(() => set(this.context, 'show', false));

      this.assertText('');
      this.assert.deepEqual(destroyed, [1, 2], 'both components are destroyed');

      runTask(() => set(this.context, 'show', true));

      this.assertText('12');
      this.assert.deepEqual(destroyed, [1, 2], 'the new components are live');
    }

    ['@test the components of a block are destroyed in the order they were created']() {
      let destroyed: unknown[] = [];
      this.registerRecorded('parent-item', '[{{yield}}]', destroyed);
      this.registerRecorded('child-item', '{{@id}}', destroyed);

      this.render(
        '{{#if this.show}}{{#parent-item id="a"}}{{child-item id="a1"}}{{/parent-item}}{{child-item id="b"}}{{child-item id="c"}}{{/if}}',
        { show: true }
      );
      this.assertText('[a1]bc');

      runTask(() => set(this.context, 'show', false));

      this.assertText('');
      this.assert.deepEqual(destroyed, ['a', 'a1', 'b', 'c']);
    }

    ['@test the rows of an {{#each}} destroy their components in the run loop that removes them']() {
      let destroyed: unknown[] = [];
      this.registerRecorded('row-item', '({{@id}})', destroyed);

      this.render('<ul>{{#each this.list as |item|}}<li>{{row-item id=item}}</li>{{/each}}</ul>', {
        list: ['a', 'b', 'c'],
      });
      this.assertText('(a)(b)(c)');

      runTask(() => set(this.context, 'list', ['a']));

      this.assertText('(a)');
      this.assert.deepEqual(destroyed, ['b', 'c'], 'the removed rows destroy their components');

      runTask(() => set(this.context, 'list', []));

      this.assertText('');
      this.assert.deepEqual(destroyed, ['b', 'c', 'a'], 'the last row destroys its component');
    }

    ['@test a component whose template starts with an {{#if}} block stays rendered when the block renders its other branch']() {
      let destroyed: unknown[] = [];
      this.registerRecorded('flip-item', '{{#if @on}}on{{else}}off{{/if}}', destroyed);

      this.render('{{#if this.show}}{{flip-item id=1 on=this.on}}{{/if}}', {
        show: true,
        on: true,
      });
      this.assertText('on');

      runTask(() => set(this.context, 'on', false));

      this.assertText('off');
      this.assert.deepEqual(destroyed, [], 'the component is live after the first change');

      runTask(() => set(this.context, 'on', true));

      this.assertText('on');
      this.assert.deepEqual(destroyed, [], 'the component is live after the second change');

      runTask(() => set(this.context, 'show', false));

      this.assertText('');
      this.assert.deepEqual(destroyed, [1], 'the block around the component destroys it');
    }

    ['@test a block that reads a path of an argument renders each branch again as the argument changes']() {
      let destroyed: unknown[] = [];
      this.registerRecorded(
        'flip-item',
        '{{#if @a.b}}true{{else}}false{{/if}}{{@used}}',
        destroyed
      );

      this.render('<FlipItem @id={{1}} @a={{this.a}} @used={{this.used}} />', {
        a: { b: true },
        used: 'named',
      });
      this.assertText('truenamed');

      runTask(() => set(this.context, 'a', { b: false }));
      this.assertText('falsenamed');

      runTask(() => set(this.context, 'a', { b: true }));
      this.assertText('truenamed');

      runTask(() => set(this.context, 'a', { b: false }));
      this.assertText('falsenamed');
      this.assert.deepEqual(destroyed, []);
    }

    ['@test the components around a component whose template starts with an {{#if}} block stay rendered too']() {
      let destroyed: unknown[] = [];
      this.registerRecorded('flip-item', '{{#if @on}}on{{else}}off{{/if}}', destroyed);
      this.registerRecorded('flip-box', '{{flip-item id="item" on=@on}}', destroyed);
      this.registerRecorded('yield-box', '{{yield}}', destroyed);

      this.render('{{#yield-box id="outer"}}{{flip-box id="box" on=this.on}}{{/yield-box}}', {
        on: true,
      });
      this.assertText('on');

      runTask(() => set(this.context, 'on', false));

      this.assertText('off');
      this.assert.deepEqual(destroyed, [], 'the components are live after the first change');

      runTask(() => set(this.context, 'on', true));

      this.assertText('on');
      this.assert.deepEqual(destroyed, [], 'the components are live after the second change');
    }

    ['@test a component whose template is a yielded {{#if}} block stays rendered when the block renders its other branch']() {
      let destroyed: unknown[] = [];
      this.registerRecorded('yield-box', '{{yield}}', destroyed);

      this.render('{{#yield-box id="box"}}{{#if this.on}}on{{else}}off{{/if}}{{/yield-box}}', {
        on: true,
      });
      this.assertText('on');

      runTask(() => set(this.context, 'on', false));

      this.assertText('off');
      this.assert.deepEqual(destroyed, [], 'the component is live after the first change');

      runTask(() => set(this.context, 'on', true));

      this.assertText('on');
      this.assert.deepEqual(destroyed, [], 'the component is live after the second change');
    }

    ['@test a component whose template is a dynamic component that starts with an {{#if}} block stays rendered']() {
      let destroyed: unknown[] = [];
      this.registerRecorded('flip-item', '{{#if @on}}on{{else}}off{{/if}}', destroyed);
      this.registerRecorded('dynamic-box', '{{component @name id="item" on=@on}}', destroyed);

      this.render('{{dynamic-box id="box" name="flip-item" on=this.on}}', { on: true });
      this.assertText('on');

      runTask(() => set(this.context, 'on', false));

      this.assertText('off');
      this.assert.deepEqual(destroyed, [], 'the components are live after the first change');

      runTask(() => set(this.context, 'on', true));

      this.assertText('on');
      this.assert.deepEqual(destroyed, [], 'the components are live after the second change');
    }

    ['@test a component whose template is a dynamic component stays rendered when the {{#if}} block its new content starts with renders its other branch']() {
      let destroyed: unknown[] = [];
      this.registerRecorded('flip-item', '{{#if @on}}on{{else}}off{{/if}}', destroyed);
      this.registerRecorded('flop-item', '{{#if @on}}yes{{else}}no{{/if}}', destroyed);
      this.registerRecorded('dynamic-box', '{{component @name id="item" on=@on}}', destroyed);

      this.render('{{dynamic-box id="box" name=this.name on=this.on}}', {
        name: 'flip-item',
        on: true,
      });
      this.assertText('on');

      runTask(() => set(this.context, 'name', 'flop-item'));

      this.assertText('yes');
      this.assert.deepEqual(destroyed, ['item'], 'the replaced component is destroyed');

      runTask(() => set(this.context, 'on', false));

      this.assertText('no');
      this.assert.deepEqual(destroyed, ['item'], 'the others are live after the first change');

      runTask(() => set(this.context, 'on', true));

      this.assertText('yes');
      this.assert.deepEqual(destroyed, ['item'], 'the others are live after the second change');
    }

    // `component:{name}`: a tagless classic component rendering `template`
    // that records its destroy hooks with its `label`.
    registerTaglessClassic(name: string, template: string, hooks: unknown[]) {
      this.owner.register(
        `component:${name}`,
        setComponentTemplate(
          precompileTemplate(template),
          class extends ClassicComponent {
            tagName = '';
            declare label: string;
            // @ts-expect-error -- the classic hook is typed to return this; Ember ignores its return value
            willDestroyElement() {
              hooks.push([this.label, 'willDestroyElement']);
            }
            // @ts-expect-error -- the classic hook is typed to return this; Ember ignores its return value
            willClearRender() {
              hooks.push([this.label, 'willClearRender']);
            }
            // @ts-expect-error -- the classic hook is typed to return this; Ember ignores its return value
            didDestroyElement() {
              hooks.push([this.label, 'didDestroyElement']);
            }
            willDestroy() {
              super.willDestroy();
              hooks.push([this.label, 'willDestroy']);
            }
          }
        )
      );
    }

    ['@test a tagless classic component is destroyed with its {{#if}} block']() {
      expectClassicComponentDeprecation();
      let hooks: unknown[] = [];
      this.registerTaglessClassic('classic-item', '[{{this.label}}]', hooks);

      this.render('{{classic-item label="a"}}{{#if this.show}}{{classic-item label="b"}}{{/if}}', {
        show: false,
      });
      this.assertText('[a]');

      runTask(() => set(this.context, 'show', true));

      this.assertText('[a][b]');
      this.assert.deepEqual(hooks, [], 'the rendered components are live');

      runTask(() => set(this.context, 'show', false));

      this.assertText('[a]');
      this.assert.deepEqual(
        hooks,
        [
          ['b', 'willDestroyElement'],
          ['b', 'willClearRender'],
          ['b', 'didDestroyElement'],
          ['b', 'willDestroy'],
        ],
        'the removed block destroys its component'
      );
    }

    ['@test the tagless classic components in a component and in its block are destroyed with the {{#if}} block']() {
      expectClassicComponentDeprecation();
      let hooks: unknown[] = [];
      this.registerTaglessClassic('classic-item', '[{{this.label}}]', hooks);
      this.registerTaglessClassic(
        'classic-box',
        '({{classic-item label="inner"}}{{yield}})',
        hooks
      );

      this.render(
        '{{#if this.show}}{{#classic-box label="box"}}{{classic-item label="block"}}{{/classic-box}}{{/if}}',
        { show: true }
      );
      this.assertText('([inner][block])');

      runTask(() => set(this.context, 'show', false));

      this.assertText('');
      this.assert.deepEqual(hooks, [
        ['box', 'willDestroyElement'],
        ['box', 'willClearRender'],
        ['inner', 'willDestroyElement'],
        ['inner', 'willClearRender'],
        ['block', 'willDestroyElement'],
        ['block', 'willClearRender'],
        ['box', 'didDestroyElement'],
        ['inner', 'didDestroyElement'],
        ['block', 'didDestroyElement'],
        ['box', 'willDestroy'],
        ['inner', 'willDestroy'],
        ['block', 'willDestroy'],
      ]);
    }

    ['@test the tagless classic components of removed {{#each}} rows are destroyed']() {
      expectClassicComponentDeprecation();
      let hooks: unknown[] = [];
      this.registerTaglessClassic('classic-item', '[{{this.label}}]', hooks);

      this.render('{{#each this.list as |item|}}{{classic-item label=item}}{{/each}}', {
        list: ['a', 'b', 'c'],
      });
      this.assertText('[a][b][c]');

      runTask(() => set(this.context, 'list', ['a']));

      this.assertText('[a]');
      this.assert.deepEqual(hooks, [
        ['b', 'willDestroyElement'],
        ['b', 'willClearRender'],
        ['c', 'willDestroyElement'],
        ['c', 'willClearRender'],
        ['b', 'didDestroyElement'],
        ['c', 'didDestroyElement'],
        ['b', 'willDestroy'],
        ['c', 'willDestroy'],
      ]);
    }

    ['@test a tagless classic component a {{component}} invocation renders is destroyed with its {{#if}} block']() {
      expectClassicComponentDeprecation();
      let hooks: unknown[] = [];
      this.registerTaglessClassic('classic-item', '[{{this.label}}]', hooks);

      this.render('{{#if this.show}}{{component this.name label="d"}}{{/if}}', {
        show: true,
        name: 'classic-item',
      });
      this.assertText('[d]');

      runTask(() => set(this.context, 'show', false));

      this.assertText('');
      this.assert.deepEqual(hooks, [
        ['d', 'willDestroyElement'],
        ['d', 'willClearRender'],
        ['d', 'didDestroyElement'],
        ['d', 'willDestroy'],
      ]);
    }

    ['@test a tagless classic component is not destroyed while it stays rendered']() {
      expectClassicComponentDeprecation();
      let destroyed: unknown[] = [];
      this.owner.register(
        'component:classic-item',
        setComponentTemplate(
          precompileTemplate('[{{this.label}}]'),
          class extends ClassicComponent {
            tagName = '';
            declare label: string;
            willDestroy() {
              super.willDestroy();
              destroyed.push(this.label);
            }
          }
        )
      );

      this.render('{{classic-item label="a"}}{{#if this.show}}{{classic-item label="b"}}{{/if}}', {
        show: false,
      });
      this.assertText('[a]');
      this.assertStableRerender();

      runTask(() => set(this.context, 'show', true));

      this.assertText('[a][b]');
      this.assert.deepEqual(destroyed, [], 'the rendered components are live');

      runTask(() => set(this.context, 'show', false));

      this.assertText('[a]');
      this.assert.deepEqual(destroyed, ['b'], 'only the removed block destroys its component');
    }
  }
);
