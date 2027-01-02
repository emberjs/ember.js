import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, render } from '@ember/test-helpers';
import Counter from '../app/components/counter.gjs';

module('Counter', function (hooks) {
  setupRenderingTest(hooks);

  test('a click updates the count and the clicks service', async function (assert) {
    await render(<template><Counter /></template>);
    assert.strictEqual(this.element.querySelector('[data-test-count]').textContent, 'Count: 0');

    await click('[data-test-increment]');

    assert.strictEqual(this.element.querySelector('[data-test-count]').textContent, 'Count: 1');
    assert.strictEqual(this.element.querySelector('[data-test-total]').textContent, 'Total: 1');
    assert.strictEqual(this.owner.lookup('service:clicks').total, 1);
  });
});
