import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';
import { trackedArray } from '@ember/reactive/collections';

class Person {
  @tracked name;

  constructor(name) {
    this.name = name;
  }
}

/**
 * Nothing in these templates binds `name` or `ring`
 * outside of a `{{#let}}` block.
 * They are `undefined`, so a block param that
 * leaked out of its block would show up in the text.
 */
let name;
let ring;

module('Syntax test: {{#let as}}', function (hooks) {
  setupRenderingTest(hooks);

  test('it renders the block if `undefined` is passed as an argument', async function (assert) {
    class FooState {
      @tracked foo = {};
    }

    let state = new FooState();

    await render(
      <template>
        {{#let state.foo.bar.baz as |thing|}}
          value: "{{thing}}"
        {{/let}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('value: ""');

    state.foo = { bar: { baz: 'Here!' } };
    await settled();

    assert.dom().hasText('value: "Here!"');

    state.foo = {};
    await settled();

    assert.dom().hasText('value: ""');
  });

  test('it renders the block if arguments are falsey', async function (assert) {
    class CondState {
      @tracked cond1 = false;
      @tracked cond2;
    }

    let state = new CondState();

    await render(
      <template>
        {{! eslint-disable-next-line no-unused-vars }}
        {{#let state.cond1 state.cond2 as |cond|}}
          value: "{{state.cond1}}"
        {{/let}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('value: "false"');

    state.cond1 = '';
    await settled();

    assert.dom().hasText('value: ""');

    state.cond1 = 0;
    await settled();

    assert.dom().hasText('value: "0"');
  });

  test('it yields multiple arguments in order', async function (assert) {
    class ArgsState {
      @tracked foo = 'Señor Engineer';
      @tracked bar = '';
      @tracked baz = { name: 'Dale' };
    }

    let state = new ArgsState();

    /**
     * The block stays on one line,
     * because the double space in the text matters.
     */
    await render(
      <template>
        {{#let state.foo state.bar state.baz.name as |a b c|}}{{a}} {{b}} {{c}}{{/let}}
      </template>
    );

    await assert.stableRender('Señor Engineer  Dale');

    state.bar = 'Tom';
    await settled();

    assert.dom().hasText('Señor Engineer Tom Dale');
  });

  test('can access alias and original scope', async function (assert) {
    class ScopeState {
      @tracked title = 'Señor Engineer';
      @tracked person = new Person('Tom Dale');
    }

    let state = new ScopeState();

    await render(
      <template>
        {{#let state.person as |tom|}}
          {{state.title}}:
          {{tom.name}}
        {{/let}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('Señor Engineer: Tom Dale');

    state.person.name = 'Yehuda Katz';
    state.title = 'Principal Engineer';
    await settled();

    assert.dom().hasText('Principal Engineer: Yehuda Katz');

    state.person = new Person('Tom Dale');
    state.title = 'Señor Engineer';
    await settled();

    assert.dom().hasText('Señor Engineer: Tom Dale');
  });

  test('the scoped variable is not available outside the {{#let}} block.', async function (assert) {
    class OtherState {
      @tracked other = 'Yehuda';
      @tracked name;
    }

    let state = new OtherState();

    await render(
      <template>{{name}}-{{#let state.other as |name|}}{{name}}{{/let}}-{{name}}</template>
    );

    await assert.stableRender();
    assert.dom().hasText('-Yehuda-');

    state.other = 'Chad';
    await settled();

    assert.dom().hasText('-Chad-');

    state.name = 'Tom';
    await settled();

    assert.dom().hasText('-Chad-');

    state.other = 'Yehuda';
    await settled();

    assert.dom().hasText('-Yehuda-');
  });

  test('can access alias of an array', async function (assert) {
    class ArrayState {
      @tracked arrayThing = trackedArray(['Hello', ' ', 'world']);
    }

    let state = new ArrayState();

    await render(
      <template>
        {{#let state.arrayThing as |words|}}
          {{#each words as |word|}}{{word}}{{/each}}
        {{/let}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('Hello world');

    let array = state.arrayThing;
    array.splice(0, 1, 'Goodbye');
    array.splice(1, 1);
    array.splice(1, 0, ', ');
    array.push('!');
    await settled();

    assert.dom().hasText('Goodbye, world!');

    state.arrayThing = ['Hello', ' ', 'world'];
    await settled();

    assert.dom().hasText('Hello world');
  });

  test('`attrs` can be used as a block param [GH#14678]', async function (assert) {
    class Hash {
      @tracked foo = 'foo';
    }

    let hash = new Hash();

    await render(
      <template>
        {{#let hash as |attrs|}}
          [{{hash.foo}}-{{attrs.foo}}]
        {{/let}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('[foo-foo]');

    hash.foo = 'FOO';
    await settled();

    assert.dom().hasText('[FOO-FOO]');

    hash.foo = 'foo';
    await settled();

    assert.dom().hasText('[foo-foo]');
  });
});

module('Syntax test: Multiple {{#let as}} helpers', function (hooks) {
  setupRenderingTest(hooks);

  test('re-using the same variable with different {{#let}} blocks does not override each other', async function (assert) {
    class PeopleState {
      @tracked admin = new Person('Tom Dale');
      @tracked user = new Person('Yehuda Katz');
    }

    let state = new PeopleState();

    await render(
      <template>
        Admin:
        {{#let state.admin as |person|}}
          {{person.name}}
        {{/let}}
        User:
        {{#let state.user as |person|}}
          {{person.name}}
        {{/let}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('Admin: Tom Dale User: Yehuda Katz');

    state.admin.name = 'Godfrey Chan';
    state.user.name = 'Stefan Penner';
    await settled();

    assert.dom().hasText('Admin: Godfrey Chan User: Stefan Penner');

    state.admin = new Person('Tom Dale');
    state.user = new Person('Yehuda Katz');
    await settled();

    assert.dom().hasText('Admin: Tom Dale User: Yehuda Katz');
  });

  test('the scoped variable is not available outside the {{#let}} block', async function (assert) {
    class RingState {
      @tracked first = 'Limbo';
      @tracked fifth = 'Wrath';
      @tracked ninth = 'Treachery';
    }

    let state = new RingState();

    await render(
      <template>
        {{ring}}-
        {{~#let state.first as |ring|~}}
          {{ring}}-
          {{~#let state.fifth as |ring|~}}
            {{ring}}-
            {{~#let state.ninth as |ring|~}}
              {{ring}}-
            {{~/let~}}
            {{ring}}-
          {{~/let~}}
          {{ring}}-
        {{~/let~}}
        {{ring}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('-Limbo-Wrath-Treachery-Wrath-Limbo-');

    state.fifth = 'D';
    await settled();

    assert.dom().hasText('-Limbo-D-Treachery-D-Limbo-');

    state.first = 'I';
    state.ninth = 'K';
    await settled();

    assert.dom().hasText('-I-D-K-D-I-');

    state.first = 'Limbo';
    state.fifth = 'Wrath';
    state.ninth = 'Treachery';
    await settled();

    assert.dom().hasText('-Limbo-Wrath-Treachery-Wrath-Limbo-');
  });

  test('it should support {{#let name as |foo|}}, then {{#let foo as |bar|}}', async function (assert) {
    class NameState {
      @tracked name = 'caterpillar';
    }

    let state = new NameState();

    await render(
      <template>
        {{#let state.name as |foo|}}
          {{#let foo as |bar|}}
            {{bar}}
          {{/let}}
        {{/let}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('caterpillar');

    state.name = 'butterfly';
    await settled();

    assert.dom().hasText('butterfly');

    state.name = 'caterpillar';
    await settled();

    assert.dom().hasText('caterpillar');
  });

  test('updating the context should update the alias', async function (assert) {
    let state = new Person('Los Pivots');

    await render(
      <template>
        {{#let state as |person|}}
          {{person.name}}
        {{/let}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('Los Pivots');

    state.name = "l'Pivots";
    await settled();

    assert.dom().hasText("l'Pivots");

    state.name = 'Los Pivots';
    await settled();

    assert.dom().hasText('Los Pivots');
  });

  test('nested {{#let}} blocks should have access to root context', async function (assert) {
    class CommitterState {
      @tracked name = 'ebryn';
      @tracked committer1 = new Person('trek');
      @tracked committer2 = new Person('machty');
    }

    let state = new CommitterState();

    await render(
      <template>
        {{name}}
        {{~#let state.committer1.name as |name|~}}
          [{{name}}
          {{~#let state.committer2.name as |name|~}}
            [{{name}}]
          {{~/let~}}
          {{name}}]
        {{~/let~}}
        {{name}}
        {{~#let state.committer2.name as |name|~}}
          [{{name}}
          {{~#let state.committer1.name as |name|~}}
            [{{name}}]
          {{~/let~}}
          {{name}}]
        {{~/let~}}
        {{name}}
      </template>
    );

    await assert.stableRender();
    assert.dom().hasText('[trek[machty]trek][machty[trek]machty]');

    state.name = 'chancancode';
    await settled();

    assert.dom().hasText('[trek[machty]trek][machty[trek]machty]');

    state.committer1 = new Person('krisselden');
    await settled();

    assert.dom().hasText('[krisselden[machty]krisselden][machty[krisselden]machty]');

    state.committer1.name = 'wycats';
    state.committer2 = new Person('rwjblue');
    await settled();

    assert.dom().hasText('[wycats[rwjblue]wycats][rwjblue[wycats]rwjblue]');

    state.name = 'ebryn';
    state.committer1 = new Person('trek');
    state.committer2 = new Person('machty');
    await settled();

    assert.dom().hasText('[trek[machty]trek][machty[trek]machty]');
  });
});
