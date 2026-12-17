import { Helper } from '@ember/-internals/glimmer';
import Component from '@glimmer/component';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { RenderingTestCase, moduleFor, runDestroy, runTask } from 'internal-test-helpers';

/*
  The classic `Helper` API: `Helper.extend`, `init`, `this._super`,
  `destroy` and `willDestroy`. The `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` build flag
  removes it, so these tests run only in builds without the flag.
*/
if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: custom helpers (classic)',
    class extends RenderingTestCase {
      ['@test throws if `this._super` is not called from `init`']() {
        this.registerCustomHelper(
          'hello-world',
          Helper.extend({
            init() {},
          })
        );

        expectAssertion(() => {
          this.render('{{hello-world}}');
        }, /You must call `super.init\(...arguments\);` or `this._super\(...arguments\)` when overriding `init` on a framework object. Please update .*/);
      }

      ['@test class-based helper can recompute a new value'](assert) {
        let destroyCount = 0;
        let computeCount = 0;
        let helper;

        this.registerCustomHelper(
          'hello-world',
          Helper.extend({
            init() {
              this._super(...arguments);
              helper = this;
            },
            compute() {
              return ++computeCount;
            },
            destroy() {
              destroyCount++;
              this._super();
            },
          })
        );

        this.render('{{hello-world}}');

        this.assertText('1');

        runTask(() => this.rerender());

        this.assertText('1');

        runTask(() => helper.recompute());

        this.assertText('2');

        assert.strictEqual(destroyCount, 0, 'destroy is not called on recomputation');
      }

      ['@test class-based helper lifecycle'](assert) {
        let hooks = [];
        let helper;

        this.registerCustomHelper(
          'hello-world',
          Helper.extend({
            init() {
              this._super(...arguments);
              hooks.push('init');
              helper = this;
            },
            compute() {
              hooks.push('compute');
            },
            willDestroy() {
              hooks.push('willDestroy');
              this._super();
            },
            destroy() {
              hooks.push('destroy');
              this._super();
            },
          })
        );

        this.render('{{#if this.show}}{{hello-world}}{{/if}}', {
          show: true,
        });

        assert.deepEqual(hooks, ['init', 'compute']);

        runTask(() => this.rerender());

        assert.deepEqual(hooks, ['init', 'compute']);

        runTask(() => helper.recompute());

        assert.deepEqual(hooks, ['init', 'compute', 'compute']);

        runTask(() => set(this.context, 'show', false));

        assert.deepEqual(hooks, ['init', 'compute', 'compute', 'destroy', 'willDestroy']);
      }

      ['@test class-based helper with static arguments can recompute a new value'](assert) {
        let destroyCount = 0;
        let computeCount = 0;
        let helper;

        this.registerCustomHelper(
          'hello-world',
          Helper.extend({
            init() {
              this._super(...arguments);
              helper = this;
            },
            compute() {
              return ++computeCount;
            },
            destroy() {
              destroyCount++;
              this._super();
            },
          })
        );

        this.render('{{hello-world "whut"}}');

        this.assertText('1');

        runTask(() => this.rerender());

        this.assertText('1');

        runTask(() => helper.recompute());

        this.assertText('2');

        assert.strictEqual(destroyCount, 0, 'destroy is not called on recomputation');
      }

      ['@test class-based helper with static arguments can recompute a new value without a runloop'](
        assert
      ) {
        let destroyCount = 0;
        let computeCount = 0;
        let helper;

        this.registerCustomHelper(
          'hello-world',
          Helper.extend({
            init() {
              this._super(...arguments);
              helper = this;
            },
            compute() {
              return ++computeCount;
            },
            destroy() {
              destroyCount++;
              this._super();
            },
          })
        );

        this.render('{{hello-world "whut"}}');

        this.assertText('1');

        runTask(() => this.rerender());

        this.assertText('1');

        helper.recompute();

        this.assertText('2');

        assert.strictEqual(destroyCount, 0, 'destroy is not called on recomputation');
      }

      ['@test class-based helper compute is called for param changes'](assert) {
        let createCount = 0;
        let computeCount = 0;

        this.registerCustomHelper(
          'hello-world',
          Helper.extend({
            init() {
              this._super(...arguments);
              createCount++;
            },
            compute([value]) {
              computeCount++;
              return `${value}-value`;
            },
          })
        );

        this.render('{{hello-world this.model.name}}', {
          model: { name: 'bob' },
        });

        this.assertText('bob-value');

        assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

        runTask(() => this.rerender());

        this.assertText('bob-value');

        assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

        runTask(() => set(this.context, 'model.name', 'sal'));

        this.assertText('sal-value');

        assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');

        runTask(() => set(this.context, 'model', { name: 'bob' }));

        this.assertText('bob-value');

        assert.strictEqual(computeCount, 3, 'compute is called exactly 3 times');
        assert.strictEqual(createCount, 1, 'helper is only created once');
      }

      ['@test class-based helper is torn down'](assert) {
        let destroyCalled = 0;

        this.registerCustomHelper(
          'some-helper',
          Helper.extend({
            destroy() {
              destroyCalled++;
              this._super(...arguments);
            },
            compute() {
              return 'must define a compute';
            },
          })
        );

        this.render(`{{some-helper}}`);

        runDestroy(this.root);

        assert.strictEqual(destroyCalled, 1, 'destroy called once');
      }

      ['@test class-based helper used in subexpression can recompute']() {
        let helper;
        let phrase = 'overcomes by';

        this.registerCustomHelper(
          'dynamic-segment',
          Helper.extend({
            init() {
              this._super(...arguments);
              helper = this;
            },
            compute() {
              return phrase;
            },
          })
        );

        this.registerCustomHelper(
          'join-words',
          Helper.extend({
            compute(params) {
              return params.join(' ');
            },
          })
        );

        this.render(
          `{{join-words "Who"
                       (dynamic-segment)
                       "force"
                       (join-words (join-words "hath overcome but" "half"))
                       (join-words "his" (join-words "foe"))}}`
        );

        this.assertText('Who overcomes by force hath overcome but half his foe');

        runTask(() => this.rerender());

        this.assertText('Who overcomes by force hath overcome but half his foe');

        phrase = 'believes his';

        runTask(() => helper.recompute());

        this.assertText('Who believes his force hath overcome but half his foe');

        phrase = 'overcomes by';

        runTask(() => helper.recompute());

        this.assertText('Who overcomes by force hath overcome but half his foe');
      }

      ['@test class-based helper used in subexpression can recompute component']() {
        let helper;
        let phrase = 'overcomes by';

        this.registerCustomHelper(
          'dynamic-segment',
          Helper.extend({
            init() {
              this._super(...arguments);
              helper = this;
            },
            compute() {
              return phrase;
            },
          })
        );

        this.registerCustomHelper(
          'join-words',
          Helper.extend({
            compute(params) {
              return params.join(' ');
            },
          })
        );

        this.owner.register(
          'component:some-component',
          setComponentTemplate(
            precompileTemplate('{{@first}} {{@second}} {{@third}} {{@fourth}} {{@fifth}}'),
            class extends Component {}
          )
        );

        this.render(
          `{{some-component first="Who"
                       second=(dynamic-segment)
                       third="force"
                       fourth=(join-words (join-words "hath overcome but" "half"))
                       fifth=(join-words "his" (join-words "foe"))}}`
        );

        this.assertText('Who overcomes by force hath overcome but half his foe');

        runTask(() => this.rerender());

        this.assertText('Who overcomes by force hath overcome but half his foe');

        phrase = 'believes his';

        runTask(() => helper.recompute());

        this.assertText('Who believes his force hath overcome but half his foe');

        phrase = 'overcomes by';

        runTask(() => helper.recompute());

        this.assertText('Who overcomes by force hath overcome but half his foe');
      }

      ['@test class-based helper used in subexpression is destroyed'](assert) {
        let destroyCount = 0;

        this.registerCustomHelper(
          'dynamic-segment',
          Helper.extend({
            phrase: 'overcomes by',
            init() {
              this._super(...arguments);
            },
            compute() {
              return this.phrase;
            },
            destroy() {
              destroyCount++;
              this._super(...arguments);
            },
          })
        );

        this.registerCustomHelper(
          'join-words',
          Helper.extend({
            compute(params) {
              return params.join(' ');
            },
          })
        );

        this.render(
          `{{join-words "Who"
                       (dynamic-segment)
                       "force"
                       (join-words (join-words "hath overcome but" "half"))
                       (join-words "his" (join-words "foe"))}}`
        );

        runDestroy(this.root);

        assert.equal(destroyCount, 1, 'destroy is called after a view is destroyed');
      }
    }
  );
}
