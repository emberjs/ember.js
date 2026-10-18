import { module, test } from 'qunit';
import { setupApplicationTest } from 'ember-qunit';
import { click, currentURL, visit } from '@ember/test-helpers';

module('Navigation', function (hooks) {
  setupApplicationTest(hooks);

  test('the about route shows the clicks counted on the index route', async function (assert) {
    await visit('/');
    assert.strictEqual(currentURL(), '/');

    await click('[data-test-increment]');
    await click('[data-test-link-about]');

    assert.strictEqual(currentURL(), '/about');
    assert.strictEqual(
      this.element.querySelector('[data-test-about]').textContent,
      'Clicks so far: 1'
    );
  });
});
