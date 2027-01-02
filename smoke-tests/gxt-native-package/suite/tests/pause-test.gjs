import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { pauseTest, render, resumeTest } from '@ember/test-helpers';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

module('Pause', function (hooks) {
  setupRenderingTest(hooks);

  test('pauseTest() holds the test, with the page as it is, until resumeTest()', async function (assert) {
    await render(
      <template>
        <p data-test-paused>Paused</p>
      </template>
    );

    let resumed = false;
    let paused = pauseTest().then(() => (resumed = true));
    await pause(30);

    assert.false(resumed);
    assert.strictEqual(this.element.querySelector('[data-test-paused]').textContent, 'Paused');

    resumeTest();
    await paused;

    assert.true(resumed);
  });

  test('this.pauseTest() holds the test until this.resumeTest()', async function (assert) {
    let resumed = false;
    let paused = this.pauseTest().then(() => (resumed = true));
    await pause(30);

    assert.false(resumed);

    this.resumeTest();
    await paused;

    assert.true(resumed);
  });

  test('resumeTest() throws when the test is not paused', function (assert) {
    assert.throws(() => resumeTest(), /Testing has not been paused/);
  });
});
