import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import Component from '@glimmer/component';
import Application from '@ember/application';
import { run } from '@ember/runloop';
import { tracked } from '@glimmer/tracking';
import Engine, { getEngineParent } from '@ember/engine';
import { hash } from '@ember/helper';
import { getOwner } from '@ember/owner';
import Service, { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  module(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: {{mount}} with an engine that uses the strict resolver',
    function (hooks) {
      setupRenderingTest(hooks);

      test('it renders a template-only component from ./templates/application', async function (assert) {
        class ChatEngine extends Engine {
          modules = {
            './templates/application.gjs': <template>
              <h2>Chat here, {{@model.username}}</h2>
            </template>,
          };
        }

        this.owner.register('engine:chat', ChatEngine);

        await render(<template>{{mount 'chat' model=(hash username='dgeb')}}</template>);

        assert.dom('h2').hasText('Chat here, dgeb');
      });

      test('it renders a component class that injects a service from modules', async function (assert) {
        let component;

        class Greeting extends Service {
          word = 'Hello';
        }

        class Chat extends Component {
          @service greeting;

          constructor(owner, args) {
            super(owner, args);
            component = this;
          }

          <template>
            <h2>{{this.greeting.word}}, {{@model.username}}</h2>
          </template>
        }

        class ChatEngine extends Engine {
          modules = {
            './templates/application.gjs': Chat,
            './services/greeting.js': Greeting,
          };
        }

        class State {
          @tracked username = 'dgeb';
        }

        let state = new State();

        this.owner.register('engine:chat', ChatEngine);

        await render(<template>{{mount 'chat' model=(hash username=state.username)}}</template>);

        assert.dom('h2').hasText('Hello, dgeb');
        assert.strictEqual(
          getOwner(component),
          getOwner(component.greeting),
          'the component and the service share the engine instance'
        );
        assert.strictEqual(
          getEngineParent(getOwner(component)),
          this.owner,
          'that engine instance is mounted in the application'
        );

        state.username = 'chancancode';
        await settled();

        assert.dom('h2').hasText('Hello, chancancode');
      });

      test('it still renders a template factory from ./templates/application', async function (assert) {
        class ChatEngine extends Engine {
          modules = {
            './templates/application.hbs': precompileTemplate(
              '<h2>Chat here, {{@model.username}}</h2>'
            ),
          };
        }

        this.owner.register('engine:chat', ChatEngine);

        await render(<template>{{mount 'chat' model=(hash username='dgeb')}}</template>);

        assert.dom('h2').hasText('Chat here, dgeb');
      });
    }
  );

  module(
    "without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: {{mount}} with an engine from the application's modules",
    function (hooks) {
      let app;
      let instance;

      hooks.afterEach(function () {
        run(() => {
          instance?.destroy();
          app?.destroy();
        });
      });

      test('it mounts an engine resolved from ./engines', async function (assert) {
        class ChatEngine extends Engine {
          modules = {
            './templates/application.gjs': <template>
              <h2>Chat here, {{@model.username}}</h2>
            </template>,
          };
        }

        class App extends Application {
          modules = {
            './engines/chat.js': ChatEngine,
            './templates/application.gjs': <template>
              {{mount 'chat' model=(hash username='dgeb')}}
            </template>,
          };
          rootElement = '#qunit-fixture';
          autoboot = false;
        }

        app = App.create();
        instance = await app.visit('/');

        assert.dom('h2', document.querySelector('#qunit-fixture')).hasText('Chat here, dgeb');
      });
    }
  );
}
