// The first render of a template evaluates each of its expressions once, and
// a change of what an expression read evaluates it once more: a helper is
// called once, a getter is read once. Counted here for an expression that is
// the condition of an `{{#if}}` or an `{{#unless}}`, the list of an
// `{{#each}}`, the value of a `{{#let}}`, an argument, an attribute, the
// argument of a modifier and content, and for the getter of a component that
// reads an `(array)` or a `(hash)` it was given.
import Component from '@glimmer/component';
import { setComponentTemplate } from '@ember/component';
import { array, hash } from '@ember/helper';
import { capabilities, setModifierManager } from '@ember/modifier';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';
import { module, skip, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import { compatBuild } from './first-render-evaluation-gaps';

// The evaluations of the expression under test: the calls of `counted`, or
// the reads of a getter.
let evaluations = 0;

function counted(value) {
  evaluations++;
  return value;
}

class State {
  @tracked flag = true;
  @tracked arg = 'a';
  @tracked items = ['x', 'y'];
  @tracked other = 0;

  reset() {
    this.flag = true;
    this.arg = 'a';
    this.items = ['x', 'y'];
    this.other = 0;
  }
}
const state = new State();

const CHANGES = {
  flag: () => (state.flag = false),
  arg: () => (state.arg = 'b'),
  items: () => (state.items = ['x', 'y', 'z']),
};

// The component of the template under test, with a getter per value.
class Host extends Component {
  get flag() {
    evaluations++;
    return state.flag;
  }
  get arg() {
    evaluations++;
    return state.arg;
  }
  get items() {
    evaluations++;
    return state.items;
  }
}

const Show = <template>
  <p>{{@value}}</p>
</template>;

class First extends Component {
  get first() {
    evaluations++;
    return this.args.value[0];
  }
  <template>
    <p>{{this.first}}</p>
  </template>
}

class Named extends Component {
  get named() {
    evaluations++;
    return this.args.value.a;
  }
  <template>
    <p>{{this.named}}</p>
  </template>
}

// A modifier that shows its first argument.
class Mark {}
setModifierManager(
  () => ({
    capabilities: capabilities('3.22'),
    createModifier() {
      return { element: null };
    },
    installModifier(instance, element, args) {
      instance.element = element;
      element.setAttribute('data-mark', args.positional[0]);
    },
    updateModifier(instance, args) {
      instance.element.setAttribute('data-mark', args.positional[0]);
    },
    destroyModifier() {},
  }),
  Mark
);

// What the template shows at first, after the change, and after a change of
// something else: its text, and the `title` or the mark of its `<p>`.
const SHOWN = {
  if: ['0yes', '0', '1'],
  unless: ['0', '0no', '1no'],
  each: ['0xy', '0xyz', '1xyz'],
  text: ['0a', '0b', '1b'],
  attribute: ['0|a', '0|b', '1|b'],
};

function shown(element) {
  let text = element.textContent.replace(/\s+/g, '');
  let marked = element.querySelector('[title], [data-mark]');
  if (marked === null) return text;
  return `${text}|${marked.getAttribute('title') ?? marked.getAttribute('data-mark')}`;
}

// Gaps of the compat build, which skips these: the pass after a render runs
// again a binding whose value was written before the render (a condition, a
// list, an attribute, the argument of a modifier), and creating the binding of
// an attribute or of a list reads its value twice. Content, an argument and a
// `{{#let}}` value are evaluated once.
function testOrGap(isGap) {
  return compatBuild && isGap ? skip : test;
}

// [title, the value that changes, what is shown, a gap of the compat build, the component]
const CASES = [
  [
    'a helper as the condition of an {{#if}}',
    'flag',
    'if',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}{{#if (counted state.flag)}}<p>yes</p>{{/if}}
        </template>
      },
  ],
  [
    'a helper as the condition of an {{#unless}}',
    'flag',
    'unless',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}{{#unless (counted state.flag)}}<p>no</p>{{/unless}}
        </template>
      },
  ],
  [
    'a helper as the list of an {{#each}}',
    'items',
    'each',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}{{#each (counted state.items) as |item|}}<p>{{item}}</p>{{/each}}
        </template>
      },
  ],
  [
    'a helper as the value of a {{#let}}',
    'arg',
    'text',
    false,
    () =>
      class extends Host {
        <template>
          {{state.other}}{{#let (counted state.arg) as |value|}}<p>{{value}}</p>{{/let}}
        </template>
      },
  ],
  [
    'a helper as an argument',
    'arg',
    'text',
    false,
    () =>
      class extends Host {
        <template>{{state.other}}<Show @value={{counted state.arg}} /></template>
      },
  ],
  [
    'a helper as an attribute',
    'arg',
    'attribute',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}<p title={{counted state.arg}}></p>
        </template>
      },
  ],
  [
    'a helper as the argument of a modifier',
    'arg',
    'attribute',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}<p {{Mark (counted state.arg)}}></p>
        </template>
      },
  ],
  [
    'a helper as content',
    'arg',
    'text',
    false,
    () =>
      class extends Host {
        <template>
          {{state.other}}<p>{{counted state.arg}}</p>
        </template>
      },
  ],
  [
    'a getter as the condition of an {{#if}}',
    'flag',
    'if',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}{{#if this.flag}}<p>yes</p>{{/if}}
        </template>
      },
  ],
  [
    'a getter as the condition of an {{#unless}}',
    'flag',
    'unless',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}{{#unless this.flag}}<p>no</p>{{/unless}}
        </template>
      },
  ],
  [
    'a getter as the list of an {{#each}}',
    'items',
    'each',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}{{#each this.items as |item|}}<p>{{item}}</p>{{/each}}
        </template>
      },
  ],
  [
    'a getter as the value of a {{#let}}',
    'arg',
    'text',
    false,
    () =>
      class extends Host {
        <template>
          {{state.other}}{{#let this.arg as |value|}}<p>{{value}}</p>{{/let}}
        </template>
      },
  ],
  [
    'a getter as an argument',
    'arg',
    'text',
    false,
    () =>
      class extends Host {
        <template>{{state.other}}<Show @value={{this.arg}} /></template>
      },
  ],
  [
    'a getter as an attribute',
    'arg',
    'attribute',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}<p title={{this.arg}}></p>
        </template>
      },
  ],
  [
    'a getter as the argument of a modifier',
    'arg',
    'attribute',
    true,
    () =>
      class extends Host {
        <template>
          {{state.other}}<p {{Mark this.arg}}></p>
        </template>
      },
  ],
  [
    'a getter as content',
    'arg',
    'text',
    false,
    () =>
      class extends Host {
        <template>
          {{state.other}}<p>{{this.arg}}</p>
        </template>
      },
  ],
  [
    'the getter of a component given an (array)',
    'arg',
    'text',
    false,
    () =>
      class extends Host {
        <template>{{state.other}}<First @value={{array state.arg}} /></template>
      },
  ],
  [
    'the getter of a component given a (hash)',
    'arg',
    'text',
    false,
    () =>
      class extends Host {
        <template>{{state.other}}<Named @value={{hash a=state.arg}} /></template>
      },
  ],
  [
    'a helper as the condition of an {{#if}}, in a template string',
    'flag',
    'if',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}{{#if (counted state.flag)}}<p>yes</p>{{/if}}', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a helper as the condition of an {{#unless}}, in a template string',
    'flag',
    'unless',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}{{#unless (counted state.flag)}}<p>no</p>{{/unless}}', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a helper as the list of an {{#each}}, in a template string',
    'items',
    'each',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate(
          '{{state.other}}{{#each (counted state.items) as |item|}}<p>{{item}}</p>{{/each}}',
          {
            strictMode: true,
            scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
          }
        ),
        class extends Host {}
      ),
  ],
  [
    'a helper as the value of a {{#let}}, in a template string',
    'arg',
    'text',
    false,
    () =>
      setComponentTemplate(
        precompileTemplate(
          '{{state.other}}{{#let (counted state.arg) as |value|}}<p>{{value}}</p>{{/let}}',
          {
            strictMode: true,
            scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
          }
        ),
        class extends Host {}
      ),
  ],
  [
    'a helper as an argument, in a template string',
    'arg',
    'text',
    false,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<Show @value={{counted state.arg}} />', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a helper as an attribute, in a template string',
    'arg',
    'attribute',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<p title={{counted state.arg}}></p>', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a helper as the argument of a modifier, in a template string',
    'arg',
    'attribute',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<p {{Mark (counted state.arg)}}></p>', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a helper as content, in a template string',
    'arg',
    'text',
    false,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<p>{{counted state.arg}}</p>', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a getter as the condition of an {{#if}}, in a template string',
    'flag',
    'if',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}{{#if this.flag}}<p>yes</p>{{/if}}', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a getter as the condition of an {{#unless}}, in a template string',
    'flag',
    'unless',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}{{#unless this.flag}}<p>no</p>{{/unless}}', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a getter as the list of an {{#each}}, in a template string',
    'items',
    'each',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate(
          '{{state.other}}{{#each this.items as |item|}}<p>{{item}}</p>{{/each}}',
          {
            strictMode: true,
            scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
          }
        ),
        class extends Host {}
      ),
  ],
  [
    'a getter as the value of a {{#let}}, in a template string',
    'arg',
    'text',
    false,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}{{#let this.arg as |value|}}<p>{{value}}</p>{{/let}}', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a getter as an argument, in a template string',
    'arg',
    'text',
    false,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<Show @value={{this.arg}} />', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a getter as an attribute, in a template string',
    'arg',
    'attribute',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<p title={{this.arg}}></p>', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a getter as the argument of a modifier, in a template string',
    'arg',
    'attribute',
    true,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<p {{Mark this.arg}}></p>', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'a getter as content, in a template string',
    'arg',
    'text',
    false,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<p>{{this.arg}}</p>', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'the getter of a component given an (array), in a template string',
    'arg',
    'text',
    false,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<First @value={{array state.arg}} />', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
  [
    'the getter of a component given a (hash), in a template string',
    'arg',
    'text',
    false,
    () =>
      setComponentTemplate(
        precompileTemplate('{{state.other}}<Named @value={{hash a=state.arg}} />', {
          strictMode: true,
          scope: () => ({ state, counted, Show, First, Named, Mark, array, hash }),
        }),
        class extends Host {}
      ),
  ],
];

module('First render: an expression is evaluated once', function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    state.reset();
    evaluations = 0;
  });

  for (let [title, key, kind, isGap, make] of CASES) {
    testOrGap(isGap)(title, async function (assert) {
      await render(make());
      assert.strictEqual(shown(this.element), SHOWN[kind][0]);
      assert.strictEqual(evaluations, 1, 'once for the first render');

      CHANGES[key]();
      await settled();
      assert.strictEqual(shown(this.element), SHOWN[kind][1]);
      assert.strictEqual(evaluations, 2, 'once more when what it read changes');

      state.other++;
      await settled();
      assert.strictEqual(shown(this.element), SHOWN[kind][2]);
      assert.strictEqual(evaluations, 2, 'not when something else changes');
    });
  }
});
