// A curried class-based helper (`(helper Count this.arg)`) has one instance
// for each invocation of the curried value: where the value is rendered
// (`{{h}}`) and where it is called (`(h)`), through a `{{#let}}`, an argument,
// a `(hash)`, a `{{yield}}`, an `{{if}}` and the rows of a list. The curried
// arguments are references: a change of one computes the same instance again.
// The instance is destroyed when its value leaves, and with the render.
//
// The helper here renders which instance computed and how often: `p#1.2` is
// the argument "p" from the first instance, on its second compute. Instances
// are numbered in the order their output first appears (`texts`).
//
// `Helper`, the class, is a classic feature: the tests exist where it does.
import Component from '@glimmer/component';
import Helper from '@ember/component/helper';
import { setComponentTemplate } from '@ember/component';
import { array, hash } from '@ember/helper';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let created = 0;
  let destroyed = 0;
  // The numbers `texts` gives the instances.
  let numbers = new Map();

  class Count extends Helper {
    id = ++created;
    runs = 0;

    compute([label]) {
      this.runs++;
      return `${label}#${this.id}.${this.runs}`;
    }

    willDestroy() {
      super.willDestroy();
      destroyed++;
    }
  }

  class State {
    @tracked other = 0;
    @tracked arg = 'p';
    @tracked open = true;

    reset() {
      this.other = 0;
      this.arg = 'p';
      this.open = true;
    }
  }
  let state = new State();

  class Host extends Component {
    state = state;
  }

  // A plain function helper: what a curried helper that is called returns is
  // its argument.
  function show(value) {
    return `(${value})`;
  }

  let Shows = <template>
    <em>{{@h}}</em><em>{{show (@h)}}</em>
  </template>;
  let Yields = <template>{{yield (helper Count @v)}}</template>;

  function reset() {
    created = 0;
    destroyed = 0;
    numbers = new Map();
    state.reset();
  }

  // The text of each `<em>`, with the instances numbered in the order their
  // output first appears in a test.
  function texts(element) {
    return [...element.querySelectorAll('em')]
      .map((em) =>
        em.textContent.trim().replace(/#(\d+)\./, (_, id) => {
          if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
          return `#${numbers.get(id)}.`;
        })
      )
      .join(' ');
  }

  // Renders `template`, changes an unrelated value and then the curried
  // argument: what the `<em>`s show after each, and the instances created and
  // destroyed by then.
  async function measure(context, template) {
    await render(template);
    let seen = [texts(context.element)];
    state.other++;
    await settled();
    seen.push(texts(context.element));
    state.arg = 'q';
    await settled();
    seen.push(texts(context.element), `created ${created}, destroyed ${destroyed}`);
    return seen;
  }

  // What `measure` gives for one invocation that renders the value, with
  // `around` what is around the helper's value.
  function once(around = (value) => value) {
    return [around('p#1.1'), around('p#1.1'), around('q#1.2'), 'created 1, destroyed 0'];
  }

  module(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Curried class-based helper: one instance per invocation',
    function (hooks) {
      // Registered before the rendering setup, so it runs after its teardown.
      hooks.afterEach(function (assert) {
        assert.strictEqual(destroyed, created, 'every instance is destroyed with the render');
      });

      setupRenderingTest(hooks);

      hooks.beforeEach(reset);

      test('the value of a {{#let}}, rendered', async function (assert) {
        assert.deepEqual(
          await measure(
            this,
            <template>
              {{state.other}}{{#let (helper Count state.arg) as |h|}}<em>{{h}}</em>{{/let}}
            </template>
          ),
          once()
        );
      });

      test('the value of a {{#let}}, rendered at the top of its block', async function (assert) {
        await render(<template>{{#let (helper Count state.arg) as |h|}}{{h}}{{/let}}</template>);
        let seen = [this.element.textContent.trim()];
        state.other++;
        await settled();
        seen.push(this.element.textContent.trim());
        state.arg = 'q';
        await settled();
        seen.push(this.element.textContent.trim(), `created ${created}, destroyed ${destroyed}`);
        assert.deepEqual(seen, once());
      });

      test('the value of a {{#let}}, called', async function (assert) {
        assert.deepEqual(
          await measure(
            this,
            <template>
              {{state.other}}{{#let (helper Count state.arg) as |h|}}<em>{{show (h)}}</em>{{/let}}
            </template>
          ),
          once((value) => `(${value})`)
        );
      });

      test('an argument, rendered and called', async function (assert) {
        assert.deepEqual(
          await measure(
            this,
            <template>{{state.other}}<Shows @h={{helper Count state.arg}} /></template>
          ),
          ['p#1.1 (p#2.1)', 'p#1.1 (p#2.1)', 'q#1.2 (q#2.2)', 'created 2, destroyed 0']
        );
      });

      test('a member of a (hash)', async function (assert) {
        assert.deepEqual(
          await measure(
            this,
            <template>
              {{state.other}}{{#let (hash h=(helper Count state.arg)) as |o|}}<em
                >{{o.h}}</em>{{/let}}
            </template>
          ),
          once()
        );
      });

      test('a yielded value', async function (assert) {
        assert.deepEqual(
          await measure(
            this,
            <template>
              {{state.other}}<Yields @v={{state.arg}} as |h|><em>{{h}}</em></Yields>
            </template>
          ),
          once()
        );
      });

      test('the value of an {{if}}, which leaves and comes back', async function (assert) {
        let seen = await measure(
          this,
          <template>
            {{state.other}}<em>{{if state.open (helper Count state.arg) 'none'}}</em>
          </template>
        );
        state.open = false;
        await settled();
        seen.push(texts(this.element), `created ${created}, destroyed ${destroyed}`);
        state.open = true;
        await settled();
        seen.push(texts(this.element), `created ${created}, destroyed ${destroyed}`);
        assert.deepEqual(seen, [
          ...once(),
          'none',
          'created 1, destroyed 1',
          'q#2.1',
          'created 2, destroyed 1',
        ]);
      });

      test('a member of an (array), in the rows of a list', async function (assert) {
        assert.deepEqual(
          await measure(
            this,
            <template>
              {{state.other}}{{#each (array (helper Count state.arg)) as |h|}}<em
                >{{h}}</em>{{/each}}
            </template>
          ),
          once()
        );
      });

      test('template strings: a {{#let}} value rendered and called, an argument, a (hash), a yield', async function (assert) {
        let ShowsToo = setComponentTemplate(
          precompileTemplate('<em>{{@h}}</em><em>{{show (@h)}}</em>', {
            strictMode: true,
            scope: () => ({ show }),
          }),
          class extends Component {}
        );
        let YieldsToo = setComponentTemplate(
          precompileTemplate('{{yield (helper Count @v)}}', {
            strictMode: true,
            scope: () => ({ Count }),
          }),
          class extends Component {}
        );
        assert.deepEqual(
          await measure(
            this,
            setComponentTemplate(
              precompileTemplate(
                '{{state.other}}{{#let (helper Count state.arg) as |h|}}<em>{{h}}</em><em>{{show (h)}}</em>{{/let}}<ShowsToo @h={{helper Count state.arg}} />{{#let (hash h=(helper Count state.arg)) as |o|}}<em>{{o.h}}</em>{{/let}}<YieldsToo @v={{state.arg}} as |h|><em>{{h}}</em></YieldsToo>',
                {
                  strictMode: true,
                  scope: () => ({ Count, state, show, hash, ShowsToo, YieldsToo }),
                }
              ),
              class extends Host {}
            )
          ),
          [
            'p#1.1 (p#2.1) p#3.1 (p#4.1) p#5.1 p#6.1',
            'p#1.1 (p#2.1) p#3.1 (p#4.1) p#5.1 p#6.1',
            'q#1.2 (q#2.2) q#3.2 (q#4.2) q#5.2 q#6.2',
            'created 6, destroyed 0',
          ]
        );
      });

      test('template strings: a member of an (array), in the rows of a list', async function (assert) {
        assert.deepEqual(
          await measure(
            this,
            setComponentTemplate(
              precompileTemplate(
                '{{state.other}}{{#each (array (helper Count state.arg)) as |h|}}<em>{{h}}</em>{{/each}}',
                { strictMode: true, scope: () => ({ Count, state, array }) }
              ),
              class extends Host {}
            )
          ),
          once()
        );
      });

      test('template strings: the value of an {{if}}, which leaves and comes back', async function (assert) {
        let seen = await measure(
          this,
          setComponentTemplate(
            precompileTemplate(
              '{{state.other}}<em>{{if state.open (helper Count state.arg) "none"}}</em>',
              { strictMode: true, scope: () => ({ Count, state }) }
            ),
            class extends Host {}
          )
        );
        state.open = false;
        await settled();
        seen.push(texts(this.element), `created ${created}, destroyed ${destroyed}`);
        state.open = true;
        await settled();
        seen.push(texts(this.element), `created ${created}, destroyed ${destroyed}`);
        assert.deepEqual(seen, [
          ...once(),
          'none',
          'created 1, destroyed 1',
          'q#2.1',
          'created 2, destroyed 1',
        ]);
      });
    }
  );
}
