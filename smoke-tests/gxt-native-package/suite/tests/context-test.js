import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, fillIn, find, findAll, render, settled } from '@ember/test-helpers';
import { precompileTemplate } from '@ember/template-compilation';
import { hbs } from 'ember-cli-htmlbars';
import Counter from '../app/components/counter.gjs';

module('Template context', function (hooks) {
  setupRenderingTest(hooks);

  test('a template tagged with hbs reads the test as `this` and follows this.set()', async function (assert) {
    this.set('name', 'Zoey');

    await render(hbs`<p data-test-name>{{this.name}}</p>`);

    assert.strictEqual(find('[data-test-name]').textContent, 'Zoey');

    this.set('name', 'Tomster');
    await settled();

    assert.strictEqual(find('[data-test-name]').textContent, 'Tomster');
    assert.strictEqual(this.get('name'), 'Tomster');
  });

  test('it reads a plain property of the test and follows this.setProperties()', async function (assert) {
    this.first = 'Zoey';
    this.setProperties({ last: 'Tomster' });

    await render(hbs`<p data-test-name>{{this.first}} {{this.last}}</p>`);

    assert.strictEqual(find('[data-test-name]').textContent, 'Zoey Tomster');

    this.setProperties({ first: 'Tom', last: 'Zoeyster' });
    await settled();

    assert.strictEqual(find('[data-test-name]').textContent, 'Tom Zoeyster');
  });

  test('{{#if}}, {{#each}} and {{on}} follow the test', async function (assert) {
    this.set('items', ['one', 'two']);
    this.set('more', false);
    this.set('add', () => this.set('items', [...this.items, 'three']));

    await render(hbs`
      {{#if this.more}}
        <p data-test-more>More</p>
      {{/if}}
      <ul>
        {{#each this.items as |item|}}
          <li>{{item}}</li>
        {{/each}}
      </ul>
      <button type="button" {{on "click" this.add}}>Add</button>
    `);

    assert.strictEqual(find('[data-test-more]'), null);
    assert.deepEqual(
      findAll('li').map((item) => item.textContent),
      ['one', 'two']
    );

    await click('button');
    this.set('more', true);
    await settled();

    assert.strictEqual(find('[data-test-more]').textContent, 'More');
    assert.deepEqual(
      findAll('li').map((item) => item.textContent),
      ['one', 'two', 'three']
    );
  });

  test('a component the template names is one the test has registered', async function (assert) {
    this.owner.register('component:counter', Counter);
    this.set('shown', true);

    await render(hbs`
      {{#if this.shown}}
        <Counter />
      {{/if}}
    `);
    await click('[data-test-increment]');

    assert.strictEqual(find('[data-test-count]').textContent, 'Count: 1');

    this.set('shown', false);
    await settled();

    assert.strictEqual(find('[data-test-count]'), null);
  });

  test('<Input> and <Textarea> are there without an import, and write to the test', async function (assert) {
    this.setProperties({ name: 'Zoey', about: 'A mascot', active: false });

    await render(hbs`
      <Input @value={{this.name}} data-test-name />
      <Textarea @value={{this.about}} data-test-about />
      <Input @type="checkbox" @checked={{this.active}} data-test-active />
    `);

    assert.strictEqual(find('[data-test-name]').value, 'Zoey');
    assert.strictEqual(find('[data-test-about]').value, 'A mascot');

    await fillIn('[data-test-name]', 'Tomster');
    await fillIn('[data-test-about]', 'A hamster');
    await click('[data-test-active]');

    assert.deepEqual(this.getProperties('name', 'about', 'active'), {
      name: 'Tomster',
      about: 'A hamster',
      active: true,
    });

    this.set('name', 'Yehuda');
    await settled();

    assert.strictEqual(find('[data-test-name]').value, 'Yehuda');
  });

  test('precompileTemplate() does the same, and takes a component from its scope', async function (assert) {
    this.set('label', 'Clicks');

    await render(
      precompileTemplate('<h2 data-test-label>{{this.label}}</h2><Counter />', {
        strictMode: false,
        scope: () => ({ Counter }),
      })
    );
    await click('[data-test-increment]');

    assert.strictEqual(find('[data-test-label]').textContent, 'Clicks');
    assert.strictEqual(find('[data-test-count]').textContent, 'Count: 1');
  });
});
