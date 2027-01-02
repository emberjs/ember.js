/* global and, or, not, eq -- the strict-mode keyword helpers these templates use without an import */
// gxt NATIVE layer: Ember's built-in `<Input>` and `<Textarea>`
// (native/input.ts, native/textarea.ts): the classic classes with the
// templates of native/templates/, and arguments that write back to the
// property they come from (native/settable-arguments.ts).
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { Input, Textarea } from '@ember/component';
import Helper, { helper } from '@ember/component/helper';
import { concat, get } from '@ember/helper';
import { on } from '@ember/modifier';
import { renderComponent } from '@ember/renderer';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | <Input> and <Textarea>', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    this.find = (selector) => this.element.querySelector(selector);
    // What a user does: the element gets the text, then the event.
    this.type = (selector, text, event = 'input') => {
      let element = this.find(selector);
      run(() => {
        element.value = text;
        element.dispatchEvent(new Event(event, { bubbles: true }));
      });
    };
    this.key = (selector, key) => {
      let event = new Event('keyup', { bubbles: true });
      event.key = key;
      run(() => this.find(selector).dispatchEvent(event));
    };
    this.values = (selectors) => selectors.map((selector) => this.find(selector).value);
    // What a render shows when the host hooks and the helper manager are the
    // ones native/install.ts registers: only metal's `_getProp` asks
    // `unknownProperty`, only Ember's `toBool` takes an empty array as false,
    // and the helper manager calls the function.
    this.afterATrace = () => {
      let into = document.createElement('div');
      let object = { unknownProperty: (key) => `unknown ${key}` };
      let shout = (text) => text.toUpperCase();
      let result;
      run(() => {
        result = renderComponent(
          <template>{{@object.anything}} {{if @list "full" "empty"}} {{shout "ok"}}</template>,
          { owner: this.owner, into, args: { object, list: [] } }
        );
      });
      let text = into.textContent.trim();
      run(() => result.destroy());
      return text;
    };
    this.HOOKS_IN_PLACE = 'unknown anything empty OK';
  });

  test('<Input> renders a text field with the default id and classes', function (assert) {
    this.render(<template><Input /></template>);
    let input = this.find('input');
    assert.strictEqual(input.getAttribute('type'), 'text');
    assert.strictEqual(input.className, 'ember-text-field ember-view');
    assert.ok(/^ember\d+$/.test(input.id), `a generated id (${input.id})`);
    assert.strictEqual(this.element.querySelectorAll('input').length, 1);
  });

  test('the attributes of the invocation are on the element', function (assert) {
    class State {
      @tracked placeholder = 'Name';
      @tracked disabled = false;
    }
    let state = new State();
    this.render(
      <template>
        <Input
          @value="x"
          id="name"
          class="wide"
          name="first"
          placeholder={{state.placeholder}}
          disabled={{state.disabled}}
          data-test-name
        />
      </template>
    );
    let input = this.find('input');
    assert.strictEqual(input.id, 'name', 'the id of the invocation replaces the default');
    assert.strictEqual(input.className, 'ember-text-field ember-view wide', 'classes are added');
    assert.strictEqual(input.getAttribute('name'), 'first');
    assert.strictEqual(input.getAttribute('placeholder'), 'Name');
    assert.true(input.hasAttribute('data-test-name'));
    assert.false(input.disabled);

    run(() => {
      state.placeholder = 'Full name';
      state.disabled = true;
    });
    assert.strictEqual(input.getAttribute('placeholder'), 'Full name');
    assert.true(input.disabled);
    assert.strictEqual(this.find('input'), input, 'the same element');
  });

  test('@type sets the type, and one that the browser does not know is text', function (assert) {
    class State {
      @tracked type = 'password';
    }
    let state = new State();
    this.render(<template><Input @type={{state.type}} /></template>);
    assert.strictEqual(this.find('input').getAttribute('type'), 'password');
    run(() => (state.type = 'email'));
    assert.strictEqual(this.find('input').getAttribute('type'), 'email');
    run(() => (state.type = 'not-a-type'));
    assert.strictEqual(this.find('input').getAttribute('type'), 'text');
  });

  test('@value of a property: the field follows the property, and typing sets it', function (assert) {
    let form;
    class Form extends Component {
      @tracked name = 'Zoey';
      constructor(owner, args) {
        super(owner, args);
        form = this;
      }
      <template>
        <Input @value={{this.name}} />
        <p>{{this.name}}</p>
      </template>
    }
    this.render(Form);
    let input = this.find('input');
    assert.strictEqual(input.value, 'Zoey');

    this.type('input', 'Tomster');
    assert.strictEqual(form.name, 'Tomster', 'typing sets the property');
    assert.strictEqual(this.find('p').textContent, 'Tomster', 'what reads the property follows');
    assert.strictEqual(input.value, 'Tomster');

    this.type('input', 'Tomster!', 'change');
    assert.strictEqual(form.name, 'Tomster!', 'so does a change event');

    run(() => (form.name = 'Yehuda'));
    assert.strictEqual(input.value, 'Yehuda', 'the field follows the property');
    assert.strictEqual(this.find('input'), input, 'the same element');
  });

  test('@value of a nested path sets the property the path ends in', function (assert) {
    class Person {
      @tracked name = 'Zoey';
    }
    class State {
      @tracked person = new Person();
    }
    let state = new State();
    let first = state.person;
    this.render(<template><Input @value={{@state.person.name}} /></template>, { state });
    assert.strictEqual(this.find('input').value, 'Zoey');

    this.type('input', 'Tomster');
    assert.strictEqual(first.name, 'Tomster');

    let second = new Person();
    run(() => (state.person = second));
    assert.strictEqual(this.find('input').value, 'Zoey', 'the field follows the new object');

    this.type('input', 'Yehuda');
    assert.strictEqual(second.name, 'Yehuda', 'typing sets the property of the new object');
    assert.strictEqual(first.name, 'Tomster', 'and not the one of the old object');
  });

  test('@value of a path whose object is missing writes nothing', function (assert) {
    class State {
      @tracked person = null;
    }
    let state = new State();
    this.render(<template><Input @value={{@state.person.name}} /></template>, { state });
    assert.strictEqual(this.find('input').value, '');

    this.type('input', 'Tomster');
    assert.strictEqual(state.person, null, 'the object the path goes through is not set');
    assert.strictEqual(this.find('input').value, 'Tomster', 'the field keeps what was typed');
  });

  test('@value of a property that is undefined sets it', function (assert) {
    class State {
      @tracked name;
    }
    let state = new State();
    this.render(<template><Input @value={{@state.name}} /></template>, { state });
    assert.strictEqual(this.find('input').value, '');

    this.type('input', 'Tomster');
    assert.strictEqual(state.name, 'Tomster');
  });

  test('@value of an untracked property sets it, and what reads it follows', function (assert) {
    let state = { name: 'Zoey' };
    this.render(
      <template>
        <Input @value={{@state.name}} />
        <p>{{@state.name}}</p>
      </template>,
      { state }
    );
    this.type('input', 'Tomster');
    assert.strictEqual(state.name, 'Tomster');
    assert.strictEqual(this.find('p').textContent, 'Tomster');
  });

  test('@value handed on by a component sets the property of that component’s caller', function (assert) {
    let form;
    class Field extends Component {
      get length() {
        // The component reads its argument before the field does.
        return String(this.args.value).length;
      }
      <template>
        <label>{{@label}} ({{this.length}})</label>
        <Input @value={{@value}} />
      </template>
    }
    class Form extends Component {
      @tracked name = 'Zoey';
      constructor(owner, args) {
        super(owner, args);
        form = this;
      }
      <template><Field @label="Name" @value={{this.name}} /></template>
    }
    this.render(Form);
    assert.strictEqual(this.find('input').value, 'Zoey');
    assert.strictEqual(this.find('label').textContent, 'Name (4)');

    this.type('input', 'Tomster');
    assert.strictEqual(form.name, 'Tomster');
    assert.strictEqual(this.find('label').textContent, 'Name (7)');

    run(() => (form.name = 'Yehuda'));
    assert.strictEqual(this.find('input').value, 'Yehuda');
  });

  test('@value handed on by a template-only component sets the property of its caller', function (assert) {
    class State {
      @tracked name = 'Zoey';
    }
    let state = new State();
    let Field = <template><Input @value={{@value}} /></template>;
    this.render(<template><Field @value={{@state.name}} /></template>, { state });

    this.type('input', 'Tomster');
    assert.strictEqual(state.name, 'Tomster');
  });

  test('@value of a row of a list sets the property of that row', function (assert) {
    class Row {
      @tracked text;
      constructor(text) {
        this.text = text;
      }
    }
    let rows = [new Row('one'), new Row('two')];
    this.render(
      <template>
        {{#each rows as |row|}}<Input @value={{row.text}} />{{/each}}
      </template>
    );
    let inputs = this.element.querySelectorAll('input');
    assert.deepEqual(
      [...inputs].map((input) => input.value),
      ['one', 'two']
    );
    run(() => {
      inputs[1].value = 'three';
      inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.deepEqual(
      rows.map((row) => row.text),
      ['one', 'three']
    );
  });

  test('@value of a path that starts at a variable of the template’s scope is not written', function (assert) {
    // The compiler reads such a path as plain JavaScript (`state.name`), not
    // through the property read that shows where a write goes.
    class State {
      @tracked name = 'Zoey';
    }
    let state = new State();
    this.render(<template><Input @value={{state.name}} /></template>);
    assert.strictEqual(this.find('input').value, 'Zoey');

    this.type('input', 'Tomster');
    assert.strictEqual(state.name, 'Zoey', 'the property is not set');
    assert.strictEqual(this.find('input').value, 'Tomster', 'the field keeps what was typed');

    run(() => (state.name = 'Yehuda'));
    assert.strictEqual(this.find('input').value, 'Yehuda', 'and follows the property');
  });

  test('@value that is the result of a helper is not written, and the field follows it', function (assert) {
    class State {
      @tracked name = 'zoey';
    }
    let state = new State();
    let upper = (text) => text.toUpperCase();
    this.render(<template><Input @value={{upper @state.name}} /></template>, { state });
    assert.strictEqual(this.find('input').value, 'ZOEY');

    this.type('input', 'Tomster');
    assert.strictEqual(state.name, 'zoey', 'the property is not set');
    assert.strictEqual(this.find('input').value, 'Tomster', 'the field keeps what was typed');

    run(() => (state.name = 'yehuda'));
    assert.strictEqual(this.find('input').value, 'YEHUDA', 'and follows a new result');
  });

  // Glimmer's reference for each of the following is not updatable. Typing
  // sets no property; the field keeps what was typed until the argument
  // changes.
  test('@value of an inline if or unless is not written, whatever the condition reads', function (assert) {
    class State {
      @tracked cond = true;
      @tracked a = 'a';
      @tracked b = 'b';
    }
    let state = new State();
    let fields = ['.read', '.constant', '.unless', '.no-else'];
    this.render(
      <template>
        <Input class="read" @value={{if @state.cond @state.a @state.b}} />
        <Input class="constant" @value={{if true @state.a @state.b}} />
        <Input class="unless" @value={{unless @state.cond @state.b @state.a}} />
        <Input class="no-else" @value={{if @state.cond @state.a}} />
      </template>,
      { state }
    );
    assert.deepEqual(this.values(fields), ['a', 'a', 'a', 'a']);

    for (let field of fields) this.type(field, `typed ${field}`);
    assert.deepEqual([state.a, state.b], ['a', 'b'], 'no property is set');
    assert.deepEqual(
      this.values(fields),
      fields.map((field) => `typed ${field}`),
      'the fields keep what was typed'
    );

    run(() => (state.a = 'A'));
    assert.deepEqual(this.values(fields), ['A', 'A', 'A', 'A'], 'and follow the argument');
  });

  test('@value of `or` and `and` is not written', function (assert) {
    class State {
      @tracked draft = '';
      @tracked name = 'name';
      @tracked fallback = 'fallback';
    }
    let state = new State();
    let fields = ['.second', '.first', '.constant', '.and'];
    this.render(
      <template>
        <Input class="second" @value={{or @state.draft @state.fallback}} />
        <Input class="first" @value={{or @state.name @state.fallback}} />
        <Input class="constant" @value={{or false @state.fallback}} />
        <Input class="and" @value={{and true @state.fallback}} />
      </template>,
      { state }
    );
    assert.deepEqual(this.values(fields), ['fallback', 'name', 'fallback', 'fallback']);

    for (let field of fields) this.type(field, `typed ${field}`);
    assert.deepEqual(
      [state.draft, state.name, state.fallback],
      ['', 'name', 'fallback'],
      'no property is set'
    );
    assert.deepEqual(
      this.values(fields),
      fields.map((field) => `typed ${field}`),
      'the fields keep what was typed'
    );

    run(() => (state.fallback = 'other'));
    assert.deepEqual(this.values(fields), ['other', 'typed .first', 'other', 'other']);
  });

  test('@value of a helper that returns one of its arguments is not written', function (assert) {
    class State {
      @tracked draft = '';
      @tracked name = 'name';
      @tracked fallback = 'fallback';
    }
    let state = new State();
    let either = (a, b) => a || b;
    let eitherOf = helper(([a, b]) => a || b);
    let identity = (value) => value;
    class Same extends Helper {
      compute([value]) {
        return value;
      }
    }
    let fields = ['.either', '.either-of', '.identity', '.same', '.nested'];
    this.render(
      <template>
        <Input class="either" @value={{either @state.draft @state.fallback}} />
        <Input class="either-of" @value={{eitherOf @state.draft @state.fallback}} />
        <Input class="identity" @value={{identity @state.name}} />
        <Input class="same" @value={{Same @state.name}} />
        <Input class="nested" @value={{identity (identity @state.name)}} />
      </template>,
      { state }
    );
    assert.deepEqual(this.values(fields), ['fallback', 'fallback', 'name', 'name', 'name']);

    for (let field of fields) this.type(field, `typed ${field}`);
    assert.deepEqual(
      [state.draft, state.name, state.fallback],
      ['', 'name', 'fallback'],
      'no property is set'
    );
    assert.deepEqual(
      this.values(fields),
      fields.map((field) => `typed ${field}`),
      'the fields keep what was typed'
    );

    run(() => {
      state.name = 'other name';
      state.fallback = 'other';
    });
    assert.deepEqual(
      this.values(fields),
      ['other', 'other', 'other name', 'other name', 'other name'],
      'and follow the argument'
    );
  });

  test('@value of `concat` and of a quoted attribute with one `{{…}}` is not written', function (assert) {
    class State {
      @tracked name = 'name';
    }
    let state = new State();
    let fields = ['.concat', '.quoted', '.handed-on'];
    let Field = <template><Input class="handed-on" @value="{{@value}}" /></template>;
    this.render(
      <template>
        <Input class="concat" @value={{concat @state.name}} />
        <Input class="quoted" @value="{{@state.name}}" />
        <Field @value={{@state.name}} />
      </template>,
      { state }
    );
    assert.deepEqual(this.values(fields), ['name', 'name', 'name']);

    for (let field of fields) this.type(field, `typed ${field}`);
    assert.strictEqual(state.name, 'name', 'the property is not set');
    assert.deepEqual(
      this.values(fields),
      fields.map((field) => `typed ${field}`),
      'the fields keep what was typed'
    );

    run(() => (state.name = 'other'));
    assert.deepEqual(this.values(fields), ['other', 'other', 'other'], 'and follow the argument');
  });

  test('@checked of `eq` and `not` is not written', function (assert) {
    class State {
      @tracked done = true;
      @tracked open = false;
    }
    let state = new State();
    this.render(
      <template>
        <Input class="eq" @type="checkbox" @checked={{eq @state.done true}} />
        <Input class="not" @type="checkbox" @checked={{not @state.open}} />
      </template>,
      { state }
    );
    assert.true(this.find('.eq').checked);
    assert.true(this.find('.not').checked);

    run(() => this.find('.eq').click());
    run(() => this.find('.not').click());
    assert.deepEqual([state.done, state.open], [true, false], 'no property is set');
    assert.false(this.find('.eq').checked, 'the checkbox keeps the click');
    assert.false(this.find('.not').checked);

    run(() => {
      state.done = false;
      state.open = true;
    });
    run(() => {
      state.done = true;
      state.open = false;
    });
    assert.true(this.find('.eq').checked, 'and follows the argument');
    assert.true(this.find('.not').checked);
  });

  test('@value of `this.args.value` is not written', function (assert) {
    class State {
      @tracked name = 'name';
    }
    let state = new State();
    class Field extends Component {
      <template><Input @value={{this.args.value}} /></template>
    }
    this.render(<template><Field @value={{@state.name}} /></template>, { state });
    assert.strictEqual(this.find('input').value, 'name');

    this.type('input', 'typed');
    assert.strictEqual(state.name, 'name', 'the property is not set');
    assert.strictEqual(this.find('input').value, 'typed', 'the field keeps what was typed');

    run(() => (state.name = 'other'));
    assert.strictEqual(this.find('input').value, 'other', 'and follows the argument');
  });

  // Glimmer's reference for `(get object key)` writes the key of the object.
  test('@value of `get` sets the key of the object, also a path', function (assert) {
    class Person {
      @tracked name = 'Zoey';
      @tracked address = { city: 'Portland' };
    }
    class State {
      @tracked person = new Person();
      @tracked key = 'name';
      @tracked shown = true;
    }
    let state = new State();
    this.render(
      <template>
        <Input class="key" @value={{get @state.person @state.key}} />
        <Input class="path" @value={{get @state.person "address.city"}} />
        <Input class="inside" @value={{if @state.shown (get @state.person "name")}} />
      </template>,
      { state }
    );
    assert.deepEqual(this.values(['.key', '.path', '.inside']), ['Zoey', 'Portland', 'Zoey']);

    this.type('.key', 'Tomster');
    assert.strictEqual(state.person.name, 'Tomster', 'the key of the object is set');

    this.type('.path', 'Boston');
    assert.strictEqual(state.person.address.city, 'Boston', 'a path is set');

    this.type('.inside', 'typed');
    assert.strictEqual(state.person.name, 'Tomster', '`get` inside an `if` is not written');
    assert.strictEqual(this.find('.inside').value, 'typed');
  });

  test('@value of a path whose object a helper returned sets the property of that object', function (assert) {
    class Person {
      @tracked name;
      constructor(name) {
        this.name = name;
      }
    }
    let people = [new Person('Zoey'), new Person('Tomster')];
    let pick = (list, index) => list[index];
    this.render(
      <template>
        {{#let (pick @people 1) as |person|}}<Input @value={{person.name}} />{{/let}}
      </template>,
      { people }
    );
    assert.strictEqual(this.find('input').value, 'Tomster');

    this.type('input', 'Yehuda');
    assert.deepEqual(
      people.map((person) => person.name),
      ['Zoey', 'Yehuda']
    );
  });

  test('a getter that throws while it is traced leaves the hooks of the build in place', function (assert) {
    class State {
      @tracked name = 'Zoey';
      get broken() {
        throw new Error('thrown by the property');
      }
    }
    let state = new State();
    let explode = () => {
      throw new Error('thrown by the helper');
    };
    assert.strictEqual(this.afterATrace(), this.HOOKS_IN_PLACE, 'before any trace');

    assert.throws(
      () => this.render(<template><Input @value={{explode @state.name}} /></template>, { state }),
      /thrown by the helper/
    );
    this.element.innerHTML = '';
    assert.strictEqual(this.afterATrace(), this.HOOKS_IN_PLACE, 'after a helper threw');

    assert.throws(
      () => this.render(<template><Input @value={{@state.broken}} /></template>, { state }),
      /thrown by the property/
    );
    this.element.innerHTML = '';
    assert.strictEqual(this.afterATrace(), this.HOOKS_IN_PLACE, 'after a property threw');

    this.render(<template><Input @value={{@state.name}} /></template>, { state });
    this.type('input', 'Tomster');
    assert.strictEqual(state.name, 'Tomster', 'a field rendered afterwards writes');
  });

  test('a field created while the argument of another field is traced has its own trace', function (assert) {
    class State {
      @tracked outer = 'outer';
      @tracked inner = 'inner';
    }
    let state = new State();
    let owner = this.owner;
    let into = document.createElement('div');
    let results = [];
    // The helper runs for the first time when the outer field's argument is
    // traced, and renders a field then.
    let rendersAField = (value) => {
      if (results.length === 0) {
        results.push(
          renderComponent(<template><Input @value={{@state.inner}} /></template>, {
            owner,
            into,
            args: { state },
          })
        );
      }
      return value;
    };
    this.render(
      <template>
        <Input class="outer" @value={{rendersAField @state.outer}} />
        <Input class="after" @value={{@state.outer}} />
      </template>,
      { state }
    );
    assert.strictEqual(results.length, 1, 'the helper rendered a field');
    assert.strictEqual(this.afterATrace(), this.HOOKS_IN_PLACE);

    let inner = into.querySelector('input');
    assert.strictEqual(inner.value, 'inner');
    run(() => {
      inner.value = 'typed inner';
      inner.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.strictEqual(state.inner, 'typed inner', 'the field the helper rendered writes');

    this.type('.outer', 'typed outer');
    assert.strictEqual(state.outer, 'outer', 'the field whose argument is the helper does not');

    this.type('.after', 'typed after');
    assert.strictEqual(state.outer, 'typed after', 'a field rendered after it writes');
    assert.strictEqual(this.afterATrace(), this.HOOKS_IN_PLACE);

    run(() => results.forEach((result) => result.destroy()));
  });

  test('@value that is a literal: the field keeps what was typed', function (assert) {
    this.render(<template><Input @value="first" /></template>);
    assert.strictEqual(this.find('input').value, 'first');
    this.type('input', 'second');
    assert.strictEqual(this.find('input').value, 'second');
  });

  test('a checkbox follows @checked, and a click sets the property', function (assert) {
    class State {
      @tracked done = false;
    }
    let state = new State();
    this.render(<template><Input @type="checkbox" @checked={{@state.done}} /></template>, {
      state,
    });
    let input = this.find('input');
    assert.strictEqual(input.getAttribute('type'), 'checkbox');
    assert.strictEqual(input.className, 'ember-checkbox ember-view');
    assert.false(input.checked);

    run(() => input.click());
    assert.true(state.done, 'a click sets the property');
    assert.true(input.checked);

    run(() => input.click());
    assert.false(state.done);

    run(() => (state.done = true));
    assert.true(input.checked, 'the checkbox follows the property');
  });

  test('@enter, @insert-newline and @escape-press get the value and the event', function (assert) {
    let calls = [];
    let record = (name) => (value, event) => calls.push([name, value, event instanceof Event]);
    let enter = record('enter');
    let newline = record('insert-newline');
    let escape = record('escape-press');
    this.render(
      <template>
        <Input @value="text" @enter={{enter}} @insert-newline={{newline}} @escape-press={{escape}} />
      </template>
    );
    this.key('input', 'Enter');
    this.key('input', 'Escape');
    this.key('input', 'a');
    assert.deepEqual(calls, [
      ['enter', 'text', true],
      ['insert-newline', 'text', true],
      ['escape-press', 'text', true],
    ]);
  });

  test('a modifier of the invocation is on the element', function (assert) {
    let seen = [];
    let blur = (event) => seen.push(event.type);
    this.render(<template><Input {{on "blur" blur}} /></template>);
    run(() => this.find('input').dispatchEvent(new Event('blur')));
    assert.deepEqual(seen, ['blur']);
  });

  test('<Textarea> follows @value, and typing sets the property', function (assert) {
    class State {
      @tracked text = 'first';
    }
    let state = new State();
    this.render(
      <template><Textarea @value={{@state.text}} rows="3" class="notes" id="notes" /></template>,
      { state }
    );
    let textarea = this.find('textarea');
    assert.strictEqual(textarea.value, 'first');
    assert.strictEqual(textarea.className, 'ember-text-area ember-view notes');
    assert.strictEqual(textarea.id, 'notes');
    assert.strictEqual(textarea.getAttribute('rows'), '3');

    this.type('textarea', 'second');
    assert.strictEqual(state.text, 'second');

    run(() => (state.text = 'third'));
    assert.strictEqual(textarea.value, 'third');
    assert.strictEqual(this.find('textarea'), textarea, 'the same element');
  });

  test('two fields are two components with their own ids', function (assert) {
    this.render(
      <template>
        <Input @value="a" /><Input @value="b" /><Textarea @value="c" />
      </template>
    );
    let ids = [...this.element.querySelectorAll('input, textarea')].map((element) => element.id);
    assert.strictEqual(new Set(ids).size, 3, ids.join(', '));
  });

  test('the Inspector sees the component, its arguments and its instance', function (assert) {
    this.render(<template><Input @type="text" @value="first" /></template>);
    let nodes = [];
    let collect = (list) => {
      for (let node of list) {
        nodes.push(node);
        collect(node.children);
      }
    };
    collect(this.owner.lookup('renderer:-dom').debugRenderTree.capture());
    let node = nodes.find((candidate) => candidate.name === 'Input');
    assert.ok(node, `a node named Input (${nodes.map((candidate) => candidate.name).join(', ')})`);
    assert.strictEqual(node.type, 'component');
    assert.deepEqual({ ...node.args.named }, { type: 'text', value: 'first' });
    assert.ok(/^<Input:ember\d+>$/.test(String(node.instance)), String(node.instance));
    assert.deepEqual(
      node.children.map((child) => [child.type, child.name, child.args.positional[0]]),
      [
        ['modifier', 'on', 'change'],
        ['modifier', 'on', 'input'],
        ['modifier', 'on', 'keyup'],
        ['modifier', 'on', 'paste'],
        ['modifier', 'on', 'cut'],
      ]
    );
  });

  test('a positional argument is refused', function (assert) {
    assert.throws(
      () => this.render(<template>{{Input "x"}}</template>),
      /The Input component does not take any positional arguments/
    );
  });
});
