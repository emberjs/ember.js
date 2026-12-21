import Component from '@glimmer/component';
import { trackedWeakSet } from '@ember/reactive/collections';
import { defineComponent, jitSuite, RenderTest, test } from '@glimmer-workspace/integration-tests';

class TrackedWeakSetTest extends RenderTest {
  static suiteName = `trackedWeakSet() (rendering)`;

  @test
  'has() with a primitive returns false, as on a native weak collection'(assert: Assert) {
    const collection = trackedWeakSet();

    const step = () => {
      const result = String(collection.has('a' as unknown as object));
      assert.step(result);
      return result;
    };

    const Foo = defineComponent({ step }, '{{ (step) }}');

    this.renderComponent(Foo);

    this.assertHTML('false');
    assert.verifySteps(['false']);
  }

  @test
  'symbol keys are tracked'() {
    this.assertReactivity(
      class extends Component {
        /** TypeScript allows symbols as weak keys only with `lib: es2023`. */
        key = Symbol('key') as unknown as object;
        collection = trackedWeakSet();

        get value() {
          return this.collection.has(this.key);
        }

        update() {
          this.collection.add(this.key);
        }
      }
    );
  }

  @test
  'options.equals: default equals does not dirty on no-op changes'(assert: Assert) {
    let key = { foo: '123' };
    const obj = trackedWeakSet([key]);
    const step = () => {
      let str = String(obj.has(key));
      assert.step(str);
      return str;
    };

    const Foo = defineComponent({ step }, '{{(step)}}');

    this.renderComponent(Foo);

    this.assertHTML('true');
    assert.verifySteps(['true']);

    obj.add(key);
    this.rerender();

    this.assertHTML('true');
    this.assertStableRerender();
    assert.verifySteps([]);
  }

  @test
  'options.equals: using equals can dirty on every change'(assert: Assert) {
    let key = { foo: '123' };
    const obj = trackedWeakSet([key], { equals: () => false });
    const step = () => {
      let str = String(obj.has(key));
      assert.step(str);
      return str;
    };

    const Foo = defineComponent({ step }, '{{(step)}}');

    this.renderComponent(Foo);

    this.assertHTML('true');
    assert.verifySteps(['true']);

    obj.add(key);
    this.rerender();

    this.assertHTML('true');
    this.assertStableRerender();
    assert.verifySteps(['true']);
  }

  @test
  'add/has'() {
    this.assertReactivity(
      class extends Component {
        obj = {};
        set = trackedWeakSet();

        get value() {
          return this.set.has(this.obj);
        }

        update() {
          this.set.add(this.obj);
        }
      }
    );
  }

  @test
  'add/has existing value'() {
    this.assertReactivity(
      class extends Component {
        obj = {};
        set = trackedWeakSet([this.obj]);

        get value() {
          return this.set.has(this.obj);
        }

        update() {
          this.set.add(this.obj);
        }
      },
      false
    );
  }

  @test
  'add/has existing value (always invalidates)'() {
    this.assertReactivity(
      class extends Component {
        obj = {};
        set = trackedWeakSet([this.obj], { equals: () => false });

        get value() {
          return this.set.has(this.obj);
        }

        update() {
          this.set.add(this.obj);
        }
      }
    );
  }

  @test
  'add/has unrelated value'() {
    this.assertReactivity(
      class extends Component {
        obj = {};
        obj2 = {};
        set = trackedWeakSet();

        get value() {
          return this.set.has(this.obj);
        }

        update() {
          this.set.add(this.obj2);
        }
      },
      false
    );
  }

  @test
  delete() {
    this.assertReactivity(
      class extends Component {
        obj = {};
        obj2 = {};
        set = trackedWeakSet([this.obj, this.obj2]);

        get value() {
          return this.set.has(this.obj);
        }

        update() {
          this.set.delete(this.obj);
        }
      }
    );
  }

  @test
  'delete unrelated value'() {
    this.assertReactivity(
      class extends Component {
        obj = {};
        obj2 = {};
        set = trackedWeakSet([this.obj, this.obj2]);

        get value() {
          return this.set.has(this.obj);
        }

        update() {
          this.set.delete(this.obj2);
        }
      },
      false
    );
  }
}

jitSuite(TrackedWeakSetTest);
