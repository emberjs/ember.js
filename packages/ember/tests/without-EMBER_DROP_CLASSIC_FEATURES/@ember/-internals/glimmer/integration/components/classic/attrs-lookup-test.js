import {
  moduleFor,
  RenderingTestCase,
  styles,
  runTask,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { set, computed } from '@ember/object';
import {
  Component,
  htmlSafe,
} from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Components test: attrs lookup (classic component)',
      class extends RenderingTestCase {
        ['@test it should be able to lookup attrs without `attrs.` - template access']() {
          expectClassicComponentDeprecation();

          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(precompileTemplate('{{this.first}}'), class extends Component {})
          );

          this.render(`{{foo-bar first=this.firstAttr}}`, {
            firstAttr: 'first attr',
          });

          this.assertText('first attr');

          runTask(() => this.rerender());

          this.assertText('first attr');

          runTask(() => set(this.context, 'firstAttr', 'second attr'));

          this.assertText('second attr');

          runTask(() => set(this.context, 'firstAttr', 'first attr'));

          this.assertText('first attr');
        }

        ['@test it should be able to lookup attrs without `attrs.` - component access'](assert) {
          expectClassicComponentDeprecation();

          let instance;

          let FooBarComponent = class extends Component {
            init() {
              super.init(...arguments);
              instance = this;
            }
          };
          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(precompileTemplate('{{this.first}}'), FooBarComponent)
          );

          this.render(`{{foo-bar first=this.firstAttr}}`, {
            firstAttr: 'first attr',
          });

          assert.equal(instance.get('first'), 'first attr');

          runTask(() => this.rerender());

          assert.equal(instance.get('first'), 'first attr');

          runTask(() => set(this.context, 'firstAttr', 'second attr'));

          assert.equal(instance.get('first'), 'second attr');

          runTask(() => set(this.context, 'firstAttr', 'first attr'));

          this.assertText('first attr');
        }

        ['@test should be able to modify a provided attr into local state #11571 / #11559'](
          assert
        ) {
          expectClassicComponentDeprecation();

          let instance;
          let FooBarComponent = class extends Component {
            init() {
              super.init(...arguments);
              instance = this;
            }

            didReceiveAttrs() {
              this.set('first', this.get('first').toUpperCase());
            }
          };
          this.owner.register(
            'component:foo-bar',
            setComponentTemplate(precompileTemplate('{{this.first}}'), FooBarComponent)
          );

          this.render(`{{foo-bar first="first attr"}}`);

          assert.equal(instance.get('first'), 'FIRST ATTR', 'component lookup uses local state');
          this.assertText('FIRST ATTR');

          runTask(() => this.rerender());

          assert.equal(
            instance.get('first'),
            'FIRST ATTR',
            'component lookup uses local state during rerender'
          );
          this.assertText('FIRST ATTR');

          // This is testing that passing string literals for use as initial values,
          // so there is no update step
        }

        ['@test should be able to access unspecified attr #12035'](assert) {
          expectClassicComponentDeprecation();

          let instance;
          let wootVal = 'yes';

          let FooBarComponent = class extends Component {
            init() {
              super.init(...arguments);
              instance = this;
            }

            didReceiveAttrs() {
              assert.equal(this.get('woot'), wootVal, 'found attr in didReceiveAttrs');
            }
          };
          this.owner.register('component:foo-bar', FooBarComponent);

          this.render(`{{foo-bar woot=this.woot}}`, {
            woot: wootVal,
          });

          assert.equal(instance.get('woot'), 'yes', 'component found attr');

          runTask(() => this.rerender());

          assert.equal(instance.get('woot'), 'yes', 'component found attr after rerender');

          runTask(() => {
            wootVal = 'nope';
            set(this.context, 'woot', wootVal);
          });

          assert.equal(instance.get('woot'), 'nope', 'component found attr after attr change');

          runTask(() => {
            wootVal = 'yes';
            set(this.context, 'woot', wootVal);
          });

          assert.equal(instance.get('woot'), 'yes', 'component found attr after reset');
        }

        ['@test getAttr() should return the same value as get()'](assert) {
          expectClassicComponentDeprecation();

          assert.expect(DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isEnabled ? 34 : 33);

          let instance;
          let FooBarComponent = class extends Component {
            init() {
              super.init(...arguments);
              instance = this;
            }

            didReceiveAttrs() {
              let rootFirstPositional = this.get('firstPositional');
              let rootFirst = this.get('first');
              let rootSecond = this.get('second');
              let attrFirstPositional = this.getAttr('firstPositional');
              let attrFirst = this.getAttr('first');
              let attrSecond = this.getAttr('second');

              assert.equal(
                rootFirstPositional,
                attrFirstPositional,
                'root property matches attrs value'
              );
              assert.equal(rootFirst, attrFirst, 'root property matches attrs value');
              assert.equal(rootSecond, attrSecond, 'root property matches attrs value');
            }
          };

          FooBarComponent.positionalParams = ['firstPositional'];

          this.owner.register('component:foo-bar', FooBarComponent);

          this.render(`{{foo-bar this.firstPositional first=this.first second=this.second}}`, {
            firstPositional: 'firstPositional',
            first: 'first',
            second: 'second',
          });

          assert.equal(instance.get('firstPositional'), 'firstPositional', 'matches known value');
          assert.equal(instance.get('first'), 'first', 'matches known value');
          assert.equal(instance.get('second'), 'second', 'matches known value');

          runTask(() => this.rerender());

          assert.equal(instance.get('firstPositional'), 'firstPositional', 'matches known value');
          assert.equal(instance.get('first'), 'first', 'matches known value');
          assert.equal(instance.get('second'), 'second', 'matches known value');

          runTask(() => {
            set(this.context, 'first', 'third');
          });

          assert.equal(instance.get('firstPositional'), 'firstPositional', 'matches known value');
          assert.equal(instance.get('first'), 'third', 'matches known value');
          assert.equal(instance.get('second'), 'second', 'matches known value');

          runTask(() => {
            set(this.context, 'second', 'fourth');
          });

          assert.equal(instance.get('firstPositional'), 'firstPositional', 'matches known value');
          assert.equal(instance.get('first'), 'third', 'matches known value');
          assert.equal(instance.get('second'), 'fourth', 'matches known value');

          runTask(() => {
            set(this.context, 'firstPositional', 'fifth');
          });

          assert.equal(instance.get('firstPositional'), 'fifth', 'matches known value');
          assert.equal(instance.get('first'), 'third', 'matches known value');
          assert.equal(instance.get('second'), 'fourth', 'matches known value');

          runTask(() => {
            set(this.context, 'firstPositional', 'firstPositional');
            set(this.context, 'first', 'first');
            set(this.context, 'second', 'second');
          });

          assert.equal(instance.get('firstPositional'), 'firstPositional', 'matches known value');
          assert.equal(instance.get('first'), 'first', 'matches known value');
          assert.equal(instance.get('second'), 'second', 'matches known value');
        }

        ['@test bound computed properties can be overridden in extensions, set during init, and passed in as attrs']() {
          expectClassicComponentDeprecation();

          let FooClass = class extends Component {
            attributeBindings = ['style'];
            @computed('height', 'color')
            get style() {
              let height = this.get('height');
              let color = this.get('color');
              return htmlSafe(`height: ${height}px; background-color: ${color};`);
            }
            color = 'red';
            height = 20;
          };

          let BarClass = class extends FooClass {
            init() {
              super.init(...arguments);
              this.height = 150;
            }
            color = 'yellow';
          };

          this.owner.register('component:x-foo', FooClass);
          this.owner.register('component:x-bar', BarClass);

          this.render('{{x-foo}}{{x-bar}}{{x-bar color="green"}}');

          this.assertComponentElement(this.firstChild, {
            tagName: 'div',
            attrs: { style: styles('height: 20px; background-color: red;') },
          });
          this.assertComponentElement(this.nthChild(1), {
            tagName: 'div',
            attrs: { style: styles('height: 150px; background-color: yellow;') },
          });
          this.assertComponentElement(this.nthChild(2), {
            tagName: 'div',
            attrs: { style: styles('height: 150px; background-color: green;') },
          });

          this.assertStableRerender();

          // No U-R
        }
      }
    );
  }
}
