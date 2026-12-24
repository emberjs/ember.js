/* eslint-disable no-new-wrappers */

import { runTask, ignoreDeprecation, testUnless } from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { get, set } from '@ember/object';
import EmberObject from '@ember/object';
import ObjectProxy from '@ember/object/proxy';
import { A, removeAt } from '@ember/array';
import ArrayProxy from '@ember/array/proxy';

import {
  AbstractGenerator,
  StableFalsyGenerator,
  StableTruthyGenerator,
} from '../../../../../../../@ember/-internals/glimmer/tests/utils/shared-conditional-tests';

// `ObjectProxy` and `ArrayProxy` are deprecated, but their interaction with
// conditionals is still worth covering until they are removed. The deprecation
// itself is asserted by the dedicated proxy tests, so it is silenced here.
const OBJECT_PROXY_REMOVED = DEPRECATIONS.DEPRECATE_OBJECT_PROXY.isRemoved;
const ARRAY_PROXY_REMOVED = DEPRECATIONS.DEPRECATE_ARRAY_PROXY.isRemoved;
const EMBER_A_REMOVED = DEPRECATIONS.DEPRECATE_EMBER_ARRAY_A.isRemoved;

// The tests of `A` cover its deprecation.
function emberA(items) {
  return ignoreDeprecation(() => A(items));
}

function objectProxy(props) {
  return ignoreDeprecation(() => ObjectProxy.create(props));
}

function arrayProxy(props) {
  return ignoreDeprecation(() => ArrayProxy.create(props));
}

function unlessRemoved(removed, cases) {
  return removed ? [] : cases();
}

class ObjectProxyGenerator extends AbstractGenerator {
  generate(value, idx) {
    // This is inconsistent with our usual to-bool policy, but the current proxy implementation
    // simply uses !!content to determine truthiness
    if (value) {
      return {
        [`${testUnless(OBJECT_PROXY_REMOVED)} @test it should consider an object proxy with \`${JSON.stringify(
          value
        )}\` truthy [${idx}]`]() {
          this.renderValues(objectProxy({ content: value }));

          this.assertText('T1');

          runTask(() => this.rerender());

          this.assertText('T1');

          runTask(() => set(this.context, 'cond1.content', this.falsyValue));

          this.assertText('F1');

          runTask(() => set(this.context, 'cond1', objectProxy({ content: value })));

          this.assertText('T1');
        },
      };
    } else {
      return {
        [`${testUnless(OBJECT_PROXY_REMOVED)} @test it should consider an object proxy with \`${JSON.stringify(
          value
        )}\` falsy [${idx}]`]() {
          this.renderValues(objectProxy({ content: value }));

          this.assertText('F1');

          runTask(() => this.rerender());

          this.assertText('F1');

          runTask(() => set(this.context, 'cond1.content', this.truthyValue));

          this.assertText('T1');

          runTask(() => set(this.context, 'cond1', objectProxy({ content: value })));

          this.assertText('F1');
        },
      };
    }
  }
}

// Testing behaviors related to ember objects, object proxies, etc
const ObjectTestCases = {
  [`${testUnless(OBJECT_PROXY_REMOVED)} @test it considers object proxies without content falsy`]() {
    this.renderValues(
      objectProxy({ content: {} }),
      objectProxy({ content: EmberObject.create() }),
      objectProxy({ content: null })
    );

    this.assertText('T1T2F3');

    runTask(() => this.rerender());

    this.assertText('T1T2F3');

    runTask(() => {
      set(this.context, 'cond1.content', null);
      set(this.context, 'cond2.content', null);
    });

    this.assertText('F1F2F3');

    runTask(() => {
      set(this.context, 'cond1.content', EmberObject.create());
      set(this.context, 'cond2.content', {});
      set(this.context, 'cond3.content', { foo: 'bar' });
    });

    this.assertText('T1T2T3');

    runTask(() => {
      set(this.context, 'cond1', objectProxy({ content: {} }));
      set(this.context, 'cond2', objectProxy({ content: EmberObject.create() }));
      set(this.context, 'cond3', objectProxy({ content: null }));
    });

    this.assertText('T1T2F3');
  },
};

// Testing behaviors related to Ember arrays and array proxies
export const ArrayTestCases = {
  [`${testUnless(EMBER_A_REMOVED)} @test it considers empty Ember arrays falsy`]() {
    this.renderValues(emberA(['hello']), emberA());

    this.assertText('T1F2');

    runTask(() => this.rerender());

    this.assertText('T1F2');

    runTask(() => removeAt(get(this.context, 'cond1'), 0));

    this.assertText('F1F2');

    runTask(() => {
      get(this.context, 'cond1').pushObject('hello');
      get(this.context, 'cond2').pushObjects([1]);
    });

    this.assertText('T1T2');

    runTask(() => {
      set(this.context, 'cond1', ['hello']);
      set(this.context, 'cond2', []);
    });

    this.assertText('T1F2');
  },

  [`${testUnless(ARRAY_PROXY_REMOVED)} @test it considers array proxies without content falsy`]() {
    this.renderValues(arrayProxy({ content: ['hello'] }), arrayProxy({ content: null }));

    this.assertText('T1F2');

    runTask(() => this.rerender());

    this.assertText('T1F2');

    runTask(() => {
      set(this.context, 'cond1.content', null);
      set(this.context, 'cond2.content', null);
    });

    this.assertText('F1F2');

    runTask(() => {
      set(this.context, 'cond1.content', ['hello']);
      set(this.context, 'cond2.content', [1]);
    });

    this.assertText('T1T2');

    runTask(() => {
      set(this.context, 'cond1', arrayProxy({ content: ['hello'] }));
      set(this.context, 'cond2', arrayProxy({ content: null }));
    });

    this.assertText('T1F2');
  },

  [`${testUnless(
    ARRAY_PROXY_REMOVED || EMBER_A_REMOVED
  )} @test it considers array proxies with empty arrays falsy`]() {
    this.renderValues(
      arrayProxy({ content: emberA(['hello']) }),
      arrayProxy({ content: emberA() })
    );

    this.assertText('T1F2');

    runTask(() => this.rerender());

    this.assertText('T1F2');

    runTask(() => removeAt(get(this.context, 'cond1.content'), 0));

    this.assertText('F1F2');

    runTask(() => {
      get(this.context, 'cond1.content').pushObject('hello');
      get(this.context, 'cond2.content').pushObjects([1]);
    });

    this.assertText('T1T2');

    runTask(() => {
      set(this.context, 'cond1', arrayProxy({ content: ['hello'] }));
      set(this.context, 'cond2', arrayProxy({ content: [] }));
    });

    this.assertText('T1F2');
  },
};

export const IfUnlessWithTestCases = [
  new StableTruthyGenerator([
    ...unlessRemoved(EMBER_A_REMOVED, () => [emberA(['hello'])]),
    ...unlessRemoved(OBJECT_PROXY_REMOVED, () => [objectProxy({ content: true })]),
  ]),

  new StableFalsyGenerator([
    ...unlessRemoved(EMBER_A_REMOVED, () => [emberA()]),
    ...unlessRemoved(OBJECT_PROXY_REMOVED, () => [objectProxy({ content: undefined })]),
  ]),

  new ObjectProxyGenerator([
    true,
    ' ',
    'hello',
    'false',
    'null',
    'undefined',
    1,
    ['hello'],
    ...unlessRemoved(EMBER_A_REMOVED, () => [emberA(['hello'])]),
    ...unlessRemoved(ARRAY_PROXY_REMOVED, () => [
      arrayProxy({ content: ['hello'] }),
      arrayProxy({ content: [] }),
    ]),
    {},
    { foo: 'bar' },
    EmberObject.create(),
    EmberObject.create({ foo: 'bar' }),
    ...unlessRemoved(OBJECT_PROXY_REMOVED, () => [
      objectProxy({ content: true }),
      objectProxy({ content: undefined }),
    ]),
    new String('hello'),
    new String(''),
    new Boolean(true),
    new Boolean(false),
    new Date(),
    false,
    null,
    undefined,
    '',
    0,
    [],
    ...unlessRemoved(EMBER_A_REMOVED, () => [emberA()]),
  ]),

  ObjectTestCases,

  ArrayTestCases,
];

// The `unbound` helper, for the (if) and (unless) helpers
export const TogglingHelperTestCases = {
  ['@test it does not update when the unbound helper is used']() {
    let template = this.wrapperFor([
      this.templateFor({
        cond: '(unbound this.cond1)',
        truthy: '"T1"',
        falsy: '"F1"',
      }),
      this.templateFor({
        cond: '(unbound this.cond2)',
        truthy: '"T2"',
        falsy: '"F2"',
      }),
    ]);

    this.render(template, { cond1: this.truthyValue, cond2: this.falsyValue });

    this.assertText('T1F2');

    runTask(() => this.rerender());

    this.assertText('T1F2');

    runTask(() => set(this.context, 'cond1', this.falsyValue));

    this.assertText('T1F2');

    runTask(() => {
      set(this.context, 'cond1', this.truthyValue);
      set(this.context, 'cond2', this.truthyValue);
    });

    this.assertText('T1F2');

    runTask(() => {
      set(this.context, 'cond1', this.truthyValue);
      set(this.context, 'cond2', this.falsyValue);
    });

    this.assertText('T1F2');
  },
};

// The `unbound` helper, for {{#if}}, {{#unless}}, {{#each}} and {{#each-in}}
export const TogglingSyntaxTestCases = {
  ['@test it does not update when the unbound helper is used']() {
    let template = `${this.templateFor({
      cond: '(unbound this.cond1)',
      truthy: 'T1',
      falsy: 'F1',
    })}${this.templateFor({
      cond: '(unbound this.cond2)',
      truthy: 'T2',
      falsy: 'F2',
    })}`;

    this.render(template, { cond1: this.truthyValue, cond2: this.falsyValue });

    this.assertText('T1F2');

    runTask(() => this.rerender());

    this.assertText('T1F2');

    runTask(() => set(this.context, 'cond1', this.falsyValue));

    this.assertText('T1F2');

    runTask(() => {
      set(this.context, 'cond1', this.truthyValue);
      set(this.context, 'cond2', this.truthyValue);
    });

    this.assertText('T1F2');

    runTask(() => {
      set(this.context, 'cond1', this.truthyValue);
      set(this.context, 'cond2', this.falsyValue);
    });

    this.assertText('T1F2');
  },
};
