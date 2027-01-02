import { module, test } from 'qunit';
import { setupApplicationTest, setupRenderingTest } from 'ember-qunit';
import {
  click,
  currentURL,
  fillIn,
  find,
  findAll,
  render,
  triggerKeyEvent,
  visit,
  waitUntil,
} from '@ember/test-helpers';
import { setupIntl } from 'ember-intl/test-support';
import { keyDown } from 'ember-keyboard/test-support/test-helpers';
import { authenticateSession, invalidateSession } from 'ember-simple-auth/test-support';
import { Concurrency } from '../app/templates/concurrency.gjs';
import { Notices } from '../app/templates/flash.gjs';
import { Translated } from '../app/templates/intl.gjs';
import { Shortcuts } from '../app/templates/keyboard.gjs';
import Primitives from '../app/templates/primitives.gjs';

module('More addons | ember-concurrency', function (hooks) {
  setupRenderingTest(hooks);

  test('a task shows its state, drops a second run and ends with its component', async function (assert) {
    await render(<template><Concurrency /></template>);

    assert.strictEqual(find('[data-test-state]').textContent, 'idle');

    let first = click('[data-test-save]');
    let second = click('[data-test-save]');
    await waitUntil(() => find('[data-test-state]').textContent === 'saving');
    await Promise.all([first, second]);

    assert.strictEqual(find('[data-test-state]').textContent, 'idle');
    assert.strictEqual(find('[data-test-result]').textContent, 'saved 2');

    await waitUntil(() => Number(find('[data-test-ticks]').textContent) > 0);
    await click('[data-test-stop]');
    let ticks = find('[data-test-ticks]').textContent;
    await new Promise((resolve) => setTimeout(resolve, 100));

    assert.strictEqual(find('[data-test-ticker]'), null);
    assert.strictEqual(find('[data-test-ticks]').textContent, ticks);
  });
});

module('More addons | ember-intl', function (hooks) {
  setupRenderingTest(hooks);
  setupIntl(hooks, 'en-us', { greeting: 'Hi, {name}!' });

  test('setupIntl() sets the locale and the translations of a test', async function (assert) {
    await render(<template><Translated /></template>);

    assert.strictEqual(find('[data-test-greeting]').textContent, 'Hi, Zoey!');
    assert.strictEqual(find('[data-test-items]').textContent, 't:items');
    assert.strictEqual(find('[data-test-price]').textContent, '€1,234.50');
    assert.strictEqual(find('[data-test-locale]').textContent, 'en-us');
  });
});

module('More addons | ember-simple-auth', function (hooks) {
  setupApplicationTest(hooks);

  test('a route that needs a session is entered once the session is authenticated', async function (assert) {
    await visit('/account');

    assert.strictEqual(currentURL(), '/login');

    await authenticateSession({ name: 'Zoey' });

    assert.strictEqual(currentURL(), '/account');
    assert.strictEqual(find('[data-test-user]').textContent, 'Signed in as Zoey');

    await invalidateSession();
    await visit('/');
    await visit('/account');

    assert.strictEqual(currentURL(), '/login');
  });

  test('the login form authenticates with the authenticator of the app', async function (assert) {
    await visit('/login');
    await fillIn('[data-test-name]', 'Zoey');
    await fillIn('[data-test-password]', 'wrong');
    await click('[data-test-sign-in]');

    assert.strictEqual(currentURL(), '/login');
    assert.strictEqual(find('[data-test-error]').textContent, 'Wrong password');

    await fillIn('[data-test-password]', 'secret');
    await click('[data-test-sign-in]');

    assert.strictEqual(currentURL(), '/account');
    assert.strictEqual(find('[data-test-user]').textContent, 'Signed in as Zoey');
  });
});

module('More addons | ember-cli-flash', function (hooks) {
  setupRenderingTest(hooks);

  test('a message is shown until it is clicked', async function (assert) {
    await render(<template><Notices /></template>);

    assert.strictEqual(findAll('[data-test-message]').length, 0);

    await click('[data-test-saved]');

    assert.strictEqual(findAll('[data-test-message]').length, 1);
    assert.strictEqual(find('[data-test-message]').textContent.trim(), 'Saved');
    assert.true(find('[data-test-message]').classList.contains('alert-success'));

    await click('[data-test-message]');

    assert.strictEqual(findAll('[data-test-message]').length, 0);
  });
});

module('More addons | ember-keyboard', function (hooks) {
  setupRenderingTest(hooks);

  test('a shortcut of the page and a key of a field call their handlers', async function (assert) {
    await render(<template><Shortcuts /></template>);
    await keyDown('alt+KeyS');

    assert.strictEqual(find('[data-test-saves]').textContent, '1');

    await fillIn('[data-test-field]', 'A note');
    await triggerKeyEvent('[data-test-field]', 'keydown', 'Enter');

    assert.strictEqual(find('[data-test-submitted]').textContent, 'A note');
  });
});

module('More addons | ember-primitives', function (hooks) {
  setupRenderingTest(hooks);

  test('an accordion opens one item at a time, and a switch is toggled', async function (assert) {
    await render(<template><Primitives /></template>);

    assert.true(find('[data-test-content-shipping]').hidden);

    await click('[data-test-trigger-shipping]');

    assert.false(find('[data-test-content-shipping]').hidden);

    await click('[data-test-trigger-returns]');

    assert.true(find('[data-test-content-shipping]').hidden);
    assert.false(find('[data-test-content-returns]').hidden);
    assert.strictEqual(find('[data-test-switch-state]').textContent, 'off');

    await click('[data-test-switch]');

    assert.strictEqual(find('[data-test-switch-state]').textContent, 'on');
  });
});
