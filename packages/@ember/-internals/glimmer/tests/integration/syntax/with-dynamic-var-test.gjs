import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';

module('{{-with-dynamic-var}}', function (hooks) {
  setupRenderingTest(hooks);

  test('allows setting/getting outletState', async function (assert) {
    /**
     * This only asserts that we can write and read outletState.
     * The value here is not what is used in real life,
     * so feel free to change the value being set and asserted.
     */
    /* eslint-disable no-undef -- private keywords the linter does not know */
    await render(
      <template>
        {{#-with-dynamic-vars outletState='bar'}}
          {{-get-dynamic-var 'outletState'}}
        {{/-with-dynamic-vars}}
      </template>
    );
    /* eslint-enable no-undef */

    assert.dom().hasText('bar');
  });
});
