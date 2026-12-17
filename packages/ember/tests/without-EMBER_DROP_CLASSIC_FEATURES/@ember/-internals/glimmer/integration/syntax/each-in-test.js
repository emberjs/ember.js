import {
  applyMixins,
  moduleFor,
  RenderingTestCase,
  runTask,
  strip,
  ignoreDeprecation,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { get, set } from '@ember/object';
import EmberObject from '@ember/object';
import ObjectProxy from '@ember/object/proxy';
import {
  FalsyGenerator,
  TogglingSyntaxConditionalsTest,
  TruthyGenerator,
} from '../../../../../../../../@ember/-internals/glimmer/tests/utils/shared-conditional-tests';
import { TogglingSyntaxTestCases } from '../../utils/shared-conditional-tests';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  function EmptyFunction() {}
  function NonEmptyFunction() {}
  NonEmptyFunction.foo = 'bar';
  class EmptyConstructor {}
  class NonEmptyConstructor {}
  NonEmptyConstructor.foo = 'bar';

  class TogglingEachInTest extends TogglingSyntaxConditionalsTest {
    templateFor({ cond, truthy, falsy }) {
      return `{{#each-in ${cond} as |key|}}${truthy}{{else}}${falsy}{{/each-in}}`;
    }
  }

  applyMixins(TogglingEachInTest, TogglingSyntaxTestCases);

  class BasicEachInTest extends TogglingEachInTest {}

  class BasicSyntaxTest extends BasicEachInTest {
    get truthyValue() {
      return { 'Not Empty': 1 };
    }

    get falsyValue() {
      return {};
    }
  }

  class EachInProxyTest extends TogglingEachInTest {}

  // `ObjectProxy` is deprecated; the deprecation itself is asserted by the
  // dedicated `ObjectProxy` tests, so it is silenced in these rendering fixtures.
  let OBJECT_PROXY_REMOVED = DEPRECATIONS.DEPRECATE_OBJECT_PROXY.isRemoved;

  function objectProxy(props) {
    return ignoreDeprecation(() => ObjectProxy.create(props));
  }

  applyMixins(
    BasicEachInTest,
    new TruthyGenerator([
      { foo: 1 },
      EmberObject.create({ 'Not Empty': 1 }),
      [1],
      NonEmptyFunction,
      NonEmptyConstructor,
    ]),

    new FalsyGenerator([
      null,
      undefined,
      false,
      '',
      0,
      [],
      EmptyFunction,
      EmptyConstructor,
      {},
      Object.create(null),
      Object.create({}),
      Object.create({ 'Not Empty': 1 }),
      EmberObject.create(),
    ])
  );

  if (!OBJECT_PROXY_REMOVED) {
    applyMixins(
      EachInProxyTest,

      new TruthyGenerator([objectProxy({ content: { 'Not empty': 1 } })]),

      new FalsyGenerator([
        objectProxy(),
        objectProxy({ content: null }),
        objectProxy({ content: {} }),
        objectProxy({ content: Object.create(null) }),
        objectProxy({ content: Object.create({}) }),
        objectProxy({ content: Object.create({ 'Not Empty': 1 }) }),
        objectProxy({ content: EmberObject.create() }),
      ])
    );

    // Truthy/Falsy tests
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#each-in}} with `ObjectProxy`',
      class extends EachInProxyTest {
        get truthyValue() {
          return objectProxy({ content: { 'Not Empty': 1 } });
        }

        get falsyValue() {
          return objectProxy({ content: null });
        }
      }
    );
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#each-in}}',
    BasicSyntaxTest
  );

  // Rendering tests
  class AbstractEachInTest extends RenderingTestCase {
    createHash(/* hash */) {
      throw new Error('Not implemented: `createHash`');
    }

    makeHash(obj) {
      let { hash, delegate } = this.createHash(obj);

      this.hash = hash;
      this.delegate = delegate;
      return hash;
    }

    replaceHash(hash) {
      runTask(() => set(this.context, 'hash', this.createHash(hash).hash));
    }

    clear() {
      return runTask(() => set(this.context, 'hash', this.createHash({}).hash));
    }

    setProp(key, value) {
      return runTask(() => this.delegate.setProp(this.context, key, value));
    }

    updateNestedValue(key, innerKey, value) {
      return runTask(() => this.delegate.updateNestedValue(this.context, key, innerKey, value));
    }

    render(template, context = {}) {
      if (this.hash !== undefined) {
        context.hash = this.hash;
      }
      if (this.type !== undefined) {
        context.type = this.type;
      }
      context.secretKey = 'asd';

      return super.render(template, context);
    }
  }

  class EachInTest extends AbstractEachInTest {
    [`@test it repeats the given block for each item in the hash`]() {
      this.makeHash({ Smartphones: 8203, 'JavaScript Frameworks': Infinity });

      this.render(
        `<ul>{{#each-in this.hash as |category count|}}<li>{{category}}: {{count}}</li>{{else}}Empty!{{/each-in}}</ul>`
      );

      this.assertText('Smartphones: 8203JavaScript Frameworks: Infinity');

      this.assertStableRerender();

      if (this.allowsSetProp) {
        // Not al backing data structures allow kvo tracking. Maps and Iterables don't
        this.setProp('Tweets', 100);

        this.assertText('Smartphones: 8203JavaScript Frameworks: InfinityTweets: 100');
      }

      this.clear();

      this.assertText('Empty!');
    }

    [`@test it can render sub-paths of each item`](assert) {
      this.makeHash({
        Smartphones: { reports: { unitsSold: 8203 } },
        'JavaScript Frameworks': { reports: { unitsSold: Infinity } },
      });

      this.render(
        `<ul>{{#each-in this.hash as |category data|}}<li>{{category}}: {{data.reports.unitsSold}}</li>{{else}}Empty!{{/each-in}}</ul>`
      );

      this.assertText('Smartphones: 8203JavaScript Frameworks: Infinity');

      this.assertStableRerender();

      if (this.allowsSetProp) {
        this.setProp('Tweets', { reports: { unitsSold: 100 } });

        this.assertText('Smartphones: 8203JavaScript Frameworks: InfinityTweets: 100');
      }

      runTask(() => this.updateNestedValue('Smartphones', 'reports.unitsSold', 8204));

      assert.ok(this.textValue().indexOf('Smartphones: 8204') > -1);

      this.clear();

      this.assertText('Empty!');
    }

    [`@test it can render duplicate items`]() {
      this.makeHash({
        Smartphones: 8203,
        Tablets: 8203,
        'JavaScript Frameworks': Infinity,
        Bugs: Infinity,
      });

      this.render(
        `<ul>{{#each-in this.hash key='@identity' as |category count|}}<li>{{category}}: {{count}}</li>{{/each-in}}</ul>`
      );

      this.assertText(
        'Smartphones: 8203Tablets: 8203JavaScript Frameworks: InfinityBugs: Infinity'
      );

      this.assertStableRerender();

      if (this.allowsSetProp) {
        this.setProp('Smartphones', 100);
        this.setProp('Tweets', 443115);
        this.assertText(
          'Smartphones: 100Tablets: 8203JavaScript Frameworks: InfinityBugs: InfinityTweets: 443115'
        );
      }

      this.clear();

      this.assertText('');
    }

    [`@test it repeats the given block when the hash is dynamic`]() {
      let { hash: categories } = this.createHash({
        Smartphones: 8203,
        'JavaScript Frameworks': Infinity,
      });
      let { hash: otherCategories } = this.createHash({
        Emberinios: 533462,
        Tweets: 7323,
      });
      let context = {
        hashes: {
          categories,
          otherCategories,
          type: 'categories',
        },
      };
      this.render(
        `<ul>{{#each-in (get this.hashes this.hashes.type) as |category count|}}<li>{{category}}: {{count}}</li>{{else}}Empty!{{/each-in}}</ul>`,
        context
      );

      this.assertText('Smartphones: 8203JavaScript Frameworks: Infinity');

      this.assertStableRerender();

      runTask(() => set(context, 'hashes.type', 'otherCategories'));

      this.assertText('Emberinios: 533462Tweets: 7323');

      runTask(() => set(context, 'hashes.type', 'categories'));

      this.assertText('Smartphones: 8203JavaScript Frameworks: Infinity');

      runTask(() => set(context, 'hashes.type', 'nonExistent'));

      this.clear();

      this.assertText('Empty!');

      runTask(() => set(context, 'hashes.type', 'categories'));

      this.assertText('Smartphones: 8203JavaScript Frameworks: Infinity');
    }

    ['@test keying off of `undefined` does not render']() {
      this.makeHash({});

      this.render(
        `{{#each-in this.hash as |key value|}}{{key}}: {{value.baz}}{{else}}Empty!{{/each-in}}`
      );

      this.assertText('Empty!');

      this.assertStableRerender();

      this.replaceHash({ bar: { baz: 'Here!' } });

      this.assertText('bar: Here!');

      this.clear();

      this.assertText('Empty!');
    }

    [`@test it can render items with a key of empty string`]() {
      this.makeHash({ '': 'empty-string', a: 'a' });

      this.render(
        `<ul>{{#each-in this.hash as |key value|}}<li>{{key}}: {{value}}</li>{{else}}Empty!{{/each-in}}</ul>`
      );

      this.assertText(': empty-stringa: a');

      this.assertStableRerender();

      this.clear();

      this.assertText('Empty!');
    }

    [`@test it can render items that contain keys with periods in them`]() {
      this.makeHash({ 'period.key': 'a', 'other.period.key': 'b' });

      this.render(
        `<ul>{{#each-in this.hash as |key value|}}<li>{{key}}: {{value}}</li>{{else}}Empty!{{/each-in}}</ul>`
      );

      this.assertText('period.key: aother.period.key: b');

      this.assertStableRerender();

      this.clear();

      this.assertText('Empty!');
    }
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#each-in}} with POJOs',
    class extends EachInTest {
      constructor() {
        super(...arguments);
        this.allowsSetProp = true;
      }

      createHash(pojo) {
        return {
          hash: pojo,
          delegate: {
            setProp(context, key, value) {
              set(context.hash, key, value);
            },
            updateNestedValue(context, key, innerKey, value) {
              let target = context.hash[key];
              set(target, innerKey, value);
            },
          },
        };
      }

      [`@test it only iterates over an object's own properties`]() {
        let protoCategories = {
          Smartphones: 8203,
          'JavaScript Frameworks': Infinity,
        };

        let categories = Object.create(protoCategories);
        categories['Televisions'] = 183;
        categories['Alarm Clocks'] = 999;

        this.render(
          `<ul>{{#each-in this.categories as |category count|}}<li>{{category}}: {{count}}</li>{{else}}Empty!{{/each-in}}</ul>`,
          { categories }
        );

        this.assertText('Televisions: 183Alarm Clocks: 999');

        this.assertStableRerender();

        runTask(() => {
          set(protoCategories, 'Robots', 666);
          set(categories, 'Tweets', 443115);
        });

        this.assertText('Televisions: 183Alarm Clocks: 999Tweets: 443115');

        categories = Object.create(protoCategories);
        categories['Televisions'] = 183;
        categories['Alarm Clocks'] = 999;
      }

      [`@test it does not observe direct property mutations (not going through set) on the object`]() {
        this.render(
          strip`
      <ul>
        {{#each-in this.categories as |category count|}}
          <li>{{category}}: {{count}}</li>
        {{/each-in}}
      </ul>
    `,
          {
            categories: {
              Smartphones: 8203,
              'JavaScript Frameworks': Infinity,
            },
          }
        );

        this.assertHTML(strip`
      <ul>
        <li>Smartphones: 8203</li>
        <li>JavaScript Frameworks: Infinity</li>
      </ul>
    `);

        this.assertStableRerender();

        runTask(() => {
          let categories = get(this.context, 'categories');
          delete categories.Smartphones;
        });

        this.assertInvariants();

        runTask(() => {
          let categories = get(this.context, 'categories');
          categories['Emberinios'] = 123456;
        });

        this.assertInvariants();

        runTask(() => {
          set(this.context, 'categories', {
            Emberinios: 123456,
          });
        });

        this.assertHTML(strip`
      <ul>
        <li>Emberinios: 123456</li>
      </ul>
    `);

        runTask(() => {
          set(this.context, 'categories', {
            Smartphones: 8203,
            'JavaScript Frameworks': Infinity,
          });
        });

        this.assertHTML(strip`
      <ul>
        <li>Smartphones: 8203</li>
        <li>JavaScript Frameworks: Infinity</li>
      </ul>
    `);
      }

      ['@test it skips holes in sparse arrays']() {
        let arr = [];
        arr[5] = 'foo';
        arr[6] = 'bar';

        this.render(
          strip`
      {{#each-in this.arr as |key value|}}
        [{{key}}:{{value}}]
      {{/each-in}}`,
          { arr }
        );

        this.assertText('[5:foo][6:bar]');

        this.assertStableRerender();
      }

      ['@test it iterate over array with `in` instead of walking over elements']() {
        let arr = [1, 2, 3];
        arr.foo = 'bar';

        this.render(
          strip`
      {{#each-in this.arr as |key value|}}
        [{{key}}:{{value}}]
      {{/each-in}}`,
          { arr }
        );

        this.assertText('[0:1][1:2][2:3][foo:bar]');

        runTask(() => this.rerender());

        this.assertText('[0:1][1:2][2:3][foo:bar]');

        runTask(() => {
          set(arr, 'zomg', 'lol');
        });

        this.assertText('[0:1][1:2][2:3][foo:bar][zomg:lol]');

        arr = [1, 2, 3];
        arr.foo = 'bar';

        runTask(() => set(this.context, 'arr', arr));

        this.assertText('[0:1][1:2][2:3][foo:bar]');
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#each-in}} with EmberObjects',
    class extends EachInTest {
      constructor() {
        super(...arguments);
        this.allowsSetProp = true;
      }
      createHash(pojo) {
        let hash = EmberObject.create(pojo);
        return {
          hash,
          delegate: {
            setProp(context, key, value) {
              set(context, `hash.${key}`, value);
            },
            updateNestedValue(context, key, innerKey, value) {
              let target = get(context.hash, key);
              set(target, innerKey, value);
            },
          },
        };
      }
    }
  );

  if (!OBJECT_PROXY_REMOVED) {
    moduleFor(
      'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#each-in}} with object proxies',
      class extends EachInTest {
        constructor() {
          super(...arguments);
          this.allowsSetProp = true;
        }
        createHash(pojo) {
          let hash = objectProxy({ content: pojo });
          return {
            hash,
            delegate: {
              setProp(context, key, value) {
                set(context, `hash.${key}`, value);
              },
              updateNestedValue(context, key, innerKey, value) {
                let target = get(context.hash, key);
                set(target, innerKey, value);
              },
            },
          };
        }

        ['@test it iterates over the content, not the proxy']() {
          let content = {
            Smartphones: 8203,
            'JavaScript Frameworks': Infinity,
          };

          let proxy = objectProxy({
            content,
            foo: 'bar',
          });

          this.render(
            strip`
        <ul>
          {{#each-in this.categories as |category count|}}
            <li>{{category}}: {{count}}</li>
          {{/each-in}}
        </ul>
      `,
            { categories: proxy }
          );

          this.assertHTML(strip`
        <ul>
          <li>Smartphones: 8203</li>
          <li>JavaScript Frameworks: Infinity</li>
        </ul>
      `);

          this.assertStableRerender();

          runTask(() => {
            set(proxy, 'content.Smartphones', 100);
            set(proxy, 'content.Tweets', 443115);
          });

          this.assertHTML(strip`
        <ul>
          <li>Smartphones: 100</li>
          <li>JavaScript Frameworks: Infinity</li>
          <li>Tweets: 443115</li>
        </ul>
      `);

          runTask(() => {
            set(proxy, 'content', {
              Smartphones: 100,
              Tablets: 20,
            });
          });

          this.assertHTML(strip`
        <ul>
          <li>Smartphones: 100</li>
          <li>Tablets: 20</li>
        </ul>
      `);

          runTask(() =>
            set(
              this.context,
              'categories',
              objectProxy({
                content: {
                  Smartphones: 8203,
                  'JavaScript Frameworks': Infinity,
                },
              })
            )
          );

          this.assertHTML(strip`
        <ul>
          <li>Smartphones: 8203</li>
          <li>JavaScript Frameworks: Infinity</li>
        </ul>
      `);
        }
      }
    );
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#each-in}} with ES6 Maps',
    class extends EachInTest {
      createHash(pojo) {
        let map = new Map();
        Object.keys(pojo).forEach((key) => {
          map.set(key, pojo[key]);
        });
        return {
          hash: map,
          delegate: {
            updateNestedValue(context, key, innerKey, value) {
              let target = context.hash.get(key);
              set(target, innerKey, value);
            },
          },
        };
      }

      [`@test it supports having objects as keys on ES6 Maps`]() {
        let map = new Map();
        map.set({ name: 'one' }, 'foo');
        map.set({ name: 'two' }, 'bar');

        this.render(
          strip`
      <ul>
        {{#each-in this.map key="@identity" as |key value|}}
          <li>{{key.name}}: {{value}}</li>
        {{/each-in}}
      </ul>`,
          { map }
        );

        this.assertHTML(strip`
      <ul>
        <li>one: foo</li>
        <li>two: bar</li>
      </ul>
    `);

        this.assertStableRerender();

        runTask(() => {
          let map = new Map();
          map.set({ name: 'three' }, 'qux');
          set(this.context, 'map', map);
        });

        this.assertHTML(strip`
      <ul>
        <li>three: qux</li>
      </ul>
    `);
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#each-in}} with custom iterables',
    class extends EachInTest {
      createHash(pojo) {
        let ary = Object.keys(pojo).reduce((accum, key) => {
          return accum.concat([[key, pojo[key]]]);
        }, []);
        let iterable = {
          [Symbol.iterator]: () => makeIterator(ary),
        };
        return {
          hash: iterable,
          delegate: {
            updateNestedValue(context, key, innerKey, value) {
              let ary = Array.from(context.hash);
              let target = ary.find(([k]) => k === key)[1];
              set(target, innerKey, value);
            },
          },
        };
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#each-in}} with the key option',
    class extends RenderingTestCase {
      items() {
        let items = Array.from(this.element.querySelectorAll('li'));
        this.assert.strictEqual(items.length, 2, 'both entries rendered');
        return items;
      }

      [`@test by default the entry's value is the key, so changing a value replaces its DOM`]() {
        this.render(
          `<ul>{{#each-in this.hash as |name value|}}<li>{{name}}: {{value}}</li>{{/each-in}}</ul>`,
          { hash: { a: 1, b: 2 } }
        );
        this.assertText('a: 1b: 2');

        let before = this.items();

        runTask(() => set(this.context, 'hash', { a: 1, b: 3 }));
        this.assertText('a: 1b: 3');

        let after = this.items();
        this.assert.strictEqual(after[0], before[0], 'unchanged entry keeps its node');
        this.assert.notStrictEqual(after[1], before[1], 'changed entry gets a new node');
      }

      [`@test key="@key" uses the property name, so a changed value updates in place`]() {
        this.render(
          `<ul>{{#each-in this.hash key="@key" as |name value|}}<li>{{name}}: {{value}}</li>{{/each-in}}</ul>`,
          { hash: { a: 1, b: 2 } }
        );
        this.assertText('a: 1b: 2');

        let before = this.items();

        runTask(() => set(this.context, 'hash', { a: 1, b: 3 }));
        this.assertText('a: 1b: 3');

        let after = this.items();
        this.assert.strictEqual(after[0], before[0], 'unchanged entry keeps its node');
        this.assert.strictEqual(after[1], before[1], 'changed entry keeps its node');
      }

      // `@index` is accepted here and #16719 calls it public API, though docs omit it and
      // rfc #321 was never accepted. These two record what it resolves to, ensuring a
      // future change is deliberate.
      [`@test key="@index" keys on the property name, not the position or the value`]() {
        this.render(
          `<ul>{{#each-in this.hash key="@index" as |name value|}}<li>{{name}}: {{value}}</li>{{/each-in}}</ul>`,
          { hash: { a: 1, b: 2 } }
        );
        this.assertText('a: 1b: 2');

        let before = this.items();

        // reordering while changing a value: keying by name moves both nodes, a
        // position would keep them put, and the value would replace the changed one
        runTask(() => set(this.context, 'hash', { b: 2, a: 9 }));
        this.assertText('b: 2a: 9');

        let after = this.items();
        this.assert.strictEqual(after[0], before[1], `b's node moves with its name`);
        this.assert.strictEqual(after[1], before[0], `a's node moves and survives its new value`);
      }

      [`@test a path key is looked up on the entry's value`]() {
        this.render(
          `<ul>{{#each-in this.hash key="id" as |name value|}}<li>{{name}}: {{value.id}}</li>{{/each-in}}</ul>`,
          { hash: { a: { id: 1 }, b: { id: 2 } } }
        );
        this.assertText('a: 1b: 2');

        let before = this.items();

        runTask(() => set(this.context, 'hash', { a: { id: 9 }, b: { id: 2 } }));
        this.assertText('a: 9b: 2');

        let after = this.items();
        this.assert.notStrictEqual(after[0], before[0], 'a changed value.id gets a new node');
        this.assert.strictEqual(after[1], before[1], 'an unchanged value.id keeps its node');
      }

      [`@test key="@index" collides when a Map is keyed by objects`]() {
        let a = { name: 'a' };
        let b = { name: 'b' };

        this.render(
          `<ul>{{#each-in this.map key="@index" as |name value|}}<li>{{name.name}}: {{value}}</li>{{/each-in}}</ul>`,
          {
            map: new Map([
              [a, 1],
              [b, 2],
            ]),
          }
        );
        this.assertText('a: 1b: 2');

        let before = this.items();

        runTask(() =>
          set(
            this.context,
            'map',
            new Map([
              [b, 2],
              [a, 1],
            ])
          )
        );
        this.assertText('b: 2a: 1');

        let after = this.items();
        this.assert.strictEqual(
          after[0],
          before[0],
          'every object key stringifies alike, so nodes are reused by position rather than moved'
        );
        this.assert.strictEqual(after[1], before[1], 'likewise for the second entry');
      }
    }
  );

  // Utils
  function makeIterator(ary) {
    let index = 0;

    return {
      next() {
        return index < ary.length ? { value: ary[index++], done: false } : { done: true };
      },
    };
  }
}
