/**
 * The backtracking assertion is about one property of one object (compat,
 * GXT_MODE, DEBUG).
 *
 * Glimmer asserts when a render writes a property whose tag the same render
 * consumed. A tag is per object and key (`tagFor(object, key)`), and a
 * template path consumes the tag of each member it reads (`getProp`): a
 * template that renders `{{this.person.name}}` consumes `person` of its
 * component and `name` of that object, nothing else. A `set(person, 'name', …)`
 * later in that render asserts. A `set(person, 'age', …)` does not, nor does a
 * write of a property of the component that its template did not read, of an
 * object the component only passes on, or of a property the template reads
 * only after the write.
 *
 * Writing another property of an object a parent displays is ordinary code: a
 * child that sets a default on a shared model while it is created. The cases
 * that must not assert are tested with a classic parent and a Glimmer parent,
 * with a plain object and an `EmberObject`, and in a route template that reads
 * its `@model` and its controller.
 *
 * The cases that must assert follow what the render pass records. A template
 * compiled at build time (`backtracking-keys-templates.gts`, the flags of an
 * app's `.gjs` / `.gts`) reports every member a path reads: in content, in an
 * attribute, of `this`, of an argument, of a row of a list, of a route's
 * model and controller. A template compiled at runtime reports the properties
 * of a classic component and the members of an object that is not a plain one.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  ApplicationTestCase,
  expectClassicComponentDeprecation,
  moduleFor,
  RenderingTestCase,
  runTask,
} from 'internal-test-helpers';
import ClassicComponent from '@ember/component';
import templateOnly from '@ember/component/template-only';
import Controller from '@ember/controller';
import EmberObject, { set } from '@ember/object';
import Route from '@ember/routing/route';
import { precompileTemplate } from '@ember/template-compilation';
import GlimmerComponent from '@glimmer/component';
import { setComponentTemplate } from '@glimmer/manager';
import { backtrackingMessageFor } from '../../glimmer/tests/utils/debug-stack';
import {
  ArgumentReader,
  AttributeReader,
  ContentReader,
  LateReader,
  OwnReader,
  RowReader,
  controllerTemplate,
  modelTemplate,
  // @ts-expect-error -- a `.gts` module has no type declarations; its exports are gxt components
} from './backtracking-keys-templates.gts';

declare const expectAssertion: (fn: () => unknown, expected?: RegExp | string) => void;

interface Person {
  name: string;
  age: number;
  toString(): string;
}

// A plain object, named in an assertion's message by its `toString()`.
function plainPerson(): Person {
  return {
    name: 'Alex',
    age: 30,
    toString() {
      return `Person (${this.name})`;
    },
  };
}

// A Glimmer component that sets `key` of its `@target`, or of `target()`, when
// it is created.
function writerOf(key: string, value: unknown, target?: () => object) {
  return class extends GlimmerComponent<{ Args: { target: object } }> {
    constructor(owner: any, args: any) {
      super(owner, args);
      set(target === undefined ? this.args.target : target(), key, value);
    }
  };
}

// An `EmberObject`: a template reads its members through a tracking proxy.
class Mailbox extends EmberObject {
  title = 'Inbox';
  isOpen = false;
}

type ParentKind = 'classic' | 'Glimmer';

// The state of `x-parent`: properties of its own, a plain object and an
// `EmberObject`; `instance` is the component once it is created.
interface ParentState {
  title: string;
  flag: boolean;
  person: Person;
  model: Mailbox;
  instance: any;
}

class RenderingCase extends RenderingTestCase {
  register(name: string, template: string, definition: object = templateOnly()) {
    this.owner.register(
      `component:${name}`,
      setComponentTemplate(precompileTemplate(template) as any, definition)
    );
  }

  // `x-parent` with `template`, a classic or a Glimmer component, and the
  // state its instance holds.
  registerParent(kind: ParentKind, template: string): ParentState {
    let state: ParentState = {
      title: 'title',
      flag: false,
      person: plainPerson(),
      model: Mailbox.create(),
      instance: null,
    };
    if (kind === 'classic') {
      expectClassicComponentDeprecation();
      this.register(
        'x-parent',
        template,
        class extends ClassicComponent {
          title = state.title;
          flag = state.flag;
          person = state.person;
          model = state.model;

          init(properties?: object) {
            super.init(properties);
            state.instance = this;
          }
        }
      );
    } else {
      this.register(
        'x-parent',
        template,
        class extends GlimmerComponent {
          title = state.title;
          flag = state.flag;
          person = state.person;
          model = state.model;

          constructor(owner: any, args: any) {
            super(owner, args);
            state.instance = this;
          }
        }
      );
    }
    return state;
  }
}

for (let kind of ['classic', 'Glimmer'] as ParentKind[]) {
  moduleFor(
    `GXT backtracking: the key a ${kind} parent rendered`,
    class extends RenderingCase {
      '@test a child setting another member of a plain object its parent rendered does not assert'() {
        let { person } = this.registerParent(
          kind,
          '<p>{{this.person.name}}</p><XChild @target={{this.person}} />'
        );
        this.register('x-child', 'child', writerOf('age', 31));

        this.render('<XParent />');
        this.assertText('Alexchild');
        this.assert.strictEqual(person.age, 31);
      }

      '@test a child setting the member of an EmberObject its parent rendered asserts'() {
        this.registerParent(kind, '<p>{{this.model.title}}</p><XChild @target={{this.model}} />');
        this.register('x-child', 'child', writerOf('title', 'Sent'));

        expectAssertion(
          () => {
            this.render('<XParent />');
          },
          backtrackingMessageFor('title', '<.+?>', {
            // @ts-expect-error -- debug-stack.js's inferred options type lacks renderTree
            renderTree: ['x-parent', 'this.model.title'],
          })
        );
      }

      '@test a classic child setting a default on an EmberObject its parent displays does not assert'() {
        expectClassicComponentDeprecation();
        let { model } = this.registerParent(
          kind,
          '<p>{{this.model.title}}</p>{{x-child target=this.model}}'
        );
        this.register(
          'x-child',
          '{{this.target.isOpen}}',
          class extends ClassicComponent {
            declare target: Mailbox;

            init(properties?: object) {
              super.init(properties);
              set(this.target, 'isOpen', true);
            }
          }
        );

        this.render('<XParent />');
        this.assertText('Inboxtrue');
        this.assert.strictEqual(model.isOpen, true);
      }

      '@test a child setting a property of its parent that the parent did not render does not assert'() {
        let state = this.registerParent(kind, '<p>{{this.title}}</p><XChild />');
        this.register(
          'x-child',
          'child',
          writerOf('flag', true, () => state.instance)
        );

        this.render('<XParent />');
        this.assertText('titlechild');
        this.assert.strictEqual(state.instance.flag, true);
      }

      '@test a child setting a member of an object its parent only passed on does not assert'() {
        let { person } = this.registerParent(
          kind,
          '<p>{{this.title}}</p><XChild @target={{this.person}} />'
        );
        this.register('x-child', '{{@target.name}}', writerOf('name', 'Ben'));

        this.render('<XParent />');
        this.assertText('titleBen');
        this.assert.strictEqual(person.name, 'Ben');
      }

      '@test a child setting a member before its parent renders it does not assert'() {
        this.registerParent(kind, '<XChild @target={{this.person}} /><p>{{this.person.name}}</p>');
        this.register('x-child', 'child', writerOf('name', 'Ben'));

        this.render('<XParent />');
        this.assertText('childBen');
      }

      '@test a child setting a member to the value it has does not assert'() {
        this.registerParent(kind, '<p>{{this.model.title}}</p><XChild @target={{this.model}} />');
        this.register('x-child', 'child', writerOf('title', 'Inbox'));

        this.render('<XParent />');
        this.assertText('Inboxchild');
      }

      '@test setting a rendered member after the render re-renders it'() {
        let { person } = this.registerParent(kind, '<p>{{this.person.name}}</p>');

        this.render('<XParent />');
        this.assertText('Alex');

        runTask(() => set(person, 'name', 'Ben'));
        this.assertText('Ben');

        runTask(() => set(person, 'name', 'Alex'));
        this.assertText('Alex');
      }
    }
  );
}

moduleFor(
  'GXT backtracking: the property of a classic component its template rendered',
  class extends RenderingCase {
    '@test a child setting the property asserts'() {
      let state = this.registerParent('classic', '<p>{{this.title}}</p><XChild />');
      this.register(
        'x-child',
        'child',
        writerOf('title', 'changed', () => state.instance)
      );

      expectAssertion(
        () => {
          this.render('<XParent />');
        },
        backtrackingMessageFor('title', '.+?', {
          // @ts-expect-error -- debug-stack.js's inferred options type lacks renderTree
          renderTree: ['x-parent', 'this.title'],
        })
      );
    }
  }
);

moduleFor(
  'GXT backtracking: the key a template compiled at build time rendered',
  class extends RenderingCase {
    // Renders `Reader`, a component of backtracking-keys-templates.gts, with a
    // plain object and the write its writer makes.
    renderReader(Reader: object, key: string, value: unknown): Person {
      let person = plainPerson();
      this.owner.register('component:x-reader', Reader);
      this.render('<XReader @person={{this.person}} @key={{this.key}} @value={{this.value}} />', {
        person,
        key,
        value,
      });
      return person;
    }

    paragraph(): Element {
      return this.element!.querySelector('p')!;
    }

    '@test a child setting the member a path of `this` rendered in content asserts'() {
      expectAssertion(() => {
        this.renderReader(ContentReader, 'name', 'Ben');
      }, /You attempted to update `name` on `Person \(Ben\)`[\S\s]*- While rendering:[\S\s]*this\.person\.name[\S\s]*Stack trace for the update:/);
    }

    '@test a child setting another member than a path of `this` rendered in content does not assert'() {
      let person = this.renderReader(ContentReader, 'age', 31);
      this.assert.strictEqual(this.paragraph().textContent, 'Alex');
      this.assert.strictEqual(person.age, 31);
    }

    '@test a child setting the member a path of an argument rendered in content asserts'() {
      expectAssertion(
        () => {
          this.renderReader(ArgumentReader, 'name', 'Ben');
        },
        backtrackingMessageFor('name', 'Person \\(Ben\\)')
      );
    }

    '@test a child setting another member than a path of an argument rendered in content does not assert'() {
      let person = this.renderReader(ArgumentReader, 'age', 31);
      this.assert.strictEqual(this.paragraph().textContent, 'Alex');
      this.assert.strictEqual(person.age, 31);
    }

    '@test a child setting the member a path rendered in an attribute asserts'() {
      expectAssertion(
        () => {
          this.renderReader(AttributeReader, 'name', 'Ben');
        },
        backtrackingMessageFor('name', 'Person \\(Ben\\)')
      );
    }

    '@test a child setting another member than a path rendered in an attribute does not assert'() {
      let person = this.renderReader(AttributeReader, 'age', 31);
      this.assert.strictEqual(this.paragraph().getAttribute('title'), 'Alex');
      this.assert.strictEqual(person.age, 31);
    }

    '@test a child setting a member before its parent renders it does not assert'() {
      this.renderReader(LateReader, 'name', 'Ben');
      this.assert.strictEqual(this.paragraph().textContent, 'Ben');
    }

    '@test a child setting the property of its parent that the parent rendered asserts'() {
      this.owner.register('component:x-reader', OwnReader);

      expectAssertion(() => {
        this.render('<XReader @key="label" @value="changed" />');
      }, /You attempted to update `label`[\S\s]*- While rendering:[\S\s]*this\.label[\S\s]*Stack trace for the update:/);
    }

    '@test a child setting a property of its parent that the parent did not render does not assert'() {
      this.owner.register('component:x-reader', OwnReader);

      this.render('<XReader @key="other" @value="changed" />');
      this.assert.strictEqual(this.paragraph().textContent, 'label');
    }

    '@test a child setting the member a row of a list rendered asserts'() {
      this.owner.register('component:x-rows', RowReader);

      expectAssertion(
        () => {
          this.render('<XRows @people={{this.people}} @key="name" @value="Ben" />', {
            people: [plainPerson()],
          });
        },
        backtrackingMessageFor('name', 'Person \\(Ben\\)')
      );
    }

    '@test a child setting another member than a row of a list rendered does not assert'() {
      let people = [plainPerson()];
      this.owner.register('component:x-rows', RowReader);

      this.render('<XRows @people={{this.people}} @key="age" @value={{31}} />', { people });
      this.assert.strictEqual(this.paragraph().textContent, 'Alex');
      this.assert.strictEqual(people[0]!.age, 31);
    }
  }
);

moduleFor(
  'GXT backtracking: the key a route template rendered',
  class extends ApplicationTestCase {
    constructor(assert: QUnit['assert']) {
      super(assert);

      this.router.map(function (this: any) {
        this.route('inbox');
      });
      this.add(
        'route:inbox',
        class extends Route {
          model() {
            return { title: 'Inbox', isOpen: false };
          }
        }
      );
      this.add(
        'controller:inbox',
        class extends Controller {
          heading = 'Mail';
          visited = false;
        }
      );
    }

    get controller(): any {
      return this.applicationInstance!.lookup('controller:inbox');
    }

    async ['@test a component setting another member of the model than a runtime template rendered does not assert'](
      assert: QUnit['assert']
    ) {
      this.add(
        'template:inbox',
        precompileTemplate(
          '<p>{{@model.title}}</p><XWriter @target={{@model}} /><i>{{@model.isOpen}}</i>'
        )
      );
      this.add(
        'component:x-writer',
        setComponentTemplate(precompileTemplate('writer') as any, writerOf('isOpen', true))
      );

      await this.visit('/inbox');

      assert.strictEqual(this.element!.querySelector('p')?.textContent, 'Inbox');
      assert.strictEqual(this.element!.querySelector('i')?.textContent, 'true');
    }

    async ['@test a component setting a property of the controller a runtime template did not render does not assert'](
      assert: QUnit['assert']
    ) {
      this.add('template:inbox', precompileTemplate('<p>{{this.heading}}</p><XWriter />'));
      this.add(
        'component:x-writer',
        setComponentTemplate(
          precompileTemplate('writer') as any,
          writerOf('visited', true, () => this.controller)
        )
      );

      await this.visit('/inbox');

      assert.strictEqual(this.element!.querySelector('p')?.textContent, 'Mail');
      assert.strictEqual(this.controller.visited, true);
    }

    async ['@test a component setting another member of the model than the template rendered does not assert'](
      assert: QUnit['assert']
    ) {
      this.add('template:inbox', modelTemplate('isOpen', true));

      await this.visit('/inbox');

      assert.strictEqual(this.element!.querySelector('p')?.textContent, 'Inbox');
      assert.strictEqual(this.controller.model.isOpen, true);
    }

    async ['@test a component setting the member of the model the template rendered asserts'](
      assert: QUnit['assert']
    ) {
      this.add('template:inbox', modelTemplate('title', 'Sent'));

      await this.visit('/');

      await assert.rejectsAssertion(
        this.visit('/inbox'),
        /You attempted to update `title`[\S\s]*{{outlet}} for inbox[\S\s]*@model\.title[\S\s]*Stack trace for the update:/
      );
    }

    async ['@test a component setting a property of the controller the template did not render does not assert'](
      assert: QUnit['assert']
    ) {
      this.add('template:inbox', controllerTemplate('visited', true));

      await this.visit('/inbox');

      assert.strictEqual(this.element!.querySelector('p')?.textContent, 'Mail');
      assert.strictEqual(this.controller.visited, true);
    }

    async ['@test a component setting the property of the controller the template rendered asserts'](
      assert: QUnit['assert']
    ) {
      this.add('template:inbox', controllerTemplate('heading', 'Changed'));

      await this.visit('/');

      await assert.rejectsAssertion(this.visit('/inbox'), backtrackingMessageFor('heading'));
    }
  }
);
