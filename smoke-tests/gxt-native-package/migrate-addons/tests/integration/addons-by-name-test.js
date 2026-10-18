import { module, test } from 'qunit';
import { click, fillIn, focus, render, settled, triggerKeyEvent } from '@ember/test-helpers';
import { hbs } from 'ember-cli-htmlbars';
import { setupIntl } from 'ember-intl/test-support';
import { keyDown } from 'ember-keyboard/test-support/test-helpers';
import { selectChoose } from 'ember-power-select/test-support';
import { setupRenderingTest } from 'test-app/tests/helpers';

// Tests as a suite of an ember-cli app writes them: a template tagged with
// `hbs` names the helpers, the components and the modifiers of the addons
// and imports none of them.
module('Integration | addons by name', function (hooks) {
  setupRenderingTest(hooks);
  setupIntl(hooks, 'en-us', { greeting: 'Hi, {name}!' });

  test('hbs finds the helpers of addons', async function (assert) {
    this.set('count', 3);
    this.set('post', { title: 'Mine', author: 'zoey' });

    await render(hbs`
      <p data-test-greeting>{{t "greeting" name="Zoey"}}</p>
      <p data-test-price>{{format-number 1234.5 style="currency" currency="EUR"}}</p>
      <p data-test-people>{{pluralize this.count "person"}}</p>
      <p data-test-many>{{if (gt this.count 1) "many" "few"}}</p>
      <p data-test-post>{{if (can "edit post" this.post) "editable" "read only"}}</p>
      <p data-test-create>{{if (cannot "create post") "cannot create" "can create"}}</p>
    `);

    assert.dom('[data-test-greeting]').hasText('Hi, Zoey!');
    assert.dom('[data-test-price]').hasText('€1,234.50');
    assert.dom('[data-test-people]').hasText('3 people');
    assert.dom('[data-test-many]').hasText('many');
    assert.dom('[data-test-post]').hasText('editable');
    assert.dom('[data-test-create]').hasText('cannot create');

    this.set('count', 1);
    this.set('post', { title: 'Theirs', author: 'tomster' });
    await settled();

    assert.dom('[data-test-people]').hasText('1 person');
    assert.dom('[data-test-many]').hasText('few');
    assert.dom('[data-test-post]').hasText('read only');
  });

  test('hbs finds a component, a helper and a modifier of addons', async function (assert) {
    this.set('flashMessages', this.owner.lookup('service:flash-messages'));
    this.set('saves', 0);
    this.set('save', () => this.set('saves', this.saves + 1));
    this.set('submitted', '');
    this.set('submit', (event) => this.set('submitted', event.target.value));

    await render(hbs`
      {{#each this.flashMessages.queue as |flash|}}
        <FlashMessage @flash={{flash}} data-test-message />
      {{/each}}
      {{on-key "alt+KeyS" this.save}}
      <p data-test-saves>{{this.saves}}</p>
      <input data-test-field {{on-key "Enter" this.submit}} />
      <p data-test-submitted>{{this.submitted}}</p>
    `);

    assert.dom('[data-test-message]').doesNotExist();

    this.flashMessages.success('Saved', { sticky: true });
    await settled();

    assert.dom('[data-test-message]').hasText('Saved');
    assert.dom('[data-test-message]').hasClass('alert-success');

    await click('[data-test-message]');

    assert.dom('[data-test-message]').doesNotExist();

    await keyDown('alt+KeyS');

    assert.dom('[data-test-saves]').hasText('1');

    await fillIn('[data-test-field]', 'A note');
    await triggerKeyEvent('[data-test-field]', 'keydown', 'Enter');

    assert.dom('[data-test-submitted]').hasText('A note');
  });

  test('hbs finds the modifiers of ember-sortable and of @ember/render-modifiers', async function (assert) {
    this.set('items', ['One', 'Two', 'Three']);
    this.set('reorder', (items) => this.set('items', items));
    this.set('inserted', (element) => element.setAttribute('data-inserted', 'yes'));

    await render(hbs`
      <ol data-test-list {{did-insert this.inserted}} {{sortable-group onChange=this.reorder}}>
        {{#each this.items as |item|}}
          <li data-test-item tabindex="0" {{sortable-item model=item}}>{{item}}</li>
        {{/each}}
      </ol>
    `);

    assert.dom('[data-test-list]').hasAttribute('data-inserted', 'yes');

    await focus('[data-test-item]');
    await triggerKeyEvent('[data-test-item]', 'keydown', 'Enter');
    await triggerKeyEvent('[data-test-item]', 'keydown', 'ArrowDown');
    await triggerKeyEvent('[data-test-item]', 'keydown', 'Enter');

    assert.deepEqual(this.items, ['Two', 'One', 'Three']);
    assert.dom('[data-test-item]:first-child').hasText('Two');
  });

  test('hbs finds the select of ember-power-select, and selectChoose() picks an option', async function (assert) {
    this.set('cities', ['Barcelona', 'Berlin', 'Lisbon', 'Madrid']);
    this.set('city', 'Lisbon');
    this.set('choose', (city) => this.set('city', city));

    await render(hbs`
      <div data-test-select>
        <PowerSelect
          @options={{this.cities}}
          @selected={{this.city}}
          @onChange={{this.choose}}
          as |city|
        >
          {{city}}
        </PowerSelect>
      </div>
      <BasicDropdownWormhole />
    `);

    assert.dom('.ember-power-select-selected-item').hasText('Lisbon');

    await selectChoose('[data-test-select]', 'Madrid');

    assert.strictEqual(this.city, 'Madrid');
    assert.dom('.ember-power-select-selected-item').hasText('Madrid');
    assert.dom('.ember-power-select-option').doesNotExist();
  });
});
