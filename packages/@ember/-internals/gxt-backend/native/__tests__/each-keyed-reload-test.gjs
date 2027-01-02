// gxt NATIVE layer: a list keyed by a property of its items (`key="id"`) that
// gets new objects with the same keys, as a data reload gives it. The rows are
// kept, since their keys are in the list, and they render the new objects:
// the same elements, so an input in a row keeps the focus.
import { tracked } from '@glimmer/tracking';
import { fn } from '@ember/helper';
import { on } from '@ember/modifier';
import { run } from '@ember/runloop';
import { setupNativeRendering, textOf } from './-helpers';

const { module, test } = QUnit;

class Store {
  @tracked people;
  constructor(people) {
    this.people = people;
  }
}

module('gxt-native | a keyed list gets new objects with the same keys', function (hooks) {
  setupNativeRendering(hooks);

  hooks.beforeEach(function () {
    this.find = (selector) => this.element.querySelector(selector);
    this.rows = () => [...this.element.querySelectorAll('li')].map((row) => textOf(row));
  });

  test('the rows are the same elements with the content of the new objects, and an input keeps the focus', function (assert) {
    let store = new Store([
      { id: 1, name: 'Tom' },
      { id: 2, name: 'Yehuda' },
    ]);
    let picked = [];
    let pick = (person) => picked.push(person.name);
    let Name = <template><b>{{@person.name}}</b></template>;
    this.render(
      <template>
        <ul>
          {{#each @store.people key="id" as |person index|}}
            <li id="person-{{person.id}}">
              <input value={{person.name}} />
              <span>{{index}}: {{person.name}}</span>
              <Name @person={{person}} />
              {{#if person.admin}}<i>admin</i>{{/if}}
              <button type="button" {{on "click" (fn pick person)}}>pick</button>
            </li>
          {{/each}}
        </ul>
      </template>,
      { store }
    );
    assert.deepEqual(this.rows(), ['0: Tom Tom pick', '1: Yehuda Yehuda pick']);

    let row = this.find('#person-1');
    let field = this.find('#person-1 input');
    let name = this.find('#person-1 b');
    field.focus();
    assert.strictEqual(document.activeElement, field, 'the input has the focus');

    run(
      () =>
        (store.people = [
          { id: 2, name: 'Yehuda K.', admin: true },
          { id: 1, name: 'Thomas' },
          { id: 3, name: 'Godfrey' },
        ])
    );
    assert.deepEqual(this.rows(), [
      '0: Yehuda K. Yehuda K. admin pick',
      '1: Thomas Thomas pick',
      '2: Godfrey Godfrey pick',
    ]);
    assert.strictEqual(this.find('#person-1'), row, 'the row is the same element');
    assert.strictEqual(this.find('#person-1 input'), field, 'its input is the same element');
    assert.strictEqual(this.find('#person-1 b'), name, "its component's element is the same");
    assert.strictEqual(field.value, 'Thomas', 'the input has the new value');
    assert.strictEqual(document.activeElement, field, 'the input kept the focus');

    run(() => this.find('#person-1 button').click());
    assert.deepEqual(picked, ['Thomas'], 'the handler gets the new object');

    run(() => (store.people = [{ id: 1, name: 'Tom' }]));
    assert.deepEqual(this.rows(), ['0: Tom Tom pick']);
    assert.strictEqual(this.find('#person-1'), row, 'the row is still the same element');
    assert.strictEqual(document.activeElement, field, 'the input still has the focus');
  });

  test('the same objects again render nothing again', function (assert) {
    let tom = { id: 1, name: 'Tom' };
    let reads = 0;
    let person = {
      id: 2,
      get name() {
        reads++;
        return 'Yehuda';
      },
    };
    let store = new Store([tom, person]);
    this.render(
      <template>
        <ul>
          {{#each @store.people key="id" as |person|}}
            <li>{{person.name}}</li>
          {{/each}}
        </ul>
      </template>,
      { store }
    );
    assert.deepEqual(this.rows(), ['Tom', 'Yehuda']);
    let before = reads;
    let rows = [...this.element.querySelectorAll('li')];

    run(() => (store.people = [tom, person]));
    assert.deepEqual(
      [...this.element.querySelectorAll('li')],
      rows,
      'the rows are the same elements'
    );
    assert.strictEqual(
      reads,
      before,
      'the name of a row whose object is the same is not read again'
    );
  });
});
