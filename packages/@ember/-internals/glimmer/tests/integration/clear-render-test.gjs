// `clearRender()` of a rendering test, and a `render()` that replaces what the
// one before it rendered, destroy what was rendered when they are called, not
// at the end of the test: the components, the helpers and the modifiers, and
// what a block rendered in another element.
import Component from '@glimmer/component';
import { registerDestructor } from '@ember/destroyable';
import { capabilities as helperCapabilities, setHelperManager } from '@ember/helper';
import { capabilities as modifierCapabilities, setModifierManager } from '@ember/modifier';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { clearRender, render } from '@ember/test-helpers';

let log = [];

class Item extends Component {
  constructor(owner, args) {
    super(owner, args);
    log.push(`component ${args.name} created`);
  }
  willDestroy() {
    super.willDestroy();
    log.push(`component ${this.args.name} destroyed`);
  }
  <template>
    <p>{{@name}}</p>
  </template>
}

// A helper with an instance that is destroyed with its call.
function stamp() {}
setHelperManager(
  () => ({
    capabilities: helperCapabilities('3.23', { hasValue: true, hasDestroyable: true }),
    createHelper(_definition, args) {
      let instance = { name: args.positional[0] };
      log.push(`helper ${instance.name} created`);
      registerDestructor(instance, () => log.push(`helper ${instance.name} destroyed`));
      return instance;
    },
    getValue(instance) {
      return instance.name;
    },
    getDestroyable(instance) {
      return instance;
    },
  }),
  stamp
);

class Mark {}
setModifierManager(
  () => ({
    capabilities: modifierCapabilities('3.22'),
    createModifier(_definition, args) {
      return { name: args.positional[0] };
    },
    installModifier(instance) {
      log.push(`modifier ${instance.name} installed`);
    },
    updateModifier() {},
    destroyModifier(instance) {
      log.push(`modifier ${instance.name} destroyed`);
    },
  }),
  Mark
);

function destroyed() {
  return log.filter((line) => line.endsWith('destroyed')).sort();
}

module('Rendering test: clearRender() and a second render()', function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    log = [];
  });

  test('clearRender() destroys what was rendered', async function (assert) {
    await render(
      <template>
        <Item @name='one' /><span {{Mark 'one'}}>{{stamp 'one'}}</span>
      </template>
    );
    assert.deepEqual(destroyed(), [], 'nothing is destroyed while it is rendered');

    await clearRender();
    assert.strictEqual(this.element.textContent.trim(), '', 'nothing is rendered');
    assert.deepEqual(destroyed(), [
      'component one destroyed',
      'helper one destroyed',
      'modifier one destroyed',
    ]);
  });

  test('a second render() destroys what the first one rendered', async function (assert) {
    await render(
      <template>
        <Item @name='one' /><span {{Mark 'one'}}>{{stamp 'one'}}</span>
      </template>
    );
    await render(
      <template>
        <Item @name='two' /><span {{Mark 'two'}}>{{stamp 'two'}}</span>
      </template>
    );
    assert.strictEqual(this.element.textContent.trim(), 'twotwo');
    assert.deepEqual(destroyed(), [
      'component one destroyed',
      'helper one destroyed',
      'modifier one destroyed',
    ]);

    await clearRender();
    assert.deepEqual(destroyed(), [
      'component one destroyed',
      'component two destroyed',
      'helper one destroyed',
      'helper two destroyed',
      'modifier one destroyed',
      'modifier two destroyed',
    ]);
  });

  test('a render() after clearRender() renders anew', async function (assert) {
    await render(<template><Item @name='one' /></template>);
    await clearRender();
    await render(<template><Item @name='two' /></template>);
    assert.strictEqual(this.element.textContent.trim(), 'two');
    assert.deepEqual(log, [
      'component one created',
      'component one destroyed',
      'component two created',
    ]);
  });

  test('clearRender() removes and destroys what an {{#in-element}} rendered', async function (assert) {
    let destination = document.createElement('div');
    document.body.append(destination);
    try {
      await render(
        <template>{{#in-element destination}}<Item @name='remote' />{{/in-element}}</template>
      );
      assert.strictEqual(destination.textContent.trim(), 'remote');

      await clearRender();
      assert.strictEqual(destination.textContent.trim(), '', 'the destination is empty');
      assert.deepEqual(destroyed(), ['component remote destroyed']);
    } finally {
      destination.remove();
    }
  });
});
