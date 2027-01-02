// gxt NATIVE layer: `{{mount}}` written in a template compiled at RUNTIME by
// `template()` (@ember/template-compiler/runtime → native/runtime-compile.ts).
// A build-time template imports the keyword (`$_mount`) from native/mount.ts;
// a runtime template has no imports, so the runtime compiler binds the name
// the gxt compiler lists as a host name to that module's export — for the
// explicit `scope` form and for the implicit `eval` form. And the
// instrumentation events of a mounted engine.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import Engine, { getEngineParent } from '@ember/engine';
import { hash } from '@ember/helper';
import { subscribe, unsubscribe } from '@ember/instrumentation';
import { getOwner } from '@ember/owner';
import { run } from '@ember/runloop';
import { template } from '@ember/template-compiler/runtime';
import { htmlOf, setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | {{mount}} in a runtime template()', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    let chat = (this.chat = { created: 0, owners: [] });
    class Chat extends Component {
      constructor(owner, args) {
        super(owner, args);
        chat.created++;
        chat.owners.push(owner);
      }
    }
    template('<h2>Chat with {{@model.name}}</h2>', { component: Chat });
    this.owner.register(
      'engine:chat',
      class ChatEngine extends Engine {
        modules = { './templates/application.js': Chat };
      }
    );
  });

  test('explicit scope: the engine renders with its model and follows it', function (assert) {
    let root;
    class Root extends Component {
      @tracked name = 'Zoey';
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
    }
    template('<div>{{mount "chat" model=(hash name=this.name)}}</div>', {
      component: Root,
      scope: () => ({ hash }),
    });

    this.render(Root);
    assert.strictEqual(htmlOf(this.element), '<div><h2>Chat with Zoey</h2></div>');
    let [engine] = this.chat.owners;
    assert.notStrictEqual(engine, this.owner, 'the engine renders with an owner of its own');
    assert.strictEqual(getEngineParent(engine), this.owner, 'which is mounted in the root owner');
    assert.strictEqual(getOwner(root), this.owner);

    run(() => (root.name = 'Tomster'));
    assert.strictEqual(htmlOf(this.element), '<div><h2>Chat with Tomster</h2></div>');
    assert.strictEqual(this.chat.created, 1, 'the engine is rendered once');
  });

  test('implicit scope through eval: the engine renders with its model', function (assert) {
    let model = { name: 'Zoey' };
    let Root = template('<div>{{mount "chat" model=model}}</div>', {
      eval() {
        return eval(arguments[0]);
      },
    });

    this.render(Root);
    assert.strictEqual(htmlOf(this.element), `<div><h2>Chat with ${model.name}</h2></div>`);
  });

  test('a bound engine name: no engine, then the engine, then none again', function (assert) {
    let root;
    class Root extends Component {
      @tracked engineName = null;
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
    }
    template('<div>{{mount this.engineName}}</div>', { component: Root });

    this.render(Root);
    assert.strictEqual(htmlOf(this.element), '<div></div>');

    run(() => (root.engineName = 'chat'));
    assert.strictEqual(htmlOf(this.element), '<div><h2>Chat with </h2></div>');

    run(() => (root.engineName = undefined));
    assert.strictEqual(htmlOf(this.element), '<div></div>');
    assert.strictEqual(this.chat.created, 1);
  });

  // A mounted engine is one outlet level, and the outlet emits `render.outlet`
  // for every level it renders. Classic has no instrumentation in the
  // component a `{{mount}}` renders, and emits no event for it.
  test('a mounted engine emits one `render.outlet` instrumentation event, as an outlet level', function (assert) {
    let events = [];
    let subscriber = subscribe('render', {
      before(name, _timestamp, payload) {
        events.push(`${name} ${payload.object}`);
      },
      after() {},
    });
    try {
      this.render(template('<div>{{mount "chat"}}</div>'));
    } finally {
      unsubscribe(subscriber);
    }
    assert.strictEqual(htmlOf(this.element), '<div><h2>Chat with </h2></div>');
    assert.deepEqual(events, ['render.outlet application:main']);
  });

  test('a runtime template inside the engine mounts another engine', function (assert) {
    let Chat = this.owner.factoryFor('engine:chat').class;
    this.owner.register(
      'engine:lobby',
      class LobbyEngine extends Engine {
        modules = {
          './engines/chat.js': Chat,
          './templates/application.js': template(
            '<section>{{mount "chat" model=(hash name=@model.guest)}}</section>',
            { scope: () => ({ hash }) }
          ),
        };
      }
    );
    let Root = template('{{mount "lobby" model=(hash guest="Tomster")}}', {
      scope: () => ({ hash }),
    });

    this.render(Root);
    assert.strictEqual(htmlOf(this.element), '<section><h2>Chat with Tomster</h2></section>');
    let [engine] = this.chat.owners;
    assert.strictEqual(
      getEngineParent(getEngineParent(engine)),
      this.owner,
      'the inner engine is mounted in the outer engine'
    );
  });
});
