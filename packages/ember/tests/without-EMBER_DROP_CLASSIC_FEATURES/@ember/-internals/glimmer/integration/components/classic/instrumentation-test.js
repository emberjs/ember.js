import {
  moduleFor,
  RenderingTestCase,
  runTask,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';
import { set } from '@ember/object';
import {
  subscribe as instrumentationSubscribe,
  reset as instrumentationReset,
} from '@ember/instrumentation';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { Component } from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Components instrumentation',
      class extends RenderingTestCase {
        constructor() {
          super(...arguments);

          this.resetEvents();

          instrumentationSubscribe('render.component', {
            before: (name, timestamp, payload) => {
              if (payload.view !== this.component) {
                this.actual.before.push(payload);
              }
            },
            after: (name, timestamp, payload) => {
              if (payload.view !== this.component) {
                this.actual.after.push(payload);
              }
            },
          });
        }

        resetEvents() {
          this.expected = {
            before: [],
            after: [],
          };

          this.actual = {
            before: [],
            after: [],
          };
        }

        teardown() {
          this.assert.deepEqual(this.actual.before, [], 'No unexpected events (before)');
          this.assert.deepEqual(this.actual.after, [], 'No unexpected events (after)');
          super.teardown();
          instrumentationReset();
        }

        ['@test zomg'](assert) {
          assert.ok(true);
        }

        ['@test it should receive an instrumentation event for both initial render and updates']() {
          expectClassicComponentDeprecation();

          let testCase = this;

          let BaseClass = class extends Component {
            tagName = '';

            willRender() {
              testCase.expected.before.push(this);
              testCase.expected.after.unshift(this);
            }
          };

          this.owner.register(
            'component:x-bar',
            setComponentTemplate(
              precompileTemplate('[x-bar: {{this.bar}}] {{yield}}'),
              class extends BaseClass {}
            )
          );

          this.owner.register(
            'component:x-baz',
            setComponentTemplate(
              precompileTemplate('[x-baz: {{this.baz}}]'),
              class extends BaseClass {}
            )
          );

          this.owner.register(
            'component:x-bat',
            setComponentTemplate(
              precompileTemplate('[x-bat: {{this.bat}}]'),
              class extends BaseClass {}
            )
          );

          this.render(
            `[-top-level: {{this.foo}}] {{#x-bar bar=this.bar}}{{x-baz baz=this.baz}}{{/x-bar}} {{x-bat bat=this.bat}}`,
            {
              foo: 'foo',
              bar: 'bar',
              baz: 'baz',
              bat: 'bat',
            }
          );

          this.assertText('[-top-level: foo] [x-bar: bar] [x-baz: baz] [x-bat: bat]');

          this.assertEvents('after initial render', true);

          runTask(() => this.rerender());

          this.assertEvents('after no-op rerender');

          runTask(() => set(this.context, 'foo', 'FOO'));

          this.assertEvents('after updating top-level');

          runTask(() => set(this.context, 'baz', 'BAZ'));

          this.assertEvents('after updating inner-most');

          runTask(() => {
            set(this.context, 'bar', 'BAR');
            set(this.context, 'bat', 'BAT');
          });

          this.assertEvents('after updating the rest');

          runTask(() => {
            set(this.context, 'foo', 'FOO');
            set(this.context, 'bar', 'BAR');
            set(this.context, 'baz', 'BAZ');
            set(this.context, 'bat', 'BAT');
          });

          this.assertEvents('after reset');
        }

        assertEvents(label, initialRender = false) {
          let { actual, expected } = this;

          this.assert.strictEqual(
            actual.before.length,
            actual.after.length,
            `${label}: before and after callbacks should be balanced`
          );

          this._assertEvents(`${label} (before):`, actual.before, expected.before, initialRender);
          this._assertEvents(`${label} (after):`, actual.before, expected.before, initialRender);

          this.resetEvents();
        }

        _assertEvents(label, actual, expected, initialRender) {
          this.assert.equal(
            actual.length,
            expected.length,
            `${label}: expected ${expected.length} and got ${actual.length}`
          );

          actual.forEach((payload, i) => this.assertPayload(payload, expected[i], initialRender));
        }

        assertPayload(payload, component, initialRender) {
          this.assert.equal(payload.object, component.toString(), 'payload.object');
          this.assert.ok(payload.containerKey, 'the container key should be present');
          this.assert.equal(
            payload.containerKey,
            component._debugContainerKey,
            'payload.containerKey'
          );
          this.assert.equal(payload.view, component, 'payload.view');
          this.assert.strictEqual(payload.initialRender, initialRender, 'payload.initialRender');
        }
      }
    );
  }
}
