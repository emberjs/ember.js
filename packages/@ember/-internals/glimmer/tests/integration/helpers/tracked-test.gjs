import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, render, settled } from '@ember/test-helpers';
import Service, { service } from '@ember/service';
import Helper from '@ember/component/helper';

module('Helper Tracked Properties', function (hooks) {
  setupRenderingTest(hooks);

  test('tracked properties rerender when updated', async function (assert) {
    let computeCount = 0;

    function helloWorld(value) {
      computeCount++;
      return `${value}-value`;
    }

    class Person extends Component {
      @tracked name = 'bob';

      updateName = () => {
        this.name = 'sal';
      };

      <template>
        <button onclick={{this.updateName}}>
          {{helloWorld this.name}}
        </button>
      </template>
    }

    await render(<template><Person /></template>);

    assert.dom().hasText('bob-value');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    await assert.stableRender();

    assert.dom().hasText('bob-value');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    await click('button');

    assert.dom().hasText('sal-value');
    assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');
  });

  test('nested tracked properties rerender when updated', async function (assert) {
    let computeCount = 0;

    function helloWorld(value) {
      computeCount++;
      return `${value}-value`;
    }

    class Person {
      @tracked name = 'bob';
    }

    let model = new Person();

    await render(<template>{{helloWorld model.name}}</template>);

    assert.dom().hasText('bob-value');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    await assert.stableRender();

    assert.dom().hasText('bob-value');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    model.name = 'sal';
    await settled();

    assert.dom().hasText('sal-value');
    assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');
  });

  test('getters update when dependent properties are invalidated', async function (assert) {
    let computeCount = 0;

    function helloWorld(value) {
      computeCount++;
      return value;
    }

    class Person extends Component {
      @tracked first = 'Rob';
      @tracked last = 'Jackson';

      get full() {
        return `${this.first} ${this.last}`;
      }

      updatePerson = () => {
        this.first = 'Kris';
        this.last = 'Selden';
      };

      <template>
        <button onclick={{this.updatePerson}}>
          {{helloWorld this.full}}
        </button>
      </template>
    }

    await render(<template><Person /></template>);

    assert.dom().hasText('Rob Jackson');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    await assert.stableRender();

    assert.dom().hasText('Rob Jackson');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    await click('button');

    assert.dom().hasText('Kris Selden');
    assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');
  });

  test('nested getters update when dependent properties are invalidated', async function (assert) {
    let computeCount = 0;

    function helloWorld(value) {
      computeCount++;
      return value;
    }

    class Person {
      @tracked first = 'Rob';
      @tracked last = 'Jackson';

      get full() {
        return `${this.first} ${this.last}`;
      }
    }

    let model = new Person();

    await render(<template>{{helloWorld model.full}}</template>);

    assert.dom().hasText('Rob Jackson');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    await assert.stableRender();

    assert.dom().hasText('Rob Jackson');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    model.first = 'Kris';
    model.last = 'Selden';
    await settled();

    assert.dom().hasText('Kris Selden');
    assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');
  });

  test('functional helpers autotrack based on non-argument tracked props that are accessed', async function (assert) {
    let computeCount = 0;
    let currentUserService;

    this.owner.register(
      'service:current-user',
      class extends Service {
        @tracked name = 'bob';

        constructor(owner) {
          super(owner);
          currentUserService = this;
        }
      }
    );

    function helloWorld(service) {
      computeCount++;
      return `${service.name}-value`;
    }

    class Person extends Component {
      @service('current-user') currentUser;

      <template>{{helloWorld this.currentUser}}</template>
    }

    await render(<template><Person /></template>);

    assert.dom().hasText('bob-value');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    await assert.stableRender();

    assert.dom().hasText('bob-value');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    currentUserService.name = 'sal';
    await settled();

    assert.dom().hasText('sal-value');
    assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');
  });

  test('class based helpers are autotracked', async function (assert) {
    let computeCount = 0;

    class TrackedClass {
      @tracked value = 'bob';
    }

    let trackedInstance = new TrackedClass();

    class HelloWorld extends Helper {
      compute() {
        computeCount++;
        return `${trackedInstance.value}-value`;
      }
    }

    class Person extends Component {
      <template>{{(HelloWorld)}}</template>
    }

    await render(<template><Person /></template>);

    assert.dom().hasText('bob-value');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    await assert.stableRender();

    assert.dom().hasText('bob-value');
    assert.strictEqual(computeCount, 1, 'compute is called exactly 1 time');

    trackedInstance.value = 'sal';
    await settled();

    assert.dom().hasText('sal-value');
    assert.strictEqual(computeCount, 2, 'compute is called exactly 2 times');
  });
});
