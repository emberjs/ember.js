import Component from '@glimmer/component';
import { DEBUG } from '@glimmer/env';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import templateOnlyComponent from '@ember/component/template-only';
import { backtrackingMessageFor } from '../../utils/debug-stack';

class State {
  @tracked foo;
  @tracked bar;

  constructor({ foo, bar }) {
    this.foo = foo;
    this.bar = bar;
  }
}

module('Components test: template-only components (glimmer components)', function (hooks) {
  setupRenderingTest(hooks);

  test('it can render a template-only component', async function (assert) {
    let FooBar = <template>hello</template>;

    await render(<template>{{FooBar}}</template>);

    await assert.stableRender('hello');
  });

  test('it can render named arguments', async function (assert) {
    let FooBar = <template>|{{@foo}}|{{@bar}}|</template>;
    let state = new State({ foo: 'foo', bar: 'bar' });

    await render(<template>{{FooBar foo=state.foo bar=state.bar}}</template>);

    await assert.stableRender('|foo|bar|');

    state.foo = 'FOO';
    await settled();

    assert.dom().hasText('|FOO|bar|');

    state.bar = 'BAR';
    await settled();

    assert.dom().hasText('|FOO|BAR|');

    state.foo = 'foo';
    state.bar = 'bar';
    await settled();

    assert.dom().hasText('|foo|bar|');
  });

  test('it does not reflected arguments as properties', async function (assert) {
    /**
     * A template-only component has no instance,
     * so `this` reads nothing.
     */
    let FooBar = <template>|{{this.foo}}|{{this.bar}}|</template>;
    let state = new State({ foo: 'foo', bar: 'bar' });

    await render(<template>{{FooBar foo=state.foo bar=state.bar}}</template>);

    await assert.stableRender('|||');

    state.foo = 'FOO';
    await settled();

    assert.dom().hasText('|||');

    state.bar = null;
    await settled();

    assert.dom().hasText('|||');

    state.foo = 'foo';
    state.bar = 'bar';
    await settled();

    assert.dom().hasText('|||');
  });

  test('it does not have curly component features', async function (assert) {
    class ClassState {
      @tracked class = 'foo bar';
    }

    let FooBar = <template>hello</template>;
    let state = new ClassState();

    await render(<template>{{FooBar tagName='p' class=state.class}}</template>);

    await assert.stableRender('hello');

    state.class = 'foo';
    await settled();

    await assert.stableRender('hello');

    state.class = null;
    await settled();

    await assert.stableRender('hello');

    state.class = 'foo bar';
    await settled();

    await assert.stableRender('hello');
  });

  test('it has the correct bounds', async function (assert) {
    class ShowState {
      @tracked isShowing = true;
    }

    let FooBar = <template>hello</template>;
    let state = new ShowState();

    await render(
      <template>outside {{#if state.isShowing}}before {{FooBar}} after{{/if}} outside</template>
    );

    await assert.stableRender('outside before hello after outside');

    state.isShowing = false;
    await settled();

    await assert.stableRender('outside <!----> outside');

    state.isShowing = null;
    await settled();

    await assert.stableRender('outside <!----> outside');

    state.isShowing = true;
    await settled();

    await assert.stableRender('outside before hello after outside');
  });

  test('asserts when a shared dependency is changed during rendering, and keeps original context', async function (assert) {
    if (!DEBUG) {
      assert.expect(0);
      return;
    }

    class Wrapper {
      @tracked content = null;
    }

    let XInnerTemplateOnly = <template>{{@value}}</template>;

    class XInner extends Component {
      constructor(owner, args) {
        super(owner, args);
        this.args.wrapper.content = this.args.value;
      }

      <template>
        <div id='inner-value'>{{this.wrapper.content}}</div>
      </template>
    }

    class XOuter extends Component {
      value = 1;
      wrapper = new Wrapper();

      <template>
        <div id='outer-value'>
          {{XInnerTemplateOnly value=this.wrapper.content wrapper=this.wrapper}}
        </div>
        {{XInner value=this.value wrapper=this.wrapper}}
      </template>
    }

    let expectedBacktrackingMessage = backtrackingMessageFor('content', '.+?', {
      renderTree: ['XOuter', 'XInnerTemplateOnly', 'this.wrapper.content'],
    });

    await assert.rejects(render(<template>{{XOuter}}</template>), expectedBacktrackingMessage);
  });
});

module(
  'Components test: template-only components (using `templateOnlyComponent()`)',
  function (hooks) {
    setupRenderingTest(hooks);

    test('it can render a component', async function (assert) {
      let FooBar = <template>hello</template>;

      await render(<template>{{FooBar}}</template>);

      await assert.stableRender('hello');
    });

    test('templateOnly accepts a moduleName to be used for debugging / toString purposes', function (assert) {
      let ComponentClass = templateOnlyComponent('my-app/components/foo');

      assert.equal(`${ComponentClass}`, 'my-app/components/foo');
    });
  }
);
