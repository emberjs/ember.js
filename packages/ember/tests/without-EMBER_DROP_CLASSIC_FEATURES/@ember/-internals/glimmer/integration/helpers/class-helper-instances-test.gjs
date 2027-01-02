// A class-based helper is one instance per call in a template and per render
// of the block that holds the call: two calls of one helper, the rows of a
// list and the two renders of a block each have their own. The instance is
// created with its block, destroyed with it, and computes again only when an
// argument its `compute` read changes, or when it asks to (`recompute()`).
//
// The helper here renders which instance computed and how often: `a#1.2` is
// the label "a" from the first instance of the test, on its second compute.
//
// `Helper`, the class, is a classic feature: the tests exist where it does.
import { moduleFor, ApplicationTestCase } from 'internal-test-helpers';
import Component from '@glimmer/component';
import Helper from '@ember/component/helper';
import { setComponentTemplate } from '@ember/component';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let created = 0;
  let destroyed = 0;
  let instances = [];

  class Count extends Helper {
    id = ++created;
    runs = 0;

    constructor(...args) {
      super(...args);
      instances.push(this);
    }

    // Reads its first positional argument only.
    compute([label]) {
      this.runs++;
      return `${label}#${this.id}.${this.runs}`;
    }

    willDestroy() {
      super.willDestroy();
      destroyed++;
    }
  }

  class CountToo extends Count {}

  // Reads its second positional argument and its named argument `n` too.
  class CountAll extends Count {
    compute([label, more], { n }) {
      this.runs++;
      return `${label}${more}${n}#${this.id}.${this.runs}`;
    }
  }

  class State {
    @tracked other = 0;
    @tracked arg = 'p';
    @tracked open = true;
    @tracked items = [{ id: 'x' }, { id: 'y' }, { id: 'z' }];

    reset() {
      this.other = 0;
      this.arg = 'p';
      this.open = true;
      this.items = [{ id: 'x' }, { id: 'y' }, { id: 'z' }];
    }
  }
  let state = new State();

  class Host extends Component {
    state = state;
  }

  let First = <template>
    <em>{{Count 'first'}}</em>
  </template>;
  let Second = <template>
    <em>{{Count 'second'}}</em>
  </template>;

  function reset() {
    created = 0;
    destroyed = 0;
    instances = [];
    state.reset();
  }

  function texts(element) {
    return [...element.querySelectorAll('em')].map((em) => em.textContent.trim()).join(' ');
  }

  module(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Class-based helper: one instance per call',
    function (hooks) {
      // Registered before the rendering setup, so it runs after its teardown.
      hooks.afterEach(function (assert) {
        assert.strictEqual(destroyed, created, 'every instance is destroyed with the render');
      });

      setupRenderingTest(hooks);

      hooks.beforeEach(reset);

      test('two calls with different arguments', async function (assert) {
        await render(
          <template>
            <em>{{Count 'a' state.other}}</em><em>{{Count 'b' state.arg}}</em>
          </template>
        );
        assert.strictEqual(texts(this.element), 'a#1.1 b#2.1', 'each call has its instance');

        state.other++;
        await settled();
        assert.strictEqual(texts(this.element), 'a#1.1 b#2.1', 'an argument compute did not read');

        state.arg = 'q';
        await settled();
        assert.strictEqual(texts(this.element), 'a#1.1 b#2.1', 'the argument of the other call');
        assert.deepEqual([created, destroyed], [2, 0]);
      });

      test('two calls with the same arguments', async function (assert) {
        await render(
          <template>
            <em>{{Count 'a'}}</em><em>{{Count 'a'}}</em>
          </template>
        );
        assert.strictEqual(texts(this.element), 'a#1.1 a#2.1');
      });

      test('recompute() computes the instance it is called on', async function (assert) {
        await render(
          <template>
            <em>{{Count 'a'}}</em><em>{{Count 'b'}}</em>
          </template>
        );
        assert.strictEqual(texts(this.element), 'a#1.1 b#2.1');

        instances[0].recompute();
        await settled();
        assert.strictEqual(texts(this.element), 'a#1.2 b#2.1', 'the first call only');

        instances[1].recompute();
        await settled();
        assert.strictEqual(texts(this.element), 'a#1.2 b#2.2', 'the second call only');
      });

      test('an argument compute reads', async function (assert) {
        await render(
          <template>
            <em>{{CountAll 'a' state.arg n=state.other}}</em><em>{{Count 'b' n=state.other}}</em>
          </template>
        );
        assert.strictEqual(texts(this.element), 'ap0#1.1 b#2.1');

        state.arg = 'q';
        await settled();
        assert.strictEqual(texts(this.element), 'aq0#1.2 b#2.1', 'a positional argument it read');

        state.other++;
        await settled();
        assert.strictEqual(
          texts(this.element),
          'aq1#1.3 b#2.1',
          'a named argument: the helper that read it computes, the other does not'
        );
      });

      test('the rows of a list', async function (assert) {
        await render(
          <template>
            {{#each state.items key='id' as |item|}}<em>{{Count item.id}}</em>{{/each}}
          </template>
        );
        assert.strictEqual(texts(this.element), 'x#1.1 y#2.1 z#3.1', 'each row has its instance');

        state.items = [{ id: 'n' }, ...state.items];
        await settled();
        assert.strictEqual(
          texts(this.element),
          'n#4.1 x#1.1 y#2.1 z#3.1',
          'a new row, a new instance'
        );

        state.items = [...state.items].reverse();
        await settled();
        assert.strictEqual(
          texts(this.element),
          'z#3.1 y#2.1 x#1.1 n#4.1',
          'a row keeps its instance'
        );

        state.items = state.items.slice(1);
        await settled();
        assert.strictEqual(texts(this.element), 'y#2.1 x#1.1 n#4.1');
        assert.deepEqual([created, destroyed], [4, 1], 'a removed row destroys its instance');
      });

      test('a call in an {{#if}}', async function (assert) {
        await render(
          <template>
            {{#if state.open}}<em>{{Count 'a'}}</em>{{/if}}<em>{{Count 'b'}}</em>
          </template>
        );
        assert.strictEqual(texts(this.element), 'a#1.1 b#2.1');

        state.open = false;
        await settled();
        assert.strictEqual(texts(this.element), 'b#2.1');
        assert.deepEqual([created, destroyed], [2, 1], 'destroyed with its block');

        state.open = true;
        await settled();
        assert.strictEqual(texts(this.element), 'a#3.1 b#2.1', 'a new instance for the new block');
        assert.deepEqual([created, destroyed], [3, 1]);
      });

      test('a helper and its subclass, and two components', async function (assert) {
        await render(
          <template>
            <em>{{Count 'a'}}</em><em>{{CountToo 'b'}}</em><First /><Second /><First />
          </template>
        );
        assert.strictEqual(texts(this.element), 'a#1.1 b#2.1 first#3.1 second#4.1 first#5.1');
      });

      test('a template string: two calls, a list and an {{#if}}', async function (assert) {
        await render(
          setComponentTemplate(
            precompileTemplate(
              '<em>{{Count "a" state.other}}</em><em>{{Count "a" state.arg}}</em>{{#if state.open}}<em>{{Count "c"}}</em>{{/if}}{{#each state.items key="id" as |item|}}<em>{{Count item.id}}</em>{{/each}}',
              { strictMode: true, scope: () => ({ Count, state }) }
            ),
            class extends Host {}
          )
        );
        assert.strictEqual(texts(this.element), 'a#1.1 a#2.1 c#3.1 x#4.1 y#5.1 z#6.1');

        state.other++;
        state.arg = 'q';
        await settled();
        assert.strictEqual(texts(this.element), 'a#1.1 a#2.1 c#3.1 x#4.1 y#5.1 z#6.1');

        instances[1].recompute();
        state.open = false;
        await settled();
        assert.strictEqual(texts(this.element), 'a#1.1 a#2.2 x#4.1 y#5.1 z#6.1');
        assert.deepEqual([created, destroyed], [6, 1]);
      });

      test('a helper by name', async function (assert) {
        this.owner.register('helper:count-it', Count);
        await render(
          setComponentTemplate(
            precompileTemplate(
              '<em>{{count-it "a" this.state.other}}</em><em>{{count-it "b" this.state.arg}}</em>{{#if this.state.open}}<em>{{count-it "c"}}</em>{{/if}}'
            ),
            class extends Host {}
          )
        );
        assert.strictEqual(texts(this.element), 'a#1.1 b#2.1 c#3.1');

        state.other++;
        state.arg = 'q';
        await settled();
        assert.strictEqual(
          texts(this.element),
          'a#1.1 b#2.1 c#3.1',
          'arguments compute did not read'
        );

        instances[0].recompute();
        state.open = false;
        await settled();
        assert.strictEqual(texts(this.element), 'a#1.2 b#2.1');
        assert.deepEqual([created, destroyed], [3, 1]);
      });
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Class-based helper: one instance per call, in route templates',
    class extends ApplicationTestCase {
      constructor(assert) {
        super(assert);
        reset();
        this.router.map(function () {
          this.route('a');
          this.route('b');
        });
        this.add(
          'template:application',
          <template>
            <em>{{Count 'app'}}</em>{{outlet}}
          </template>
        );
        this.add(
          'template:a',
          <template>
            <em>{{Count 'a'}}</em>
          </template>
        );
        this.add(
          'template:b',
          <template>
            <em>{{Count 'b'}}</em>
          </template>
        );
      }

      async ['@test the helper of a route is created and destroyed with its template'](assert) {
        await this.visit('/a');
        assert.strictEqual(texts(this.element), 'app#1.1 a#2.1');

        await this.visit('/b');
        assert.strictEqual(texts(this.element), 'app#1.1 b#3.1');
        assert.deepEqual([created, destroyed], [3, 1], 'the helper of the route that was left');

        await this.visit('/a');
        assert.strictEqual(
          texts(this.element),
          'app#1.1 a#4.1',
          'a new instance for the new render'
        );
        assert.deepEqual([created, destroyed], [4, 2]);
      }
    }
  );
}
