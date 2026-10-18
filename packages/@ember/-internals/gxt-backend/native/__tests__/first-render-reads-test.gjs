// gxt NATIVE layer: a getter that a binding reads runs once in the render
// that creates the binding. An outlet view that is given its first state by a
// write (`setOutletState`) before it renders must not queue that state: the
// pass after the first render would evaluate every binding that read it again.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

module(
  'gxt-native | a getter is read once by the render that creates its binding',
  function (hooks) {
    setupRenderingTest(hooks);

    test('in a component rendered with render() of @ember/test-helpers', async function (assert) {
      let reads = 0;
      class Probe extends Component {
        get name() {
          reads++;
          return 'x';
        }
        <template>
          <p>{{this.name}}</p>
        </template>
      }

      await render(<template><Probe /></template>);
      await settled();

      assert.dom('p').hasText('x');
      assert.strictEqual(reads, 1, 'the getter is read once');
    });

    test('and once more for each change of what it reads', async function (assert) {
      let reads = 0;
      class State {
        @tracked name = 'a';
      }
      let state = new State();
      class Probe extends Component {
        get name() {
          reads++;
          return state.name;
        }
        <template>
          <p>{{this.name}}</p>
        </template>
      }

      await render(<template><Probe /></template>);
      assert.strictEqual(reads, 1, 'once when it renders');

      state.name = 'b';
      await settled();
      assert.dom('p').hasText('b');
      assert.strictEqual(reads, 2, 'once for the change');
    });
  }
);
