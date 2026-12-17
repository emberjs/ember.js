import { Helper } from '@ember/-internals/glimmer';
import { set, get } from '@ember/object';
import { RenderingTestCase, moduleFor, runTask, runLoopSettled } from 'internal-test-helpers';

/*
  The classic `Helper` API: `Helper.extend`, `init`, `this._super`,
  `destroy` and `willDestroy`. The `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` build flag
  removes it, so these tests run only in builds without the flag.
*/
if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{unbound}} (classic)',
    class extends RenderingTestCase {
      async ['@test should be able to render an unbound helper invocation for helpers with dependent keys']() {
        this.registerCustomHelper(
          'capitalizeName',
          Helper.extend({
            destroy() {
              this.removeObserver('value.firstName', this, this.recompute);
              this._super(...arguments);
            },

            compute([value]) {
              if (this.value) {
                this.removeObserver('value.firstName', this, this.recompute);
              }
              this.set('value', value);
              this.addObserver('value.firstName', this, this.recompute);
              return value ? get(value, 'firstName').toUpperCase() : '';
            },
          })
        );

        this.registerCustomHelper(
          'concatNames',
          Helper.extend({
            destroy() {
              this.teardown();
              this._super(...arguments);
            },
            teardown() {
              this.removeObserver('value.firstName', this, this.recompute);
              this.removeObserver('value.lastName', this, this.recompute);
            },
            compute([value]) {
              if (this.value) {
                this.teardown();
              }
              this.set('value', value);
              this.addObserver('value.firstName', this, this.recompute);
              this.addObserver('value.lastName', this, this.recompute);
              return (value ? get(value, 'firstName') : '') + (value ? get(value, 'lastName') : '');
            },
          })
        );

        this.render(
          `{{capitalizeName this.person}} {{unbound (capitalizeName this.person)}} {{concatNames this.person}} {{unbound (concatNames this.person)}}`,
          {
            person: {
              firstName: 'shooby',
              lastName: 'taylor',
            },
          }
        );

        this.assertText('SHOOBY SHOOBY shoobytaylor shoobytaylor');

        runTask(() => this.rerender());
        await runLoopSettled();

        this.assertText('SHOOBY SHOOBY shoobytaylor shoobytaylor');

        runTask(() => set(this.context, 'person.firstName', 'sally'));
        await runLoopSettled();

        this.assertText('SALLY SHOOBY sallytaylor shoobytaylor');

        runTask(() =>
          set(this.context, 'person', {
            firstName: 'shooby',
            lastName: 'taylor',
          })
        );
        await runLoopSettled();

        this.assertText('SHOOBY SHOOBY shoobytaylor shoobytaylor');
      }

      async ['@test should be able to render an unbound helper invocation with bound hash options']() {
        this.registerCustomHelper(
          'capitalizeName',
          Helper.extend({
            destroy() {
              this.removeObserver('value.firstName', this, this.recompute);
              this._super(...arguments);
            },

            compute([value]) {
              if (this.value) {
                this.removeObserver('value.firstName', this, this.recompute);
              }
              this.set('value', value);
              this.addObserver('value.firstName', this, this.recompute);
              return value ? get(value, 'firstName').toUpperCase() : '';
            },
          })
        );

        this.registerCustomHelper(
          'concatNames',
          Helper.extend({
            destroy() {
              this.teardown();
              this._super(...arguments);
            },
            teardown() {
              this.removeObserver('value.firstName', this, this.recompute);
              this.removeObserver('value.lastName', this, this.recompute);
            },
            compute([value]) {
              if (this.value) {
                this.teardown();
              }
              this.set('value', value);
              this.addObserver('value.firstName', this, this.recompute);
              this.addObserver('value.lastName', this, this.recompute);
              return (value ? get(value, 'firstName') : '') + (value ? get(value, 'lastName') : '');
            },
          })
        );

        this.render(
          `{{capitalizeName this.person}} {{unbound (capitalizeName this.person)}} {{concatNames this.person}} {{unbound (concatNames this.person)}}`,
          {
            person: {
              firstName: 'shooby',
              lastName: 'taylor',
            },
          }
        );
        await runLoopSettled();

        this.assertText('SHOOBY SHOOBY shoobytaylor shoobytaylor');

        runTask(() => this.rerender());
        await runLoopSettled();

        this.assertText('SHOOBY SHOOBY shoobytaylor shoobytaylor');

        runTask(() => set(this.context, 'person.firstName', 'sally'));
        await runLoopSettled();

        this.assertText('SALLY SHOOBY sallytaylor shoobytaylor');

        runTask(() =>
          set(this.context, 'person', {
            firstName: 'shooby',
            lastName: 'taylor',
          })
        );

        this.assertText('SHOOBY SHOOBY shoobytaylor shoobytaylor');
      }
    }
  );
}
