import EmberObject from '@ember/object';
import { A } from '@ember/array';
import ArrayProxy from '@ember/array/proxy';
import PromiseProxyMixin from '@ember/object/promise-proxy-mixin';
import { tracked } from '@ember/-internals/metal';
import { computed, get, set } from '@ember/object';
import { Promise } from 'rsvp';
import { fn } from '@ember/helper';
import { on } from '@ember/modifier';
import {
  moduleFor,
  RenderingTestCase,
  strip,
  runTask,
  expectDeprecation,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import Component from '@glimmer/component';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let EMBER_A = DEPRECATIONS.DEPRECATE_EMBER_ARRAY_A;

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Component Tracked Properties',
    class extends RenderingTestCase {
      '@test simple test using glimmerish component'() {
        let personId = 0;
        class Person {
          @tracked first;
          @tracked last;

          constructor(first, last) {
            this.id = personId++;
            this.first = first;
            this.last = last;
          }
        }

        class PersonComponent extends Component {
          get person() {
            return new Person(this.args.first, this.args.last);
          }
        }

        this.owner.register(
          'component:person-wrapper',
          setComponentTemplate(
            precompileTemplate('{{@first}} {{@last}} | {{this.person.first}} {{this.person.last}}'),
            PersonComponent
          )
        );

        this.render('<PersonWrapper @first={{this.first}} @last={{this.last}} />', {
          first: 'robert',
          last: 'jackson',
        });

        this.assertText('robert jackson | robert jackson');

        runTask(() => this.context.set('first', 'max'));
        this.assertText('max jackson | max jackson');
      }

      [`${testUnless(
        DEPRECATIONS.DEPRECATE_ARRAY_PROXY.isRemoved
      )} @test creating an array proxy inside a tracking context does not trigger backtracking assertion`]() {
        expectDeprecation(
          /`ArrayProxy` is deprecated/,
          DEPRECATIONS.DEPRECATE_ARRAY_PROXY.isEnabled
        );
        expectDeprecation(
          /`PromiseProxyMixin` is deprecated/,
          DEPRECATIONS.DEPRECATE_PROMISE_PROXY_MIXIN.isEnabled
        );

        let PromiseArray = ArrayProxy.extend(PromiseProxyMixin);

        class LoaderComponent extends Component {
          get data() {
            if (!this._data) {
              this._data = PromiseArray.create({
                promise: Promise.resolve([1, 2, 3]),
              });
            }

            return this._data;
          }
        }

        this.owner.register(
          'component:loader',
          setComponentTemplate(
            precompileTemplate('{{#each this.data as |item|}}{{item}}{{/each}}'),
            LoaderComponent
          )
        );

        this.render('<Loader/>');

        this.assertText('123');
      }

      [`${testUnless(
        DEPRECATIONS.DEPRECATE_ARRAY_PROXY.isRemoved || EMBER_A.isRemoved
      )} @test creating an array proxy inside a tracking context and immediately updating its content before usage does not trigger backtracking assertion`]() {
        expectDeprecation(
          /`ArrayProxy` is deprecated/,
          DEPRECATIONS.DEPRECATE_ARRAY_PROXY.isEnabled
        );
        expectDeprecation(/`A` from `@ember\/array` is deprecated/, EMBER_A.isEnabled);

        class LoaderComponent extends Component {
          get data() {
            if (!this._data) {
              this._data = ArrayProxy.create({
                content: A(),
              });

              this._data.content.pushObjects([1, 2, 3]);
            }

            return this._data;
          }
        }

        this.owner.register(
          'component:loader',
          setComponentTemplate(
            precompileTemplate('{{#each this.data as |item|}}{{item}}{{/each}}'),
            LoaderComponent
          )
        );

        this.render('<Loader/>');

        this.assertText('123');
      }

      '@test tracked properties that are uninitialized do not throw an error'() {
        class CountComponent extends Component {
          @tracked count;

          increment = () => {
            if (!this.count) {
              this.count = 0;
            }
            this.count++;
          };
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate('<button {{on "click" this.increment}}>{{this.count}}</button>'),
            CountComponent
          )
        );

        this.render('<Counter />');

        this.assertText('');

        runTask(() => this.$('button').click());

        this.assertText('1');
      }

      '@test tracked properties rerender when updated'() {
        class CountComponent extends Component {
          @tracked count = 0;

          increment = () => {
            this.count++;
          };
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate('<button {{on "click" this.increment}}>{{this.count}}</button>'),
            CountComponent
          )
        );

        this.render('<Counter />');

        this.assertText('0');

        runTask(() => this.$('button').click());

        this.assertText('1');
      }

      '@test standalone tracked values rerender when updated'() {
        class CountComponent extends Component {
          count = tracked(0);

          increment = () => {
            this.count.value++;
          };
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate(
              '<button {{on "click" this.increment}}>{{this.count.value}}</button>'
            ),
            CountComponent
          )
        );

        this.render('<Counter />');

        this.assertText('0');

        runTask(() => this.$('button').click());

        this.assertText('1');
      }

      '@test standalone tracked values in module scope rerender when updated'() {
        let count = tracked(0);

        class CountComponent extends Component {
          count = count;
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(precompileTemplate('{{this.count.value}}'), CountComponent)
        );

        this.render('<Counter />');

        this.assertText('0');

        runTask(() => count.set(1));

        this.assertText('1');

        runTask(() => count.update((value) => value + 1));

        this.assertText('2');
      }

      '@test standalone tracked values do not rerender when set to an equal value'(assert) {
        let count = tracked(0);
        let evaluations = 0;

        class CountComponent extends Component {
          get count() {
            evaluations++;
            return count.value;
          }
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(precompileTemplate('{{this.count}}'), CountComponent)
        );

        this.render('<Counter />');

        this.assertText('0');
        assert.strictEqual(evaluations, 1, 'rendered once');

        runTask(() => count.set(0));

        this.assertText('0');
        assert.strictEqual(evaluations, 1, 'setting an equal value does not rerender');

        runTask(() => count.set(1));

        this.assertText('1');
        assert.strictEqual(evaluations, 2, 'setting a new value rerenders');
      }

      '@test tracked can be used as a helper in templates'() {
        let increment = (count) => count.value++;

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate(
              '{{#let (tracked 0) as |count|}}<button {{on "click" (fn increment count)}}>{{count.value}}</button>{{/let}}',
              { strictMode: true, scope: () => ({ tracked, on, fn, increment }) }
            ),
            class extends Component {}
          )
        );

        this.render('<Counter />');

        this.assertText('0');

        runTask(() => this.$('button').click());

        this.assertText('1');
      }

      '@test tracked properties rerender when updated outside of a runloop'(assert) {
        let done = assert.async();

        class CountComponent extends Component {
          @tracked count = 0;

          increment = () => {
            setTimeout(() => {
              this.count++;
            }, 100);
          };
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate('<button {{on "click" this.increment}}>{{this.count}}</button>'),
            CountComponent
          )
        );

        this.render('<Counter />');

        this.assertText('0');

        // intentionally outside of a runTask
        this.$('button').click();

        setTimeout(() => {
          this.assertText('1');
          done();
        }, 200);
      }

      '@test nested tracked properties rerender when updated'() {
        class Counter {
          @tracked count = 0;
        }

        class CountComponent extends Component {
          counter = new Counter();

          increment = () => this.counter.count++;
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate(
              '<button {{on "click" this.increment}}>{{this.counter.count}}</button>'
            ),
            CountComponent
          )
        );

        this.render('<Counter />');

        this.assertText('0');

        runTask(() => this.$('button').click());

        this.assertText('1');
      }

      [`${testUnless(EMBER_A.isRemoved)} @test array properties rerender when updated`]() {
        expectDeprecation(/`A` from `@ember\/array` is deprecated/, EMBER_A.isEnabled);

        class NumListComponent extends Component {
          @tracked numbers = A([1, 2, 3]);

          addNumber = () => this.numbers.pushObject(4);
        }

        this.owner.register(
          'component:num-list',
          setComponentTemplate(
            precompileTemplate(
              '<button {{on "click" this.addNumber}}>{{#each this.numbers as |num|}}{{num}}{{/each}}</button>'
            ),
            NumListComponent
          )
        );

        this.render('<NumList />');

        this.assertText('123');

        runTask(() => this.$('button').click());

        this.assertText('1234');
      }

      '@test getters update when dependent properties are invalidated'() {
        class CountComponent extends Component {
          @tracked count = 0;

          get countAlias() {
            return this.count;
          }

          increment = () => this.count++;
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate(
              '<button {{on "click" this.increment}}>{{this.countAlias}}</button>'
            ),
            CountComponent
          )
        );

        this.render('<Counter />');

        this.assertText('0');

        runTask(() => this.$('button').click());

        this.assertText('1');
      }

      '@test getters update when dependent computeds are invalidated'() {
        class CountComponent extends Component {
          @tracked _count = 0;

          @computed({
            get() {
              return this._count;
            },
            set(_key, value) {
              return (this._count = value);
            },
          })
          count;

          get countAlias() {
            return this.count;
          }
          increment = () => set(this, 'count', this.count + 1);
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate(
              '<button {{on "click" this.increment}}>{{this.countAlias}}</button>'
            ),
            CountComponent
          )
        );

        this.render('<Counter />');

        this.assertText('0');

        runTask(() => this.$('button').click());

        this.assertText('1');

        runTask(() => this.$('button').click());

        this.assertText('2');
      }

      '@test nested getters update when dependent properties are invalidated'() {
        class Counter {
          @tracked count = 0;

          get countAlias() {
            return this.count;
          }
        }

        class CountComponent extends Component {
          counter = new Counter();

          increment = () => this.counter.count++;
        }

        this.owner.register(
          'component:counter',
          setComponentTemplate(
            precompileTemplate(
              '<button {{on "click" this.increment}}>{{this.counter.countAlias}}</button>'
            ),
            CountComponent
          )
        );

        this.render('<Counter />');

        this.assertText('0');

        runTask(() => this.$('button').click());

        this.assertText('1');
      }

      '@test tracked object passed down through components updates correctly'(assert) {
        class Person {
          @tracked first = 'Rob';
          @tracked last = 'Jackson';

          get full() {
            return `${this.first} ${this.last}`;
          }
        }

        class ParentComponent extends Component {
          person = new Person();
        }

        class ChildComponent extends Component {
          updatePerson = () => {
            this.args.person.first = 'Kris';
            this.args.person.last = 'Selden';
          };
        }

        this.owner.register(
          'component:parent',
          setComponentTemplate(
            precompileTemplate(
              '<div id="parent">{{this.person.full}}</div><Child @person={{this.person}}/>'
            ),
            ParentComponent
          )
        );

        this.owner.register(
          'component:child',
          setComponentTemplate(
            precompileTemplate(
              '<div id="child">{{@person.full}}</div><button onclick={{this.updatePerson}}></button>'
            ),
            ChildComponent
          )
        );

        this.render('<Parent />');

        assert.equal(this.$('#parent').text(), 'Rob Jackson');
        assert.equal(this.$('#child').text(), 'Rob Jackson');

        runTask(() => this.$('button').click());

        assert.equal(this.$('#parent').text(), 'Kris Selden');
        assert.equal(this.$('#child').text(), 'Kris Selden');
      }

      '@test yielded getters update correctly'() {
        class PersonComponent extends Component {
          @tracked first = 'Rob';
          @tracked last = 'Jackson';

          get full() {
            return `${this.first} ${this.last}`;
          }
          updatePerson = () => {
            this.first = 'Kris';
            this.last = 'Selden';
          };
        }

        this.owner.register(
          'component:person',
          setComponentTemplate(
            precompileTemplate('{{yield this.full this.updatePerson}}'),
            PersonComponent
          )
        );

        this.render(strip`
          <Person as |name update|>
            <button onclick={{update}}>
              {{name}}
            </button>
          </Person>
        `);

        this.assertText('Rob Jackson');

        runTask(() => this.$('button').click());

        this.assertText('Kris Selden');
      }

      '@test yielded nested getters update correctly'() {
        class Person {
          @tracked first = 'Rob';
          @tracked last = 'Jackson';

          get full() {
            return `${this.first} ${this.last}`;
          }
        }
        class PersonComponent extends Component {
          person = new Person();

          updatePerson = () => {
            this.person.first = 'Kris';
            this.person.last = 'Selden';
          };
        }

        this.owner.register(
          'component:person',
          setComponentTemplate(
            precompileTemplate('{{yield this.person this.updatePerson}}'),
            PersonComponent
          )
        );

        this.render(strip`
          <Person as |p update|>
            <button onclick={{update}}>
              {{p.full}}
            </button>
          </Person>
        `);

        this.assertText('Rob Jackson');

        runTask(() => this.$('button').click());

        this.assertText('Kris Selden');
      }

      '@test does not setup mandatory setter for untracked values'() {
        let person;

        class Person {
          constructor(first, last) {
            person = this;
            this.first = first;
            this.last = last;
          }
        }

        class PersonComponent extends Component {
          person = new Person(this.args.first, this.args.last);
        }

        this.owner.register(
          'component:person-wrapper',
          setComponentTemplate(
            precompileTemplate('{{this.person.first}} {{this.person.last}}'),
            PersonComponent
          )
        );

        this.render('<PersonWrapper @first={{this.first}} @last={{this.last}} />', {
          first: 'robert',
          last: 'jackson',
        });

        this.assertText('robert jackson');

        // check to make sure we can still mutate the person
        person.first = 'max';
      }

      '@test works when EmberObject created during render'() {
        this.owner.register(
          'component:test',
          setComponentTemplate(precompileTemplate('{{@data.length}}'), class extends Component {})
        );

        let RecordMeta = new WeakMap();
        function getRecordMeta(record) {
          let meta = RecordMeta.get(record);
          if (meta === undefined) {
            meta = Object.create(null);
            RecordMeta.set(record, meta);
          }

          return meta;
        }

        // does not reproduce with native JS class only
        class Person extends EmberObject {
          get name() {
            let meta = getRecordMeta(this);
            let name = get(meta, 'name');
            return name;
          }
          set name(v) {
            let meta = getRecordMeta(this);
            set(meta, 'name', v);
          }
        }

        class List {
          get records() {
            let p = Person.create({ name: 'ye-haw' });
            return [p];
          }
        }

        this.render('<Test @data={{this.data.records}} />', {
          data: new List(),
        });

        this.assertText('1');
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Component Tracked Properties w/ Args Proxy',
    class extends RenderingTestCase {
      '@test downstream property changes do not invalidate upstream component getters/arguments'(
        assert
      ) {
        let outerRenderCount = 0;
        let innerRenderCount = 0;

        class OuterComponent extends Component {
          get count() {
            outerRenderCount++;
            return this.args.count;
          }
        }

        class InnerComponent extends Component {
          @tracked count = 0;

          get combinedCounts() {
            innerRenderCount++;
            return this.args.count + this.count;
          }

          updateInnerCount = () => {
            this.count++;
          };
        }

        this.owner.register(
          'component:outer',
          setComponentTemplate(precompileTemplate('<Inner @count={{this.count}}/>'), OuterComponent)
        );

        this.owner.register(
          'component:inner',
          setComponentTemplate(
            precompileTemplate(
              '<button {{on "click" this.updateInnerCount}}>{{this.combinedCounts}}</button>'
            ),
            InnerComponent
          )
        );

        this.render('<Outer @count={{this.count}}/>', {
          count: 0,
        });

        this.assertText('0');

        assert.equal(outerRenderCount, 1);
        assert.equal(innerRenderCount, 1);

        runTask(() => this.$('button').click());

        this.assertText('1');

        assert.equal(
          outerRenderCount,
          1,
          'updating inner component does not cause outer component to rerender'
        );
        assert.equal(
          innerRenderCount,
          2,
          'updating inner component causes inner component to rerender'
        );

        runTask(() => this.context.set('count', 1));

        this.assertText('2');

        assert.equal(outerRenderCount, 2, 'outer component updates based on context');
        assert.equal(innerRenderCount, 3, 'inner component updates based on outer component');
      }

      '@test computed properties can depend on args'() {
        class TestComponent extends Component {
          @computed('args.text')
          get text() {
            return this.args.text;
          }
        }

        this.owner.register(
          'component:test',
          setComponentTemplate(precompileTemplate('<p>{{this.text}}</p>'), TestComponent)
        );

        this.render('<Test @text={{this.text}}/>', {
          text: 'hello!',
        });

        this.assertText('hello!');

        runTask(() => this.context.set('text', 'hello world!'));
        this.assertText('hello world!');

        runTask(() => this.context.set('text', 'hello!'));
        this.assertText('hello!');
      }

      '@test computed properties can depend on nested args'() {
        let foo = EmberObject.create({
          text: 'hello!',
        });

        class TestComponent extends Component {
          @computed('args.foo.text')
          get text() {
            return this.args.foo.text;
          }
        }

        this.owner.register(
          'component:test',
          setComponentTemplate(precompileTemplate('<p>{{this.text}}</p>'), TestComponent)
        );

        this.render('<Test @foo={{this.foo}}/>', {
          foo: foo,
        });

        this.assertText('hello!');

        runTask(() => foo.set('text', 'hello world!'));
        this.assertText('hello world!');

        runTask(() => foo.set('text', 'hello!'));
        this.assertText('hello!');
      }

      '@test args can be accessed with get()'() {
        class TestComponent extends Component {
          get text() {
            return get(this, 'args.text');
          }
        }

        this.owner.register(
          'component:test',
          setComponentTemplate(precompileTemplate('<p>{{this.text}}</p>'), TestComponent)
        );

        this.render('<Test @text={{this.text}}/>', {
          text: 'hello!',
        });

        this.assertText('hello!');

        runTask(() => this.context.set('text', 'hello world!'));
        this.assertText('hello world!');

        runTask(() => this.context.set('text', 'hello!'));
        this.assertText('hello!');
      }

      '@test args can be accessed with get() if no value is passed'() {
        class TestComponent extends Component {
          get text() {
            return get(this, 'args.text') || 'hello!';
          }
        }

        this.owner.register(
          'component:test',
          setComponentTemplate(precompileTemplate('<p>{{this.text}}</p>'), TestComponent)
        );

        this.render('<Test/>', {
          text: 'hello!',
        });

        this.assertText('hello!');
      }

      '@test named args are enumerable'() {
        class TestComponent extends Component {
          get objectKeys() {
            return Object.keys(this.args).join('');
          }

          get hasArg() {
            return 'text' in this.args;
          }
        }

        this.owner.register(
          'component:test',
          setComponentTemplate(
            precompileTemplate('<p>{{this.objectKeys}} {{this.hasArg}}</p>'),
            TestComponent
          )
        );

        this.render('<Test @text={{this.text}}/>', {
          text: 'hello!',
        });

        this.assertText('text true');
      }

      '@test each-in works with args'() {
        this.owner.register(
          'component:test',
          setComponentTemplate(
            precompileTemplate(
              '{{#each-in this.args as |key value|}}{{key}}:{{value}}{{/each-in}}'
            ),
            class extends Component {}
          )
        );

        this.render('<Test @text={{this.text}}/>', {
          text: 'hello!',
        });

        this.assertText('text:hello!');
      }
    }
  );
}
