// gxt NATIVE layer: a content mustache is read before a component that
// follows it in its template is created, as Glimmer evaluates a template
// (gxt's EMBER_TEMPLATE_ORDER compile flag, whose runtime is `$_eager`). A gxt
// without it creates the component first: the tests of the order are skipped
// there.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { run } from '@ember/runloop';
import * as gxt from '@lifeart/gxt';
import { setupNativeRendering, textOf } from './-helpers';

const { module, test } = QUnit;

// Whether gxt reads a template's content in template order.
const ordered = Object.keys(gxt).includes('$_eager') ? test : QUnit.skip;

module('gxt-native | template order: a mustache before a component', function (hooks) {
  setupNativeRendering(hooks);

  // `state.mark` logs `text` when it is read, `Second` logs `child` when it is
  // created.
  function parts(log) {
    class Second extends Component {
      constructor(owner, args) {
        super(owner, args);
        log.push('child');
      }
      <template>C</template>
    }
    class State {
      yes = true;
      list = [''];
      get mark() {
        log.push('text');
        return 'T';
      }
    }
    return { Second, state: new State() };
  }

  let Wrap = <template>{{yield}}</template>;

  ordered('at the top of a template', function (assert) {
    let log = [];
    let { Second, state } = parts(log);
    this.render(<template>{{state.mark}}<Second /></template>);
    assert.deepEqual(log, ['text', 'child']);
    assert.strictEqual(textOf(this.element), 'TC');
  });

  ordered("among an element's children", function (assert) {
    let log = [];
    let { Second, state } = parts(log);
    this.render(<template><div>{{state.mark}}<Second /></div></template>);
    assert.deepEqual(log, ['text', 'child']);
    assert.strictEqual(textOf(this.element), 'TC');
  });

  ordered('before an element that holds the component', function (assert) {
    let log = [];
    let { Second, state } = parts(log);
    this.render(<template>{{state.mark}}<div><Second /></div></template>);
    assert.deepEqual(log, ['text', 'child']);
    assert.strictEqual(textOf(this.element), 'TC');
  });

  ordered('in an if block', function (assert) {
    let log = [];
    let { Second, state } = parts(log);
    this.render(<template>{{#if state.yes}}{{state.mark}}<Second />{{/if}}</template>);
    assert.deepEqual(log, ['text', 'child']);
    assert.strictEqual(textOf(this.element), 'TC');
  });

  ordered('in an each block', function (assert) {
    let log = [];
    let { Second, state } = parts(log);
    this.render(
      <template>{{#each state.list as |row|}}{{state.mark}}<Second />{{row}}{{/each}}</template>
    );
    assert.deepEqual(log, ['text', 'child']);
    assert.strictEqual(textOf(this.element), 'TC');
  });

  ordered("in a component's block", function (assert) {
    let log = [];
    let { Second, state } = parts(log);
    this.render(<template><Wrap>{{state.mark}}<Second /></Wrap></template>);
    assert.deepEqual(log, ['text', 'child']);
    assert.strictEqual(textOf(this.element), 'TC');
  });

  test('a component before the mustache is created first', function (assert) {
    let log = [];
    let { Second, state } = parts(log);
    this.render(<template><Second />{{state.mark}}</template>);
    assert.deepEqual(log, ['child', 'text']);
    assert.strictEqual(textOf(this.element), 'CT');
  });

  test('a mustache before a component follows what it read', function (assert) {
    class State {
      @tracked label = 'a';
    }
    let state = new State();
    let Second = <template>C</template>;
    this.render(<template>{{state.label}}<Second /></template>);
    assert.strictEqual(textOf(this.element), 'aC');
    run(() => (state.label = 'b'));
    assert.strictEqual(textOf(this.element), 'bC');
    run(() => (state.label = 'a'));
    assert.strictEqual(textOf(this.element), 'aC');
  });
});
