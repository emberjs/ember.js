import type { Dict, Nullable } from '@glimmer/interfaces';
import Component from '@ember/component';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import {
  assertingElement,
  firstElementChild,
  RehydrationDelegate,
  RenderTest,
  replaceHTML,
  suite,
  test,
  toTextContent,
  trackedContext,
} from '@glimmer-workspace/integration-tests';
import { expectClassicComponentDeprecation } from 'internal-test-helpers';

class ClassicComponentRehydration extends RenderTest {
  static suiteName = 'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: rehydration: classic Component';
  declare protected delegate: RehydrationDelegate;
  declare protected serverOutput: Nullable<string>;

  renderServerSide(template: string, context: Dict): void {
    this.serverOutput = this.delegate.renderServerSide(template, trackedContext(context), () =>
      this.takeSnapshot()
    );
    replaceHTML(this.element, this.serverOutput);
  }

  renderClientSide(template: string, context: Dict): void {
    this.context = trackedContext(context);
    this.handle = this.delegate.renderClientSide(template, this.context, this.element);
  }

  assertRehydrationStats({ nodesRemoved: nodes }: { nodesRemoved: number }) {
    let { clearedNodes } = this.delegate.rehydrationStats;
    this.assert.strictEqual(clearedNodes.length, nodes, 'cleared nodes');
  }

  @test({ skip: DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved })
  'curly invocation of a classic Component: multiple invocations'() {
    expectClassicComponentDeprecation();

    this.delegate.registerClassicComponent('foo-bar', 'Hello {{yield}}', Component);
    let template = '{{#foo-bar}}World{{/foo-bar}}';
    this.renderServerSide(template, {});

    // a classic component injects a wrapper element
    let wrapper = assertingElement(firstElementChild(this.element));
    this.assert.strictEqual(wrapper.getAttribute('class'), 'ember-view');
    this.assert.strictEqual(toTextContent(wrapper), 'Hello World');

    this.renderClientSide(template, {});
    this.assertRehydrationStats({ nodesRemoved: 0 });
    this.assert.strictEqual(toTextContent(this.element), 'Hello World');
    this.assertStableRerender();
  }

  @test({ skip: DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved })
  'curly invocation of a classic Component: mismatched multiple invocations'() {
    expectClassicComponentDeprecation();

    this.delegate.registerClassicComponent('foo-bar', 'Hello {{yield}}', Component);
    this.renderServerSide('{{#foo-bar}}World{{/foo-bar}}', {});

    let wrapper = assertingElement(firstElementChild(this.element));
    this.assert.strictEqual(wrapper.getAttribute('class'), 'ember-view');
    this.assert.strictEqual(toTextContent(this.element), 'Hello World');

    this.renderClientSide('{{#foo-bar}}Chad{{/foo-bar}}', {});
    this.assertRehydrationStats({ nodesRemoved: 0 });
    this.assert.strictEqual(toTextContent(this.element), 'Hello Chad');
    this.assertStableRerender();
  }
}

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  suite(ClassicComponentRehydration, RehydrationDelegate);
}
