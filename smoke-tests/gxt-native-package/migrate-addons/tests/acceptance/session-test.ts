import { module, test } from 'qunit';
import { click, currentURL, fillIn, visit } from '@ember/test-helpers';
import {
  authenticateSession,
  currentSession,
  invalidateSession,
} from 'ember-simple-auth/test-support';
import type SessionService from 'test-app/services/session';
import { setupApplicationTest } from 'test-app/tests/helpers';

module('Acceptance | session', function (hooks) {
  setupApplicationTest(hooks);

  test('a route that needs a session is entered once the session is authenticated', async function (assert) {
    await visit('/account');

    assert.strictEqual(currentURL(), '/login');

    await authenticateSession({ name: 'Zoey' });

    assert.strictEqual(currentURL(), '/account');
    assert.dom('[data-test-user]').hasText('Signed in as Zoey');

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
    assert.dom('[data-test-error]').hasText('Wrong password');

    await fillIn('[data-test-password]', 'secret');
    await click('[data-test-sign-in]');

    // `routeAfterAuthentication` of config/environment.js.
    assert.strictEqual(currentURL(), '/account');
    assert.dom('[data-test-user]').hasText('Signed in as Zoey');

    let session = currentSession() as SessionService;

    assert.true(session.isAuthenticated);
    assert.strictEqual(session.data.authenticated.authenticator, 'authenticator:token');
  });
});
