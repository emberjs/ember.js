/**
 * The block of a dynamic element is rendered once (compat, GXT_MODE).
 *
 * `(element "section")` is a compat extension: Ember has no `element` helper
 * (an app gets one from an addon), and on the Glimmer VM these templates fail
 * with "Attempted to resolve `element`, which was expected to be a helper, but
 * nothing was found" (checked on the classic test page). The tests state how
 * the compat backend renders the block of the element the helper makes.
 *
 * `{{#let (element "section") as |Tag|}}<Tag>{{yield}}</Tag>{{/let}}`
 * renders the block inside the element once. A change of a value the block read
 * while it rendered (the condition of an `{{#if}}`, what a component read while
 * it was constructed) updates what reads the value: the components of the
 * block stay. A change of the tag name renders the element and its block
 * again, and destroys the components the block rendered in the old element,
 * those of the branch of an `{{#if}}` and of the rows of an `{{#each}}`
 * included, and the modifiers of the element. The old `{{#if}}` and
 * `{{#each}}` render nothing afterwards, and the component whose template is
 * the element stays.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import Component from '@glimmer/component';

interface Counts {
  made: number;
  destroyed: number;
}

moduleFor(
  'GXT the block of a dynamic element',
  class extends RenderingTestCase {
    // `component:sibling-item`: a Glimmer component that counts its instances
    // and the destroyed ones. `component:reader-item`: one that reads its
    // argument while it is constructed. `component:wrap-section`: the block
    // in a dynamic element; `component:wrap-tag`: in one named by `@tag`,
    // counted in `wrappers`.
    registerComponents(counts: Counts, wrappers: Counts = { made: 0, destroyed: 0 }) {
      this.owner.register(
        'component:sibling-item',
        setComponentTemplate(
          precompileTemplate('<i>s</i>'),
          class extends Component {
            constructor(owner: object, args: object) {
              super(owner as never, args as never);
              counts.made++;
            }
            willDestroy() {
              super.willDestroy();
              counts.destroyed++;
            }
          }
        )
      );
      this.owner.register(
        'component:reader-item',
        setComponentTemplate(
          precompileTemplate('<b>{{this.first}}/{{@value.n}}</b>'),
          class extends Component<{ value: { n: number } }> {
            first = this.args.value.n;
          }
        )
      );
      this.owner.register(
        'component:wrap-section',
        setComponentTemplate(
          precompileTemplate(
            '{{#let (element "section") as |Tag|}}<Tag class="wrapper">{{yield}}</Tag>{{/let}}'
          ),
          class extends Component {}
        )
      );
      this.owner.register(
        'component:wrap-tag',
        setComponentTemplate(
          precompileTemplate(
            '{{#let (element @tag) as |Tag|}}<Tag class="wrapper" ...attributes>{{yield}}</Tag>{{/let}}'
          ),
          class extends Component {
            constructor(owner: object, args: object) {
              super(owner as never, args as never);
              wrappers.made++;
            }
            willDestroy() {
              super.willDestroy();
              wrappers.destroyed++;
            }
          }
        )
      );
    }

    ['@test a value that a component of the block read in its constructor changes']() {
      let counts = { made: 0, destroyed: 0 };
      this.registerComponents(counts);

      this.render(
        '<WrapSection><SiblingItem /><ReaderItem @value={{this.value}} /></WrapSection>',
        { value: { n: 0 } }
      );
      this.assertText('s0/0');
      let wrapper = this.element.querySelector('section.wrapper');

      runTask(() => set(this.context, 'value', { n: 1 }));
      runTask(() => set(this.context, 'value', { n: 2 }));

      this.assertText('s0/2');
      this.assert.deepEqual(counts, { made: 1, destroyed: 0 }, 'the block is rendered once');
      this.assert.strictEqual(this.element.querySelector('section.wrapper'), wrapper);
      this.assert.strictEqual(this.element.querySelectorAll('i').length, 1);
    }

    ['@test the condition of an {{#if}} in the block changes']() {
      let counts = { made: 0, destroyed: 0 };
      this.registerComponents(counts);

      this.render(
        '<WrapSection><SiblingItem />{{#if this.shown}}<b>yes</b>{{else}}<b>no</b>{{/if}}</WrapSection>',
        { shown: false }
      );
      this.assertText('sno');

      runTask(() => set(this.context, 'shown', true));
      this.assertText('syes');
      runTask(() => set(this.context, 'shown', false));
      this.assertText('sno');

      this.assert.deepEqual(counts, { made: 1, destroyed: 0 }, 'the block is rendered once');
      this.assert.strictEqual(this.element.querySelectorAll('b').length, 1);
    }

    ['@test a change of the tag name renders the block again and destroys the earlier render']() {
      let counts = { made: 0, destroyed: 0 };
      let wrappers = { made: 0, destroyed: 0 };
      let clicks = 0;
      this.registerComponents(counts, wrappers);

      this.render(
        '<WrapTag @tag={{this.tag}} data-n={{this.n}} {{on "click" this.click}}>' +
          '<SiblingItem />{{#if this.shown}}<SiblingItem />{{/if}}' +
          '{{#each this.list as |item|}}<SiblingItem />{{/each}}</WrapTag>',
        { tag: 'section', shown: true, list: [1], n: 1, click: () => clicks++ }
      );
      let section = this.element.querySelector('section.wrapper') as HTMLElement;
      this.assertText('sss');
      this.assert.deepEqual(counts, { made: 3, destroyed: 0 });
      runTask(() => section.click());
      this.assert.strictEqual(clicks, 1, 'the modifier is installed');

      runTask(() => set(this.context, 'tag', 'article'));

      let article = this.element.querySelector('article.wrapper') as HTMLElement;
      this.assertText('sss');
      this.assert.strictEqual(
        this.element.querySelector('section'),
        null,
        'the old element is removed'
      );
      this.assert.strictEqual(article.querySelectorAll('i').length, 3);
      this.assert.strictEqual(this.element.querySelectorAll('i').length, 3);
      this.assert.deepEqual(counts, { made: 6, destroyed: 3 }, 'new components, the old destroyed');
      this.assert.strictEqual(
        article.getAttribute('data-n'),
        '1',
        'the attributes are on the new element'
      );

      runTask(() => section.click());
      this.assert.strictEqual(clicks, 1, 'the modifier of the old element is torn down');
      runTask(() => article.click());
      this.assert.strictEqual(clicks, 2, 'the modifier is on the new element');
      runTask(() => set(this.context, 'n', 2));
      this.assert.strictEqual(article.getAttribute('data-n'), '2');
      this.assert.strictEqual(
        section.getAttribute('data-n'),
        '1',
        'the old element is not updated'
      );

      // Nothing of the earlier render is left to follow a value it read.
      runTask(() => set(this.context, 'shown', false));
      this.assertText('ss');
      this.assert.deepEqual(counts, { made: 6, destroyed: 4 }, 'one branch is removed');
      runTask(() => set(this.context, 'shown', true));
      this.assertText('sss');
      this.assert.deepEqual(counts, { made: 7, destroyed: 4 }, 'one branch is rendered');
      runTask(() => set(this.context, 'list', [1, 2]));
      this.assertText('ssss');
      this.assert.deepEqual(counts, { made: 8, destroyed: 4 }, 'one row is rendered');
      runTask(() => set(this.context, 'list', []));
      this.assertText('ss');
      this.assert.deepEqual(counts, { made: 8, destroyed: 6 }, 'two rows are removed');

      // The same name again: nothing is rendered.
      runTask(() => set(this.context, 'tag', 'article'));
      this.assert.strictEqual(this.element.querySelector('article.wrapper'), article);
      this.assert.deepEqual(counts, { made: 8, destroyed: 6 });

      // The component whose template is the element stays through the changes.
      runTask(() => set(this.context, 'tag', 'aside'));
      this.assertText('ss');
      this.assert.strictEqual(this.element.querySelector('article'), null);
      this.assert.strictEqual(this.element.querySelectorAll('aside.wrapper i').length, 2);
      this.assert.deepEqual(counts, { made: 10, destroyed: 8 });
      this.assert.deepEqual(wrappers, { made: 1, destroyed: 0 }, 'the wrapper is not destroyed');
    }

    // The elements written in the block itself. (Their bindings and modifiers
    // belong to the template the block is written in, as those of every block
    // passed to a component invoked by name are in this backend.)
    ['@test the elements of the block are rendered again in the new element']() {
      let counts = { made: 0, destroyed: 0 };
      let clicks = 0;
      this.registerComponents(counts);

      this.render(
        '<WrapTag @tag={{this.tag}}><button type="button" {{on "click" this.click}}>{{this.label}}</button></WrapTag>',
        { tag: 'section', label: 'a', click: () => clicks++ }
      );
      let first = this.element.querySelector('section.wrapper button') as HTMLElement;
      this.assertText('a');
      runTask(() => first.click());
      this.assert.strictEqual(clicks, 1, 'the modifier is installed');

      runTask(() => set(this.context, 'tag', 'article'));

      let second = this.element.querySelector('article.wrapper button') as HTMLElement;
      this.assertText('a');
      this.assert.notStrictEqual(second, first, 'the block is rendered again');
      this.assert.false(first.isConnected, 'the old element of the block left the document');
      this.assert.strictEqual(this.element.querySelectorAll('button').length, 1);
      runTask(() => second.click());
      this.assert.strictEqual(clicks, 2, 'the modifier of the new block is installed');

      runTask(() => set(this.context, 'label', 'b'));
      this.assertText('b');
      this.assert.strictEqual(second.textContent, 'b');
    }

    ['@test a dynamic element inside another: the inner tag name changes the inner block only']() {
      let counts = { made: 0, destroyed: 0 };
      let wrappers = { made: 0, destroyed: 0 };
      this.registerComponents(counts, wrappers);

      this.render(
        '<WrapTag @tag={{this.outer}}><SiblingItem />' +
          '<WrapTag @tag={{this.inner}}><SiblingItem /><SiblingItem /></WrapTag></WrapTag>',
        { outer: 'section', inner: 'p' }
      );
      this.assertText('sss');
      this.assert.strictEqual(
        this.element.querySelectorAll('section.wrapper > p.wrapper i').length,
        2
      );
      this.assert.deepEqual(counts, { made: 3, destroyed: 0 });

      runTask(() => set(this.context, 'inner', 'div'));

      this.assertText('sss');
      this.assert.strictEqual(this.element.querySelector('p'), null);
      this.assert.strictEqual(
        this.element.querySelectorAll('section.wrapper > div.wrapper i').length,
        2
      );
      this.assert.deepEqual(counts, { made: 5, destroyed: 2 }, 'the inner block only');
      this.assert.deepEqual(wrappers, { made: 2, destroyed: 0 }, 'both wrappers stay');

      runTask(() => set(this.context, 'outer', 'article'));

      this.assertText('sss');
      this.assert.strictEqual(this.element.querySelector('section'), null);
      this.assert.strictEqual(
        this.element.querySelectorAll('article.wrapper > div.wrapper i').length,
        2
      );
      this.assert.strictEqual(this.element.querySelectorAll('i').length, 3);
      this.assert.deepEqual(counts, { made: 8, destroyed: 5 }, 'both blocks');
      this.assert.deepEqual(
        wrappers,
        { made: 3, destroyed: 1 },
        'the inner wrapper is rendered again with the outer block'
      );
    }
  }
);
