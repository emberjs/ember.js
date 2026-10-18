/**
 * Template order in the compat build (GXT_MODE): a content mustache is read
 * before a component that follows it in its template is created, as Glimmer
 * evaluates a template. A child that writes, while it is created, what its
 * parent rendered before it is then Ember's backtracking assertion.
 *
 * The order is gxt's EMBER_TEMPLATE_ORDER compile flag (its runtime is
 * `$_eager`). A gxt without it creates the component first, so the tests of
 * the order are skipped there.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';
import templateOnly from '@ember/component/template-only';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import GlimmerComponent from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import * as gxt from '@lifeart/gxt';
import { backtrackingMessageFor } from '../../glimmer/tests/utils/debug-stack';

declare const expectAssertion: (fn: () => unknown, expected?: RegExp | string) => void;

// Whether gxt reads a template's content in template order.
const ORDERED = Object.keys(gxt).includes('$_eager');
const ordered = ORDERED ? '@test' : '@skip';

moduleFor(
  'GXT template order: a mustache is read before a later component is created',
  class extends RenderingTestCase {
    register(name: string, template: string, definition: object = templateOnly()) {
      this.owner.register(
        `component:${name}`,
        setComponentTemplate(precompileTemplate(template) as any, definition)
      );
    }

    // What `<XFirst />` with `template` does, in order: `text` is the read of
    // `{{this.mark}}`, a getter over tracked state, `child` the creation of
    // `x-second`.
    order(template: string): string {
      let log: string[] = [];
      class First extends GlimmerComponent {
        yes = true;
        list = ['row'];
        @tracked label = 'T';

        get mark() {
          log.push('text');
          return this.label;
        }
      }
      this.register('x-first', template, First);
      this.register(
        'x-second',
        'C',
        class extends GlimmerComponent {
          constructor(owner: any, args: any) {
            super(owner, args);
            log.push('child');
          }
        }
      );
      this.register('x-wrap', '{{yield}}');
      this.render('<XFirst />');
      return log.join(',');
    }

    [`${ordered} at the top of a template`](assert: QUnit['assert']) {
      assert.strictEqual(this.order('{{this.mark}}<XSecond />'), 'text,child');
      this.assertText('TC');
    }

    [`${ordered} before a curly invocation`](assert: QUnit['assert']) {
      assert.strictEqual(this.order('{{this.mark}}{{x-second}}'), 'text,child');
      this.assertText('TC');
    }

    [`${ordered} among an element's children`](assert: QUnit['assert']) {
      assert.strictEqual(this.order('<div>{{this.mark}}<XSecond /></div>'), 'text,child');
      this.assertText('TC');
    }

    [`${ordered} before an element that holds the component`](assert: QUnit['assert']) {
      assert.strictEqual(this.order('{{this.mark}}<div><XSecond /></div>'), 'text,child');
      this.assertText('TC');
    }

    [`${ordered} in an if block`](assert: QUnit['assert']) {
      assert.strictEqual(
        this.order('{{#if this.yes}}{{this.mark}}<XSecond />{{/if}}'),
        'text,child'
      );
      this.assertText('TC');
    }

    [`${ordered} in an each block`](assert: QUnit['assert']) {
      assert.strictEqual(
        this.order('{{#each this.list as |row|}}{{this.mark}}<XSecond />{{/each}}'),
        'text,child'
      );
      this.assertText('TC');
    }

    [`${ordered} in the block of an angle bracket invocation`](assert: QUnit['assert']) {
      assert.strictEqual(this.order('<XWrap>{{this.mark}}<XSecond /></XWrap>'), 'text,child');
      this.assertText('TC');
    }

    [`${ordered} in the block of a curly invocation`](assert: QUnit['assert']) {
      assert.strictEqual(
        this.order('{{#x-wrap}}{{this.mark}}{{x-second}}{{/x-wrap}}'),
        'text,child'
      );
      this.assertText('TC');
    }

    '@test a component before the mustache is created first'(assert: QUnit['assert']) {
      assert.strictEqual(this.order('<XSecond />{{this.mark}}'), 'child,text');
      this.assertText('CT');
    }

    '@test a mustache before a component follows what it read'() {
      let first: any;
      class First extends GlimmerComponent {
        @tracked label = 'a';

        constructor(owner: any, args: any) {
          super(owner, args);
          first = this;
        }
      }
      this.register('x-first', '{{this.label}}<XSecond />', First);
      this.register('x-second', 'C');
      this.render('<XFirst />');
      this.assertText('aC');

      runTask(() => (first.label = 'b'));
      this.assertText('bC');

      runTask(() => (first.label = 'a'));
      this.assertText('aC');
    }
  }
);

moduleFor(
  'GXT template order: a child writes what its parent rendered before it',
  class extends RenderingTestCase {
    register(name: string, template: string, definition: object = templateOnly()) {
      this.owner.register(
        `component:${name}`,
        setComponentTemplate(precompileTemplate(template) as any, definition)
      );
    }

    // `x-middle` renders its tracked `value` at the top of its template, then
    // its block; `x-inner`, created in the block, writes the value.
    registerMiddleAndInner(initial: unknown) {
      let middle: any;
      class Middle extends GlimmerComponent {
        @tracked value = initial;

        constructor(owner: any, args: any) {
          super(owner, args);
          middle = this;
        }
      }
      this.register('x-middle', '{{this.value}}{{yield}}', Middle);
      this.register(
        'x-inner',
        'inner',
        class extends GlimmerComponent {
          constructor(owner: any, args: any) {
            super(owner, args);
            middle.value = 1;
          }
        }
      );
    }

    [`${ordered} a tracked property, the child in a curly block`]() {
      this.registerMiddleAndInner(null);
      expectAssertion(
        () => {
          this.render('{{#x-middle}}{{x-inner}}{{/x-middle}}');
        },
        backtrackingMessageFor('value', 'Middle')
      );
    }

    [`${ordered} a tracked property, the child in an angle bracket block`]() {
      this.registerMiddleAndInner('one');
      expectAssertion(
        () => {
          this.render('<XMiddle><XInner /></XMiddle>');
        },
        backtrackingMessageFor('value', 'Middle')
      );
    }

    // `outer-component` renders `this.person.name` at the top of its template
    // and passes `person` to `error-component`, which sets `key` of it.
    registerOuterAndError(invocation: string, key: string) {
      class Person {
        name = 'Alex';

        toString() {
          return `Person (${this.name})`;
        }
      }
      this.register(
        'outer-component',
        `Hi {{this.person.name}}! ${invocation}`,
        class extends GlimmerComponent {
          person = new Person();
        }
      );
      this.register(
        'error-component',
        '{{@person.name}}',
        class extends GlimmerComponent<{ Args: { person: object } }> {
          constructor(owner: any, args: any) {
            super(owner, args);
            set(this.args.person, key, 'Ben');
          }
        }
      );
    }

    [`${ordered} a member of an object, the child invoked by the component helper`]() {
      this.registerOuterAndError('{{component "error-component" person=this.person}}', 'name');
      expectAssertion(
        () => {
          this.render('{{component this.componentName}}', { componentName: 'outer-component' });
        },
        backtrackingMessageFor('name', 'Person \\(Ben\\)')
      );
    }

    [`${ordered} a member of an object, the child invoked with angle brackets`]() {
      this.registerOuterAndError('<ErrorComponent @person={{this.person}} />', 'name');
      expectAssertion(
        () => {
          this.render('<OuterComponent />');
        },
        backtrackingMessageFor('name', 'Person \\(Ben\\)')
      );
    }

    '@test a member the parent did not render is set without an assertion'() {
      this.registerOuterAndError('{{component "error-component" person=this.person}}', 'age');
      this.render('<OuterComponent />');
      this.assertText('Hi Alex! Alex');
    }
  }
);
