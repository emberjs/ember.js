/* global fn, EventTarget -- `fn` is a keyword these templates use without an import, as `mut`, `readonly` and `unbound` are */
// gxt NATIVE layer: the keywords `mut`, `readonly` and `unbound`
// (native/keywords.ts) in templates compiled at build time, with the keyword
// `fn` (keywords-fn-test.gjs has the `fn` of `@ember/helper`). Nothing
// registers the keywords by name: the gxt compiler lowers them to the helpers
// (NATIVE_FLAGS.EMBER_KEYWORDS), and the compiled module imports them. Where
// `(mut path)` writes is what native/settable-arguments.ts finds.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { Input } from '@ember/component';
import { concat, get, hash } from '@ember/helper';
import { on } from '@ember/modifier';
import { get as getProperty } from '@ember/object';
import { DEBUG } from '@glimmer/env';
import { run } from '@ember/runloop';
import { setupNativeRendering, textOf } from './-helpers';

const { module, test } = QUnit;

const NOT_A_PATH = /You can only pass a path to mut/;

// A variable of the module's scope.
class Settings {
  @tracked theme = 'light';
  @tracked nested = { size: 1 };
}
const settings = new Settings();

module('gxt-native | keywords: mut', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    this.find = (selector) => this.element.querySelector(selector);
    this.click = (selector) => run(() => this.find(selector).click());
    this.text = (selector) => this.find(selector).textContent.trim();
    // The ids of the elements that addEventListener / removeEventListener
    // was called on for `type` while `callback` runs.
    this.listeners = (type, callback) => {
      let calls = { added: [], removed: [] };
      let { addEventListener, removeEventListener } = EventTarget.prototype;
      EventTarget.prototype.addEventListener = function (name, ...rest) {
        if (name === type && this.id) calls.added.push(this.id);
        return addEventListener.call(this, name, ...rest);
      };
      EventTarget.prototype.removeEventListener = function (name, ...rest) {
        if (name === type && this.id) calls.removed.push(this.id);
        return removeEventListener.call(this, name, ...rest);
      };
      try {
        callback();
      } finally {
        EventTarget.prototype.addEventListener = addEventListener;
        EventTarget.prototype.removeEventListener = removeEventListener;
      }
      return calls;
    };
  });

  test('(fn (mut this.path) value) sets the property, and what reads it follows', function (assert) {
    let panel;
    class Panel extends Component {
      @tracked isOpen = false;
      constructor(owner, args) {
        super(owner, args);
        panel = this;
      }
      <template>
        <button id="open" type="button" {{on "click" (fn (mut this.isOpen) true)}}>open</button>
        <button id="close" type="button" {{on "click" (fn (mut this.isOpen) false)}}>close</button>
        <p>{{if this.isOpen "open" "closed"}}</p>
      </template>
    }
    this.render(Panel);
    assert.strictEqual(this.text('p'), 'closed');

    this.click('#open');
    assert.true(panel.isOpen, 'the value of `fn`, not the event');
    assert.strictEqual(this.text('p'), 'open');

    this.click('#close');
    assert.false(panel.isOpen);
    assert.strictEqual(this.text('p'), 'closed');

    run(() => (panel.isOpen = true));
    assert.strictEqual(this.text('p'), 'open');
    this.click('#close');
    assert.false(panel.isOpen, 'it sets the property again after the property was set elsewhere');
  });

  test('(fn (mut this.path)) without a value sets what it is called with', function (assert) {
    let form;
    let pick = (path, callback) => (event) => callback(getProperty(event, path));
    class Field extends Component {
      <template>
        <button type="button" {{on "click" (fn @onChange "from the child")}}>change</button>
      </template>
    }
    class Form extends Component {
      @tracked value = 'initial';
      @tracked name = '';
      constructor(owner, args) {
        super(owner, args);
        form = this;
      }
      <template>
        <Field @onChange={{fn (mut this.value)}} />
        <input {{on "input" (pick "target.value" (fn (mut this.name)))}} />
        <p>{{this.value}}/{{this.name}}</p>
      </template>
    }
    this.render(Form);
    assert.strictEqual(this.text('p'), 'initial/');

    this.click('button');
    assert.strictEqual(form.value, 'from the child', 'a component calls the function it was given');
    assert.strictEqual(this.text('p'), 'from the child/');

    run(() => {
      let input = this.find('input');
      input.value = 'Zoey';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.strictEqual(form.name, 'Zoey', 'a helper calls it with a value of the event');
    assert.strictEqual(this.text('p'), 'from the child/Zoey');
  });

  test('a nested path sets its last key, also on a plain object and through a setter', function (assert) {
    let page;
    class Page extends Component {
      // a plain object: `set` notifies what read `person.address.city`
      person = { address: { city: 'Portland' } };
      @tracked stored = 'a';
      writes = [];
      get letter() {
        return this.stored;
      }
      set letter(value) {
        this.writes.push(value);
        this.stored = value;
      }
      constructor(owner, args) {
        super(owner, args);
        page = this;
      }
      <template>
        <button id="city" type="button" {{on "click" (fn (mut this.person.address.city) "Salem")}}>
          city
        </button>
        <button id="letter" type="button" {{on "click" (fn (mut this.letter) "b")}}>letter</button>
        <p>{{this.person.address.city}}/{{this.letter}}</p>
      </template>
    }
    this.render(Page);
    assert.strictEqual(this.text('p'), 'Portland/a');

    let address = page.person.address;
    this.click('#city');
    assert.strictEqual(page.person.address, address, 'the objects on the path are the same');
    assert.strictEqual(address.city, 'Salem');
    assert.strictEqual(this.text('p'), 'Salem/a');

    this.click('#letter');
    assert.deepEqual(page.writes, ['b'], 'the setter ran once');
    assert.strictEqual(this.text('p'), 'Salem/b');
  });

  test('a path of a block parameter sets the property of that item', function (assert) {
    class Todo {
      @tracked done = false;
      constructor(title) {
        this.title = title;
      }
    }
    let todos = [new Todo('one'), new Todo('two'), new Todo('three')];
    this.render(
      <template>
        <ul>
          {{#each @todos as |todo index|}}
            <li>
              <button id="todo-{{index}}" type="button" {{on "click" (fn (mut todo.done) true)}}>
                {{todo.title}}
              </button>
              {{if todo.done "done" "open"}}
            </li>
          {{/each}}
        </ul>
        {{#let (get @todos 2) as |last|}}
          <button id="last" type="button" {{on "click" (fn (mut last.title) "3")}}>last</button>
        {{/let}}
      </template>,
      { todos }
    );
    this.click('#todo-1');
    assert.deepEqual(
      todos.map((todo) => todo.done),
      [false, true, false]
    );
    assert.strictEqual(textOf(this.find('ul')), 'one open two done three open');

    this.click('#last');
    assert.deepEqual(
      todos.map((todo) => todo.title),
      ['one', 'two', '3'],
      'a path of a let binding'
    );
  });

  test('a path that starts at a variable of the JavaScript scope sets the property', function (assert) {
    class State {
      @tracked name = 'Zoey';
    }
    let state = new State();
    run(() => {
      settings.theme = 'light';
      settings.nested = { size: 1 };
    });
    this.render(
      <template>
        <button id="name" type="button" {{on "click" (fn (mut state.name) "Tomster")}}>name</button>
        <button id="theme" type="button" {{on "click" (fn (mut settings.theme) "dark")}}>
          theme
        </button>
        <button id="size" type="button" {{on "click" (fn (mut settings.nested.size) 2)}}>
          size
        </button>
        <p>{{state.name}}/{{settings.theme}}</p>
      </template>
    );
    assert.strictEqual(this.text('p'), 'Zoey/light');

    this.click('#name');
    assert.strictEqual(state.name, 'Tomster', 'a variable of the enclosing function');
    this.click('#theme');
    assert.strictEqual(settings.theme, 'dark', 'a variable of the module');
    assert.strictEqual(this.text('p'), 'Tomster/dark');

    let nested = settings.nested;
    this.click('#size');
    assert.strictEqual(settings.nested, nested, 'the object on the path is the same');
    assert.strictEqual(nested.size, 2, 'a nested path');
  });

  test('(get object key) is a path, with the key it has when the function is called', function (assert) {
    class State {
      @tracked key = 'apple';
      source = { apple: 'green', banana: 'yellow' };
    }
    let state = new State();
    this.render(
      <template>
        <button type="button" {{on "click" (fn (mut (get @state.source @state.key)) "ripe")}}>
          ripen
        </button>
      </template>,
      { state }
    );
    this.click('button');
    assert.deepEqual(state.source, { apple: 'ripe', banana: 'yellow' });

    run(() => (state.key = 'banana'));
    this.click('button');
    assert.deepEqual(state.source, { apple: 'ripe', banana: 'ripe' });
  });

  test('(mut path) passed as an argument is the value, and the component sets it with (fn (mut @arg))', function (assert) {
    let parent, child;
    class Child extends Component {
      constructor(owner, args) {
        super(owner, args);
        child = this;
      }
      <template>
        <span>{{@value}}</span>
        <button id="set" type="button" {{on "click" (fn (mut @value) "from the child")}}>set</button>
      </template>
    }
    // hands its argument on
    let Middle = <template><Child @value={{@value}} /></template>;
    class Parent extends Component {
      @tracked name = 'Zoey';
      constructor(owner, args) {
        super(owner, args);
        parent = this;
      }
      <template><Middle @value={{mut this.name}} /><p>{{this.name}}</p></template>
    }
    this.render(Parent);
    assert.strictEqual(this.text('span'), 'Zoey', 'the argument renders as the value');
    assert.strictEqual(child.args.value, 'Zoey', 'and is the value for the component');

    run(() => (parent.name = 'Tomster'));
    assert.strictEqual(this.text('span'), 'Tomster', 'the argument follows the property');

    this.click('#set');
    assert.strictEqual(parent.name, 'from the child');
    assert.strictEqual(this.text('p'), 'from the child');
    assert.strictEqual(this.text('span'), 'from the child');
  });

  test('(mut @arg) sets the property a path argument comes from, and a member of an argument', function (assert) {
    class State {
      @tracked name = 'Zoey';
      person = { nick: 'Z' };
    }
    let state = new State();
    let Child = <template>
      <button id="name" type="button" {{on "click" (fn (mut @name) "Tomster")}}>name</button>
      <button id="nick" type="button" {{on "click" (fn (mut @person.nick) "T")}}>nick</button>
      <p>{{@name}}/{{@person.nick}}</p>
    </template>;
    this.render(<template><Child @name={{@state.name}} @person={{@state.person}} /></template>, {
      state,
    });
    assert.strictEqual(this.text('p'), 'Zoey/Z');

    this.click('#name');
    assert.strictEqual(state.name, 'Tomster', "Glimmer's reference of a path argument is the path");
    this.click('#nick');
    assert.strictEqual(state.person.nick, 'T');
    assert.strictEqual(this.text('p'), 'Tomster/T');
  });

  test('<Input @value={{mut path}}> shows the value and writes what is typed', function (assert) {
    class State {
      @tracked name = 'Zoey';
      source = { banana: 'yellow' };
    }
    let state = new State();
    this.render(
      <template>
        <Input id="name" @value={{mut @state.name}} />
        <Input id="banana" @value={{mut (get @state.source "banana")}} />
      </template>,
      { state }
    );
    let type = (selector, text) => {
      let input = this.find(selector);
      run(() => {
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    assert.strictEqual(this.find('#name').value, 'Zoey');
    assert.strictEqual(this.find('#banana').value, 'yellow');

    type('#name', 'Tomster');
    assert.strictEqual(state.name, 'Tomster');
    type('#banana', 'brown');
    assert.strictEqual(state.source.banana, 'brown');

    run(() => (state.name = 'Yehuda'));
    assert.strictEqual(this.find('#name').value, 'Yehuda', 'the field follows the property');
  });

  test('the function of (fn (mut path) value) is the same for every render: one listener', function (assert) {
    let counter;
    class Counter extends Component {
      @tracked count = 0;
      @tracked label = 'a';
      constructor(owner, args) {
        super(owner, args);
        counter = this;
      }
      <template>
        <button id="keyword" type="button" {{on "click" (fn (mut this.count) 1)}}>
          {{this.label}}
        </button>
        <p>{{this.count}}</p>
      </template>
    }
    let rendered = this.listeners('click', () => this.render(Counter));
    assert.deepEqual(rendered, { added: ['keyword'], removed: [] }, 'one listener');

    let updated = this.listeners('click', () => {
      this.click('#keyword');
      run(() => (counter.label = 'b'));
      run(() => (counter.count = 7));
      run(() => (counter.label = 'c'));
      this.click('#keyword');
    });
    assert.deepEqual(updated, { added: [], removed: [] }, 'no listener is added or removed');
    assert.strictEqual(counter.count, 1);
    assert.strictEqual(this.text('p'), '1');
  });

  test('a path through an object that is missing sets nothing', function (assert) {
    let page;
    class Page extends Component {
      @tracked person = null;
      constructor(owner, args) {
        super(owner, args);
        page = this;
      }
      <template>
        <button type="button" {{on "click" (fn (mut this.person.name) "Zoey")}}>name</button>
        <p>{{this.person.name}}</p>
      </template>
    }
    this.render(Page);
    this.click('button');
    assert.strictEqual(page.person, null, 'nothing is created on the path');

    run(() => (page.person = { name: 'Tomster' }));
    this.click('button');
    assert.strictEqual(page.person.name, 'Zoey', 'the path leads to an object now');
    assert.strictEqual(this.text('p'), 'Zoey');
  });

  if (DEBUG) {
    test('what is not a path is refused, and nothing is set', function (assert) {
      class State {
        @tracked first = 'first';
        @tracked second = 'second';
        @tracked chosen = true;
      }
      let state = new State();
      let identity = (value) => value;
      let unchanged = (label) => {
        this.element.innerHTML = '';
        assert.deepEqual([state.first, state.second], ['first', 'second'], label);
      };

      assert.throws(
        () =>
          this.render(
            <template>
              <button type="button" {{on "click" (fn (mut "first") "x")}}>x</button>
            </template>,
            { state }
          ),
        NOT_A_PATH,
        'a literal'
      );
      unchanged('a literal');

      assert.throws(
        () =>
          this.render(
            <template>
              <button type="button" {{on "click" (fn (mut (identity @state.first)) "x")}}>x</button>
            </template>,
            { state }
          ),
        NOT_A_PATH,
        'the result of a helper'
      );
      unchanged('the result of a helper');

      assert.throws(
        () =>
          this.render(
            <template>
              <button
                type="button"
                {{on "click" (fn (mut (if @state.chosen @state.first @state.second)) "x")}}
              >x</button>
            </template>,
            { state }
          ),
        NOT_A_PATH,
        'one of two paths'
      );
      unchanged('one of two paths');

      assert.throws(
        () =>
          this.render(
            <template>
              <button type="button" {{on "click" (fn (mut (concat @state.first "!")) "x")}}>x</button>
            </template>,
            { state }
          ),
        NOT_A_PATH,
        'a string made of a path'
      );
      unchanged('a string made of a path');

      assert.throws(
        () =>
          this.render(
            <template>
              {{#each @list as |item|}}
                <button type="button" {{on "click" (fn (mut item) "x")}}>x</button>
              {{/each}}
            </template>,
            { list: ['first'] }
          ),
        NOT_A_PATH,
        'a block parameter itself'
      );
      unchanged('a block parameter itself');

      // as a value
      let Show = <template>{{@value}}</template>;
      assert.throws(
        () => this.render(<template><Show @value={{mut (identity @state.first)}} /></template>, { state }),
        NOT_A_PATH,
        'the result of a helper, read as a value'
      );
      unchanged('the result of a helper, read as a value');
    });
  }

  if (DEBUG) {
    test('(mut @arg) of an argument that is no path is refused, and nothing is set', function (assert) {
      class State {
        @tracked name = 'Zoey';
      }
      let state = new State();
      let identity = (value) => value;
      let Child = <template>
        <button type="button" {{on "click" (fn (mut @value) "from the child")}}>set</button>
      </template>;

      assert.throws(
        () => this.render(<template><Child @value={{readonly @state.name}} /></template>, { state }),
        NOT_A_PATH,
        'a readonly argument'
      );
      this.element.innerHTML = '';
      assert.throws(
        () => this.render(<template><Child @value={{identity @state.name}} /></template>, { state }),
        NOT_A_PATH,
        'the result of a helper'
      );
      this.element.innerHTML = '';
      assert.throws(
        () => this.render(<template><Child @value="Zoey" /></template>, { state }),
        NOT_A_PATH,
        'a literal'
      );
      assert.strictEqual(state.name, 'Zoey');
    });
  }
});

module('gxt-native | keywords: readonly', function (hooks) {
  setupNativeRendering(hooks);

  test('(readonly path) is the value, and follows the property', function (assert) {
    class State {
      @tracked name = 'Zoey';
    }
    let state = new State();
    let Show = <template><span>{{@value}}</span></template>;
    this.render(
      <template>
        <Show @value={{readonly @state.name}} />
        <p>{{readonly @state.name}}</p>
        <i title={{readonly @state.name}}></i>
      </template>,
      { state }
    );
    let read = () => [
      this.element.querySelector('span').textContent,
      this.element.querySelector('p').textContent,
      this.element.querySelector('i').getAttribute('title'),
    ];
    assert.deepEqual(read(), ['Zoey', 'Zoey', 'Zoey']);
    run(() => (state.name = 'Tomster'));
    assert.deepEqual(read(), ['Tomster', 'Tomster', 'Tomster']);
  });

  test('<Input @value={{readonly path}}> shows the value and does not write what is typed', function (assert) {
    class State {
      @tracked name = 'Zoey';
    }
    let state = new State();
    this.render(<template><Input @value={{readonly @state.name}} /></template>, { state });
    let input = this.element.querySelector('input');
    assert.strictEqual(input.value, 'Zoey');

    run(() => {
      input.value = 'Tomster';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    assert.strictEqual(state.name, 'Zoey', 'the property is not set');

    run(() => (state.name = 'Yehuda'));
    assert.strictEqual(input.value, 'Yehuda', 'the field follows the property');
  });
});

module('gxt-native | keywords: unbound', function (hooks) {
  setupNativeRendering(hooks);

  test('(unbound path) is the value as it is first read', function (assert) {
    class State {
      @tracked name = 'Zoey';
      @tracked shown = true;
    }
    let state = new State();
    let calls = 0;
    let shout = (text) => {
      calls++;
      return text.toUpperCase();
    };
    this.render(
      <template>
        <p id="bound">{{@state.name}}</p>
        <p id="content">{{unbound @state.name}}</p>
        <p id="attribute" title="{{unbound @state.name}}!"></p>
        <p id="helper">{{unbound (shout @state.name)}}</p>
        <p id="condition">{{if (unbound @state.shown) "shown" "hidden"}}</p>
        {{#let (unbound (hash name=@state.name)) as |person|}}<p id="hash">{{person.name}}</p>{{/let}}
        {{#if @state.shown}}<p id="block">{{unbound @state.name}}</p>{{/if}}
      </template>,
      { state }
    );
    let read = () => ({
      bound: this.element.querySelector('#bound').textContent,
      content: this.element.querySelector('#content').textContent,
      attribute: this.element.querySelector('#attribute').getAttribute('title'),
      helper: this.element.querySelector('#helper').textContent,
      condition: this.element.querySelector('#condition').textContent,
      hash: this.element.querySelector('#hash').textContent,
      block: this.element.querySelector('#block')?.textContent ?? null,
    });
    let first = {
      bound: 'Zoey',
      content: 'Zoey',
      attribute: 'Zoey!',
      helper: 'ZOEY',
      condition: 'shown',
      hash: 'Zoey',
      block: 'Zoey',
    };
    assert.deepEqual(read(), first);
    assert.strictEqual(calls, 1);

    run(() => (state.name = 'Tomster'));
    assert.deepEqual(read(), { ...first, bound: 'Tomster' }, 'only the bound read follows');
    assert.strictEqual(calls, 1, 'the helper is not called again');

    run(() => (state.shown = false));
    assert.deepEqual(read(), { ...first, bound: 'Tomster', block: null });
    run(() => (state.shown = true));
    assert.deepEqual(
      read(),
      { ...first, bound: 'Tomster', block: 'Tomster' },
      'a block that is rendered again reads the value again'
    );
  });

  if (DEBUG) {
    test('unbound takes one argument', function (assert) {
      assert.throws(
        () => this.render(<template>{{unbound @first @second}}</template>, { first: 1, second: 2 }),
        /unbound helper cannot be called with multiple params or hash params/
      );
      this.element.innerHTML = '';
      assert.throws(
        () => this.render(<template>{{unbound @first option=true}}</template>, { first: 1 }),
        /unbound helper cannot be called with multiple params or hash params/
      );
    });
  }
});
