import { DEBUG } from '@glimmer/env';
import { moduleFor, RenderingTestCase, strip } from 'internal-test-helpers';

import Component from '@glimmer/component';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';

import { PositionalComponent } from '../../../../../../../../@ember/-internals/glimmer/tests/utils/positional-component';

moduleFor(
  'non-strict-mode-templates: Components test: contextual components',
  class extends RenderingTestCase {
    ['@test raises an assertion when component path is not a component name (static)'](assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      assert.throws(() => {
        this.render('{{component (component "not-a-component")}}');
      }, 'Could not find component named "not-a-component" (no component or template with that name was found)');
    }

    ['@test raises an assertion when component path is not a component name (dynamic)'](assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      assert.throws(() => {
        this.render('{{component (component this.compName)}}', {
          compName: 'not-a-component',
        });
      }, 'Could not find component named "not-a-component" (no component or template with that name was found)');
    }

    ['@test GH#17121 local variable should win over helper (without arguments)']() {
      this.registerHelper('foo', () => 'foo helper');

      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(precompileTemplate('foo-bar component'), class extends Component {})
      );

      this.render(strip`
        {{#let (component 'foo-bar') as |foo|}}
          {{foo}}
        {{/let}}
      `);

      this.assertText('foo-bar component');

      this.assertStableRerender();
    }

    ['@test GH#17121 local variable should win over helper (with arguments)']() {
      this.registerHelper('foo', (params) => `foo helper: ${params.join(' ')}`);

      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate(
            'foo-bar component:{{#each this.positional as |param|}} {{param}}{{/each}}'
          ),
          class extends PositionalComponent {}
        )
      );

      this.render(strip`
        {{#let (component 'foo-bar') as |foo|}}
          {{foo 1 2 3}}
        {{/let}}
      `);

      this.assertText('foo-bar component: 1 2 3');

      this.assertStableRerender();
    }
  }
);
