import { moduleFor, ApplicationTestCase, ModuleBasedTestResolver } from 'internal-test-helpers';

import Engine from '@ember/engine';
import { precompileTemplate } from '@ember/template-compilation';

import Component from '@glimmer/component';
import { setComponentTemplate } from '@glimmer/manager';

moduleFor(
  'non-strict-mode-templates: {{mount}} params tests',
  class extends ApplicationTestCase {
    ['@test it renders contextual components passed as parameter values']() {
      this.router.map(function () {
        this.route('engine-params-contextual-component');
      });

      this.add(
        'component:foo-component',
        setComponentTemplate(
          precompileTemplate('foo-component rendered! - {{app-bar-component}}'),
          class extends Component {}
        )
      );
      this.add(
        'component:app-bar-component',
        setComponentTemplate(
          precompileTemplate('rendered app-bar-component from the app'),
          class extends Component {}
        )
      );
      this.add(
        'engine:componentParamEngine',
        class extends Engine {
          router = null;
          Resolver = ModuleBasedTestResolver;

          init() {
            super.init(...arguments);
            this.register('template:application', precompileTemplate('{{@model.foo}}'));
          }
        }
      );
      this.add(
        'template:engine-params-contextual-component',
        precompileTemplate(
          '{{mount "componentParamEngine" model=(hash foo=(component "foo-component"))}}'
        )
      );

      return this.visit('/engine-params-contextual-component').then(() => {
        this.assertText('foo-component rendered! - rendered app-bar-component from the app');
      });
    }
  }
);
