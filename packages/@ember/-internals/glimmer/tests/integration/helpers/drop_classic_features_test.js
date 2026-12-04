import Helper from '@ember/component/helper';
import EmberObject from '@ember/object/lib/ember-object';
import { set } from '@ember/object';
import { getOwner } from '@ember/owner';
import { isDestroyed, registerDestructor } from '@ember/destroyable';
import { RenderingTestCase, moduleFor, runTask } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: Helper',
    class extends RenderingTestCase {
      ['@test Helper extends only one private base class'](assert) {
        let base = Object.getPrototypeOf(Helper);

        assert.strictEqual(Object.getPrototypeOf(base), Function.prototype);
        assert.strictEqual(Object.getPrototypeOf(base.prototype), Object.prototype);
        assert.notOk(new Helper() instanceof EmberObject);
      }

      ['@test the owner passes itself to the constructor'](assert) {
        let instance;
        let { owner } = this;

        this.registerCustomHelper(
          'hello-world',
          class extends Helper {
            constructor(owner) {
              super(owner);
              assert.step('constructor');
              assert.strictEqual(getOwner(this), owner, 'the owner is set in the constructor');
              instance = this;
            }

            compute([name]) {
              assert.step(`compute ${name}`);
              return `hello ${name}`;
            }
          }
        );

        this.render('{{hello-world "tomster"}}');

        this.assertText('hello tomster');
        assert.verifySteps(['constructor', 'compute tomster']);
        assert.notOk(instance instanceof EmberObject);
        assert.strictEqual(getOwner(instance), owner);
      }

      ['@test create() assigns its properties after the class fields'](assert) {
        this.owner.register(
          'helper:main',
          class extends Helper {
            name = 'field';
            other = 'field';
          }
        );

        let helper = this.owner.factoryFor('helper:main').create({ name: 'prop' });

        assert.strictEqual(helper.name, 'prop', 'the property replaces the class field');
        assert.strictEqual(helper.other, 'field', 'a class field without a property stays');
      }

      ['@test compute runs again when the arguments change'](assert) {
        this.registerCustomHelper(
          'hello-world',
          class extends Helper {
            constructor(owner) {
              super(owner);
              assert.step('constructor');
            }

            compute([name]) {
              assert.step(`compute ${name}`);
              return `hello ${name}`;
            }
          }
        );

        this.render('{{hello-world this.name}}', { name: 'tomster' });

        this.assertText('hello tomster');

        runTask(() => this.context.set('name', 'zoey'));

        this.assertText('hello zoey');
        assert.verifySteps(['constructor', 'compute tomster', 'compute zoey']);
      }

      ['@test recompute runs compute again'](assert) {
        let instance;
        let phrase = 'first';

        this.registerCustomHelper(
          'phrase',
          class extends Helper {
            constructor(owner) {
              super(owner);
              instance = this;
            }

            compute() {
              assert.step(`compute ${phrase}`);
              return phrase;
            }
          }
        );

        this.render('{{phrase}}');

        this.assertText('first');

        phrase = 'second';
        runTask(() => instance.recompute());

        this.assertText('second');
        assert.verifySteps(['compute first', 'compute second']);
      }

      ['@test compute can be a class field']() {
        this.registerCustomHelper(
          'some-helper',
          class extends Helper {
            compute = ([value]) => `got ${value}`;
          }
        );

        this.render('{{some-helper "x"}}');

        this.assertText('got x');
      }

      ['@test a destructor runs once when the template output goes away'](assert) {
        let instance;

        this.registerCustomHelper(
          'some-helper',
          class extends Helper {
            constructor(owner) {
              super(owner);
              instance = this;
              registerDestructor(this, () => assert.step('destructor'));
            }

            compute() {
              return 'value';
            }
          }
        );

        this.render('{{#if this.show}}{{some-helper}}{{/if}}', { show: true });

        assert.verifySteps([]);

        runTask(() => set(this.context, 'show', false));

        assert.verifySteps(['destructor']);
        assert.true(isDestroyed(instance));
      }

      ['@test the helper manager does not call willDestroy'](assert) {
        let instance;

        this.registerCustomHelper(
          'some-helper',
          class extends Helper {
            constructor(owner) {
              super(owner);
              instance = this;
            }

            compute() {
              return 'value';
            }

            willDestroy() {
              assert.step('willDestroy');
            }
          }
        );

        this.render('{{#if this.show}}{{some-helper}}{{/if}}', { show: true });

        runTask(() => set(this.context, 'show', false));

        assert.verifySteps([]);
        assert.true(isDestroyed(instance));
      }

      ['@test a helper has no destroy method'](assert) {
        let instance;

        this.registerCustomHelper(
          'some-helper',
          class extends Helper {
            constructor(owner) {
              super(owner);
              instance = this;
            }

            compute() {
              return 'value';
            }
          }
        );

        this.render('{{some-helper}}');

        assert.false('destroy' in instance);
      }

      ['@test a helper in a subexpression can recompute'](assert) {
        let instance;
        let phrase = 'overcomes by';

        this.registerCustomHelper(
          'dynamic-segment',
          class extends Helper {
            constructor(owner) {
              super(owner);
              instance = this;
            }

            compute() {
              return phrase;
            }
          }
        );

        this.registerHelper('join-words', (params) => params.join(' '));

        this.render('{{join-words "Who" (dynamic-segment) "force"}}');

        this.assertText('Who overcomes by force');

        phrase = 'believes his';
        runTask(() => instance.recompute());

        this.assertText('Who believes his force');
        assert.ok(instance instanceof Helper);
      }
    }
  );
}
