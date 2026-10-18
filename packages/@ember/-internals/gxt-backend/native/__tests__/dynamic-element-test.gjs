// gxt NATIVE layer: the block of a dynamic element — `(element …)`, as the
// wrapper component of an addon writes it (the trigger and the content of
// ember-basic-dropdown). The block is rendered once: a change of a value it
// read while it rendered (the condition of an `{{#if}}`, what a component
// read while it was constructed) updates what reads the value and creates
// nothing a second time. A change of the tag name renders the element and its
// block again and destroys the earlier render, as Glimmer renders the new
// definition the helper returns.
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { element } from '@ember/helper';
import { on } from '@ember/modifier';
import { run } from '@ember/runloop';
import { setupNativeRendering } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | dynamic element', function (hooks) {
  setupNativeRendering(hooks);

  // The text of an element, without the white space of the templates.
  function textOf(element) {
    return element.textContent.replace(/\s+/g, '');
  }

  // A component that records its instances (`made`) and the destroyed ones.
  function recorded(made, destroyed) {
    return class Recorded extends Component {
      label = this.args.name;
      constructor(owner, args) {
        super(owner, args);
        made.push(this);
      }
      willDestroy() {
        destroyed.push(this);
      }
      <template>
        <i>{{@name}}</i>
      </template>
    };
  }

  // Reads its argument while it is constructed, and in its template.
  class Reader extends Component {
    first = this.args.value.n;
    <template>
      <b>{{this.first}}/{{@value.n}}</b>
    </template>
  }

  // ember-basic-dropdown's shape: the tag name is a getter of the component.
  class Wrapper extends Component {
    get tag() {
      return this.args.htmlTag ?? 'section';
    }
    <template>
      {{#let (element this.tag) as |Tag|}}
        <Tag class='wrapper' ...attributes>{{yield}}</Tag>
      {{/let}}
    </template>
  }

  test('a value that a component of the block read in its constructor changes: the block is rendered once', function (assert) {
    let host;
    let made = [];
    let destroyed = [];
    let Sibling = recorded(made, destroyed);
    let Literal = <template>
      {{#let (element 'section') as |Tag|}}<Tag class='wrapper'>{{yield}}</Tag>{{/let}}
    </template>;
    class Host extends Component {
      @tracked value = { n: 0 };
      constructor(owner, args) {
        super(owner, args);
        host = this;
      }
      <template>
        <Literal><Sibling @name='s' /><Reader @value={{this.value}} /></Literal>
      </template>
    }
    this.render(Host);
    assert.strictEqual(textOf(this.element), 's0/0');
    let wrapper = this.element.querySelector('section.wrapper');

    run(() => (host.value = { n: 1 }));
    run(() => (host.value = { n: 2 }));

    assert.strictEqual(textOf(this.element), 's0/2', 'the template follows the argument');
    assert.strictEqual(made.length, 1, 'the block is rendered once');
    assert.deepEqual(destroyed, [], 'and nothing of it is destroyed');
    assert.strictEqual(this.element.querySelector('section.wrapper'), wrapper, 'the element stays');
    assert.strictEqual(this.element.querySelectorAll('i').length, 1);

    run(() => this.result.destroy());
    this.result = null;

    assert.strictEqual(destroyed.length, 1, 'the component is destroyed once, with the render');
    assert.strictEqual(destroyed[0], made[0]);
    assert.strictEqual(this.element.querySelector('section'), null, 'DOM removed');
    assert.strictEqual(textOf(this.element), '');
  });

  test('the condition of an {{#if}} in the block changes: the block is rendered once', function (assert) {
    let host;
    let made = [];
    let destroyed = [];
    let Sibling = recorded(made, destroyed);
    class Host extends Component {
      @tracked value = { n: 0 };
      constructor(owner, args) {
        super(owner, args);
        host = this;
      }
      <template>
        <Wrapper><Sibling @name='s' />{{#if this.value.n}}<b>yes</b>{{else}}<b
            >no</b>{{/if}}</Wrapper>
      </template>
    }
    this.render(Host);
    assert.strictEqual(textOf(this.element), 'sno');
    let wrapper = this.element.querySelector('section.wrapper');

    run(() => (host.value = { n: 1 }));
    assert.strictEqual(textOf(this.element), 'syes');
    run(() => (host.value = { n: 0 }));
    assert.strictEqual(textOf(this.element), 'sno');

    assert.strictEqual(made.length, 1, 'the block is rendered once');
    assert.deepEqual(destroyed, []);
    assert.strictEqual(this.element.querySelector('section.wrapper'), wrapper, 'the element stays');
    assert.strictEqual(this.element.querySelectorAll('b').length, 1);
  });

  test('an element definition passed as an argument: its block is rendered once', function (assert) {
    let host;
    let made = [];
    let destroyed = [];
    let Sibling = recorded(made, destroyed);
    let Tagged = <template>
      {{#let @tag as |Tag|}}<Tag class='wrapper'>{{yield}}</Tag>{{/let}}
    </template>;
    class Host extends Component {
      @tracked value = { n: 0 };
      constructor(owner, args) {
        super(owner, args);
        host = this;
      }
      <template>
        <Tagged @tag={{element 'section'}}>
          <Sibling @name='s' /><Reader @value={{this.value}} />
        </Tagged>
      </template>
    }
    this.render(Host);
    assert.strictEqual(textOf(this.element), 's0/0');

    run(() => (host.value = { n: 1 }));
    run(() => (host.value = { n: 2 }));

    assert.strictEqual(textOf(this.element), 's0/2');
    assert.strictEqual(made.length, 1, 'the block is rendered once');
    assert.deepEqual(destroyed, []);
    assert.strictEqual(this.element.querySelectorAll('section.wrapper i').length, 1);
  });

  test('a change of the tag name renders the block again and destroys the earlier render', function (assert) {
    let host;
    let made = [];
    let destroyed = [];
    let Sibling = recorded(made, destroyed);
    class Host extends Component {
      @tracked tag = 'section';
      @tracked shown = true;
      @tracked clicks = 0;
      constructor(owner, args) {
        super(owner, args);
        host = this;
      }
      click = () => {
        this.clicks++;
      };
      <template>
        <Wrapper @htmlTag={{this.tag}} data-clicks={{this.clicks}} {{on 'click' this.click}}>
          <Sibling @name='a' />{{#if this.shown}}<Sibling @name='b' />{{/if}}
        </Wrapper>
      </template>
    }
    this.render(Host);
    let section = this.element.querySelector('section.wrapper');
    assert.strictEqual(textOf(section), 'ab');
    assert.strictEqual(made.length, 2);

    run(() => section.click());
    assert.strictEqual(section.getAttribute('data-clicks'), '1', 'attribute and modifier applied');

    let first = [...made];
    run(() => (host.tag = 'article'));

    let article = this.element.querySelector('article.wrapper');
    assert.strictEqual(this.element.querySelector('section'), null, 'the old element is removed');
    assert.strictEqual(textOf(article), 'ab', 'the block is rendered in the new element');
    assert.strictEqual(this.element.querySelectorAll('i').length, 2);
    assert.strictEqual(made.length, 4, 'with new components');
    assert.strictEqual(
      destroyed.length,
      2,
      'and the components of the earlier render are destroyed'
    );
    assert.true(first.every((component) => destroyed.includes(component)));
    assert.strictEqual(
      article.getAttribute('data-clicks'),
      '1',
      'the attributes are on the new element'
    );

    run(() => article.click());
    assert.strictEqual(article.getAttribute('data-clicks'), '2', 'and so is the modifier');
    run(() => section.click());
    assert.strictEqual(host.clicks, 2, 'the modifier of the old element is torn down');

    // Nothing of the earlier render is left to follow a value it read.
    run(() => (host.shown = false));
    assert.strictEqual(textOf(article), 'a');
    assert.strictEqual(destroyed.length, 3);
    run(() => (host.shown = true));
    assert.strictEqual(textOf(article), 'ab');
    assert.strictEqual(made.length, 5);

    // The same name again: nothing is rendered.
    run(() => (host.tag = 'article'));
    assert.strictEqual(this.element.querySelector('article.wrapper'), article);
    assert.strictEqual(made.length, 5);

    run(() => this.result.destroy());
    this.result = null;

    assert.strictEqual(destroyed.length, 5, 'every component is destroyed once');
    assert.strictEqual(new Set(destroyed).size, 5);
    assert.strictEqual(textOf(this.element), '');
  });

  test('the modifiers and the bindings of the elements in the block go with the old element', function (assert) {
    let host;
    class Host extends Component {
      @tracked tag = 'section';
      @tracked label = 'a';
      clicks = 0;
      constructor(owner, args) {
        super(owner, args);
        host = this;
      }
      click = () => {
        this.clicks++;
      };
      <template>
        <Wrapper @htmlTag={{this.tag}}><button
            type='button'
            {{on 'click' this.click}}
          >{{this.label}}</button></Wrapper>
      </template>
    }
    this.render(Host);
    let first = this.element.querySelector('section.wrapper button');
    assert.strictEqual(textOf(this.element), 'a');
    run(() => first.click());
    assert.strictEqual(host.clicks, 1, 'the modifier is installed');

    run(() => (host.tag = 'article'));

    let second = this.element.querySelector('article.wrapper button');
    assert.strictEqual(textOf(this.element), 'a');
    assert.notStrictEqual(second, first, 'the block is rendered again');
    assert.strictEqual(this.element.querySelectorAll('button').length, 1);
    run(() => first.click());
    assert.strictEqual(host.clicks, 1, 'the modifier of the old block is torn down');
    run(() => second.click());
    assert.strictEqual(host.clicks, 2, 'the modifier of the new block is installed');

    run(() => (host.label = 'b'));
    assert.strictEqual(textOf(this.element), 'b');
    assert.strictEqual(first.textContent, 'a', 'the old block is not updated');
  });

  test('nested dynamic elements', function (assert) {
    let host;
    let made = [];
    let destroyed = [];
    let Sibling = recorded(made, destroyed);
    class Host extends Component {
      @tracked outer = 'section';
      @tracked inner = 'p';
      @tracked value = { n: 0 };
      constructor(owner, args) {
        super(owner, args);
        host = this;
      }
      <template>
        <Wrapper @htmlTag={{this.outer}}>
          <Sibling @name='o' />
          <Wrapper @htmlTag={{this.inner}}>
            <Sibling @name='i' /><Reader @value={{this.value}} />
          </Wrapper>
        </Wrapper>
      </template>
    }
    this.render(Host);
    assert.strictEqual(textOf(this.element.querySelector('section.wrapper > p.wrapper')), 'i0/0');
    assert.strictEqual(made.length, 2);

    run(() => (host.value = { n: 1 }));
    assert.strictEqual(textOf(this.element.querySelector('section.wrapper > p.wrapper')), 'i0/1');
    assert.strictEqual(
      made.length,
      2,
      'a value read in the inner block: nothing is rendered again'
    );
    assert.deepEqual(destroyed, []);

    run(() => (host.inner = 'div'));
    assert.strictEqual(textOf(this.element.querySelector('section.wrapper > div.wrapper')), 'i1/1');
    assert.strictEqual(this.element.querySelector('p'), null);
    assert.deepEqual(names(made), ['o', 'i', 'i'], 'the inner tag name: the inner block only');
    assert.deepEqual(names(destroyed), ['i']);

    run(() => (host.outer = 'article'));
    assert.strictEqual(textOf(this.element.querySelector('article.wrapper > div.wrapper')), 'i1/1');
    assert.strictEqual(this.element.querySelector('section'), null);
    assert.strictEqual(this.element.querySelectorAll('i').length, 2);
    assert.deepEqual(
      names(made).sort(),
      ['i', 'i', 'i', 'o', 'o'],
      'the outer tag name: both blocks'
    );
    assert.deepEqual(names(destroyed).sort(), ['i', 'i', 'o']);

    run(() => this.result.destroy());
    this.result = null;

    assert.strictEqual(destroyed.length, 5, 'every component is destroyed once');
    assert.strictEqual(new Set(destroyed).size, 5);
  });

  function names(components) {
    return components.map((component) => component.label);
  }
});
