// gxt NATIVE layer: Ember tags are gxt cells (native/validator.ts). A binding
// subscribes to the cells a tag stands for when it consumes the tag; an
// updatable tag's subtag can change after that.
import {
  consumeTag,
  createTag,
  createUpdatableTag,
  dirtyTag,
  updateTag,
} from '@glimmer/validator';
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
});
