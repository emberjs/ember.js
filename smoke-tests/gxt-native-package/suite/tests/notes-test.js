import { module, test } from 'qunit';
import { setupApplicationTest, setupTest } from 'ember-qunit';
import { click, currentRouteName, currentURL, fillIn, visit } from '@ember/test-helpers';
import Service from '@ember/service';

function notesIn(element) {
  return [...element.querySelectorAll('[data-test-note]')].map((note) => note.textContent);
}

module('Notes', function (hooks) {
  setupApplicationTest(hooks);

  test('visit() waits for the model of the route, a promise', async function (assert) {
    await visit('/notes');

    assert.strictEqual(currentURL(), '/notes');
    assert.strictEqual(currentRouteName(), 'notes');
    assert.deepEqual(notesIn(this.element), ['Buy milk']);
  });

  test('fillIn() types into the input, and a click saves the note', async function (assert) {
    await visit('/notes');
    await fillIn('[data-test-draft]', 'Call Zoey');

    assert.strictEqual(this.element.querySelector('[data-test-preview]').textContent, 'Call Zoey');

    await click('[data-test-save]');

    assert.deepEqual(notesIn(this.element), ['Buy milk', 'Call Zoey']);
    assert.strictEqual(this.element.querySelector('[data-test-draft]').value, '');
    assert.deepEqual(this.owner.lookup('service:notes').all, ['Buy milk', 'Call Zoey']);

    await click('[data-test-notes-about]');

    assert.strictEqual(currentURL(), '/about');
  });

  test('a service registered by the test takes the place of the one of the app', async function (assert) {
    this.owner.register(
      'service:notes',
      class extends Service {
        all = ['From the stub'];
        load() {}
      }
    );

    await visit('/notes');

    assert.deepEqual(notesIn(this.element), ['From the stub']);
  });
});

module('Notes service', function (hooks) {
  setupTest(hooks);

  test('it loads the notes and adds one', async function (assert) {
    let notes = this.owner.lookup('service:notes');

    assert.deepEqual(notes.all, []);

    await notes.load();
    notes.add('Call Zoey');

    assert.deepEqual(notes.all, ['Buy milk', 'Call Zoey']);
    assert.strictEqual(this.owner.lookup('service:notes'), notes);
  });
});
