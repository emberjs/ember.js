import { module, test } from 'qunit';
import { setupRenderingTest } from 'test-app/tests/helpers';
import { render, settled, setupOnerror } from '@ember/test-helpers';
import { buildWaiter } from '@ember/test-waiters';
import { hbs } from 'ember-cli-htmlbars';

module('Integration | ember-cli suite', function (hooks) {
  setupRenderingTest(hooks);

  test('hbs reads the test as this and finds Sweet by name', async function (assert) {
    this.set('text', 'template block text');

    await render(hbs`
      <Sweet>
        {{this.text}}
      </Sweet>
    `);

    assert.dom().hasText('template block text');

    this.set('text', 'another text');
    await settled();

    assert.dom().hasText('another text');
  });

  test('settled waits for a test waiter', async function (assert) {
    let waiter = buildWaiter('test-app:ember-cli-suite-test');
    let token = waiter.beginAsync();
    let ended = false;
    setTimeout(() => {
      ended = true;
      waiter.endAsync(token);
    }, 40);

    await settled();

    assert.true(ended);
  });

  test('setupOnerror gets an error thrown while a template renders', async function (assert) {
    let errors = [];
    setupOnerror((error) => errors.push(error.message));
    Object.defineProperty(this, 'broken', {
      get() {
        throw new Error('the getter throws');
      },
    });

    await render(hbs`{{this.broken}}`);

    assert.deepEqual(errors, ['the getter throws']);
  });
});
