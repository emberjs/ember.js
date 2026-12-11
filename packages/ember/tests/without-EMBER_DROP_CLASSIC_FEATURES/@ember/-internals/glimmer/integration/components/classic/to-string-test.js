import { module, test } from 'qunit';
import Component from '@ember/component';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  if (!DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved) {
    module(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: built-in component toString (classic component)',
      function () {
        test('component has the correct toString value', function (assert) {
          assert.strictEqual(Component.toString(), '@ember/component');
        });
      }
    );
  }
}
