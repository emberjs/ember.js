// gxt NATIVE layer: the asynchronous lifecycle callbacks of a custom component
// manager (capabilities 3.13, native/component-lifecycle.ts). A callback queued
// for the commit is not called for a component destroyed before it.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { capabilities, setComponentManager, setComponentTemplate } from '@ember/component';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

function managed(log) {
  class Manager {
    capabilities = capabilities('3.13', {
      asyncLifecycleCallbacks: true,
      updateHook: true,
      destructor: true,
    });
    createComponent(_definition, args) {
      log.push('create');
      return { args };
    }
    getContext(component) {
      return component;
    }
    updateComponent() {
      log.push('update');
    }
    didCreateComponent() {
      log.push('didCreate');
    }
    didUpdateComponent() {
      log.push('didUpdate');
    }
    destroyComponent() {
      log.push('destroy');
    }
  }
  return setComponentTemplate(
    <template>managed</template>,
    setComponentManager(() => new Manager(), {})
  );
}

module('gxt-native | component lifecycle', function (hooks) {
  setupNativeRendering(hooks);

  test('a component removed in the render pass that updates it gets no didUpdateComponent', function (assert) {
    let log = [];
    let Managed = managed(log);
    class State {
      @tracked show = true;
      @tracked n = 1;
    }
    let state = new State();
    this.render(<template>{{#if state.show}}<Managed @n={{state.n}} />{{/if}}</template>);
    assert.deepEqual(log, ['create', 'didCreate']);
    run(() => {
      state.n = 2;
      state.show = false;
    });
    assert.true(log.includes('destroy'), 'destroyed');
    assert.deepEqual(log.slice(log.indexOf('destroy')), ['destroy'], 'no callback after destroy');
  });

  test('a component of a first render that failed gets no didCreateComponent', function (assert) {
    let log = [];
    let Managed = managed(log);
    class Boom extends Component {
      constructor(owner, args) {
        super(owner, args);
        throw new Error('boom');
      }
      <template>boom</template>
    }
    assert.throws(() => this.render(<template><Managed /><Boom /></template>), /boom/);
    assert.true(log.includes('destroy'), 'the failed render tore it down');
    this.render(<template>next</template>);
    assert.deepEqual(log.slice(log.indexOf('destroy')), ['destroy'], 'no callback after destroy');
  });
});
