// gxt NATIVE layer: element modifiers through the native modifier manager
// (native/modifier-manager.ts) — setModifierManager (capabilities 3.22,
// function- and class-style managers), install after insertion, update on a
// consumed-argument change only, destroy on removal, disableAutoTracking,
// non-interactive renders, curried `(modifier …)`.
//
// Every test asserts the modifier's observable side effects (DOM attributes,
// call logs) — the modifier provably RUNS.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { createCache, getValue } from '@glimmer/tracking/primitives/cache';
import { isTracking } from '@glimmer/validator';
import { destroy } from '@ember/destroyable';
import { capabilities, setModifierManager } from '@ember/modifier';
import { renderComponent } from '@ember/renderer';
import { run } from '@ember/runloop';
import { setupNativeRendering, textOf } from './-helpers';

const { module, test } = QUnit;

// ember-modifier style function modifier: fn(element, positional, named) → teardown
function functionModifier(fn, log) {
  class FunctionModifierManager {
    capabilities = capabilities('3.22');
    createModifier(fn) {
      log?.push('create');
      return { fn, element: null, teardown: undefined };
    }
    installModifier(state, element, args) {
      log?.push(`install connected=${element.isConnected}`);
      state.element = element;
      state.teardown = state.fn(element, [...args.positional], { ...args.named });
    }
    updateModifier(state, args) {
      log?.push('update');
      if (typeof state.teardown === 'function') state.teardown();
      state.teardown = state.fn(state.element, [...args.positional], { ...args.named });
    }
    destroyModifier(state) {
      log?.push('destroy');
      if (typeof state.teardown === 'function') state.teardown();
    }
  }
  let manager = new FunctionModifierManager();
  return setModifierManager(() => manager, fn);
}

module('gxt-native | modifiers', function (hooks) {
  setupNativeRendering(hooks);

  // Ember `destroy(component)` outside a render pass tears the component's gxt
  // node down (its element modifiers are queued for destruction) and the queue
  // is flushed at the end of the run loop the destroy happened in — a nested
  // `run()` included, whether or not the outer loop already has such a flush
  // pending (one flush per run loop instance).
  test('components destroyed in a nested run loop: their modifiers are destroyed when that loop ends', function (assert) {
    let log = [];
    let tagged = functionModifier((element, [label]) => {
      element.setAttribute('data-tagged', label);
      return () => log.push(`teardown ${label}`);
    }, log);
    let made = [];
    class Child extends Component {
      constructor(owner, args) {
        super(owner, args);
        made.push(this);
      }
      <template><div {{tagged @label}}></div></template>
    }
    this.render(<template><Child @label="a" /><Child @label="b" /></template>);
    // both created during the render pass, both installed at its commit
    assert.deepEqual(
      log,
      ['create', 'create', 'install connected=true', 'install connected=true'],
      'both modifiers installed'
    );
    log.length = 0;

    run(() => {
      // the outer loop now has the modifier-destroy flush scheduled, not yet run
      destroy(made[0]);
      assert.deepEqual(log, [], 'destroyed at the end of a run loop, not synchronously');
      run(() => destroy(made[1]));
      assert.deepEqual(
        log,
        ['destroy', 'teardown a', 'destroy', 'teardown b'],
        'the nested loop flushed the queued modifier destroys when it ended'
      );
    });
    assert.deepEqual(log.length, 4, 'nothing destroyed twice by the outer loop');
  });

  test('function modifier: installs after insertion, updates on arg change, destroys on removal', function (assert) {
    let log = [];
    let tagged = functionModifier((element, [label], { tone }) => {
      element.setAttribute('data-tagged', `${label}/${tone}`);
      return () => log.push(`teardown ${label}`);
    }, log);
    let root;
    class Root extends Component {
      @tracked show = true;
      @tracked label = 'a';
      @tracked unrelated = 0;
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template>
        {{#if this.show}}<div id="m" {{tagged this.label tone="warm"}}>{{this.unrelated}}</div>{{/if}}
      </template>
    }
    this.render(Root);
    let el = this.element.querySelector('#m');
    assert.strictEqual(el.getAttribute('data-tagged'), 'a/warm', 'the modifier ran');
    assert.deepEqual(log, ['create', 'install connected=true'], 'installed once, element in the document');

    run(() => root.unrelated++);
    assert.deepEqual(log.slice(2), [], 'an unrelated re-render does not update the modifier');

    run(() => (root.label = 'b'));
    assert.strictEqual(el.getAttribute('data-tagged'), 'b/warm', 'updated');
    assert.deepEqual(log.slice(2), ['update', 'teardown a'], 'one update, same element');
    assert.strictEqual(this.element.querySelector('#m'), el, 'not re-created');

    run(() => (root.show = false));
    assert.deepEqual(log.slice(4), ['destroy', 'teardown b'], 'destroyed with its element');
  });

  test('class-style manager: createModifier(definition, args) / installModifier / updateModifier only for consumed args', function (assert) {
    let calls = [];
    class Manager {
      capabilities = capabilities('3.22');
      constructor(owner) {
        this.owner = owner;
      }
      createModifier(Definition, args) {
        return new Definition(this.owner, args);
      }
      installModifier(instance, element, args) {
        instance.element = element;
        instance.didInstall(args);
      }
      updateModifier(instance, args) {
        instance.didUpdate(args);
      }
      destroyModifier() {
        calls.push('destroy');
      }
    }
    class Highlight {
      constructor(owner, args) {
        this.owner = owner;
        this.args = args;
      }
      didInstall(args) {
        calls.push(`install ${args.named.color}`);
        this.element.style.color = args.named.color;
      }
      didUpdate(args) {
        calls.push(`update ${args.named.color}`);
        this.element.style.color = args.named.color;
      }
    }
    let ownerSeen;
    setModifierManager((owner) => {
      ownerSeen = owner;
      return new Manager(owner);
    }, Highlight);

    let root;
    class Root extends Component {
      @tracked color = 'red';
      @tracked ignored = 1;
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template><p {{Highlight color=this.color ignored=this.ignored}}>x</p></template>
    }
    this.render(Root);
    let para = this.element.querySelector('p');
    assert.strictEqual(para.style.color, 'red');
    assert.strictEqual(ownerSeen, this.owner, 'the manager factory receives the owner');
    run(() => (root.ignored = 2));
    assert.deepEqual(calls, ['install red'], 'an argument the modifier never read does not update it');
    run(() => (root.color = 'blue'));
    assert.strictEqual(para.style.color, 'blue');
    assert.deepEqual(calls, ['install red', 'update blue']);
  });

  test('a modifier reading tracked state directly updates when that state changes', function (assert) {
    class Store {
      @tracked value = 'one';
    }
    let store = new Store();
    let log = [];
    let mirror = functionModifier((element) => {
      element.setAttribute('data-value', store.value);
    }, log);
    let Root = <template><span {{mirror}}></span></template>;
    this.render(Root);
    let spanEl = this.element.querySelector('span');
    assert.strictEqual(spanEl.getAttribute('data-value'), 'one');
    run(() => (store.value = 'two'));
    assert.strictEqual(spanEl.getAttribute('data-value'), 'two');
    assert.deepEqual(log, ['create', 'install connected=true', 'update']);
  });

  test('what each install / update consumed decides the next update (nothing consumed: never updated)', function (assert) {
    class Store {
      @tracked a = 1;
      @tracked b = 1;
    }
    let store = new Store();
    let calls = [];
    let manager = (name, read) =>
      setModifierManager(
        () => ({
          capabilities: capabilities('3.22'),
          createModifier() {
            return { runs: 0 };
          },
          installModifier(state) {
            calls.push(`${name} install ${read(state.runs++)}`);
          },
          updateModifier(state) {
            calls.push(`${name} update ${read(state.runs++)}`);
          },
          destroyModifier() {},
        }),
        {}
      );
    // reads nothing: no tracking at all, never updated
    let inert = manager('inert', () => '-');
    // the install reads `a`; every update reads `a` and `b`
    let growing = manager('growing', (run) => (run === 0 ? store.a : `${store.a}/${store.b}`));
    let Root = <template><i {{inert}}></i><b {{growing}}></b></template>;
    this.render(Root);
    run(() => store.b++);
    assert.deepEqual(calls, ['inert install -', 'growing install 1'], '`b` was not read yet');
    run(() => store.a++);
    run(() => store.b++);
    assert.deepEqual(calls, [
      'inert install -',
      'growing install 1',
      'growing update 2/2',
      'growing update 2/3',
    ]);
  });

  test('disableAutoTracking: install / update run untracked (no update on change)', function (assert) {
    let calls = [];
    let def = setModifierManager(
      () => ({
        capabilities: capabilities('3.22', { disableAutoTracking: true }),
        createModifier() {
          return {};
        },
        installModifier(_s, element, args) {
          calls.push(`install ${args.positional[0]}`);
        },
        updateModifier(_s, args) {
          calls.push(`update ${args.positional[0]}`);
        },
        destroyModifier() {},
      }),
      {}
    );
    let root;
    class Root extends Component {
      @tracked v = 1;
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template><i {{def this.v}}></i></template>
    }
    this.render(Root);
    run(() => (root.v = 2));
    assert.deepEqual(calls, ['install 1']);
  });

  test('a modifier writing tracked state on install re-renders (no backtracking assertion)', function (assert) {
    let root;
    class Root extends Component {
      @tracked width = 0;
      measure = functionModifier((element) => {
        this.width = element.tagName.length;
      });
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template><section {{this.measure}}>w={{this.width}}</section></template>
    }
    this.render(Root);
    assert.strictEqual(textOf(this.element), 'w=7');
    assert.ok(root);
  });

  test('non-interactive render: modifiers are not created at all', function (assert) {
    let log = [];
    let tagged = functionModifier((element) => element.setAttribute('data-x', '1'), log);
    let Root = <template><div {{tagged}}>static</div></template>;
    let result;
    run(() => {
      result = renderComponent(Root, {
        owner: this.owner,
        into: this.element,
        env: { isInteractive: false },
      });
    });
    assert.strictEqual(textOf(this.element), 'static');
    assert.strictEqual(this.element.querySelector('div').getAttribute('data-x'), null);
    assert.deepEqual(log, []);
    run(() => result.destroy());
  });

  test('a value without a modifier manager fails loudly (never silently inert)', function (assert) {
    let notAModifier = () => {};
    let Root = <template><div {{notAModifier}}></div></template>;
    assert.throws(() => this.render(Root), /there wasn't a modifier manager associated with the definition/);
  });

  test('curried (modifier X …): curried positional first, invocation named args override', function (assert) {
    let seen = [];
    let record = functionModifier((element, positional, named) => {
      seen.push([positional, named]);
      element.setAttribute('data-args', `${positional.join(',')}|${named.a}|${named.b}`);
    });
    let root;
    class Root extends Component {
      @tracked x = 'x1';
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template>
        {{#let (modifier record "c1" a="curried" b=this.x) as |M|}}
          <div {{M "i1" b="invocation"}}></div><span {{M}}></span>
        {{/let}}
      </template>
    }
    this.render(Root);
    assert.strictEqual(this.element.querySelector('div').getAttribute('data-args'), 'c1,i1|curried|invocation');
    assert.strictEqual(this.element.querySelector('span').getAttribute('data-args'), 'c1|curried|x1');
    run(() => (root.x = 'x2'));
    assert.strictEqual(
      this.element.querySelector('span').getAttribute('data-args'),
      'c1|curried|x2',
      'a curried argument stays reactive (update, not re-create)'
    );
  });

  test('a dynamic modifier switches with its definition (old one destroyed, new one installed)', function (assert) {
    let log = [];
    let a = functionModifier((element) => {
      element.setAttribute('data-a', '');
      return () => {
        log.push('teardown a');
        element.removeAttribute('data-a');
      };
    });
    let b = functionModifier((element) => {
      element.setAttribute('data-b', '');
      log.push('install b');
    });
    let root;
    class Root extends Component {
      @tracked useA = true;
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      get mod() {
        return this.useA ? a : b;
      }
      <template><p {{this.mod}}></p></template>
    }
    this.render(Root);
    let para = this.element.querySelector('p');
    assert.true(para.hasAttribute('data-a'));
    run(() => (root.useA = false));
    assert.false(para.hasAttribute('data-a'), 'the outgoing modifier was destroyed');
    assert.true(para.hasAttribute('data-b'), 'the incoming modifier was installed');
    assert.deepEqual(log.sort(), ['install b', 'teardown a']);
  });
  test('a modifier whose install throws does not keep the modifiers after it from installing and updating', function (assert) {
    let log = [];
    let boom = functionModifier(() => {
      throw new Error('install failed');
    });
    let tag = functionModifier((element, [label]) => {
      log.push(`install ${label}`);
      element.setAttribute('data-tag', label);
    });
    let root;
    class Root extends Component {
      @tracked label = 'a';
      constructor(owner, args) {
        super(owner, args);
        root = this;
      }
      <template><p {{boom}}></p><b {{tag this.label}}></b></template>
    }
    assert.throws(() => this.render(Root), /install failed/);
    assert.deepEqual(log, ['install a'], 'the modifier after the throwing one installed');
    run(() => (root.label = 'b'));
    assert.strictEqual(
      this.element.querySelector('b').getAttribute('data-tag'),
      'b',
      'and it updates'
    );
  });

  test('a root whose modifier install throws stays rendered, and is torn down with its owner', function (assert) {
    let boom = functionModifier(() => {
      throw new Error('install failed');
    });
    let Root = <template><p {{boom}}>kept</p></template>;
    assert.throws(() => this.render(Root), /install failed/);
    assert.strictEqual(textOf(this.element), 'kept', 'the root rendered before its commit threw');
    run(() => destroy(this.owner));
    assert.strictEqual(textOf(this.element), '', 'destroying the owner tears the root down');
  });

  test('a modifier whose install throws in a render inside a cache gives the caller its error', function (assert) {
    let boom = functionModifier(() => {
      throw new Error('install failed');
    });
    let Root = <template><p {{boom}}>kept</p></template>;
    let cache = createCache(() => renderComponent(Root, { owner: this.owner, into: this.element }));
    assert.throws(() => getValue(cache), /install failed/);
    assert.false(isTracking(), 'the cache closed its tracking frame');
  });
});
