import Component from '@glimmer/component';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, find, getRootElement, render } from '@ember/test-helpers';
import { destroy } from '@ember/destroyable';

module('EventDispatcher', function (hooks) {
  setupRenderingTest(hooks);

  test('case insensitive events', async function (assert) {
    let receivedEvent;

    class XBar extends Component {
      clicked(event) {
        receivedEvent = event;
      }

      <template>
        <button id='is-done' onclick={{this.clicked}}>my button</button>
      </template>
    }

    await render(<template><XBar /></template>);

    await click('#is-done');

    assert.ok(receivedEvent, 'change event was triggered');
    assert.strictEqual(receivedEvent.target, find('#is-done'));
  });

  test('case sensitive events', async function (assert) {
    let receivedEvent;

    class XBar extends Component {
      clicked(event) {
        receivedEvent = event;
      }

      <template>
        <button id='is-done' onClick={{this.clicked}}>my button</button>
      </template>
    }

    await render(<template><XBar /></template>);

    await click('#is-done');

    assert.ok(receivedEvent, 'change event was triggered');
    assert.strictEqual(receivedEvent.target, find('#is-done'));
  });
});

module('EventDispatcher#setup', function (hooks) {
  setupRenderingTest(hooks);

  let dispatcher;
  let app;

  /**
   * The app's own dispatcher is already set up on the test root,
   * so each test sets up a new one.
   * Its root element must not be inside the test root, which
   * already is an Ember application element.
   */
  hooks.beforeEach(function () {
    dispatcher = this.owner.factoryFor('event_dispatcher:main').create();
  });

  hooks.afterEach(function () {
    destroy(dispatcher);
    app?.remove();
    app = undefined;
  });

  test('a rootElement can be specified', function (assert) {
    app = document.createElement('div');
    app.id = 'app';
    getRootElement().parentNode.append(app);

    dispatcher.setup({ myevent: 'myEvent' }, '#app');

    assert.dom(app).hasClass('ember-application', 'custom rootElement was used');
    assert.equal(dispatcher.rootElement, '#app', 'the dispatchers rootElement was updated');
  });

  test('throws if specified rootElement does not exist', function (assert) {
    assert.throws(() => {
      dispatcher.setup({ myevent: 'myEvent' }, '#app');
    });
  });
});
