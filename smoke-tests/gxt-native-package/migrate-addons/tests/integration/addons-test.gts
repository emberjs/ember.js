import { module, test } from 'qunit';
import { click, fillIn, find, render, triggerKeyEvent, waitUntil } from '@ember/test-helpers';
import BasicDropdownWormhole from 'ember-basic-dropdown/components/basic-dropdown-wormhole';
import { setupIntl } from 'ember-intl/test-support';
import { keyDown } from 'ember-keyboard/test-support/test-helpers';
import { selectChoose } from 'ember-power-select/test-support';
import { Concurrency } from 'test-app/templates/concurrency';
import { Notices } from 'test-app/templates/flash';
import { Translated } from 'test-app/templates/intl';
import { Shortcuts } from 'test-app/templates/keyboard';
import { CitySelect } from 'test-app/templates/power-select';
import Primitives from 'test-app/templates/primitives';
import { setupRenderingTest } from 'test-app/tests/helpers';

const textOf = (selector: string): string => find(selector)?.textContent ?? '';

module('Integration | addons | ember-concurrency', function (hooks) {
  setupRenderingTest(hooks);

  test('a task shows its state, drops a second run and ends with its component', async function (assert) {
    await render(<template><Concurrency /></template>);

    assert.dom('[data-test-state]').hasText('idle');

    let first = click('[data-test-save]');
    let second = click('[data-test-save]');
    await waitUntil(() => textOf('[data-test-state]') === 'saving');
    await Promise.all([first, second]);

    assert.dom('[data-test-state]').hasText('idle');
    assert.dom('[data-test-result]').hasText('saved 2');

    await waitUntil(() => Number(textOf('[data-test-ticks]')) > 0);
    await click('[data-test-stop]');
    let ticks = textOf('[data-test-ticks]');
    await new Promise((resolve) => setTimeout(resolve, 100));

    assert.dom('[data-test-ticker]').doesNotExist();
    assert.dom('[data-test-ticks]').hasText(ticks);
  });
});

module('Integration | addons | ember-intl', function (hooks) {
  setupRenderingTest(hooks);
  setupIntl(hooks, 'en-us', { greeting: 'Hi, {name}!' });

  test('setupIntl() sets the locale and the translations of a test', async function (assert) {
    await render(<template><Translated /></template>);

    assert.dom('[data-test-greeting]').hasText('Hi, Zoey!');
    assert.dom('[data-test-items]').hasText('t:items');
    assert.dom('[data-test-price]').hasText('€1,234.50');
    assert.dom('[data-test-locale]').hasText('en-us');
  });
});

module('Integration | addons | ember-cli-flash', function (hooks) {
  setupRenderingTest(hooks);

  test('a message is shown until it is clicked', async function (assert) {
    await render(<template><Notices /></template>);

    assert.dom('[data-test-message]').doesNotExist();

    await click('[data-test-saved]');

    assert.dom('[data-test-message]').exists({ count: 1 });
    assert.dom('[data-test-message]').hasText('Saved');
    assert.dom('[data-test-message]').hasClass('alert-success');

    await click('[data-test-message]');

    assert.dom('[data-test-message]').doesNotExist();
  });
});

module('Integration | addons | ember-keyboard', function (hooks) {
  setupRenderingTest(hooks);

  test('a shortcut of the page and a key of a field call their handlers', async function (assert) {
    await render(<template><Shortcuts /></template>);
    await keyDown('alt+KeyS');

    assert.dom('[data-test-saves]').hasText('1');

    await fillIn('[data-test-field]', 'A note');
    await triggerKeyEvent('[data-test-field]', 'keydown', 'Enter');

    assert.dom('[data-test-submitted]').hasText('A note');
  });
});

module('Integration | addons | ember-power-select', function (hooks) {
  setupRenderingTest(hooks);

  test('selectChoose() picks an option', async function (assert) {
    await render(
      <template>
        <CitySelect />
        <BasicDropdownWormhole />
      </template>
    );

    assert.dom('[data-test-city]').hasText('Lisbon');

    await selectChoose('[data-test-power-select]', 'Madrid');

    assert.dom('[data-test-city]').hasText('Madrid');
    assert.dom('.ember-power-select-selected-item').hasText('Madrid');
    assert.dom('.ember-power-select-option').doesNotExist();

    // The select has rendered its block once for the city it shows.
    await click('[data-test-count-labels]');

    assert.dom('[data-test-labels]').hasText('1 rendered, 1 on the page (1)');
  });
});

module('Integration | addons | ember-primitives', function (hooks) {
  setupRenderingTest(hooks);

  test('an accordion opens one item at a time, and a switch is toggled', async function (assert) {
    await render(<template><Primitives /></template>);

    assert.dom('[data-test-content-shipping]').hasAttribute('hidden');

    await click('[data-test-trigger-shipping]');

    assert.dom('[data-test-content-shipping]').doesNotHaveAttribute('hidden');

    await click('[data-test-trigger-returns]');

    assert.dom('[data-test-content-shipping]').hasAttribute('hidden');
    assert.dom('[data-test-content-returns]').doesNotHaveAttribute('hidden');
    assert.dom('[data-test-switch-state]').hasText('off');

    await click('[data-test-switch]');

    assert.dom('[data-test-switch-state]').hasText('on');
  });
});
