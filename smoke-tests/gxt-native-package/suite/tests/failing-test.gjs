import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, render, setupOnerror } from '@ember/test-helpers';
import { buildWaiter } from '@ember/test-waiters';
import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { later, next } from '@ember/runloop';

class Broken extends Component {
  get text() {
    throw new Error('thrown while rendering');
  }

  <template>{{this.text}}</template>
}

// Each of these tests must fail, and the package checks read why: an error
// that no handler takes fails the test it is thrown in, and so does what a
// test leaves behind.
module('Failing', function (hooks) {
  setupRenderingTest(hooks);

  test('an error thrown while a component renders, without a handler', async function (assert) {
    await render(<template><Broken /></template>);

    assert.ok(true, 'render() resolves');
  });

  test('an error thrown in the run loop, without a handler', async function (assert) {
    let inNext = () =>
      next(() => {
        throw new Error('thrown in next()');
      });

    await render(
      <template>
        <button type='button' {{on 'click' inNext}}>next()</button>
      </template>
    );
    await click('button');

    assert.ok(true, 'click() resolves');
  });

  // The listener of {{on}} is a plain DOM listener, as it is on the Glimmer
  // VM: what it throws is an uncaught error of the page, which fails the test
  // and which the handler of setupOnerror() does not get.
  test('an error thrown by an {{on}} handler itself, with a handler', async function (assert) {
    let errors = [];
    let thrower = () => {
      throw new Error('thrown by the handler');
    };
    setupOnerror((error) => errors.push(error.message));

    await render(
      <template>
        <button type='button' {{on 'click' thrower}}>Throw</button>
      </template>
    );
    await click('button');

    assert.deepEqual(errors, [], 'the handler of setupOnerror() is not called');
  });

  test('a timer of the run loop left behind', function (assert) {
    later(() => {}, 5000);

    assert.ok(true);
  });

  // The last test: the waiter ends after the test isolation validation has
  // looked, and before the run ends.
  test('a test waiter left behind', function (assert) {
    let waiter = buildWaiter('my-app:left-behind');
    let token = waiter.beginAsync();
    setTimeout(() => waiter.endAsync(token), 150);

    assert.ok(true);
  });
});
