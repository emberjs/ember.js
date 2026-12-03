import { compileOptions, RESOLUTION_MODE_TRANSFORMS } from 'ember-template-compiler';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

moduleFor(
  'non-strict-mode-templates: ember-template-compiler: default compile options',
  class extends AbstractTestCase {
    ['@test customizeComponentName asserts name is well formed'](assert) {
      let options = compileOptions({ moduleName: 'test.js' });

      expectAssertion(() => {
        options.customizeComponentName('Foo:Bar');
      }, /You tried to invoke a component named <Foo:Bar \/> in "test.js", but that is not a valid name for a component. Did you mean to use the "::" syntax for nested components\?/);

      assert.ok(options.customizeComponentName('Foo::Bar'));
    }

    ['@test has default AST plugins in resolution mode'](assert) {
      assert.expect(RESOLUTION_MODE_TRANSFORMS.length);

      let plugins = compileOptions().plugins.ast;

      for (let i = 0; i < RESOLUTION_MODE_TRANSFORMS.length; i++) {
        let plugin = RESOLUTION_MODE_TRANSFORMS[i];
        assert.ok(plugins.indexOf(plugin) > -1, `includes ${plugin}`);
      }
    }
  }
);
