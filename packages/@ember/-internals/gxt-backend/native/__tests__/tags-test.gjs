// gxt NATIVE layer: Ember tags are gxt cells (native/validator.ts). A binding
// subscribes to the cells a tag stands for when it consumes the tag; an
// updatable tag's subtag can change after that.
import {
  consumeTag,
  createTag,
  createUpdatableTag,
  dirtyTag,
  track,
  updateTag,
} from '@glimmer/validator';
import Component from '@glimmer/component';
import { run } from '@ember/runloop';
import { setupNativeRendering, textOf } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | tags', function (hooks) {
  setupNativeRendering(hooks);

  test('a binding follows an updatable tag whose subtag changed after it rendered', function (assert) {
    let tag = createUpdatableTag();
    let first = createTag();
    let second = createTag();
    updateTag(tag, first);
    let reads = 0;
    let source = {
      get value() {
        consumeTag(tag);
        return ++reads;
      },
    };
    let Root = <template>{{source.value}}</template>;
    this.render(Root);
    assert.strictEqual(textOf(this.element), '1');
    run(() => updateTag(tag, second));
    run(() => dirtyTag(second));
    assert.strictEqual(textOf(this.element), '2', 'dirtying the new subtag re-renders');
  });

  // A component reads an argument through a cache of the caller's expression
  // (native/args.ts), which validates the tag the expression consumed as
  // Glimmer does: with the subtag the tag has now.
  test('a component argument follows an updatable tag whose subtag changed after it rendered', function (assert) {
    let tag = createUpdatableTag();
    let first = createTag();
    let second = createTag();
    updateTag(tag, first);
    let reads = 0;
    let source = {
      get value() {
        consumeTag(tag);
        return ++reads;
      },
    };
    class Show extends Component {
      get again() {
        return this.args.value;
      }
      <template><i>{{@value}}</i>|<b>{{this.again}}</b></template>
    }
    let Root = <template><Show @value={{source.value}} /></template>;
    this.render(Root);
    assert.strictEqual(textOf(this.element), '1|1');
    run(() => updateTag(tag, second));
    assert.strictEqual(textOf(this.element), '1|1', 'a new subtag alone changes nothing');
    run(() => dirtyTag(second));
    assert.strictEqual(textOf(this.element), '2|2', 'dirtying the new subtag re-renders');
    run(() => dirtyTag(first));
    assert.strictEqual(textOf(this.element), '2|2', 'the old subtag is not followed');
  });

  test('a component argument follows a tag that got its first subtag after it rendered', function (assert) {
    let tag = createUpdatableTag();
    let later = createTag();
    let reads = 0;
    let source = {
      get value() {
        consumeTag(tag);
        return ++reads;
      },
    };
    class Show extends Component {
      get again() {
        return this.args.value;
      }
      <template><i>{{@value}}</i>|<b>{{this.again}}</b></template>
    }
    let Root = <template><Show @value={{source.value}} /></template>;
    this.render(Root);
    assert.strictEqual(textOf(this.element), '1|1');
    run(() => updateTag(tag, later));
    run(() => dirtyTag(later));
    assert.strictEqual(textOf(this.element), '2|2', 'dirtying the subtag re-renders');
  });

  // The rows of a list read the same properties of what renders them: their
  // caches hold one tag for the same tags consumed in the same order.
  test('frames that consume the same tags in one render end with the same tag', function (assert) {
    let a = createTag();
    let b = createTag();
    let c = createTag();
    let rendered = [];
    let both = () => {
      rendered.push(
        track(() => {
          consumeTag(a);
          consumeTag(b);
        })
      );
    };
    let other = () => {
      rendered.push(
        track(() => {
          consumeTag(b);
          consumeTag(c);
        })
      );
    };
    let Root = <template>{{(both)}}{{(other)}}{{(both)}}</template>;
    this.render(Root);
    assert.strictEqual(rendered.length, 3);
    assert.strictEqual(rendered[0], rendered[2], 'the same tags: one tag');
    assert.notStrictEqual(rendered[0], rendered[1], 'other tags: another tag');
    rendered = [];
    both();
    both();
    assert.notStrictEqual(rendered[0], rendered[1], 'outside a render nothing is shared');
  });
});
