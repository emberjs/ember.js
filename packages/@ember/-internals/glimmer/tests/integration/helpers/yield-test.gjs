import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

class State {
  @tracked object;
  @tracked list;
  @tracked boolean;
  @tracked text;
  @tracked title;
  @tracked boundText;
  @tracked item;

  constructor(fields) {
    Object.assign(this, fields);
  }
}

class Place {
  @tracked title;

  constructor(title) {
    this.title = title;
  }
}

module('Helpers test: {{yield}} helper', function (hooks) {
  setupRenderingTest(hooks);

  test('can yield to a default block', async function (assert) {
    class YieldComp extends Component {
      <template>[In layout:] {{yield}}</template>
    }

    let state = new State({ object: new Place('Seattle') });

    await render(
      <template>
        <YieldComp>[In Block:] {{state.object.title}}</YieldComp>
      </template>
    );
    assert.dom().hasText('[In layout:] [In Block:] Seattle');

    await assert.stableRender();

    state.object.title = 'Vancouver';
    await settled();
    assert.dom().hasText('[In layout:] [In Block:] Vancouver');

    state.object = new Place('Seattle');
    await settled();
    assert.dom().hasText('[In layout:] [In Block:] Seattle');
  });

  test('can yield to a named block', async function (assert) {
    /**
     * This test fails when the default Ember component
     * backing class is used.
     */
    class YieldComp extends Component {
      <template>[In layout:] {{yield to='block'}}</template>
    }

    let state = new State({ object: new Place('Seattle') });

    await render(
      <template>
        <YieldComp>
          <:block>[In block:] {{state.object.title}}</:block>
        </YieldComp>
      </template>
    );

    assert.dom().hasText('[In layout:] [In block:] Seattle');

    await assert.stableRender();

    state.object.title = 'Vancouver';
    await settled();
    assert.dom().hasText('[In layout:] [In block:] Vancouver');

    state.object = new Place('Seattle');
    await settled();
    assert.dom().hasText('[In layout:] [In block:] Seattle');
  });

  test('<:else> and <:inverse> named blocks', async function (assert) {
    class Yielder extends Component {
      <template>
        [:else][{{has-block 'else'}}][{{yield to='else'}}][:inverse][{{has-block
          'inverse'
        }}][{{yield to='inverse'}}]
      </template>
    }

    await render(
      <template>
        [<Yielder />][<Yielder><:else>Hello</:else></Yielder>][<Yielder><:inverse
          >Goodbye</:inverse></Yielder>]
      </template>
    );

    assert
      .dom()
      .hasText(
        '[[:else][false][][:inverse][false][]]' +
          '[[:else][true][Hello][:inverse][true][Hello]]' +
          '[[:else][true][Goodbye][:inverse][true][Goodbye]]'
      );

    await assert.stableRender();
  });

  test('templates should yield to block inside a nested component', async function (assert) {
    class OuterComp extends Component {
      <template>
        <div>[In layout:] {{yield}}</div>
      </template>
    }

    class InnerComp extends Component {
      <template>
        <OuterComp>[In Block:] {{@object.title}}</OuterComp>
      </template>
    }

    let state = new State({ object: new Place('Seattle') });

    await render(<template><InnerComp @object={{state.object}} /></template>);
    assert.dom().hasText('[In layout:] [In Block:] Seattle');

    await assert.stableRender();

    state.object.title = 'Vancouver';
    await settled();
    assert.dom().hasText('[In layout:] [In Block:] Vancouver');

    state.object = new Place('Seattle');
    await settled();
    assert.dom().hasText('[In layout:] [In Block:] Seattle');
  });

  test('templates should yield to block, when the yield is embedded in a each helper', async function (assert) {
    let list = [1, 2, 3];

    class OuterComp extends Component {
      <template>{{#each @list}}{{yield}}{{/each}}</template>
    }

    let state = new State({ list });

    await render(
      <template>
        <OuterComp @list={{state.list}}>Hello</OuterComp>
      </template>
    );
    assert.dom().hasText('HelloHelloHello');

    await assert.stableRender();

    state.list = [4, 5];
    await settled();
    assert.dom().hasText('HelloHello');

    state.list = list;
    await settled();
    assert.dom().hasText('HelloHelloHello');
  });

  test('templates should yield to block, when the yield is embedded in a if helper', async function (assert) {
    class OuterComp extends Component {
      <template>{{#if @boolean}}{{yield}}{{/if}}</template>
    }

    let state = new State({ boolean: true });

    await render(
      <template>
        <OuterComp @boolean={{state.boolean}}>Hello</OuterComp>
      </template>
    );
    assert.dom().hasText('Hello');

    await assert.stableRender();

    state.boolean = false;
    await settled();
    assert.dom().hasNoText();

    state.boolean = true;
    await settled();
    assert.dom().hasText('Hello');
  });

  test('simple curlies inside of a yielded block should work when the yield is nested inside of another view', async function (assert) {
    class KiwiComp extends Component {
      <template>{{#if @falsy}}{{else}}{{yield}}{{/if}}</template>
    }

    let state = new State({ text: 'ohai' });

    await render(
      <template>
        <KiwiComp>{{state.text}}</KiwiComp>
      </template>
    );
    assert.dom().hasText('ohai');

    await assert.stableRender();

    state.text = 'portland';
    await settled();
    assert.dom().hasText('portland');

    state.text = 'ohai';
    await settled();
    assert.dom().hasText('ohai');
  });

  test('nested simple curlies inside of a yielded block should work when the yield is nested inside of another view', async function (assert) {
    class ParentComp extends Component {
      <template>{{#if @falsy}}{{else}}{{yield}}{{/if}}</template>
    }

    class ChildComp extends Component {
      <template>{{#if @falsy}}{{else}}{{@text}}{{/if}}</template>
    }

    let state = new State({ text: 'ohai' });

    await render(
      <template>
        <ParentComp><ChildComp @text={{state.text}} /></ParentComp>
      </template>
    );
    assert.dom().hasText('ohai');

    await assert.stableRender();

    state.text = 'portland';
    await settled();
    assert.dom().hasText('portland');

    state.text = 'ohai';
    await settled();
    assert.dom().hasText('ohai');
  });

  test('yielding to a non-existent block is not an error', async function (assert) {
    class YieldingComp extends Component {
      <template>Hello:{{yield}}</template>
    }

    class OuterComp extends Component {
      <template><YieldingComp /> {{@title}}</template>
    }

    let state = new State({ title: 'Mr. Selden' });

    await render(<template><OuterComp @title={{state.title}} /></template>);

    assert.dom().hasText('Hello: Mr. Selden');

    await assert.stableRender();

    state.title = 'Mr. Chag';
    await settled();
    assert.dom().hasText('Hello: Mr. Chag');

    state.title = 'Mr. Selden';
    await settled();
    assert.dom().hasText('Hello: Mr. Selden');
  });

  test('yield uses the original context', async function (assert) {
    class KiwiComp extends Component {
      boundText = 'Inner';

      <template>
        <p>{{this.boundText}}</p><p>{{yield}}</p>
      </template>
    }

    let state = new State({ boundText: 'Original' });

    /**
     * The block reads `this.boundText` of the component
     * that passes it, not of the component that yields.
     */
    class Outer extends Component {
      get boundText() {
        return state.boundText;
      }

      <template>
        <KiwiComp>{{this.boundText}}</KiwiComp>
      </template>
    }

    await render(<template><Outer /></template>);
    assert.dom().hasText('InnerOriginal');

    await assert.stableRender();

    state.boundText = 'Otherworld';
    await settled();
    assert.dom().hasText('InnerOtherworld');

    state.boundText = 'Original';
    await settled();
    assert.dom().hasText('InnerOriginal');
  });

  test("outer block param doesn't mask inner component property", async function (assert) {
    class KiwiComp extends Component {
      boundText = 'Inner';

      <template>
        <p>{{this.boundText}}</p><p>{{yield}}</p>
      </template>
    }

    let state = new State({ boundText: 'Outer' });

    await render(
      <template>
        {{#let state.boundText as |item|}}<KiwiComp>{{item}}</KiwiComp>{{/let}}
      </template>
    );
    assert.dom().hasText('InnerOuter');

    await assert.stableRender();

    state.boundText = 'Otherworld';
    await settled();
    assert.dom().hasText('InnerOtherworld');

    state.boundText = 'Outer';
    await settled();
    assert.dom().hasText('InnerOuter');
  });

  test("inner block param doesn't mask yield property", async function (assert) {
    class KiwiComp extends Component {
      boundText = 'Inner';

      <template>
        {{#let this.boundText as |item|}}<p>{{item}}</p><p>{{yield}}</p>{{/let}}
      </template>
    }

    let state = new State({ item: 'Outer' });

    /**
     * The block reads `this.item` of the component that
     * passes it, not the `item` block param of the
     * component that yields.
     */
    class Outer extends Component {
      get item() {
        return state.item;
      }

      <template>
        <KiwiComp>{{this.item}}</KiwiComp>
      </template>
    }

    await render(<template><Outer /></template>);
    assert.dom().hasText('InnerOuter');

    await assert.stableRender();

    state.item = 'Otherworld';
    await settled();
    assert.dom().hasText('InnerOtherworld');

    state.item = 'Outer';
    await settled();
    assert.dom().hasText('InnerOuter');
  });

  test('can bind a block param to a component and use it in yield', async function (assert) {
    class KiwiComp extends Component {
      <template>
        <p>{{@content}}</p><p>{{yield}}</p>
      </template>
    }

    let state = new State({ boundText: 'Outer' });

    await render(
      <template>
        {{#let state.boundText as |item|}}<KiwiComp @content={{item}}>{{item}}</KiwiComp>{{/let}}
      </template>
    );
    assert.dom().hasText('OuterOuter');

    await assert.stableRender();

    state.boundText = 'Update';
    await settled();
    assert.dom().hasText('UpdateUpdate');

    state.boundText = 'Outer';
    await settled();
    assert.dom().hasText('OuterOuter');
  });

  test('yield with nested components (#3220)', async function (assert) {
    class InnerComponent extends Component {
      <template>{{yield}}</template>
    }

    class OuterComponent extends Component {
      <template>
        <InnerComponent><span>{{yield}}</span></InnerComponent>
      </template>
    }

    let state = new State({ boundText: 'world' });

    await render(
      <template>
        <OuterComponent>Hello {{state.boundText}}</OuterComponent>
      </template>
    );
    assert.dom().hasText('Hello world');

    await assert.stableRender();

    state.boundText = 'update';
    await settled();
    assert.dom().hasText('Hello update');

    state.boundText = 'world';
    await settled();
    assert.dom().hasText('Hello world');
  });
});
