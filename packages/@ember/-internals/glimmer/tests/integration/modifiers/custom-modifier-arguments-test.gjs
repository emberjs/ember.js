// A modifier with a custom manager is updated when an argument its hooks read
// changes, and only then: once per change, whatever the template wrote the
// argument as (positional, named, curried by `(modifier …)`), wherever its
// value comes from (a value in the template's scope, `this`, `@arg`, a block
// parameter), and whether or not that value was written before the render.
//
// The manager's arguments are lazy: a hook reads an argument when it uses it.
// The modifier is installed once, updated once per change of the argument,
// not at all when something else changes, and destroyed with the render.
import Component from '@glimmer/component';
import { setComponentTemplate } from '@ember/component';
import { capabilities, setModifierManager } from '@ember/modifier';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

let counts = { created: 0, installed: 0, updated: 0, destroyed: 0 };

// The first positional argument, else the named argument `n`.
function valueOf(positional, named) {
  return positional.length > 0 ? positional[0] : named.n;
}

// The hooks read the arguments they are given.
class Show {}
setModifierManager(
  () => ({
    capabilities: capabilities('3.22'),
    createModifier() {
      counts.created++;
      return { element: null };
    },
    installModifier(instance, element, args) {
      counts.installed++;
      instance.element = element;
      element.setAttribute('data-value', valueOf(args.positional, args.named));
    },
    updateModifier(instance, args) {
      counts.updated++;
      instance.element.setAttribute('data-value', valueOf(args.positional, args.named));
    },
    destroyModifier() {
      counts.destroyed++;
    },
  }),
  Show
);

// A class with a `modify(element, positional, named)` method, whose manager is
// on its base class: the hooks hand it copies of the arguments.
class ModifyBase {}
setModifierManager(
  () => ({
    capabilities: capabilities('3.22'),
    createModifier(Definition) {
      counts.created++;
      return { instance: new Definition(), element: null };
    },
    installModifier(record, element, args) {
      counts.installed++;
      record.element = element;
      record.instance.modify(element, [...args.positional], { ...args.named });
    },
    updateModifier(record, args) {
      counts.updated++;
      record.instance.modify(record.element, [...args.positional], { ...args.named });
    },
    destroyModifier() {
      counts.destroyed++;
    },
  }),
  ModifyBase
);
class Modify extends ModifyBase {
  modify(element, positional, named) {
    element.setAttribute('data-value', valueOf(positional, named));
  }
}

// `arg` is written before every render (`reset`); `other` is read by every
// template and by no modifier.
class State {
  @tracked arg = 'a';
  @tracked other = 0;
  reset() {
    this.arg = 'a';
    this.other = 0;
  }
}
const state = new State();

// The component of the template under test. `arg` is not written before the
// render, `written` is: the constructor assigns it.
let host = null;
class Host extends Component {
  @tracked arg = 'a';
  @tracked written;
  constructor(owner, args) {
    super(owner, args);
    this.written = 'a';
    host = this;
  }
}

function change(value) {
  state.arg = value;
  host.arg = value;
  host.written = value;
}

const ArgPositional = <template>
  <div {{Show @arg}}></div>
</template>;
const ArgNamed = <template>
  <div {{Show n=@arg}}></div>
</template>;
const ArgCurriedPositional = <template>
  {{#let (modifier Show @arg) as |show|}}<div {{show}}></div>{{/let}}
</template>;
const ArgCurriedNamed = <template>
  {{#let (modifier Show n=@arg) as |show|}}<div {{show}}></div>{{/let}}
</template>;

const CASES = {
  'a value in scope, positional': () =>
    class extends Host {
      <template>
        {{state.other}}<div {{Show state.arg}}></div>
      </template>
    },
  'a value in scope, named': () =>
    class extends Host {
      <template>
        {{state.other}}<div {{Show n=state.arg}}></div>
      </template>
    },
  'a value in scope, curried positional': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let (modifier Show state.arg) as |show|}}<div {{show}}></div>{{/let}}
      </template>
    },
  'a value in scope, curried named': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let (modifier Show n=state.arg) as |show|}}<div {{show}}></div>{{/let}}
      </template>
    },
  'this, positional': () =>
    class extends Host {
      <template>
        {{state.other}}<div {{Show this.arg}}></div>
      </template>
    },
  'this, named': () =>
    class extends Host {
      <template>
        {{state.other}}<div {{Show n=this.arg}}></div>
      </template>
    },
  'this, curried positional': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let (modifier Show this.arg) as |show|}}<div {{show}}></div>{{/let}}
      </template>
    },
  'this, curried named': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let (modifier Show n=this.arg) as |show|}}<div {{show}}></div>{{/let}}
      </template>
    },
  'this, written by the constructor, positional': () =>
    class extends Host {
      <template>
        {{state.other}}<div {{Show this.written}}></div>
      </template>
    },
  'this, written by the constructor, named': () =>
    class extends Host {
      <template>
        {{state.other}}<div {{Show n=this.written}}></div>
      </template>
    },
  'this, written by the constructor, curried positional': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let (modifier Show this.written) as |show|}}<div {{show}}></div>{{/let}}
      </template>
    },
  'this, written by the constructor, curried named': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let (modifier Show n=this.written) as |show|}}<div {{show}}></div>{{/let}}
      </template>
    },
  '@arg, positional': () =>
    class extends Host {
      <template>{{state.other}}<ArgPositional @arg={{state.arg}} /></template>
    },
  '@arg, named': () =>
    class extends Host {
      <template>{{state.other}}<ArgNamed @arg={{state.arg}} /></template>
    },
  '@arg, curried positional': () =>
    class extends Host {
      <template>{{state.other}}<ArgCurriedPositional @arg={{state.arg}} /></template>
    },
  '@arg, curried named': () =>
    class extends Host {
      <template>{{state.other}}<ArgCurriedNamed @arg={{state.arg}} /></template>
    },
  'a block parameter, positional': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let state.arg as |value|}}<div {{Show value}}></div>{{/let}}
      </template>
    },
  'a block parameter, named': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let state.arg as |value|}}<div {{Show n=value}}></div>{{/let}}
      </template>
    },
  'a class with modify(), positional': () =>
    class extends Host {
      <template>
        {{state.other}}<div {{Modify state.arg}}></div>
      </template>
    },
  'a class with modify(), named': () =>
    class extends Host {
      <template>
        {{state.other}}<div {{Modify n=state.arg}}></div>
      </template>
    },
  'a class with modify(), curried positional': () =>
    class extends Host {
      <template>
        {{state.other}}{{#let (modifier Modify state.arg) as |show|}}<div {{show}}></div>{{/let}}
      </template>
    },
  'a template string: a value in scope, positional': () =>
    setComponentTemplate(
      precompileTemplate('{{state.other}}<div {{Show state.arg}}></div>', {
        strictMode: true,
        scope: () => ({ state, Show }),
      }),
      class extends Host {}
    ),
  'a template string: a value in scope, named': () =>
    setComponentTemplate(
      precompileTemplate('{{state.other}}<div {{Show n=state.arg}}></div>', {
        strictMode: true,
        scope: () => ({ state, Show }),
      }),
      class extends Host {}
    ),
  'a template string: a value in scope, curried positional': () =>
    setComponentTemplate(
      precompileTemplate(
        '{{state.other}}{{#let (modifier Show state.arg) as |show|}}<div {{show}}></div>{{/let}}',
        { strictMode: true, scope: () => ({ state, Show }) }
      ),
      class extends Host {}
    ),
  'a template string: a value in scope, curried named': () =>
    setComponentTemplate(
      precompileTemplate(
        '{{state.other}}{{#let (modifier Show n=state.arg) as |show|}}<div {{show}}></div>{{/let}}',
        { strictMode: true, scope: () => ({ state, Show }) }
      ),
      class extends Host {}
    ),
  'a template string: this, written by the constructor, named': () =>
    setComponentTemplate(
      precompileTemplate('{{state.other}}<div {{Show n=this.written}}></div>', {
        strictMode: true,
        scope: () => ({ state, Show }),
      }),
      class extends Host {}
    ),
};

module('Custom modifier manager: an argument that changes', function (hooks) {
  // Registered before the rendering setup, so it runs after its teardown.
  hooks.afterEach(function (assert) {
    assert.deepEqual(
      counts,
      { created: 1, installed: 1, updated: 2, destroyed: 1 },
      'the modifier is destroyed with the render'
    );
  });

  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    counts = { created: 0, installed: 0, updated: 0, destroyed: 0 };
    host = null;
    state.reset();
  });

  for (let [title, make] of Object.entries(CASES)) {
    test(title, async function (assert) {
      let seen = () => ({
        ...counts,
        value: this.element.querySelector('[data-value]').getAttribute('data-value'),
      });

      await render(make());
      assert.deepEqual(
        seen(),
        { created: 1, installed: 1, updated: 0, destroyed: 0, value: 'a' },
        'installed'
      );

      change('b');
      await settled();
      assert.deepEqual(
        seen(),
        { created: 1, installed: 1, updated: 1, destroyed: 0, value: 'b' },
        'updated when the argument changes'
      );

      state.other++;
      await settled();
      assert.deepEqual(
        seen(),
        { created: 1, installed: 1, updated: 1, destroyed: 0, value: 'b' },
        'not updated when something else changes'
      );

      change('c');
      await settled();
      assert.deepEqual(
        seen(),
        { created: 1, installed: 1, updated: 2, destroyed: 0, value: 'c' },
        'updated again'
      );
    });
  }
});
