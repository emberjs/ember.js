import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, find, render } from '@ember/test-helpers';
import BasicDropdownWormhole from 'ember-basic-dropdown/components/basic-dropdown-wormhole';
import { selectChoose } from 'ember-power-select/test-support';
import { CitySelect } from '../app/templates/power-select.gjs';

module('More addons | ember-power-select', function (hooks) {
  setupRenderingTest(hooks);

  test('selectChoose() picks an option', async function (assert) {
    await render(
      <template>
        <CitySelect />
        <BasicDropdownWormhole />
      </template>
    );

    assert.strictEqual(find('[data-test-city]').textContent, 'Lisbon');

    await selectChoose('[data-test-power-select]', 'Madrid');

    assert.strictEqual(find('[data-test-city]').textContent, 'Madrid');
    assert.strictEqual(find('.ember-power-select-selected-item').textContent.trim(), 'Madrid');
    assert.strictEqual(find('.ember-power-select-option'), null);

    // The select has rendered its block once for the city it shows.
    await click('[data-test-count-labels]');

    assert.strictEqual(find('[data-test-labels]').textContent, '1 rendered, 1 on the page (1)');
  });
});
