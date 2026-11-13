// A getter of a component's class as the condition of an `{{#if}}`, an
// `{{#unless}}` or an inline `(if)`, as the list of an `{{#each}}` and as the
// value of a `{{#let}}`: the block follows the getter when what the getter
// reads changes, wherever that value lives: in another object (written before
// the render or not), in a tracked field of the component, in an argument.
import Component from '@glimmer/component';
import { setComponentTemplate } from '@ember/component';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

class State {
  @tracked flag = true;
}

// Written before every render.
const state = new State();
// A new object for every test: nothing writes it before the render.
let fresh = new State();
// The component of the test, for its own tracked field.
let own = null;

class FromState extends Component {
  get flag() {
    return state.flag;
  }
  get list() {
    return state.flag ? ['x', 'y'] : ['x'];
  }
}

class FromFresh extends Component {
  get flag() {
    return fresh.flag;
  }
  get list() {
    return fresh.flag ? ['x', 'y'] : ['x'];
  }
}

class FromOwn extends Component {
  @tracked on = true;

  constructor(owner, args) {
    super(owner, args);
    own = this;
  }
  get flag() {
    return this.on;
  }
  get list() {
    return this.on ? ['x', 'y'] : ['x'];
  }
}

class FromArgument extends Component {
  get flag() {
    return this.args.on;
  }
  get list() {
    return this.args.on ? ['x', 'y'] : ['x'];
  }
}

const FLIP = {
  state: (value) => (state.flag = value),
  fresh: (value) => (fresh.flag = value),
  own: (value) => (own.on = value),
};

// [title, what holds the value, what is shown for true, false and true again, the component]
const CASES = [
  [
    '{{#if}}: an object the getter reads, written before the render',
    'state',
    ['yes', '', 'yes'],
    () =>
      class extends FromState {
        <template>
          {{#if this.flag}}<p>yes</p>{{/if}}
        </template>
      },
  ],
  [
    '{{#unless}}: an object the getter reads, written before the render',
    'state',
    ['', 'no', ''],
    () =>
      class extends FromState {
        <template>
          {{#unless this.flag}}<p>no</p>{{/unless}}
        </template>
      },
  ],
  [
    'an inline (if): an object the getter reads, written before the render',
    'state',
    ['yes', 'no', 'yes'],
    () =>
      class extends FromState {
        <template>
          <p>{{if this.flag 'yes' 'no'}}</p>
        </template>
      },
  ],
  [
    '{{#if}} next to the getter as content: an object the getter reads, written before the render',
    'state',
    ['yestrue', 'false', 'yestrue'],
    () =>
      class extends FromState {
        <template>
          {{#if this.flag}}<p>yes</p>{{/if}}<p>{{this.flag}}</p>
        </template>
      },
  ],
  [
    '{{#each}} over a getter: an object the getter reads, written before the render',
    'state',
    ['xy', 'x', 'xy'],
    () =>
      class extends FromState {
        <template>
          {{#each this.list as |item|}}<p>{{item}}</p>{{/each}}
        </template>
      },
  ],
  [
    '{{#let}}: an object the getter reads, written before the render',
    'state',
    ['true', 'false', 'true'],
    () =>
      class extends FromState {
        <template>
          {{#let this.flag as |value|}}<p>{{value}}</p>{{/let}}
        </template>
      },
  ],
  [
    '{{#if}} in a template string: an object the getter reads, written before the render',
    'state',
    ['yes', '', 'yes'],
    () =>
      setComponentTemplate(
        precompileTemplate('{{#if this.flag}}<p>yes</p>{{/if}}', { strictMode: true }),
        class extends FromState {}
      ),
  ],
  [
    '{{#if}}: an object the getter reads, not written before the render',
    'fresh',
    ['yes', '', 'yes'],
    () =>
      class extends FromFresh {
        <template>
          {{#if this.flag}}<p>yes</p>{{/if}}
        </template>
      },
  ],
  [
    '{{#unless}}: an object the getter reads, not written before the render',
    'fresh',
    ['', 'no', ''],
    () =>
      class extends FromFresh {
        <template>
          {{#unless this.flag}}<p>no</p>{{/unless}}
        </template>
      },
  ],
  [
    'an inline (if): an object the getter reads, not written before the render',
    'fresh',
    ['yes', 'no', 'yes'],
    () =>
      class extends FromFresh {
        <template>
          <p>{{if this.flag 'yes' 'no'}}</p>
        </template>
      },
  ],
  [
    '{{#if}} next to the getter as content: an object the getter reads, not written before the render',
    'fresh',
    ['yestrue', 'false', 'yestrue'],
    () =>
      class extends FromFresh {
        <template>
          {{#if this.flag}}<p>yes</p>{{/if}}<p>{{this.flag}}</p>
        </template>
      },
  ],
  [
    '{{#each}} over a getter: an object the getter reads, not written before the render',
    'fresh',
    ['xy', 'x', 'xy'],
    () =>
      class extends FromFresh {
        <template>
          {{#each this.list as |item|}}<p>{{item}}</p>{{/each}}
        </template>
      },
  ],
  [
    '{{#let}}: an object the getter reads, not written before the render',
    'fresh',
    ['true', 'false', 'true'],
    () =>
      class extends FromFresh {
        <template>
          {{#let this.flag as |value|}}<p>{{value}}</p>{{/let}}
        </template>
      },
  ],
  [
    '{{#if}} in a template string: an object the getter reads, not written before the render',
    'fresh',
    ['yes', '', 'yes'],
    () =>
      setComponentTemplate(
        precompileTemplate('{{#if this.flag}}<p>yes</p>{{/if}}', { strictMode: true }),
        class extends FromFresh {}
      ),
  ],
  [
    '{{#if}}: a tracked field of the component',
    'own',
    ['yes', '', 'yes'],
    () =>
      class extends FromOwn {
        <template>
          {{#if this.flag}}<p>yes</p>{{/if}}
        </template>
      },
  ],
  [
    '{{#unless}}: a tracked field of the component',
    'own',
    ['', 'no', ''],
    () =>
      class extends FromOwn {
        <template>
          {{#unless this.flag}}<p>no</p>{{/unless}}
        </template>
      },
  ],
  [
    'an inline (if): a tracked field of the component',
    'own',
    ['yes', 'no', 'yes'],
    () =>
      class extends FromOwn {
        <template>
          <p>{{if this.flag 'yes' 'no'}}</p>
        </template>
      },
  ],
  [
    '{{#if}} next to the getter as content: a tracked field of the component',
    'own',
    ['yestrue', 'false', 'yestrue'],
    () =>
      class extends FromOwn {
        <template>
          {{#if this.flag}}<p>yes</p>{{/if}}<p>{{this.flag}}</p>
        </template>
      },
  ],
  [
    '{{#each}} over a getter: a tracked field of the component',
    'own',
    ['xy', 'x', 'xy'],
    () =>
      class extends FromOwn {
        <template>
          {{#each this.list as |item|}}<p>{{item}}</p>{{/each}}
        </template>
      },
  ],
  [
    '{{#let}}: a tracked field of the component',
    'own',
    ['true', 'false', 'true'],
    () =>
      class extends FromOwn {
        <template>
          {{#let this.flag as |value|}}<p>{{value}}</p>{{/let}}
        </template>
      },
  ],
  [
    '{{#if}} in a template string: a tracked field of the component',
    'own',
    ['yes', '', 'yes'],
    () =>
      setComponentTemplate(
        precompileTemplate('{{#if this.flag}}<p>yes</p>{{/if}}', { strictMode: true }),
        class extends FromOwn {}
      ),
  ],
  [
    '{{#if}}: an argument',
    'state',
    ['yes', '', 'yes'],
    () =>
      class extends FromArgument {
        <template>
          {{#if this.flag}}<p>yes</p>{{/if}}
        </template>
      },
  ],
  [
    '{{#unless}}: an argument',
    'state',
    ['', 'no', ''],
    () =>
      class extends FromArgument {
        <template>
          {{#unless this.flag}}<p>no</p>{{/unless}}
        </template>
      },
  ],
  [
    'an inline (if): an argument',
    'state',
    ['yes', 'no', 'yes'],
    () =>
      class extends FromArgument {
        <template>
          <p>{{if this.flag 'yes' 'no'}}</p>
        </template>
      },
  ],
  [
    '{{#if}} next to the getter as content: an argument',
    'state',
    ['yestrue', 'false', 'yestrue'],
    () =>
      class extends FromArgument {
        <template>
          {{#if this.flag}}<p>yes</p>{{/if}}<p>{{this.flag}}</p>
        </template>
      },
  ],
  [
    '{{#each}} over a getter: an argument',
    'state',
    ['xy', 'x', 'xy'],
    () =>
      class extends FromArgument {
        <template>
          {{#each this.list as |item|}}<p>{{item}}</p>{{/each}}
        </template>
      },
  ],
  [
    '{{#let}}: an argument',
    'state',
    ['true', 'false', 'true'],
    () =>
      class extends FromArgument {
        <template>
          {{#let this.flag as |value|}}<p>{{value}}</p>{{/let}}
        </template>
      },
  ],
  [
    '{{#if}} in a template string: an argument',
    'state',
    ['yes', '', 'yes'],
    () =>
      setComponentTemplate(
        precompileTemplate('{{#if this.flag}}<p>yes</p>{{/if}}', { strictMode: true }),
        class extends FromArgument {}
      ),
  ],
];

module('A getter of the class as a condition', function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    state.flag = true;
    fresh = new State();
    own = null;
  });

  for (let [title, holder, shown, make] of CASES) {
    test(title, async function (assert) {
      let Shape = make();
      let text = () => this.element.textContent.replace(/\s+/g, '');

      await render(<template><Shape @on={{state.flag}} /></template>);
      assert.strictEqual(text(), shown[0], 'rendered');

      FLIP[holder](false);
      await settled();
      assert.strictEqual(text(), shown[1], 'the value changed');

      FLIP[holder](true);
      await settled();
      assert.strictEqual(text(), shown[2], 'and changed back');
    });
  }
});
