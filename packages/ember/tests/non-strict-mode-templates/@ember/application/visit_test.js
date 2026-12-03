import { moduleFor, ModuleBasedTestResolver, ApplicationTestCase } from 'internal-test-helpers';
import { setComponentTemplate } from '@glimmer/manager';
import { RSVP, onerrorDefault } from '@ember/-internals/runtime';
import Application from '@ember/application';
import Engine from '@ember/engine';
import { helper } from '@ember/-internals/glimmer';
import Component from '@glimmer/component';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'non-strict-mode-templates: Application - visit()',
  class extends ApplicationTestCase {
    teardown() {
      RSVP.on('error', onerrorDefault);
      super.teardown();
    }

    createApplication(options) {
      return super.createApplication(options, class extends Application {});
    }

    assertEmptyFixture(message) {
      this.assert.strictEqual(
        document.getElementById('qunit-fixture').children.length,
        0,
        `there are no elements in the fixture element ${message ? message : ''}`
      );
    }

    [`@test visit() on engine resolves engine component`](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.mount('blog');
      });

      // Register engine
      let BlogEngine = class extends Engine {
        Resolver = ModuleBasedTestResolver;

        init(...args) {
          super.init(...args);
          this.register('template:application', precompileTemplate('{{cache-money}}'));
          this.register(
            'component:cache-money',
            setComponentTemplate(
              precompileTemplate(`<p>Dis cache money</p>`),
              class extends Component {}
            )
          );
        }
      };
      this.add('engine:blog', BlogEngine);

      // Register engine route map
      let BlogMap = function () {};
      this.add('route-map:blog', BlogMap);

      this.assertEmptyFixture();

      return this.visit('/blog', { shouldRender: true }).then(() => {
        assert.strictEqual(
          this.element.querySelector('p').textContent,
          'Dis cache money',
          'Engine component is resolved'
        );
      });
    }

    [`@test visit() on engine resolves engine helper`](assert) {
      assert.expect(2);

      this.router.map(function () {
        this.mount('blog');
      });

      // Register engine
      let BlogEngine = class extends Engine {
        Resolver = ModuleBasedTestResolver;

        init(...args) {
          super.init(...args);
          this.register('template:application', precompileTemplate('{{swag}}'));
          this.register(
            'helper:swag',
            helper(function () {
              return 'turnt up';
            })
          );
        }
      };
      this.add('engine:blog', BlogEngine);

      // Register engine route map
      let BlogMap = function () {};
      this.add('route-map:blog', BlogMap);

      this.assertEmptyFixture();

      return this.visit('/blog', { shouldRender: true }).then(() => {
        assert.strictEqual(this.element.textContent, 'turnt up', 'Engine component is resolved');
      });
    }
  }
);
