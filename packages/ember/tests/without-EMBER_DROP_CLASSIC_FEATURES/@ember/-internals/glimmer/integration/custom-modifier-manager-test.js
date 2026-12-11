import { DEBUG } from '@glimmer/env';
import {
  moduleFor,
  RenderingTestCase,
  runTask,
  defineSimpleHelper,
  defineSimpleModifier,
} from 'internal-test-helpers';
import Component from '@glimmer/component';
import { setModifierManager, modifierCapabilities, setComponentTemplate } from '@glimmer/manager';
import { precompileTemplate } from '@ember/template-compilation';
import EmberObject, { set } from '@ember/object';
import { tracked } from '@ember/-internals/metal';
import { backtrackingMessageFor } from '../../../../../../../@ember/-internals/glimmer/tests/utils/debug-stack';
import templateOnly from '@ember/component/template-only';
import { ENV } from '@ember/-internals/environment';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  class ModifierManagerTest extends RenderingTestCase {
    '@test throws a useful error when missing capabilities'(assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      this.registerModifier(
        'foo-bar',
        setModifierManager(() => {
          return {
            createModifier() {},
            installModifier() {},
            updateModifier() {},
            destroyModifier() {},
          };
        }, {})
      );

      assert.throws(() => {
        this.render('<h1 {{foo-bar}}>hello world</h1>');
      }, /Custom modifier managers must have a `capabilities` property /);
    }

    '@test can register a custom element modifier and render it'(assert) {
      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          didInsertElement() {}
          didUpdate() {}
          willDestroyElement() {}
        }
      );

      this.registerModifier(
        'foo-bar',
        class extends ModifierClass {
          didInsertElement() {
            assert.ok(true, 'Called didInsertElement');
          }
        }
      );

      this.render('<h1 {{foo-bar}}>hello world</h1>');
      this.assertHTML(`<h1>hello world</h1>`);
    }

    '@test custom lifecycle hooks'(assert) {
      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          didInsertElement() {}
          didUpdate() {}
          willDestroyElement() {}
        }
      );

      this.registerModifier(
        'foo-bar',
        class extends ModifierClass {
          didUpdate([truthy]) {
            assert.step('didUpdate');
            assert.equal(truthy, 'true', 'gets updated args');
          }
          didInsertElement([truthy]) {
            assert.step('didInsertElement');
            assert.equal(truthy, true, 'gets initial args');
          }
          willDestroyElement() {
            assert.step('willDestroyElement');
          }
        }
      );

      this.render('{{#if this.truthy}}<h1 {{foo-bar this.truthy}}>hello world</h1>{{/if}}', {
        truthy: true,
      });
      this.assertHTML(`<h1>hello world</h1>`);
      assert.verifySteps(['didInsertElement']);

      runTask(() => set(this.context, 'truthy', 'true'));
      assert.verifySteps(['didUpdate']);

      runTask(() => set(this.context, 'truthy', false));
      assert.verifySteps(['willDestroyElement']);

      runTask(() => set(this.context, 'truthy', true));
      assert.verifySteps(['didInsertElement']);

      runTask(() => set(this.context, 'truthy', false));
      assert.verifySteps(['willDestroyElement']);
    }

    '@test destroys a dynamic modifier that was set after the initial render'(assert) {
      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          didInsertElement() {
            assert.step('didInsertElement');
          }
          didUpdate() {}
          willDestroyElement() {
            assert.step('willDestroyElement');
          }
        }
      );

      this.render('{{#if this.show}}<div {{this.dyn}}></div>{{/if}}', {
        show: true,
        dyn: undefined,
      });
      assert.verifySteps([]);

      runTask(() => set(this.context, 'dyn', ModifierClass));
      assert.verifySteps(['didInsertElement']);

      runTask(() => set(this.context, 'show', false));
      assert.verifySteps(['willDestroyElement']);
    }

    '@test associates manager even through an inheritance structure'(assert) {
      assert.expect(5);
      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          didInsertElement() {}
          didUpdate() {}
          willDestroyElement() {}
        }
      );

      ModifierClass = class extends ModifierClass {
        didInsertElement([truthy]) {
          super.didInsertElement(...arguments);
          assert.ok(true, 'Called didInsertElement');
          assert.equal(truthy, true, 'gets initial args');
        }
      };

      this.registerModifier(
        'foo-bar',
        class extends ModifierClass {
          didInsertElement([truthy]) {
            super.didInsertElement(...arguments);
            assert.ok(true, 'Called didInsertElement');
            assert.equal(truthy, true, 'gets initial args');
          }
        }
      );

      this.render('<h1 {{foo-bar this.truthy}}>hello world</h1>', {
        truthy: true,
      });
      this.assertHTML(`<h1>hello world</h1>`);
    }

    '@test can give consistent access to underlying DOM element'(assert) {
      assert.expect(4);
      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          didInsertElement() {}
          didUpdate() {}
          willDestroyElement() {}
        }
      );

      this.registerModifier(
        'foo-bar',
        class extends ModifierClass {
          savedElement = undefined;
          didInsertElement(positional) {
            // consume first positional argument (ensures updates run)
            positional[0];

            assert.equal(this.element.tagName, 'H1');
            this.set('savedElement', this.element);
          }
          didUpdate() {
            assert.equal(this.element, this.savedElement);
          }
          willDestroyElement() {
            assert.equal(this.element, this.savedElement);
          }
        }
      );

      this.render('<h1 {{foo-bar this.truthy}}>hello world</h1>', {
        truthy: true,
      });
      this.assertHTML(`<h1>hello world</h1>`);

      runTask(() => set(this.context, 'truthy', 'true'));
    }

    '@test lifecycle hooks are autotracked by default'(assert) {
      let TrackedClass = class extends EmberObject {
        @tracked
        count = 0;
      };

      let trackedOne = TrackedClass.create();
      let trackedTwo = TrackedClass.create();

      let insertCount = 0;
      let updateCount = 0;

      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          didInsertElement() {}
          didUpdate() {}
          willDestroyElement() {}
        }
      );

      this.registerModifier(
        'foo-bar',
        class extends ModifierClass {
          didInsertElement() {
            // track the count of the first item
            trackedOne.count;
            insertCount++;
          }

          didUpdate() {
            // track the count of the second item
            trackedTwo.count;
            updateCount++;
          }
        }
      );

      this.render('<h1 {{foo-bar this.truthy}}>hello world</h1>');
      this.assertHTML(`<h1>hello world</h1>`);

      assert.equal(insertCount, 1);
      assert.equal(updateCount, 0);

      runTask(() => trackedTwo.count++);
      assert.equal(updateCount, 0);

      runTask(() => trackedOne.count++);
      assert.equal(updateCount, 1);

      runTask(() => trackedOne.count++);
      assert.equal(updateCount, 1);

      runTask(() => trackedTwo.count++);
      assert.equal(updateCount, 2);
    }

    '@test provides a helpful assertion when mutating a value that was consumed already'() {
      class Person {
        @tracked name = 'bob';
      }

      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          static create() {
            return new this();
          }

          didInsertElement() {}
          didUpdate() {}
          willDestroyElement() {}
        }
      );

      this.registerModifier(
        'foo-bar',
        class MyModifier extends ModifierClass {
          didInsertElement([person]) {
            person.name;
            person.name = 'sam';
          }
        }
      );

      let expectedMessage = backtrackingMessageFor('name', Person.name, {
        renderTree: [],
        includeTopLevel: false,
      });

      expectAssertion(() => {
        this.render('<h1 {{foo-bar this.person}}>hello world</h1>', { person: new Person() });
      }, expectedMessage);
    }

    '@test capabilities helper function must be used to generate capabilities'(assert) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }

      class OverrideCustomModifierManager extends this.CustomModifierManager {
        capabilities = {
          disableAutoTracking: false,
          useArgsProxy: true,
          passFactoryToCreate: false,
        };
      }

      let ModifierClass = setModifierManager(
        (owner) => {
          return new OverrideCustomModifierManager(owner);
        },
        class extends EmberObject {
          didInsertElement() {
            assert.step('didInsertElement');
          }
          didUpdate() {
            assert.step('didUpdate');
          }
          willDestroyElement() {
            assert.step('willDestroyElement');
          }
        }
      );

      this.registerModifier('foo-bar', class extends ModifierClass {});

      assert.throws(() => {
        this.render('<h1 {{foo-bar}}>hello world</h1>');
      }, /Custom modifier managers must have a `capabilities` property that is the result of calling the `capabilities\('3.22'\)` \(imported via `import \{ capabilities \} from '@ember\/modifier';`\). /);

      assert.verifySteps([]);
    }

    '@test provides a helpful assertion when mutating a tracked value that was consumed already within the constructor'() {
      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          static create() {
            return new this();
          }

          didInsertElement() {}
          didUpdate() {}
          willDestroyElement() {}
        }
      );

      class Foo extends ModifierClass {
        @tracked foo = 123;

        constructor() {
          super(...arguments);

          this.foo;
          this.foo = 456;
        }
      }

      this.registerModifier('foo-bar', Foo);

      let expectedMessage = backtrackingMessageFor('foo', '<Foo:ember\\d+>', {
        renderTree: [],
        includeTopLevel: false,
      });

      expectAssertion(() => {
        this.render('<h1 {{foo-bar}}>hello world</h1>');
      }, expectedMessage);
    }

    '@test does not eagerly access arguments during destruction'(assert) {
      let ModifierClass = setModifierManager(
        (owner) => {
          return new this.CustomModifierManager(owner);
        },
        class extends EmberObject {
          didInsertElement() {}
          didUpdate() {}
          willDestroyElement() {}
        }
      );

      this.registerModifier('foo-bar', class extends ModifierClass {});

      let barCount = 0;
      let bazCount = 0;

      class State {
        @tracked show = true;

        get bar() {
          if (!this.show) {
            barCount++;
          }

          return undefined;
        }

        get baz() {
          if (!this.show) {
            bazCount++;
          }

          return undefined;
        }
      }

      let state = new State();

      this.render(
        '{{#if this.state.show}}<h1 {{foo-bar this.state.bar baz=this.state.baz}}>hello world</h1>{{/if}}',
        { state }
      );

      runTask(() => (state.show = false));

      assert.strictEqual(barCount, 0, 'bar was not accessed during destruction');
      assert.strictEqual(bazCount, 0, 'baz was not accessed during destruction');
    }
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Basic Custom Modifier Manager: 3.22',
    class extends ModifierManagerTest {
      CustomModifierManager = class CustomModifierManager {
        capabilities = modifierCapabilities('3.22');

        constructor(owner) {
          this.owner = owner;
        }

        createModifier(Modifier, args) {
          return Modifier.create(args);
        }

        installModifier(instance, element, args) {
          instance.element = element;
          let { positional, named } = args;
          instance.didInsertElement(positional, named);
        }

        updateModifier(instance, args) {
          let { positional, named } = args;
          instance.didUpdate(positional, named);
        }

        destroyModifier(instance) {
          instance.willDestroyElement();
        }
      };

      '@test modifers only track positional arguments they consume'(assert) {
        let insertCount = 0;
        let updateCount = 0;

        let ModifierClass = setModifierManager(
          (owner) => {
            return new this.CustomModifierManager(owner);
          },
          class extends EmberObject {
            didInsertElement() {}
            didUpdate() {}
            willDestroyElement() {}
          }
        );

        this.registerModifier(
          'foo-bar',
          class extends ModifierClass {
            didInsertElement(positional) {
              insertCount++;

              // consume the second positional
              positional[1];
            }

            didUpdate(positional) {
              updateCount++;

              // consume the second positional
              positional[1];
            }
          }
        );

        this.render(
          '<h1 {{foo-bar this.positionOne this.positionTwo bar=this.bar qux=this.qux}}>hello world</h1>',
          {
            positionOne: 'first!!!',
            positionTwo: 'second :(',
            bar: 'bar',
            qux: 'quz',
          }
        );

        this.assertHTML(`<h1>hello world</h1>`);

        assert.equal(insertCount, 1);
        assert.equal(updateCount, 0);

        runTask(() => set(this.context, 'positionOne', 'no first?'));
        assert.equal(updateCount, 0);

        runTask(() => set(this.context, 'positionTwo', 'YASSSSSSS!!!'));
        assert.equal(updateCount, 1);
      }

      '@test modifers only track named arguments they consume'(assert) {
        let insertCount = 0;
        let updateCount = 0;

        let ModifierClass = setModifierManager(
          (owner) => {
            return new this.CustomModifierManager(owner);
          },
          class extends EmberObject {
            didInsertElement() {}
            didUpdate() {}
            willDestroyElement() {}
          }
        );

        this.registerModifier(
          'foo-bar',
          class extends ModifierClass {
            didInsertElement(_positional, named) {
              insertCount++;

              // consume qux
              named.qux;
            }

            didUpdate(_positiona, named) {
              updateCount++;

              // consume qux
              named.qux;
            }
          }
        );

        this.render('<h1 {{foo-bar bar=this.bar qux=this.qux}}>hello world</h1>', {
          bar: 'bar',
          qux: 'quz',
        });

        this.assertHTML(`<h1>hello world</h1>`);

        assert.equal(insertCount, 1);
        assert.equal(updateCount, 0);

        runTask(() => set(this.context, 'bar', 'other bar'));
        assert.equal(updateCount, 0);

        runTask(() => set(this.context, 'qux', 'quuuuxxxxxx'));
        assert.equal(updateCount, 1);
      }

      '@test Can resolve a modifier'() {
        this.registerModifier(
          'replace',
          defineSimpleModifier((element, [text]) => (element.innerHTML = text ?? 'Hello, world!'))
        );

        // BUG: this should work according to the RFC
        // this.render(
        //   '[<div {{modifier "replace"}}>Nope</div>][<div {{modifier (modifier "replace") "wow"}}>Nope</div>]'
        // );
        this.render(
          '[<div {{(modifier "replace")}}>Nope</div>][<div {{(modifier "replace") "wow"}}>Nope</div>]'
        );
        this.assertText('[Hello, world!][wow]');
        this.assertStableRerender();
      }

      '@test Cannot dynamically resolve a modifier'(assert) {
        this.registerModifier(
          'replace',
          defineSimpleModifier((element) => (element.innerHTML = 'Hello, world!'))
        );

        if (DEBUG) {
          expectAssertion(
            () =>
              this.render(
                // BUG: this should work according to the RFC
                // '<div {{modifier this.name}}>Nope</div>',
                '<div {{(modifier this.name)}}>Nope</div>',
                { name: 'replace' }
              ),
            /Passing a dynamic string to the `\(modifier\)` keyword is disallowed\./
          );
        } else {
          assert.expect(0);
        }
      }

      '@test Can be curried'() {
        let val = defineSimpleModifier((element, [text]) => (element.innerHTML = text));

        this.owner.register(
          'component:foo',
          setComponentTemplate(
            precompileTemplate('<div {{@value}}></div>'),
            class extends Component {}
          )
        );

        this.owner.register(
          'component:bar',
          setComponentTemplate(
            precompileTemplate('<Foo @value={{modifier this.val "Hello, world!"}}/>'),
            class extends Component {
              val = val;
            }
          )
        );

        this.render('<Bar/>');
        this.assertText('Hello, world!');
        this.assertStableRerender();
      }

      '@test Can use a dynamic modifier with a nested dynamic helper'() {
        let foo = defineSimpleHelper(() => 'Hello, world!');
        let bar = defineSimpleModifier((element, [value]) => (element.innerHTML = value));

        this.owner.register(
          'component:baz',
          setComponentTemplate(
            precompileTemplate('<div {{this.bar (this.foo)}}></div>'),
            class extends Component {
              foo = foo;
              bar = bar;
            }
          )
        );

        this.render('<Baz/>');
        this.assertHTML('<div>Hello, world!</div>');
        this.assertStableRerender();
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Rendering test: non-interactive custom modifiers',
    class extends RenderingTestCase {
      getBootOptions() {
        return { isInteractive: false };
      }

      [`@test doesn't trigger lifecycle hooks when non-interactive: modifierCapabilities('3.22')`](
        assert
      ) {
        class CustomModifierManager {
          capabilities = modifierCapabilities('3.22');

          constructor(owner) {
            this.owner = owner;
          }

          createModifier(Modifier, args) {
            return Modifier.create(args);
          }

          installModifier(instance, element, args) {
            instance.element = element;
            let { positional, named } = args;
            instance.didInsertElement(positional, named);
          }

          updateModifier(instance, args) {
            let { positional, named } = args;
            instance.didUpdate(positional, named);
          }

          destroyModifier(instance) {
            instance.willDestroyElement();
          }
        }
        let ModifierClass = setModifierManager(
          (owner) => {
            return new CustomModifierManager(owner);
          },
          class extends EmberObject {
            didInsertElement() {
              assert.ok(false);
            }
            didUpdate() {
              assert.ok(false);
            }
            willDestroyElement() {
              assert.ok(false);
            }
          }
        );

        this.registerModifier('foo-bar', ModifierClass);

        this.render('<h1 {{foo-bar this.baz}}>hello world</h1>');
        runTask(() => this.context.set('baz', 'Hello'));

        this.assertHTML('<h1>hello world</h1>');
      }
    }
  );

  class ModifierDestructionOrderTest extends RenderingTestCase {
    '@test modifiers are destroyed child-first, after the modifiers inside their element'(assert) {
      let destroyed = [];

      this.registerModifier(
        'record-destroy',
        setModifierManager(
          () => ({
            capabilities: modifierCapabilities('3.22'),
            createModifier(_factory, args) {
              return { name: args.positional[0] };
            },
            installModifier() {},
            updateModifier() {},
            destroyModifier(state) {
              destroyed.push(state.name);
            },
          }),
          {}
        )
      );

      this.owner.register(
        'component:child-with-modifier',
        setComponentTemplate(
          precompileTemplate('<b {{record-destroy "child"}}></b>'),
          templateOnly()
        )
      );

      this.render(
        '{{#if this.show}}<div {{record-destroy "outer"}}><span {{record-destroy "inner"}}></span><ChildWithModifier /></div>{{/if}}',
        { show: true }
      );

      runTask(() => set(this.context, 'show', false));

      assert.deepEqual(destroyed, ['inner', 'child', 'outer']);
    }
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Custom modifier manager: destruction order',
    ModifierDestructionOrderTest
  );

  // The debug render tree is on by default in development builds, and must not change the order.
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Custom modifier manager: destruction order without the debug render tree',
    class extends ModifierDestructionOrderTest {
      constructor() {
        let original = ENV._DEBUG_RENDER_TREE;
        ENV._DEBUG_RENDER_TREE = false;
        try {
          super(...arguments);
        } finally {
          ENV._DEBUG_RENDER_TREE = original;
        }
      }
    }
  );
}
