import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { find, render, settled } from '@ember/test-helpers';
import hbs from 'htmlbars-inline-precompile';

interface Context {
  set(key: string, value: unknown): void;
}

module('Template context (TypeScript)', function (hooks) {
  setupRenderingTest(hooks);

  test('a template tagged with hbs in a .ts file reads the test as `this`', async function (this: Context, assert) {
    let name: string = 'Zoey';
    this.set('name', name);

    await render(hbs`<p data-test-name>{{this.name}}</p>`);

    assert.strictEqual(find('[data-test-name]')!.textContent, 'Zoey');

    this.set('name', 'Tomster');
    await settled();

    assert.strictEqual(find('[data-test-name]')!.textContent, 'Tomster');
  });
});
