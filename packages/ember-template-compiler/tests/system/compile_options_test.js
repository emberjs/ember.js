import {
  compile,
  compileOptions,
  RESOLUTION_MODE_TRANSFORMS,
  STRICT_MODE_TRANSFORMS,
} from '../../index';
import { moduleFor, AbstractTestCase, RenderingTestCase } from 'internal-test-helpers';
import templateOnly from '@ember/component/template-only';
import { setComponentTemplate } from '@glimmer/manager';

moduleFor(
  'ember-template-compiler: default compile options',
  class extends AbstractTestCase {
    ['@test default options are a new copy'](assert) {
      assert.notEqual(compileOptions(), compileOptions());
    }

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

    ['@test has default AST plugins in strict mode'](assert) {
      assert.expect(STRICT_MODE_TRANSFORMS.length);

      let plugins = compileOptions({ strictMode: true }).plugins.ast;

      for (let i = 0; i < STRICT_MODE_TRANSFORMS.length; i++) {
        let plugin = STRICT_MODE_TRANSFORMS[i];
        assert.ok(plugins.indexOf(plugin) > -1, `includes ${plugin}`);
      }
    }
  }
);

function customTransform() {
  return {
    name: 'remove-data-test',

    visitor: {
      ElementNode(node) {
        for (let i = 0; i < node.attributes.length; i++) {
          let attribute = node.attributes[i];

          if (attribute.name === 'data-test') {
            node.attributes.splice(i, 1);
          }
        }
      },
    },
  };
}

moduleFor(
  'ember-template-compiler: custom plugins passed to compile',
  class extends RenderingTestCase {
    // override so that we can provide custom AST plugins to compile
    compile(templateString) {
      return compile(templateString, {
        plugins: {
          ast: [customTransform],
        },
      });
    }
  }
);

moduleFor(
  'ember-template-compiler: compile without dynamic code evaluation',
  class extends RenderingTestCase {
    ['@test compile does not invoke globalThis.Function'](assert) {
      let originalFunction = globalThis.Function;
      let functionCalled = false;
      let compiled;

      globalThis.Function = function () {
        functionCalled = true;
        throw new Error('Unexpected dynamic Function evaluation');
      };

      try {
        compiled = compile('<div>Hello {{this.name}}</div>', {
          moduleName: 'test/csp-compile.hbs',
        });
      } finally {
        globalThis.Function = originalFunction;
      }

      assert.false(functionCalled, 'globalThis.Function was not called');
      assert.ok(compiled, 'returns a compiled template factory');
    }

    ['@test compile supports strictMode locals from globalThis without new Function']() {
      let compiled = compile('{{Math.PI}}', {
        strictMode: true,
        locals: ['Math'],
      });

      this.owner.register('component:math-locals', setComponentTemplate(compiled, templateOnly()));
      this.render('<MathLocals />');
      this.assertText(String(Math.PI));
    }

    ['@test compile supports strictMode lexicalScope from globalThis without new Function']() {
      let compiled = compile('{{Math.PI}}', {
        strictMode: true,
        lexicalScope: (name) => name === 'Math',
      });

      this.owner.register('component:math-lexical', setComponentTemplate(compiled, templateOnly()));
      this.render('<MathLexical />');
      this.assertText(String(Math.PI));
    }

    ['@test compile throws ReferenceError for locals not present on globalThis without invoking Function'](
      assert
    ) {
      let originalFunction = globalThis.Function;
      let functionCalled = false;
      let compiled;

      globalThis.Function = function () {
        functionCalled = true;
        throw new Error('Unexpected dynamic Function evaluation');
      };

      try {
        compiled = compile('{{__emberNonExistentGlobalLocal__}}', {
          strictMode: true,
          locals: ['__emberNonExistentGlobalLocal__'],
        });
      } finally {
        globalThis.Function = originalFunction;
      }

      assert.false(functionCalled, 'globalThis.Function was not called');
      assert.throws(() => {
        this.owner.register(
          'component:missing-local',
          setComponentTemplate(compiled, templateOnly())
        );
        this.render('<MissingLocal />');
      }, ReferenceError);
    }
  }
);
