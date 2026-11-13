import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import { capabilities, setModifierManager } from '@ember/modifier';

// A `{{value}}` of a `<template>` whose value is a component (a component
// class, a template-only component, a curried component) renders the
// component, invoked without arguments, and destroys it when the value is
// another one.

class State {
  @tracked value;
  @tracked open = true;
  @tracked text = 'one ';
  @tracked cond = 1;
  @tracked rows = [];

  constructor(value) {
    this.value = value;
  }
}

class Row {
  @tracked text;

  constructor(text) {
    this.text = text;
  }
}

// The HTML of `element` without its comments: renderers mark empty content and
// the bounds of blocks with comments.
function htmlOf(element) {
  return element.innerHTML.replace(/<!--[\s\S]*?-->/g, '');
}

// A component class that renders `<b>{{@text}}hello</b>` and logs its life.
function helloComponent(log) {
  return class Hello extends Component {
    constructor(owner, args) {
      super(owner, args);
      log.push('hello created');
    }

    willDestroy() {
      super.willDestroy();
      log.push('hello destroyed');
    }

    <template><b>{{@text}}hello</b></template>
  };
}

const Plain = <template><em>plain</em></template>;

const Provider = <template>{{yield @value}}</template>;

// `entries`, each as many times as the template has mustaches of the value.
function times(places, ...entries) {
  return entries.flatMap((entry) => new Array(places).fill(entry));
}

// `state.value` starts as the component class. `read` returns the HTML of the
// render, `around` wraps the expected content of each mustache in what the
// template has around it, and `places` is how many mustaches render the value.
async function assertComponentContent(assert, state, log, read, around, places) {
  let Hello = state.value;

  assert.strictEqual(read(), around('<b>hello</b>'), 'a component class');
  assert.deepEqual(log, times(places, 'hello created'), 'created once');

  state.value = 'some <text>';
  await settled();
  assert.strictEqual(read(), around('some &lt;text&gt;'), 'text');
  assert.deepEqual(log, times(places, 'hello created', 'hello destroyed'), 'destroyed');

  state.value = null;
  await settled();
  assert.strictEqual(read(), around(''), 'nothing');

  state.value = Plain;
  await settled();
  assert.strictEqual(read(), around('<em>plain</em>'), 'a template-only component');

  state.value = Hello;
  await settled();
  assert.strictEqual(read(), around('<b>hello</b>'), 'the component class again');
  assert.deepEqual(
    log,
    times(places, 'hello created', 'hello destroyed', 'hello created'),
    'created again'
  );
}

module('Integration | <template> | a component as the value of a mustache', function (hooks) {
  setupRenderingTest(hooks);

  test('at the top of a template', async function (assert) {
    let log = [];
    let state = new State(helloComponent(log));

    await render(<template>[{{state.value}}]</template>);

    await assertComponentContent(
      assert,
      state,
      log,
      () => htmlOf(this.element),
      (content) => `[${content}]`,
      1
    );
  });

  test('inside an element', async function (assert) {
    let log = [];
    let state = new State(helloComponent(log));

    await render(<template><p>{{state.value}}</p></template>);

    await assertComponentContent(
      assert,
      state,
      log,
      () => htmlOf(this.element),
      (content) => `<p>${content}</p>`,
      1
    );
  });

  test('in an {{#if}}', async function (assert) {
    let log = [];
    let state = new State(helloComponent(log));

    await render(
      <template>{{#if state.open}}before{{state.value}}<u>after</u>{{/if}}</template>
    );

    await assertComponentContent(
      assert,
      state,
      log,
      () => htmlOf(this.element),
      (content) => `before${content}<u>after</u>`,
      1
    );

    state.open = false;
    await settled();
    assert.strictEqual(htmlOf(this.element), '', 'closed');
    assert.deepEqual(log.slice(-1), ['hello destroyed'], 'destroyed with the block');
  });

  test('in the rows of an {{#each}}', async function (assert) {
    let log = [];
    let state = new State(helloComponent(log));
    let rows = ['a', 'b'];

    await render(
      <template>{{#each rows as |row|}}{{row}}:{{state.value}};{{/each}}</template>
    );

    await assertComponentContent(
      assert,
      state,
      log,
      () => htmlOf(this.element),
      (content) => `a:${content};b:${content};`,
      2
    );
  });

  test('as an argument and as a block parameter', async function (assert) {
    let log = [];
    let state = new State(helloComponent(log));
    let Child = <template>{{@value}}{{#if @open}}[{{@value}}]{{/if}}</template>;

    await render(
      <template>
        <Child @value={{state.value}} @open={{state.open}} />|<Provider
          @value={{state.value}}
          as |value|
        >{{value}}</Provider>
      </template>
    );

    await assertComponentContent(
      assert,
      state,
      log,
      () => htmlOf(this.element).trim(),
      (content) => `${content}[${content}]|${content}`,
      3
    );
  });

  test('an argument invoked as a component, a curried component and then a template-only component', async function (assert) {
    let log = [];
    let Hello = helloComponent(log);
    let state = new State(Hello);
    let Child = <template><@value />|{{#if @open}}<@value />{{/if}}</template>;

    await render(
      <template><Child @value={{if state.value (component Hello text=state.text) Plain}} @open={{state.open}} /></template>
    );

    let one = '<b>one hello</b>';
    assert.strictEqual(htmlOf(this.element), `${one}|${one}`, 'curried');

    state.value = null;
    await settled();
    let plain = '<em>plain</em>';
    assert.strictEqual(htmlOf(this.element), `${plain}|${plain}`, 'template-only');
    assert.deepEqual(
      log,
      times(2, 'hello created', 'hello destroyed'),
      'the curried components are destroyed'
    );

    state.value = Hello;
    await settled();
    assert.strictEqual(htmlOf(this.element), `${one}|${one}`, 'curried again');
  });

  // The curried component is the value of an `{{if}}` here. The `{{if}}` gives
  // the curried component it gave while the definition is the same, so each
  // mustache has one component from the first render on, also with the
  // condition written before the render (the constructor of the state). See
  // the module 'a curried component in an {{if}} is created once' below.
  test('a curried component that is the value of an {{if}}', async function (assert) {
    let log = [];
    let Hello = helloComponent(log);
    let state = new State(Hello);
    let Child = <template>{{@value}}{{#if @open}}<p>{{@value}}</p>[{{@value}}]{{/if}}</template>;

    await render(
      <template><Child @value={{if state.value (component Hello text=state.text) (component Plain)}} @open={{state.open}} /></template>
    );

    let one = '<b>one hello</b>';
    assert.strictEqual(htmlOf(this.element), `${one}<p>${one}</p>[${one}]`, 'curried');
    assert.deepEqual(log, times(3, 'hello created'), 'a component for each mustache');

    state.text = 'two ';
    await settled();
    let two = '<b>two hello</b>';
    assert.strictEqual(htmlOf(this.element), `${two}<p>${two}</p>[${two}]`, 'its argument');

    state.value = null;
    await settled();
    let plain = '<em>plain</em>';
    assert.strictEqual(htmlOf(this.element), `${plain}<p>${plain}</p>[${plain}]`, 'another');

    state.value = Hello;
    await settled();
    assert.deepEqual(
      [htmlOf(this.element), ...log],
      [
        `${two}<p>${two}</p>[${two}]`,
        ...times(3, 'hello created', 'hello destroyed', 'hello created'),
      ],
      'curried again: each component was created once, destroyed when its value left, and is created again'
    );
  });
});

// A curried component (`(component X arg=…)`) given as an argument, yielded or
// bound by `{{#let}}` renders one component for each mustache and each
// invocation of the value: a component is created once and its modifier is
// installed once, and a change of the curried argument updates the component
// in place.

// A component class and a modifier that count the constructor, `willDestroy`
// and the install of the modifier on the component's element.
function counting() {
  let counts = { created: 0, destroyed: 0, inserted: 0 };
  let track = setModifierManager(
    () => ({
      capabilities: capabilities('3.22'),
      createModifier() {
        return {};
      },
      installModifier() {
        counts.inserted++;
      },
      updateModifier() {},
      destroyModifier() {},
    }),
    class {}
  );
  class Inner extends Component {
    constructor(owner, args) {
      super(owner, args);
      counts.created++;
    }

    willDestroy() {
      super.willDestroy();
      counts.destroyed++;
    }

    <template><span {{track}}>{{@text}}inner</span></template>
  }
  return { counts, Inner };
}

const CurriedProvider = <template>{{yield (component @Inner text=@text)}}</template>;

// The counts and the HTML after the first render, and after one change of the
// curried argument.
async function measure(context, counts, state) {
  let seen = [{ ...counts, html: htmlOf(context.element) }];
  state.text = 'two ';
  await settled();
  seen.push({ ...counts, html: htmlOf(context.element) });
  return seen;
}

const ONE = '<span>one inner</span>';
const TWO = '<span>two inner</span>';

module('Integration | <template> | a curried component is created once', function (hooks) {
  setupRenderingTest(hooks);

  test('an argument rendered at the top, inside an element and in a block', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);
    let Child = <template>{{@value}}{{#if @open}}<p>{{@value}}</p>[{{@value}}]{{/if}}</template>;

    await render(
      <template><Child @value={{component Inner text=state.text}} @open={{state.open}} /></template>
    );

    assert.deepEqual(await measure(this, counts, state), [
      { created: 3, destroyed: 0, inserted: 3, html: `${ONE}<p>${ONE}</p>[${ONE}]` },
      { created: 3, destroyed: 0, inserted: 3, html: `${TWO}<p>${TWO}</p>[${TWO}]` },
    ]);
  });

  test('an argument rendered as content and invoked', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);
    let Outer = <template>{{@comp}}|<@comp /></template>;

    await render(<template><Outer @comp={{component Inner text=state.text}} /></template>);

    assert.deepEqual(await measure(this, counts, state), [
      { created: 2, destroyed: 0, inserted: 2, html: `${ONE}|${ONE}` },
      { created: 2, destroyed: 0, inserted: 2, html: `${TWO}|${TWO}` },
    ]);
  });

  test('an argument a class reads, rendered as content, invoked and in a block', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);
    class Outer extends Component {
      get comp() {
        return this.args.comp;
      }

      <template>{{this.comp}}|<this.comp />|{{#if @open}}{{@comp}}{{/if}}</template>
    }

    await render(
      <template><Outer @comp={{component Inner text=state.text}} @open={{state.open}} /></template>
    );

    assert.deepEqual(await measure(this, counts, state), [
      { created: 3, destroyed: 0, inserted: 3, html: `${ONE}|${ONE}|${ONE}` },
      { created: 3, destroyed: 0, inserted: 3, html: `${TWO}|${TWO}|${TWO}` },
    ]);
  });

  test('a yielded curried component, rendered as content, invoked and in a block', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);

    await render(
      <template><CurriedProvider @Inner={{Inner}} @text={{state.text}} as |Item|>{{Item}}|<Item />|{{#if state.open}}{{Item}}{{/if}}</CurriedProvider></template>
    );

    assert.deepEqual(await measure(this, counts, state), [
      { created: 3, destroyed: 0, inserted: 3, html: `${ONE}|${ONE}|${ONE}` },
      { created: 3, destroyed: 0, inserted: 3, html: `${TWO}|${TWO}|${TWO}` },
    ]);
  });

  test('the value of a {{#let}}, rendered as content and invoked', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);

    await render(
      <template>{{#let (component Inner text=state.text) as |Item|}}{{Item}}|<Item />{{/let}}</template>
    );

    assert.deepEqual(await measure(this, counts, state), [
      { created: 2, destroyed: 0, inserted: 2, html: `${ONE}|${ONE}` },
      { created: 2, destroyed: 0, inserted: 2, html: `${TWO}|${TWO}` },
    ]);
  });
});

// A `(component X arg=…)` inside an `{{if}}` is the same curried component
// while its definition is the same. A condition that changes and stays truthy
// evaluates the `{{if}}` again: the components rendered from its value stay,
// a change of the curried argument updates them in place, and a changed
// definition replaces them.

// The counts and the HTML after the first render and after each change.
async function measureChanges(context, counts, ...changes) {
  let seen = [{ ...counts, html: htmlOf(context.element) }];
  for (let change of changes) {
    change();
    await settled();
    seen.push({ ...counts, html: htmlOf(context.element) });
  }
  return seen;
}

const PLAIN = '<em>plain</em>';

// Sets a tracked property to the value it has: what read it is told of a
// change, and reads the same value.
function setAgain(object, key) {
  let value = object[key];
  object[key] = value;
}

const ConditionProvider = <template>{{yield (if @cond (component @Inner text=@text) Plain)}}</template>;

const Show = <template>{{@value}}</template>;

module('Integration | <template> | a curried component in an {{if}} is created once', function (hooks) {
  setupRenderingTest(hooks);

  test('a condition written before the render', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);
    state.cond = 2;
    let Child = <template>{{@value}}{{#if @open}}<p>{{@value}}</p>[{{@value}}]{{/if}}</template>;

    await render(
      <template><Child @value={{if state.cond (component Inner text=state.text) Plain}} @open={{state.open}} /></template>
    );

    assert.deepEqual(await measure(this, counts, state), [
      { created: 3, destroyed: 0, inserted: 3, html: `${ONE}<p>${ONE}</p>[${ONE}]` },
      { created: 3, destroyed: 0, inserted: 3, html: `${TWO}<p>${TWO}</p>[${TWO}]` },
    ]);
  });

  test('a condition that changes and stays truthy; at the top, inside an element and in a block', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);
    let Child = <template>{{@value}}{{#if @open}}<p>{{@value}}</p>[{{@value}}]{{/if}}</template>;

    await render(
      <template><Child @value={{if state.cond (component Inner text=state.text) Plain}} @open={{state.open}} /></template>
    );

    let one = { created: 3, destroyed: 0, inserted: 3, html: `${ONE}<p>${ONE}</p>[${ONE}]` };
    assert.deepEqual(
      await measureChanges(
        this,
        counts,
        () => (state.cond = 2),
        () => (state.cond = 3),
        () => setAgain(state, 'cond'),
        () => (state.text = 'two '),
        () => (state.cond = 0),
        () => (state.cond = 4)
      ),
      [
        one,
        one,
        one,
        one,
        { created: 3, destroyed: 0, inserted: 3, html: `${TWO}<p>${TWO}</p>[${TWO}]` },
        { created: 3, destroyed: 3, inserted: 3, html: `${PLAIN}<p>${PLAIN}</p>[${PLAIN}]` },
        { created: 6, destroyed: 3, inserted: 6, html: `${TWO}<p>${TWO}</p>[${TWO}]` },
      ]
    );
  });

  test('a condition that changes and stays truthy; rendered as content and invoked', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);
    let Outer = <template>{{@comp}}|<@comp /></template>;

    await render(
      <template><Outer @comp={{if state.cond (component Inner text=state.text) Plain}} /></template>
    );

    let one = { created: 2, destroyed: 0, inserted: 2, html: `${ONE}|${ONE}` };
    assert.deepEqual(
      await measureChanges(
        this,
        counts,
        () => (state.cond = 2),
        () => (state.cond = 3),
        () => (state.text = 'two '),
        () => (state.cond = 0)
      ),
      [
        one,
        one,
        one,
        { created: 2, destroyed: 0, inserted: 2, html: `${TWO}|${TWO}` },
        { created: 2, destroyed: 2, inserted: 2, html: `${PLAIN}|${PLAIN}` },
      ]
    );
  });

  test('a condition that changes and stays truthy; a yielded curried component', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);

    await render(
      <template><ConditionProvider @Inner={{Inner}} @cond={{state.cond}} @text={{state.text}} as |Item|>{{Item}}|<Item />|{{#if state.open}}{{Item}}{{/if}}</ConditionProvider></template>
    );

    let one = { created: 3, destroyed: 0, inserted: 3, html: `${ONE}|${ONE}|${ONE}` };
    assert.deepEqual(
      await measureChanges(
        this,
        counts,
        () => (state.cond = 2),
        () => (state.cond = 3),
        () => (state.text = 'two '),
        () => (state.cond = 0)
      ),
      [
        one,
        one,
        one,
        { created: 3, destroyed: 0, inserted: 3, html: `${TWO}|${TWO}|${TWO}` },
        { created: 3, destroyed: 3, inserted: 3, html: `${PLAIN}|${PLAIN}|${PLAIN}` },
      ]
    );
  });

  test('a condition that changes, is set to the value it has, and stays truthy; the {{if}} as content', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);

    await render(
      <template>{{if state.cond (component Inner text=state.text) Plain}}|<p>{{if state.cond (component Inner text=state.text) Plain}}</p></template>
    );

    let one = { created: 2, destroyed: 0, inserted: 2, html: `${ONE}|<p>${ONE}</p>` };
    assert.deepEqual(
      await measureChanges(
        this,
        counts,
        () => (state.cond = 2),
        () => setAgain(state, 'cond'),
        () => (state.text = 'two '),
        () => (state.cond = 0),
        () => (state.cond = 4)
      ),
      [
        one,
        one,
        one,
        { created: 2, destroyed: 0, inserted: 2, html: `${TWO}|<p>${TWO}</p>` },
        { created: 2, destroyed: 2, inserted: 2, html: `${PLAIN}|<p>${PLAIN}</p>` },
        { created: 4, destroyed: 2, inserted: 4, html: `${TWO}|<p>${TWO}</p>` },
      ]
    );
  });

  test('a condition that changes, is set to the value it has, and stays truthy; the value of a {{#let}}, invoked', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);

    await render(
      <template>{{#let (if state.cond (component Inner text=state.text) Plain) as |Item|}}<Item />{{/let}}</template>
    );

    let one = { created: 1, destroyed: 0, inserted: 1, html: ONE };
    assert.deepEqual(
      await measureChanges(
        this,
        counts,
        () => (state.cond = 2),
        () => setAgain(state, 'cond'),
        () => (state.text = 'two '),
        () => (state.cond = 0),
        () => (state.cond = 4)
      ),
      [
        one,
        one,
        one,
        { created: 1, destroyed: 0, inserted: 1, html: TWO },
        { created: 1, destroyed: 1, inserted: 1, html: PLAIN },
        { created: 2, destroyed: 1, inserted: 2, html: TWO },
      ]
    );
  });

  test('a changed definition replaces the components', async function (assert) {
    let first = counting();
    let second = counting();
    let state = new State(first.Inner);
    let Child = <template>{{@value}}{{#if @open}}<p>{{@value}}</p>[{{@value}}]{{/if}}</template>;

    await render(
      <template><Child @value={{if state.cond (component state.value text=state.text) Plain}} @open={{state.open}} /></template>
    );

    let both = () => ({
      first: { ...first.counts },
      second: { ...second.counts },
      html: htmlOf(this.element),
    });
    let seen = [both()];
    for (let change of [
      () => (state.cond = 2),
      () => (state.value = second.Inner),
      () => (state.cond = 3),
      () => (state.text = 'two '),
    ]) {
      change();
      await settled();
      seen.push(both());
    }

    let none = { created: 0, destroyed: 0, inserted: 0 };
    let rendered = { created: 3, destroyed: 0, inserted: 3 };
    let left = { created: 3, destroyed: 3, inserted: 3 };
    let one = `${ONE}<p>${ONE}</p>[${ONE}]`;
    assert.deepEqual(seen, [
      { first: rendered, second: none, html: one },
      { first: rendered, second: none, html: one },
      { first: left, second: rendered, html: one },
      { first: left, second: rendered, html: one },
      { first: left, second: rendered, html: `${TWO}<p>${TWO}</p>[${TWO}]` },
    ]);
  });

  test('each row of a list has its own curried component', async function (assert) {
    let { counts, Inner } = counting();
    let state = new State(null);
    let rows = [new Row('a '), new Row('b '), new Row('c ')];
    state.rows = rows.slice(0, 2);

    await render(
      <template>{{#each state.rows as |row|}}<Show @value={{if state.cond (component Inner text=row.text) Plain}} />{{/each}}</template>
    );

    let inner = (...texts) => texts.map((text) => `<span>${text} inner</span>`).join('');
    assert.deepEqual(
      await measureChanges(
        this,
        counts,
        () => (state.cond = 2),
        () => (state.rows = rows),
        () => (state.cond = 3),
        () => (rows[0].text = 'A '),
        () => (state.rows = rows.slice(1))
      ),
      [
        { created: 2, destroyed: 0, inserted: 2, html: inner('a', 'b') },
        { created: 2, destroyed: 0, inserted: 2, html: inner('a', 'b') },
        { created: 3, destroyed: 0, inserted: 3, html: inner('a', 'b', 'c') },
        { created: 3, destroyed: 0, inserted: 3, html: inner('a', 'b', 'c') },
        { created: 3, destroyed: 0, inserted: 3, html: inner('A', 'b', 'c') },
        { created: 3, destroyed: 1, inserted: 3, html: inner('b', 'c') },
      ]
    );
  });
});
