import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, fillIn, find, render, settled, triggerKeyEvent } from '@ember/test-helpers';
import { Input, Textarea } from '@ember/component';
import { on } from '@ember/modifier';
import { tracked } from '@glimmer/tracking';
import NoteForm from '../app/components/note-form.gjs';

module('Form', function (hooks) {
  setupRenderingTest(hooks);

  test('fillIn() and click() set what <Input> and <Textarea> are bound to', async function (assert) {
    await render(<template><NoteForm /></template>);

    assert.strictEqual(find('[data-test-draft]').className, 'ember-text-field ember-view');
    assert.strictEqual(find('[data-test-details]').className, 'ember-text-area ember-view');
    assert.strictEqual(find('[data-test-urgent]').className, 'ember-checkbox ember-view');

    await fillIn('[data-test-draft]', 'Call Zoey');

    assert.strictEqual(find('[data-test-preview]').textContent, 'Call Zoey');

    await fillIn('[data-test-details]', 'At noon');
    await click('[data-test-urgent]');

    assert.strictEqual(find('[data-test-preview]').textContent, 'Call Zoey: At noon (urgent)');

    await click('[data-test-save]');

    assert.deepEqual(this.owner.lookup('service:notes').all, ['Call Zoey: At noon (urgent)']);
    assert.strictEqual(find('[data-test-draft]').value, '');
    assert.strictEqual(find('[data-test-details]').value, '');
    assert.false(find('[data-test-urgent]').checked);
  });

  test('@enter of <Input> is called when the Enter key goes up', async function (assert) {
    await render(<template><NoteForm /></template>);
    await fillIn('[data-test-draft]', 'Call Zoey');
    await triggerKeyEvent('[data-test-draft]', 'keyup', 'Enter');

    assert.deepEqual(this.owner.lookup('service:notes').all, ['Call Zoey']);
  });

  test('the fields follow what they are bound to, and keep their attributes', async function (assert) {
    class State {
      @tracked name = 'Zoey';
      @tracked about = 'A mascot';
      @tracked active = true;
    }
    let state = new State();

    await render(
      <template>
        <Input @value={{state.name}} id='name' class='wide' placeholder='Name' />
        <Textarea @value={{state.about}} rows='2' />
        <Input @type='checkbox' @checked={{state.active}} name='active' />
        <button type='button' data-test-rename {{on 'click' (fn (mut state.name) 'Yehuda')}}>
          Rename
        </button>
        <p data-test-names>{{unbound state.name}}/{{readonly state.name}}</p>
      </template>
    );

    assert.strictEqual(find('#name').value, 'Zoey');
    assert.strictEqual(find('#name').className, 'ember-text-field ember-view wide');
    assert.strictEqual(find('#name').getAttribute('placeholder'), 'Name');
    assert.strictEqual(find('textarea').value, 'A mascot');
    assert.strictEqual(find('textarea').getAttribute('rows'), '2');
    assert.true(find('[name=active]').checked);

    state.name = 'Tomster';
    state.about = 'A hamster';
    state.active = false;
    await settled();

    assert.strictEqual(find('#name').value, 'Tomster');
    assert.strictEqual(find('textarea').value, 'A hamster');
    assert.false(find('[name=active]').checked);

    // The keywords `mut`, `unbound` and `readonly` need no import.
    await click('[data-test-rename]');

    assert.strictEqual(state.name, 'Yehuda');
    assert.strictEqual(find('#name').value, 'Yehuda');
    assert.strictEqual(find('[data-test-names]').textContent, 'Zoey/Yehuda');
  });
});
