import Component, {
  Input,
  Textarea,
  capabilities,
  getComponentTemplate,
  setComponentManager,
  setComponentTemplate,
} from '@ember/component';
import GlimmerComponent from '@glimmer/component';
import { precompileTemplate } from '@ember/template-compilation';
import { RenderingTestCase, moduleFor } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: Component',
    class extends RenderingTestCase {
      ['@test the default export of @ember/component throws when used'](assert) {
        let message =
          /The classic Component from `@ember\/component` is not available with the UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag/;

        assert.throws(() => new Component(), message);
        assert.throws(() => Component.create(), message);
        assert.throws(() => Component.extend({}), message);

        class MyComponent extends Component {}
        assert.throws(() => MyComponent.create(), message);
      }

      ['@test the other exports of @ember/component stay'](assert) {
        assert.strictEqual(typeof Input, 'object');
        assert.strictEqual(typeof Textarea, 'object');
        assert.strictEqual(typeof capabilities, 'function');
        assert.strictEqual(typeof getComponentTemplate, 'function');
        assert.strictEqual(typeof setComponentManager, 'function');
        assert.strictEqual(typeof setComponentTemplate, 'function');
      }

      ['@test Input, Textarea and Glimmer components render'](assert) {
        this.owner.register(
          'component:hello-world',
          setComponentTemplate(
            precompileTemplate('<p>hello {{@name}}</p><Input @value={{@name}} /><Textarea />'),
            class extends GlimmerComponent {
              constructor(owner, args) {
                super(owner, args);
                assert.step('constructor');
              }
            }
          )
        );

        this.render('<HelloWorld @name="tomster" />');

        assert.verifySteps(['constructor']);
        this.assertText('hello tomster');
        assert.strictEqual(this.element.querySelector('input').value, 'tomster');
        assert.ok(this.element.querySelector('textarea'));
      }
    }
  );
}
