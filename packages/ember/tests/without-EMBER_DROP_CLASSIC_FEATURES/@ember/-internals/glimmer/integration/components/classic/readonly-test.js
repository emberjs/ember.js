import {
  RenderingTestCase,
  moduleFor,
  runTask,
  expectClassicComponentDeprecation,
  expectReadonlyHelperDeprecation,
} from 'internal-test-helpers';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { set, get } from '@ember/object';
import { Component } from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (
    !DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved &&
    !DEPRECATIONS.DEPRECATE_READONLY_HELPER.isRemoved
  ) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{readonly}} (classic component)',
      class extends RenderingTestCase {
        ['@test {{readonly}} of a path should work']() {
          expectClassicComponentDeprecation();
          expectReadonlyHelperDeprecation();

          let component;

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(
              precompileTemplate('{{this.value}}'),
              class extends Component {
                didInsertElement() {
                  component = this;
                }
              }
            )
          );

          this.render('{{foo-bar value=(readonly this.val)}}', {
            val: 12,
          });

          this.assertText('12');

          this.assertStableRerender();

          runTask(() => set(component, 'value', 13));
          this.assert.notOk(component.attrs.value.update);

          this.assertText('13', 'local property is updated');
          this.assert.equal(get(this.context, 'val'), 12, 'upstream attribute is not updated');

          // No U-R
        }

        '@test updating a {{readonly}} property from above works'(assert) {
          expectClassicComponentDeprecation();
          expectReadonlyHelperDeprecation();

          let component;

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(
              precompileTemplate('{{this.value}}'),
              class extends Component {
                init() {
                  super.init(...arguments);
                  component = this;
                }
              }
            )
          );

          this.render('{{foo-bar value=(readonly this.thing)}}', {
            thing: 'initial',
          });

          this.assertText('initial');

          this.assertStableRerender();

          assert.strictEqual(component.attrs.value, 'initial', 'no mutable cell');
          assert.strictEqual(get(component, 'value'), 'initial', 'no mutable cell');
          assert.strictEqual(this.context.thing, 'initial');

          runTask(() => set(this.context, 'thing', 'updated!'));

          this.assertText('updated!');
          assert.strictEqual(
            component.attrs.value,
            'updated!',
            'passed down value was set in attrs'
          );
          assert.strictEqual(get(component, 'value'), 'updated!', 'passed down value was set');

          runTask(() => set(this.context, 'thing', 'initial'));

          this.assertText('initial');
        }

        '@test updating a nested path of a {{readonly}}'(assert) {
          expectClassicComponentDeprecation();
          expectReadonlyHelperDeprecation();

          let component;

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(
              precompileTemplate('{{this.value.prop}}'),
              class extends Component {
                didInsertElement() {
                  component = this;
                }
              }
            )
          );

          this.render('{{foo-bar value=(readonly this.thing)}}', {
            thing: {
              prop: 'initial',
            },
          });

          this.assertText('initial');

          this.assertStableRerender();

          assert.notOk(component.attrs.value.update, 'no update available');
          assert.deepEqual(get(component, 'value'), { prop: 'initial' });
          assert.deepEqual(this.context.thing, { prop: 'initial' });

          runTask(() => set(component, 'value.prop', 'updated!'));

          this.assertText('updated!', 'nested path is updated');
          assert.deepEqual(get(component, 'value'), { prop: 'updated!' });
          assert.deepEqual(this.context.thing, { prop: 'updated!' });

          runTask(() => set(component, 'value.prop', 'initial'));

          this.assertText('initial');
        }

        ['@test {{readonly}} of a string renders correctly']() {
          expectClassicComponentDeprecation();
          expectReadonlyHelperDeprecation();

          let component;

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(
              precompileTemplate('{{this.value}}'),
              class extends Component {
                didInsertElement() {
                  component = this;
                }
              }
            )
          );

          this.render('{{foo-bar value=(readonly "12")}}');

          this.assertText('12');

          this.assertStableRerender();

          this.assert.notOk(component.attrs.value.update);
          this.assert.strictEqual(get(component, 'value'), '12');

          runTask(() => set(component, 'value', '13'));

          this.assertText('13', 'local property is updated');
          this.assert.strictEqual(get(component, 'value'), '13');

          runTask(() => set(component, 'value', '12'));

          this.assertText('12');
        }

        ['@test {{mut}} of a {{readonly}} mutates only the middle and bottom tiers']() {
          expectClassicComponentDeprecation();
          expectReadonlyHelperDeprecation();

          let middle, bottom;

          this.owner.register(
            'component:x-bottom',
            setComponentTemplate(
              precompileTemplate('{{this.bar}}'),
              class extends Component {
                didInsertElement() {
                  bottom = this;
                }
              }
            )
          );

          this.owner.register(
            'component:x-middle',
            setComponentTemplate(
              precompileTemplate('{{this.foo}} {{x-bottom bar=(mut this.foo)}}'),
              class extends Component {
                didInsertElement() {
                  middle = this;
                }
              }
            )
          );

          this.render('{{x-middle foo=(readonly this.val)}}', {
            val: 12,
          });

          this.assertText('12 12');

          this.assertStableRerender();

          this.assert.equal(get(bottom, 'bar'), 12, "bottom's local bar received the value");
          this.assert.equal(get(middle, 'foo'), 12, "middle's local foo received the value");

          // updating the mut-cell directly
          runTask(() => bottom.attrs.bar.update(13));

          this.assert.equal(
            get(bottom, 'bar'),
            13,
            "bottom's local bar was updated after set of bottom's bar"
          );
          this.assert.equal(
            get(middle, 'foo'),
            13,
            "middle's local foo was updated after set of bottom's bar"
          );
          this.assertText('13 13');
          this.assert.equal(get(this.context, 'val'), 12, 'But context val is not updated');

          runTask(() => set(bottom, 'bar', 14));

          this.assert.equal(
            get(bottom, 'bar'),
            14,
            "bottom's local bar was updated after set of bottom's bar"
          );
          this.assert.equal(
            get(middle, 'foo'),
            14,
            "middle's local foo was updated after set of bottom's bar"
          );
          this.assertText('14 14');
          this.assert.equal(get(this.context, 'val'), 12, 'But context val is not updated');

          this.assert.notOk(middle.attrs.foo.update, "middle's foo attr is not a mutable cell");
          runTask(() => set(middle, 'foo', 15));

          this.assertText('15 15');
          this.assert.equal(get(middle, 'foo'), 15, "set of middle's foo took effect");
          this.assert.equal(
            get(bottom, 'bar'),
            15,
            "bottom's local bar was updated after set of middle's foo"
          );
          this.assert.equal(get(this.context, 'val'), 12, 'Context val remains unchanged');

          runTask(() => set(this.context, 'val', 10));

          this.assertText('10 10');
          this.assert.equal(
            get(bottom, 'bar'),
            10,
            "bottom's local bar was updated after set of context's val"
          );
          this.assert.equal(
            get(middle, 'foo'),
            10,
            "middle's local foo was updated after set of context's val"
          );

          // setting as a normal property
          runTask(() => set(bottom, 'bar', undefined));

          this.assertText(' ');
          this.assert.equal(
            get(bottom, 'bar'),
            undefined,
            "bottom's local bar was updated to a falsy value"
          );
          this.assert.equal(
            get(middle, 'foo'),
            undefined,
            "middle's local foo was updated to a falsy value"
          );

          runTask(() => set(this.context, 'val', 12));
          this.assertText('12 12', 'bottom and middle were both reset');
        }
      }
    );
  }
}
