import { RenderingTestCase, moduleFor } from 'internal-test-helpers';

import { tracked } from '@glimmer/tracking';
import { settled } from '@ember/test-helpers';
import { templateCacheCounters } from '@ember/-internals/glimmer';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import Component from '@glimmer/component';

moduleFor(
  'ember-glimmer runtime resolver cache',
  class extends RenderingTestCase {
    async '@test a helper definition is only generated once'() {
      class State {
        @tracked cond = true;
      }

      let state = new State();

      this.registerHelper('foo-bar', () => 'foo-bar helper!');
      this.registerHelper('baz-qux', () => 'baz-qux helper!');

      // snapshot counters
      this.getCacheCounters();

      this.render(
        `
          {{~#if this.state.cond~}}
            {{foo-bar}}
          {{~else~}}
            {{baz-qux}}
          {{~/if}}`,
        { state }
      );

      this.assertText('foo-bar helper!');
      this.expectCacheChanges(
        {
          helperDefinitionCount: 1,
          // from this.render
          componentDefinitionCount: 1,
          templateCacheMisses: 1,
          templateCacheHits: 0,
        },
        'calculate foo-bar helper only'
      );

      // show component-two for the first time
      state.cond = false;
      await settled();

      this.assertText('baz-qux helper!');
      this.expectCacheChanges(
        {
          helperDefinitionCount: 1,
        },
        'calculate baz-qux helper, misses cache'
      );

      // show foo-bar again
      state.cond = true;
      await settled();

      this.assertText('foo-bar helper!');
      this.expectCacheChanges({}, 'toggle back to foo-bar cache hit');

      // show baz-qux again
      state.cond = false;
      await settled();

      this.assertText('baz-qux helper!');
      this.expectCacheChanges({}, 'toggle back to baz-qux cache hit');
    }

    async '@test a component definition is only generated once'() {
      class State {
        @tracked componentName = 'component-one';
      }

      let state = new State();

      // static layout
      this.owner.register(
        'component:component-one',
        setComponentTemplate(precompileTemplate('One'), class extends Component {})
      );
      this.owner.register(
        'component:component-two',
        setComponentTemplate(precompileTemplate('Two'), class extends Component {})
      );

      // snapshot counters
      this.getCacheCounters();

      // show component-one for the first time
      this.render(`{{component this.state.componentName}}`, { state });

      this.assertText('One');
      this.expectCacheChanges(
        {
          // 1 from this.render, 1 from component-one
          componentDefinitionCount: 2,
          templateCacheMisses: 2,
          templateCacheHits: 0,
        },
        'test case component and component-one no change'
      );

      // show component-two for the first time
      state.componentName = 'component-two';
      await settled();

      this.assertText('Two');
      this.expectCacheChanges(
        {
          componentDefinitionCount: 1,
          templateCacheMisses: 1,
        },
        'component-two first render'
      );

      // show component-one again
      state.componentName = 'component-one';
      await settled();

      this.assertText('One');
      this.expectCacheChanges({}, 'toggle back to component-one no change');

      // show component-two again
      state.componentName = 'component-two';
      await settled();

      this.assertText('Two');
      this.expectCacheChanges({}, 'toggle back to component-two no change');
    }

    getCacheCounters() {
      let { componentDefinitionCount, helperDefinitionCount } = this.renderer._context.constants;

      return (this._counters = {
        templateCacheHits: templateCacheCounters.cacheHit || 0,
        templateCacheMisses: templateCacheCounters.cacheMiss || 0,
        componentDefinitionCount,
        helperDefinitionCount,
      });
    }

    expectCacheChanges(expected, message) {
      let lastState = this._counters;
      let state = this.getCacheCounters();
      let actual = diff(state, lastState);
      this.assert.deepEqual(actual, stripZeroes(expected), message);
    }
  }
);

function stripZeroes(value) {
  let res = {};
  Object.keys(value).forEach((key) => {
    if (value[key]) {
      res[key] = value[key];
    }
  });
  return res;
}

function diff(state, lastState) {
  let res = {};
  Object.keys(state).forEach((key) => {
    let delta = state[key] - lastState[key];
    if (delta !== 0) {
      res[key] = state[key] - lastState[key];
    }
  });
  return res;
}
