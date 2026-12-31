import GlimmerComponent from '@glimmer/component';
import { module, test } from 'qunit';
import { setupApplicationTest, setupRenderingTest } from 'ember-qunit';
import { click, render, visit } from '@ember/test-helpers';
import { Input, Textarea } from '@ember/component';
import { LinkTo } from '@ember/routing';
import { template } from '@ember/template-compiler/runtime';
import { template as compileTimeTemplate } from '@ember/template-compiler';
import { hash, array, concat, get, fn } from '@ember/helper';
import { capabilities, on, setModifierManager } from '@ember/modifier';
import Router from '@ember/routing/router';

/**
 * A modifier that calls `fn` with the element and the
 * positional arguments each time it installs or updates.
 */
class SimpleModifierManager {
  capabilities = capabilities('3.22');

  createModifier(fn, args) {
    return { fn, args, element: undefined };
  }

  installModifier(state, element) {
    state.element = element;
    state.fn(element, state.args.positional);
  }

  updateModifier(state) {
    state.fn(state.element, state.args.positional);
  }

  destroyModifier() {}
}

function simpleModifier(fn) {
  return setModifierManager(() => new SimpleModifierManager(), fn);
}

module('Strict Mode', function (hooks) {
  setupRenderingTest(hooks);

  test('Can use a component in scope', async function (assert) {
    let Foo = <template>Hello, world!</template>;
    let Bar = <template><Foo /></template>;

    await render(<template><Bar /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use a custom helper in scope (in append position)', async function (assert) {
    let foo = () => 'Hello, world!';
    let Bar = <template>{{foo}}</template>;

    await render(<template><Bar /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use a custom modifier in scope', async function (assert) {
    let foo = simpleModifier((element) => (element.innerHTML = 'Hello, world!'));
    let Bar = <template>
      <div {{foo}}></div>
    </template>;

    await render(<template><Bar /></template>);

    await assert.stableRender('<div>Hello, world!</div>');
  });

  test('Can shadow keywords (runtime)', async function (assert) {
    let each = <template>Hello, world!</template>;
    let Bar = template('{{#each}}{{/each}}', {
      scope: () => ({ each }),
    });

    await render(<template><Bar /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can shadow keywords (compile-time)', async function (assert) {
    let each = <template>Hello, world!</template>;
    let Bar = compileTimeTemplate('{{#each}}{{/each}}', {
      scope: () => ({ each }),
    });

    await render(<template><Bar /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use constant values in ambiguous helper/component position', async function (assert) {
    let value = 'Hello, world!';
    let Foo = <template>{{value}}</template>;

    await render(<template><Foo /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use inline if and unless in strict mode templates', async function (assert) {
    let Foo = <template>{{if true 'foo' 'bar'}}{{unless true 'foo' 'bar'}}</template>;

    await render(<template><Foo /></template>);

    await assert.stableRender('foobar');
  });

  test('Can use a dynamic component definition', async function (assert) {
    let Foo = <template>Hello, world!</template>;

    class Bar extends GlimmerComponent {
      Foo = Foo;

      <template><this.Foo /></template>
    }

    await render(<template><Bar /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use a dynamic component definition (curly)', async function (assert) {
    let Foo = <template>Hello, world!</template>;

    class Bar extends GlimmerComponent {
      Foo = Foo;

      <template>{{this.Foo}}</template>
    }

    await render(<template><Bar /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use a dynamic helper definition', async function (assert) {
    let foo = () => 'Hello, world!';

    class Bar extends GlimmerComponent {
      foo = foo;

      <template>{{this.foo}}</template>
    }

    await render(<template><Bar /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use a curried dynamic helper', async function (assert) {
    let foo = (value) => value;
    let Foo = <template>{{@value}}</template>;
    let Bar = <template><Foo @value={{helper foo 'Hello, world!'}} /></template>;

    await render(<template><Bar /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use a curried dynamic modifier', async function (assert) {
    let foo = simpleModifier((element, [text]) => (element.innerHTML = text));
    let Foo = <template>
      <div {{@value}}></div>
    </template>;
    let Bar = <template><Foo @value={{modifier foo 'Hello, world!'}} /></template>;

    await render(<template><Bar /></template>);

    await assert.stableRender('<div>Hello, world!</div>');
  });
});

module('Strict Mode - built ins', function (hooks) {
  setupRenderingTest(hooks);

  test('Can use Input', async function (assert) {
    let Foo = <template><Input /></template>;

    await render(<template><Foo /></template>);

    assert
      .dom('input')
      .hasAttribute('type', 'text')
      .hasClass('ember-text-field')
      .hasClass('ember-view');

    await assert.stableRender();
  });

  test('Can use Textarea', async function (assert) {
    let Foo = <template><Textarea /></template>;

    await render(<template><Foo /></template>);

    assert.dom('textarea').hasClass('ember-text-area').hasClass('ember-view');

    await assert.stableRender();
  });

  test('Can use hash', async function (assert) {
    let Foo = <template>
      {{#let (hash value='Hello, world!') as |hash|}}{{hash.value}}{{/let}}
    </template>;

    await render(<template><Foo /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use array', async function (assert) {
    let Foo = <template>{{#each (array 'Hello, world!') as |value|}}{{value}}{{/each}}</template>;

    await render(<template><Foo /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use concat', async function (assert) {
    let Foo = <template>{{(concat 'Hello' ', ' 'world!')}}</template>;

    await render(<template><Foo /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use get', async function (assert) {
    let Foo = <template>
      {{#let (hash value='Hello, world!') as |hash|}}{{(get hash 'value')}}{{/let}}
    </template>;

    await render(<template><Foo /></template>);

    await assert.stableRender('Hello, world!');
  });

  test('Can use on and fn', async function (assert) {
    assert.expect(1);

    let handleClick = (value) => {
      assert.equal(value, 123);
    };

    let Foo = <template>
      <button {{on 'click' (fn handleClick 123)}}>Click</button>
    </template>;

    await render(<template><Foo /></template>);
    await click('button');
  });

  /**
   * Ember currently uses AST plugins to implement certain features that
   * glimmer-vm does not natively provide, such as {{#each-in}}, {{outlet}}
   * {{mount}} and some features in {{#in-element}}. These rewrites the AST
   * and insert private keywords e.g. `{{#each (-each-in)}}`. These tests
   * ensures we have _some_ basic coverage for those features in strict mode.
   *
   * Ultimately, our test coverage for strict mode is quite inadequate. This
   * is particularly important as we expect more apps to start adopting the
   * feature. Ideally we would run our entire/most of our test suite against
   * both strict and resolution modes, and these things would be implicitly
   * covered elsewhere, but until then, these coverage are essential.
   */

  test('Can use each-in', async function (assert) {
    let obj = {
      foo: 'FOO',
      bar: 'BAR',
    };

    let Foo = <template>{{#each-in obj as |k v|}}[{{k}}:{{v}}]{{/each-in}}</template>;

    await render(<template><Foo /></template>);

    await assert.stableRender('[foo:FOO][bar:BAR]');
  });

  test('Can use in-element', async function (assert) {
    let getElement = (id) => document.getElementById(id);

    let Foo = <template>
      {{#in-element (getElement 'in-element-test')}}before{{/in-element}}after
    </template>;

    await render(
      <template>
        [<div id='in-element-test'></div>][<Foo />]
      </template>
    );

    assert.dom().hasText('[before][after]');

    await assert.stableRender();
  });
});

module('Strict Mode - LinkTo', function (hooks) {
  setupApplicationTest(hooks);

  test('Can use LinkTo', async function (assert) {
    let Foo = <template>
      <LinkTo @route='index'>Index</LinkTo>
    </template>;

    class TestRouter extends Router {
      location = 'none';
    }

    this.owner.register('router:main', TestRouter);
    this.owner.register('template:index', <template><Foo /></template>);

    await visit('/');

    assert
      .dom('a')
      .hasAttribute('href', '/')
      .hasClass('ember-view')
      .hasClass('active')
      .hasText('Index');
  });
});
