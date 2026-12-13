import {
  RenderingTestCase,
  moduleFor,
  styles,
  runTask,
  expectClassicComponentDeprecation,
  testUnless,
  expectMutHelperDeprecation,
} from 'internal-test-helpers';
import { set, get, computed } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import {
  Component as EmberComponent,
  htmlSafe,
} from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{mut}} (classic component)',
      class extends RenderingTestCase {
        [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} a simple mutable binding using \`mut\` propagates properly`]() {
          expectClassicComponentDeprecation();
          expectMutHelperDeprecation();

          let bottom;

          this.owner.register(
            'component:bottom-mut',
            setComponentTemplate(
              precompileTemplate('{{this.setMe}}'),
              class extends EmberComponent {
                didInsertElement() {
                  bottom = this;
                }
              }
            )
          );

          this.owner.register(
            'component:middle-mut',
            setComponentTemplate(
              precompileTemplate('{{bottom-mut setMe=this.value}}'),
              class extends EmberComponent {}
            )
          );

          this.render('{{middle-mut value=(mut this.val)}}', {
            val: 12,
          });

          this.assertText('12', 'the data propagated downwards');

          this.assertStableRerender();

          runTask(() => bottom.attrs.setMe.update(13));

          this.assertText('13', 'the set took effect');
          this.assert.strictEqual(get(bottom, 'setMe'), 13, "the set took effect on bottom's prop");
          this.assert.strictEqual(
            bottom.attrs.setMe.value,
            13,
            "the set took effect on bottom's attr"
          );
          this.assert.strictEqual(get(this.context, 'val'), 13, 'the set propagated back up');

          runTask(() => set(bottom, 'setMe', 14));

          this.assertText('14', 'the set took effect');
          this.assert.strictEqual(get(bottom, 'setMe'), 14, "the set took effect on bottom's prop");
          this.assert.strictEqual(
            bottom.attrs.setMe.value,
            14,
            "the set took effect on bottom's attr"
          );
          this.assert.strictEqual(get(this.context, 'val'), 14, 'the set propagated back up');

          runTask(() => set(this.context, 'val', 12));

          this.assertText('12');
        }

        [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} a simple mutable binding using \`mut\` inserts into the DOM`]() {
          expectClassicComponentDeprecation();
          expectMutHelperDeprecation();

          let bottom, middle;

          this.owner.register(
            'component:bottom-mut',
            setComponentTemplate(
              precompileTemplate('{{this.setMe}}'),
              class extends EmberComponent {
                didInsertElement() {
                  bottom = this;
                }
              }
            )
          );

          this.owner.register(
            'component:middle-mut',
            setComponentTemplate(
              precompileTemplate('{{bottom-mut setMe=(mut this.value)}}'),
              class extends EmberComponent {
                didInsertElement() {
                  middle = this;
                }
              }
            )
          );

          this.render('{{middle-mut value=(mut this.val)}}', {
            val: 12,
          });

          this.assertText('12', 'the data propagated downwards');

          this.assertStableRerender();

          runTask(() => bottom.attrs.setMe.update(13));

          this.assertText('13', 'the set took effect');
          this.assert.strictEqual(get(bottom, 'setMe'), 13, "the set took effect on bottom's prop");
          this.assert.strictEqual(
            bottom.attrs.setMe.value,
            13,
            "the set took effect on bottom's attr"
          );
          this.assert.strictEqual(get(middle, 'value'), 13, "the set propagated to middle's prop");
          this.assert.strictEqual(
            middle.attrs.value.value,
            13,
            "the set propagated to middle's attr"
          );
          this.assert.strictEqual(get(this.context, 'val'), 13, 'the set propagated back up');

          runTask(() => set(bottom, 'setMe', 14));

          this.assertText('14', 'the set took effect');
          this.assert.strictEqual(get(bottom, 'setMe'), 14, "the set took effect on bottom's prop");
          this.assert.strictEqual(
            bottom.attrs.setMe.value,
            14,
            "the set took effect on bottom's attr"
          );
          this.assert.strictEqual(get(middle, 'value'), 14, "the set propagated to middle's prop");
          this.assert.strictEqual(
            middle.attrs.value.value,
            14,
            "the set propagated to middle's attr"
          );
          this.assert.strictEqual(get(this.context, 'val'), 14, 'the set propagated back up');

          runTask(() => set(this.context, 'val', 12));

          this.assertText('12');
        }

        // See https://github.com/emberjs/ember.js/commit/807a0cd for an explanation of this test
        ['@test using a string value through middle tier does not trigger assertion (due to the auto-mut transform)']() {
          expectClassicComponentDeprecation();

          let bottom;

          this.owner.register(
            'component:bottom-mut',
            setComponentTemplate(
              precompileTemplate('{{this.stuff}}'),
              class extends EmberComponent {
                didInsertElement() {
                  bottom = this;
                }
              }
            )
          );

          this.owner.register(
            'component:middle-mut',
            setComponentTemplate(
              precompileTemplate('{{bottom-mut stuff=this.value}}'),
              class extends EmberComponent {}
            )
          );

          this.render('{{middle-mut value="foo"}}');

          this.assert.equal(get(bottom, 'stuff'), 'foo', 'the data propagated');
          this.assertText('foo');

          this.assertStableRerender();

          // No U-R for this test
        }

        [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} {{readonly}} of a {{mut}} is converted into an immutable binding`]() {
          expectClassicComponentDeprecation();
          expectMutHelperDeprecation();

          let middle, bottom;

          this.owner.register(
            'component:bottom-mut',
            setComponentTemplate(
              precompileTemplate('{{this.setMe}}'),
              class extends EmberComponent {
                didInsertElement() {
                  bottom = this;
                }
              }
            )
          );

          this.owner.register(
            'component:middle-mut',
            setComponentTemplate(
              precompileTemplate('{{bottom-mut setMe=(readonly this.value)}}'),
              class extends EmberComponent {
                didInsertElement() {
                  middle = this;
                }
              }
            )
          );

          this.render('{{middle-mut value=(mut this.val)}}', {
            val: 12,
          });

          this.assertText('12');

          this.assertStableRerender();

          runTask(() => middle.attrs.value.update(13));

          this.assert.strictEqual(get(middle, 'value'), 13, "the set took effect on middle's prop");
          this.assert.strictEqual(
            middle.attrs.value.value,
            13,
            "the set took effect on middle's attr"
          );

          runTask(() => set(middle, 'value', 14));

          this.assert.strictEqual(get(middle, 'value'), 14, "the set took effect on middle's prop");
          this.assert.strictEqual(
            middle.attrs.value.value,
            14,
            "the set took effect on middle's attr"
          );
          this.assert.strictEqual(
            bottom.attrs.setMe,
            14,
            'the mutable binding has been converted to an immutable cell'
          );
          this.assertText('14');
          this.assert.strictEqual(get(this.context, 'val'), 14, 'the set propagated back up');

          runTask(() => set(this.context, 'val', 12));

          this.assertText('12');
        }

        [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} a simple mutable binding using {{mut}} is available in hooks`]() {
          expectClassicComponentDeprecation();
          expectMutHelperDeprecation();

          let bottom;
          let willRender = [];
          let didInsert = [];

          this.owner.register(
            'component:bottom-mut',
            setComponentTemplate(
              precompileTemplate('{{this.setMe}}'),
              class extends EmberComponent {
                willRender() {
                  willRender.push(get(this, 'setMe'));
                }
                didInsertElement() {
                  didInsert.push(get(this, 'setMe'));
                  bottom = this;
                }
              }
            )
          );

          this.owner.register(
            'component:middle-mut',
            setComponentTemplate(
              precompileTemplate('{{bottom-mut setMe=(mut this.value)}}'),
              class extends EmberComponent {}
            )
          );

          this.render('{{middle-mut value=(mut this.val)}}', {
            val: 12,
          });

          this.assert.deepEqual(willRender, [12], 'willReceive is [12]');
          this.assert.deepEqual(didInsert, [12], 'didInsert is [12]');
          this.assertText('12');

          this.assertStableRerender();

          this.assert.deepEqual(willRender, [12], 'willReceive is [12]');
          this.assert.deepEqual(didInsert, [12], 'didInsert is [12]');
          this.assert.strictEqual(get(bottom, 'setMe'), 12, 'the data propagated');

          runTask(() => bottom.attrs.setMe.update(13));

          this.assert.strictEqual(get(bottom, 'setMe'), 13, "the set took effect on bottom's prop");
          this.assert.strictEqual(
            bottom.attrs.setMe.value,
            13,
            "the set took effect on bottom's attr"
          );
          this.assert.strictEqual(get(this.context, 'val'), 13, 'the set propagated back up');

          runTask(() => set(bottom, 'setMe', 14));

          this.assert.strictEqual(get(bottom, 'setMe'), 14, "the set took effect on bottom's prop");
          this.assert.strictEqual(
            bottom.attrs.setMe.value,
            14,
            "the set took effect on bottom's attr"
          );
          this.assert.strictEqual(get(this.context, 'val'), 14, 'the set propagated back up');

          runTask(() => set(this.context, 'val', 12));

          this.assertText('12');
        }

        [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} a mutable binding with a backing computed property and attribute present in the root of the component is updated when the upstream property invalidates #11023`]() {
          expectClassicComponentDeprecation();
          expectMutHelperDeprecation();

          let bottom, middle;

          this.owner.register(
            'component:bottom-mut',
            setComponentTemplate(
              precompileTemplate('{{this.thingy}}'),
              class extends EmberComponent {
                thingy = null;
                didInsertElement() {
                  bottom = this;
                }
              }
            )
          );

          this.owner.register(
            'component:middle-mut',
            setComponentTemplate(
              precompileTemplate('{{bottom-mut thingy=(mut this.val)}}'),
              class extends EmberComponent {
                baseValue = 12;
                @computed('baseValue')
                get val() {
                  return this.baseValue;
                }
                didInsertElement() {
                  middle = this;
                }
              }
            )
          );

          this.render('{{middle-mut}}');

          this.assert.strictEqual(get(bottom, 'thingy'), 12, 'data propagated');
          this.assertText('12');

          this.assertStableRerender();

          runTask(() => set(middle, 'baseValue', 13));

          this.assert.strictEqual(get(middle, 'val'), 13, 'the set took effect');
          this.assert.strictEqual(
            bottom.attrs.thingy.value,
            13,
            "the set propagated down to bottom's attrs"
          );
          this.assert.strictEqual(
            get(bottom, 'thingy'),
            13,
            "the set propagated down to bottom's prop"
          );
          this.assertText('13');

          runTask(() => set(middle, 'baseValue', 12));

          this.assertText('12');
        }

        ['@test automatic mutable bindings exposes a mut cell in attrs']() {
          expectClassicComponentDeprecation();

          let inner;

          this.owner.register(
            'component:x-inner',
            setComponentTemplate(
              precompileTemplate('{{this.foo}}'),
              class extends EmberComponent {
                didInsertElement() {
                  inner = this;
                }
              }
            )
          );

          this.owner.register(
            'component:x-outer',
            setComponentTemplate(
              precompileTemplate('{{x-inner foo=this.bar}}'),
              class extends EmberComponent {}
            )
          );

          this.render('{{x-outer bar=this.baz}}', { baz: 'foo' });

          this.assertText('foo');

          this.assertStableRerender();

          runTask(() => inner.attrs.foo.update('bar'));

          this.assert.equal(inner.attrs.foo.value, 'bar');
          this.assert.equal(get(inner, 'foo'), 'bar');
          this.assertText('bar');

          runTask(() => inner.attrs.foo.update('foo'));

          this.assertText('foo');
        }

        ['@test automatic mutable bindings tolerate undefined non-stream inputs and attempts to set them']() {
          expectClassicComponentDeprecation();

          let inner;

          this.owner.register(
            'component:x-inner',
            setComponentTemplate(
              precompileTemplate('{{@model}}'),
              class extends EmberComponent {
                didInsertElement() {
                  inner = this;
                }
              }
            )
          );

          this.owner.register(
            'component:x-outer',
            setComponentTemplate(
              precompileTemplate('{{x-inner model=this.nonexistent}}'),
              class extends EmberComponent {}
            )
          );

          this.render('{{x-outer}}');

          this.assertText('');

          this.assertStableRerender();

          runTask(() => inner.attrs.model.update(42));

          this.assert.equal(inner.attrs.model.value, 42);
          this.assert.equal(get(inner, 'model'), 42);
          this.assertText('42');

          runTask(() => inner.attrs.model.update(undefined));

          this.assertText('');
        }

        ['@test automatic mutable bindings tolerate constant non-stream inputs and attempts to set them']() {
          expectClassicComponentDeprecation();

          let inner;

          this.owner.register(
            'component:x-inner',
            setComponentTemplate(
              precompileTemplate('hello{{@model}}'),
              class extends EmberComponent {
                didInsertElement() {
                  inner = this;
                }
              }
            )
          );

          this.owner.register(
            'component:x-outer',
            setComponentTemplate(
              precompileTemplate(
                // Use `this.x` here instead of `@x` to let `x-inner` mutate `this.x`.
                // `@x` points to the literal binding from `x-outer`, which is of
                // course immutable.
                '{{x-inner model=this.x}}'
              ),
              class extends EmberComponent {}
            )
          );

          this.render('{{x-outer x="foo"}}');

          this.assertText('hellofoo');

          this.assertStableRerender();

          runTask(() => inner.attrs.model.update(42));

          this.assert.equal(inner.attrs.model.value, 42);
          this.assert.equal(get(inner, 'model'), 42);
          this.assertText('hello42');

          runTask(() => inner.attrs.model.update('foo'));

          this.assertText('hellofoo');
        }
      }
    );

    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Mutable Bindings used in Computed Properties that are bound as attributeBindings (classic component)',
      class extends RenderingTestCase {
        [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} an attribute binding of a computed property of a 2-way bound attr recomputes when the attr changes`]() {
          expectClassicComponentDeprecation();
          expectMutHelperDeprecation();

          let input, output;

          this.owner.register(
            'component:x-input',
            class extends EmberComponent {
              didInsertElement() {
                input = this;
              }
            }
          );

          this.owner.register(
            'component:x-output',
            setComponentTemplate(
              precompileTemplate('{{this.height}}'),
              class extends EmberComponent {
                attributeBindings = ['style'];
                didInsertElement() {
                  output = this;
                }
                @computed('height')
                get style() {
                  let height = this.get('height');
                  return htmlSafe(`height: ${height}px;`);
                }
                height = 20;
              }
            )
          );

          this.render('{{x-output height=this.height}}{{x-input height=(mut this.height)}}', {
            height: 60,
          });

          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 60px;') },
            content: '60',
          });

          this.assertStableRerender();

          runTask(() => input.attrs.height.update(35));

          this.assert.strictEqual(get(output, 'height'), 35, 'the set took effect');
          this.assert.strictEqual(get(this.context, 'height'), 35, 'the set propagated back up');
          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 35px;') },
            content: '35',
          });

          runTask(() => set(input, 'height', 36));

          this.assert.strictEqual(get(output, 'height'), 36, 'the set took effect');
          this.assert.strictEqual(get(this.context, 'height'), 36, 'the set propagated back up');
          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 36px;') },
            content: '36',
          });

          runTask(() => set(this.context, 'height', 60));

          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 60px;') },
            content: '60',
          });
          this.assert.strictEqual(get(input, 'height'), 60);
        }

        [`${testUnless(DEPRECATIONS.DEPRECATE_MUT_HELPER.isRemoved)} an attribute binding of a computed property with a setter of a 2-way bound attr recomputes when the attr changes`]() {
          expectClassicComponentDeprecation();
          expectMutHelperDeprecation();

          let input, output;

          this.owner.register(
            'component:x-input',
            class extends EmberComponent {
              didInsertElement() {
                input = this;
              }
            }
          );

          this.owner.register(
            'component:x-output',
            setComponentTemplate(
              precompileTemplate('{{this.width}}x{{this.height}}'),
              class extends EmberComponent {
                attributeBindings = ['style'];
                didInsertElement() {
                  output = this;
                }
                @computed('height', 'width')
                get style() {
                  let height = this.get('height');
                  let width = this.get('width');
                  return htmlSafe(`height: ${height}px; width: ${width}px;`);
                }
                height = 20;
                @computed('height')
                get width() {
                  return this.get('height') * 2;
                }
                set width(width) {
                  this.set('height', width / 2);
                }
              }
            )
          );

          this.render('{{x-output width=this.width}}{{x-input width=(mut this.width)}}', {
            width: 70,
          });

          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 35px; width: 70px;') },
            content: '70x35',
          });

          this.assertStableRerender();

          runTask(() => set(input, 'width', 80));

          this.assert.strictEqual(get(output, 'width'), 80, 'the set took effect');
          this.assert.strictEqual(get(this.context, 'width'), 80, 'the set propagated back up');
          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 40px; width: 80px;') },
            content: '80x40',
          });

          runTask(() => input.attrs.width.update(90));

          this.assert.strictEqual(get(output, 'width'), 90, 'the set took effect');
          this.assert.strictEqual(get(this.context, 'width'), 90, 'the set propagated back up');
          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 45px; width: 90px;') },
            content: '90x45',
          });

          runTask(() => set(this.context, 'width', 70));

          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 35px; width: 70px;') },
            content: '70x35',
          });
          this.assert.strictEqual(get(input, 'width'), 70);
        }
      }
    );
  }
}
