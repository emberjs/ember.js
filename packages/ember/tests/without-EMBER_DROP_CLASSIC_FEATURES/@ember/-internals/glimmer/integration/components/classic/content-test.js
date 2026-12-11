import { DEBUG } from '@glimmer/env';

import {
  RenderingTestCase,
  moduleFor,
  expectClassicComponentDeprecation,
} from 'internal-test-helpers';

import { getDebugFunction, setDebugFunction } from '@ember/debug';
import { constructStyleDeprecationMessage } from '@ember/-internals/views';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { Component } from '../../../../../../../../../@ember/-internals/glimmer/tests/utils/helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    let warnings, originalWarn;
    class StyleTest extends RenderingTestCase {
      constructor() {
        super(...arguments);
        warnings = [];
        originalWarn = getDebugFunction('warn');
        setDebugFunction('warn', function (message, test) {
          if (!test) {
            warnings.push(message);
          }
        });
      }

      teardown() {
        super.teardown(...arguments);
        setDebugFunction('warn', originalWarn);
      }

      assertStyleWarning(style) {
        this.assert.deepEqual(warnings, [constructStyleDeprecationMessage(style)]);
      }
    }

    if (DEBUG) {
      moduleFor(
        'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Inline style tests - warnings (classic component)',
        class extends StyleTest {
          ['@test specifying `attributeBindings: ["style"]` generates a warning']() {
            expectClassicComponentDeprecation();

            let FooBarComponent = class extends Component {
              attributeBindings = ['style'];
            };

            this.owner.register(
              'component:foo-bar',
              setComponentTemplate(precompileTemplate('hello'), FooBarComponent)
            );
            let userValue = 'width: 42px';
            this.render('{{foo-bar style=this.userValue}}', {
              userValue,
            });

            this.assertStyleWarning(userValue);
          }
        }
      );
    }
  }
}
