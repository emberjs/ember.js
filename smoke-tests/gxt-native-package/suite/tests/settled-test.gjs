import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import {
  click,
  find,
  getSettledState,
  isSettled,
  render,
  settled,
  waitFor,
  waitUntil,
} from '@ember/test-helpers';
import { buildWaiter, waitFor as waitForAsync, waitForPromise } from '@ember/test-waiters';
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { later, schedule } from '@ember/runloop';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isLoaded = (state) => state === 'loaded';

class Loader extends Component {
  @tracked state = 'idle';

  // @ember/test-waiters: settled() waits for the promise of this function.
  load = waitForAsync(async () => {
    this.state = 'loading';
    await pause(40);
    this.state = 'loaded';
  });

  // No waiter: settled() does not know of this promise.
  loadUnseen = async () => {
    this.state = 'loading';
    await pause(150);
    this.state = 'loaded';
  };

  <template>
    <p data-test-state>{{this.state}}</p>
    {{#if (isLoaded this.state)}}
      <p data-test-loaded>Loaded</p>
    {{/if}}
    <button type='button' data-test-load {{on 'click' this.load}}>Load</button>
    <button type='button' data-test-load-unseen {{on 'click' this.loadUnseen}}>Load</button>
  </template>
}

class State {
  @tracked value = 'one';
}

module('Settled', function (hooks) {
  setupRenderingTest(hooks);

  test('settled() waits for a waiter of buildWaiter()', async function (assert) {
    let waiter = buildWaiter('my-app:settled-test');
    let token = waiter.beginAsync();
    let ended = false;
    setTimeout(() => {
      ended = true;
      waiter.endAsync(token);
    }, 40);

    assert.false(isSettled());
    assert.true(getSettledState().hasPendingWaiters);

    await settled();

    assert.true(ended);
    assert.true(isSettled());
  });

  test('click() waits for a handler wrapped in waitFor() of @ember/test-waiters', async function (assert) {
    await render(<template><Loader /></template>);
    await click('[data-test-load]');

    assert.strictEqual(find('[data-test-state]').textContent, 'loaded');
  });

  test('click() does not wait for a promise without a waiter; waitFor() and waitUntil() do', async function (assert) {
    await render(<template><Loader /></template>);
    await click('[data-test-load-unseen]');

    assert.strictEqual(find('[data-test-state]').textContent, 'loading');

    await waitFor('[data-test-loaded]');

    assert.strictEqual(find('[data-test-state]').textContent, 'loaded');

    let flag = false;
    setTimeout(() => (flag = true), 30);
    await waitUntil(() => flag);

    assert.true(flag);
  });

  test('settled() waits for a timer of the run loop, and not for one of setTimeout()', async function (assert) {
    let ran = [];
    later(() => ran.push('later()'), 40);
    setTimeout(() => ran.push('setTimeout()'), 200);

    assert.true(getSettledState().hasPendingTimers);

    await settled();

    assert.deepEqual(ran, ['later()']);

    await pause(220);

    assert.deepEqual(ran, ['later()', 'setTimeout()']);
  });

  test('settled() waits for what is scheduled into the run loop', async function (assert) {
    let ran = [];
    schedule('actions', () => ran.push('actions'));
    schedule('afterRender', () => ran.push('afterRender'));

    assert.true(getSettledState().hasRunLoop);

    await settled();

    assert.deepEqual(ran, ['actions', 'afterRender']);
  });

  test('settled() waits for a fetch() passed to waitForPromise()', async function (assert) {
    let status = null;
    waitForPromise(fetch('/index.html')).then((response) => (status = response.status));

    assert.true(getSettledState().hasPendingWaiters);

    await settled();

    assert.strictEqual(status, 200);
  });

  test('settled() waits for the render that a change of tracked state schedules', async function (assert) {
    let state = new State();
    await render(
      <template>
        <p data-test-value>{{state.value}}</p>
      </template>
    );

    state.value = 'two';

    assert.strictEqual(find('[data-test-value]').textContent, 'one');
    assert.true(getSettledState().isRenderPending);

    await settled();

    assert.strictEqual(find('[data-test-value]').textContent, 'two');
  });
});
