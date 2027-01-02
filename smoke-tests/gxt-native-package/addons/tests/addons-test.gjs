import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, fillIn, render } from '@ember/test-helpers';
import BasicDropdownWormhole from 'ember-basic-dropdown/components/basic-dropdown-wormhole';
import Addons from '../app/components/addons.gjs';

module('Addons', function (hooks) {
  setupRenderingTest(hooks);

  test('the helpers follow the tracked array, the dropdown opens and closes, the note is edited, a day is picked', async function (assert) {
    await render(
      <template>
        <Addons />
        <BasicDropdownWormhole />
      </template>
    );
    assert.strictEqual(this.element.querySelector('[data-test-sum]').textContent, '11');
    assert.strictEqual(this.element.querySelector('[data-test-items]').style.color, 'green');
    assert.strictEqual(this.element.querySelector('[data-test-content]'), null);

    await click('[data-test-add-item]');

    assert.strictEqual(this.element.querySelector('[data-test-sum]').textContent, '12');
    assert.strictEqual(this.element.querySelector('[data-test-items]').style.color, 'blue');

    await click('[data-test-trigger]');

    assert.strictEqual(
      this.element.querySelector('[data-test-content]').textContent.trim(),
      '2 in the menu'
    );

    await click('[data-test-trigger]');

    assert.strictEqual(this.element.querySelector('[data-test-content]'), null);
    assert.strictEqual(this.element.querySelector('[data-test-note]').textContent, 'A note');

    await fillIn('[data-test-note]', 'Two words');

    assert.strictEqual(this.element.querySelector('[data-test-note-length]').textContent, '9');
    assert.strictEqual(
      this.element.querySelector('[data-test-calendar] input').value,
      '2026-01-15'
    );

    await click('[data-test-calendar] .pika-button[data-pika-day="20"]');

    assert.strictEqual(
      this.element.querySelector('[data-test-calendar] input').value,
      '2026-01-20'
    );
    assert.strictEqual(this.element.querySelector('[data-test-day]').textContent, '20');
  });
});
