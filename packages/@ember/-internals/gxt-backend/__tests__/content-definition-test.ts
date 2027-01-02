/**
 * Component and helper values in content position (compat, GXT_MODE).
 *
 * Glimmer semantics (@glimmer/runtime's `toDynamicContentType`): a `{{value}}`
 * content mustache whose value is a component definition renders the
 * component, and one whose value is a helper definition renders the value of
 * the helper invoked without arguments. A class is such a definition when a
 * component or helper manager is associated with it; it is never called as a
 * plain function. When the value changes to another definition, the content
 * renders the new one. The helper is created once for the definition: the
 * content reads the same helper instance after a change of the helper's own
 * tracked state, in a run loop or outside of one. So does the content of a
 * curried helper (`{{helper Definition}}`), which is the same value until the
 * definition or a curried argument changes.
 *
 * An error thrown while a content mustache is evaluated is an error of the
 * render.
 *
 * A definition invoked as another kind (a component as a helper, a function
 * as a modifier) has no manager of that kind: the render throws, as Glimmer's
 * manager lookups do, instead of rendering nothing or calling the function.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';
import { DEBUG } from '@glimmer/env';
import { set } from '@ember/object';
import templateOnly from '@ember/component/template-only';
import { setOwner } from '@ember/-internals/owner';
import { renderSettled } from '@ember/renderer';
import { precompileTemplate } from '@ember/template-compilation';
import { helperCapabilities, setComponentTemplate, setHelperManager } from '@glimmer/manager';
import GlimmerComponent from '@glimmer/component';
import { tracked } from '@glimmer/tracking';

// A class-based helper: the manager creates an instance of the class and
// renders what its `value()` returns.
class ValueHelperManager {
  capabilities = helperCapabilities('3.23', { hasValue: true });
  owner: unknown;

  constructor(owner: unknown) {
    this.owner = owner;
  }

  createHelper(Definition: any) {
    return new Definition(this.owner);
  }

  getValue(instance: ValueHelper) {
    return instance.value();
  }
}

class ValueHelper {
  constructor(owner: any) {
    setOwner(this, owner);
  }

  value(): unknown {
    return undefined;
  }
}

setHelperManager((owner: unknown) => new ValueHelperManager(owner), ValueHelper);

class HelloHelper extends ValueHelper {
  override value() {
    return 'Hello, world!';
  }
}

class GoodbyeHelper extends ValueHelper {
  override value() {
    return 'Goodbye, world!';
  }
}

moduleFor(
  'GXT component and helper values in content position',
  class extends RenderingTestCase {
    ['@test a component class value renders its component']() {
      let Hello = setComponentTemplate(
        this.compile('Hello, world!'),
        class extends GlimmerComponent {}
      );
      let Goodbye = setComponentTemplate(
        this.compile('Goodbye, world!'),
        class extends GlimmerComponent {}
      );

      this.render('[{{this.value}}]', { value: Hello });
      this.assertText('[Hello, world!]');

      runTask(() => set(this.context, 'value', Goodbye));
      this.assertText('[Goodbye, world!]');
    }

    ['@test a helper class value renders the value of the helper']() {
      this.render('[{{this.value}}]', { value: HelloHelper });
      this.assertText('[Hello, world!]');

      runTask(() => set(this.context, 'value', GoodbyeHelper));
      this.assertText('[Goodbye, world!]');
    }

    ['@test a helper class value inside an element renders the value of the helper']() {
      this.render('<p>{{this.value}}</p>', { value: HelloHelper });
      this.assertHTML('<p>Hello, world!</p>');

      runTask(() => set(this.context, 'value', GoodbyeHelper));
      this.assertHTML('<p>Goodbye, world!</p>');
    }

    // A helper class whose value is its own tracked `count`, with the
    // instances created of it and the number of times `value()` ran.
    countingHelper() {
      let log = { instances: [] as Array<{ count: number }>, values: 0 };

      class Counter extends ValueHelper {
        @tracked count = 0;

        constructor(owner: unknown) {
          super(owner);
          log.instances.push(this);
        }

        override value() {
          log.values++;
          return this.count;
        }
      }

      return { Counter, log };
    }

    // Renders the strict `template`, in which `Counter` is a counting helper
    // class, as a template-only component, then changes the helper's count
    // twice: the content shows each count, read from the one helper instance.
    assertReadsOneHelper(template: string) {
      let { Counter, log } = this.countingHelper();
      this.owner.register(
        'component:counted',
        setComponentTemplate(
          precompileTemplate(template, { strictMode: true, scope: () => ({ Counter }) }),
          templateOnly()
        )
      );

      this.render('<Counted />');
      this.assertText('0');
      this.assert.strictEqual(log.values, 1, 'the value is read once');

      for (let count of [1, 2]) {
        runTask(() => (log.instances[0]!.count = count));
        this.assertText(String(count));
        this.assert.strictEqual(log.instances.length, 1, 'the helper is created once');
        this.assert.strictEqual(log.values, count + 1, 'the value is read again');
      }
    }

    ['@test a helper class value in a block reads one helper instance']() {
      this.assertReadsOneHelper('{{#if true}}{{Counter}}{{/if}}');
    }

    ['@test a helper class value in a row of a list reads one helper instance']() {
      let { Counter, log } = this.countingHelper();

      this.render('{{#each this.items as |item|}}{{item}}{{/each}}', { items: [Counter] });
      this.assertText('0');

      runTask(() => (log.instances[0]!.count = 1));
      this.assertText('1');
      this.assert.strictEqual(log.instances.length, 1, 'the helper is created once');
      this.assert.strictEqual(log.values, 2, 'the value is read again');
    }

    async ['@test a helper class value in a block renders a change made outside of a run loop']() {
      let { Counter, log } = this.countingHelper();

      this.render('{{#if this.show}}{{this.value}}{{/if}}', { show: true, value: Counter });
      this.assertText('0');

      log.instances[0]!.count = 1;
      await renderSettled();
      this.assertText('1');
      this.assert.strictEqual(log.instances.length, 1, 'the helper is created once');
      this.assert.strictEqual(log.values, 2, 'the value is read again');
    }

    ['@test a curried helper class reads one helper instance']() {
      this.assertReadsOneHelper('{{helper Counter}}');
    }

    ['@test a curried helper class inside an element reads one helper instance']() {
      this.assertReadsOneHelper('<p>{{helper Counter}}</p>');
    }

    ['@test a curried helper class in a block reads one helper instance']() {
      this.assertReadsOneHelper('{{#if true}}{{helper Counter}}{{/if}}');
    }

    ['@test an error thrown while content is evaluated is an error of the render']() {
      this.assert.throws(() => {
        this.render('[{{this.explode}}]', {
          explode() {
            throw new Error('the content exploded');
          },
        });
      }, /the content exploded/);
    }
  }
);

moduleFor(
  'GXT a definition invoked as another kind',
  class extends RenderingTestCase {
    ['@test a component definition invoked as a helper throws'](assert: QUnit['assert']) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      let Hello = setComponentTemplate(this.compile('Hello, world!'), templateOnly());

      assert.throws(() => {
        this.render('{{#if (this.value)}}yes{{/if}}', { value: Hello });
      }, /helper manager associated with/);
    }

    ['@test a function in modifier position is not a modifier'](assert: QUnit['assert']) {
      assert.throws(() => {
        this.render('<div {{this.value}}></div>', { value: () => 'Hello, world!' });
      }, /modifier manager associated with/);
    }
  }
);
