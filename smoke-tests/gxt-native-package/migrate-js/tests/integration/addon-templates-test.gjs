import { module, test } from 'qunit';
import { setupRenderingTest } from 'test-app/tests/helpers';
import { click, render } from '@ember/test-helpers';
import { tracked } from '@glimmer/tracking';
import Switch from 'ember-headlessui/components/switch';

class State {
  @tracked on = false;

  update = (on) => {
    this.on = on;
  };
}

module('Integration | addon templates', function (hooks) {
  setupRenderingTest(hooks);

  // The template of `<Switch>` writes `(component 'switch/label')` and
  // `(component 'switch/button')`, and the one of the button `(element …)`
  // and `(or …)`, helpers of ember-element-helper and ember-truth-helpers:
  // none of them is imported.
  test('the templates of ember-headlessui find components and helpers by name', async function (assert) {
    let state = new State();

    await render(
      <template>
        <Switch @isOn={{state.on}} @onUpdate={{state.update}} as |toggle|>
          <toggle.Label>Notify me</toggle.Label>
          <toggle.Button data-test-switch>Toggle</toggle.Button>
        </Switch>
      </template>
    );

    assert.dom('label').hasText('Notify me');
    assert.dom('[data-test-switch]').hasTagName('button').hasAttribute('aria-checked', 'false');

    await click('[data-test-switch]');

    assert.true(state.on);
    assert.dom('[data-test-switch]').hasAttribute('aria-checked', 'true');
  });
});
