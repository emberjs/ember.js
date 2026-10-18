import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, render, resetOnerror, settled, setupOnerror } from '@ember/test-helpers';
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { next, run } from '@ember/runloop';

class Broken extends Component {
  @tracked breaks = this.args.breaks;

  get text() {
    if (this.breaks) throw new Error('the getter throws');
    return 'fine';
  }

  breakIt = () => {
    this.breaks = true;
  };

  <template>
    <p data-test-text>{{this.text}}</p>
    <button type='button' data-test-break {{on 'click' this.breakIt}}>Break</button>
  </template>
}

module('Errors', function (hooks) {
  setupRenderingTest(hooks);

  test('an error thrown while a component renders reaches the handler of setupOnerror()', async function (assert) {
    let errors = [];
    setupOnerror((error) => errors.push(error.message));

    await render(<template><Broken @breaks={{true}} /></template>);

    assert.deepEqual(errors, ['the getter throws']);
  });

  test('so does an error thrown while a component renders again', async function (assert) {
    let errors = [];
    setupOnerror((error) => errors.push(error.message));

    await render(<template><Broken @breaks={{false}} /></template>);

    assert.strictEqual(this.element.querySelector('[data-test-text]').textContent, 'fine');
    assert.deepEqual(errors, []);

    await click('[data-test-break]');

    assert.deepEqual(errors, ['the getter throws']);
  });

  test('so does an error thrown in the run loop that an event handler starts', async function (assert) {
    let errors = [];
    let inRun = () =>
      run(() => {
        throw new Error('thrown in run()');
      });
    let inNext = () =>
      next(() => {
        throw new Error('thrown in next()');
      });
    setupOnerror((error) => errors.push(error.message));

    await render(
      <template>
        <button type='button' data-test-run {{on 'click' inRun}}>run()</button>
        <button type='button' data-test-next {{on 'click' inNext}}>next()</button>
      </template>
    );
    await click('[data-test-run]');

    assert.deepEqual(errors, ['thrown in run()']);

    await click('[data-test-next]');

    assert.deepEqual(errors, ['thrown in run()', 'thrown in next()']);
  });

  test('after resetOnerror(), an error is thrown to the caller of run()', async function (assert) {
    let errors = [];
    setupOnerror((error) => errors.push(error.message));
    run(() => {
      throw new Error('first');
    });
    resetOnerror();

    assert.throws(
      () =>
        run(() => {
          throw new Error('second');
        }),
      /second/
    );
    assert.deepEqual(errors, ['first']);

    await settled();
  });

  test('a component renders after the errors of the tests above', async function (assert) {
    await render(<template><Broken @breaks={{false}} /></template>);

    assert.strictEqual(this.element.querySelector('[data-test-text]').textContent, 'fine');
  });
});
