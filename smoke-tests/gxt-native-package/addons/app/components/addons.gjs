import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import BasicDropdown from 'ember-basic-dropdown/components/basic-dropdown';
import ContentEditable from 'ember-content-editable/components/content-editable';
import { add } from 'ember-math-helpers';
import { modifier } from 'ember-modifier';
import Portal from 'ember-stargate/components/portal';
import style from 'ember-style-modifier';
import { eq } from 'ember-truth-helpers';
import { TrackedArray } from 'tracked-built-ins';

// ember-modifier: the page has the class while the element is in it.
const pageClass = modifier((element, [name]) => {
  document.body.classList.add(name);
  return () => document.body.classList.remove(name);
});

export default class Addons extends Component {
  // tracked-built-ins: the template follows what the array holds.
  items = new TrackedArray(['one']);
  @tracked note = 'A note';

  addItem = () => {
    this.items.push(`item ${this.items.length + 1}`);
  };

  setNote = (note) => {
    this.note = note;
  };

  <template>
    <section data-test-addons {{pageClass 'has-addons'}}>
      <button type='button' data-test-add-item {{on 'click' this.addItem}}>Add an item</button>
      {{! ember-style-modifier, ember-truth-helpers }}
      <ul data-test-items {{style color=(if (eq this.items.length 1) 'green' 'blue')}}>
        {{#each this.items as |item|}}
          <li>{{item}}</li>
        {{/each}}
      </ul>
      {{! ember-math-helpers }}
      <p data-test-sum>{{add this.items.length 10}}</p>
      {{! ember-basic-dropdown: the content renders into <BasicDropdownWormhole /> }}
      <BasicDropdown as |dropdown|>
        <dropdown.Trigger data-test-trigger>Menu</dropdown.Trigger>
        <dropdown.Content data-test-content>{{this.items.length}} in the menu</dropdown.Content>
      </BasicDropdown>
      {{! ember-content-editable: its template finds its modifier by name }}
      <ContentEditable @value={{this.note}} @onChange={{this.setNote}} data-test-note />
      <p data-test-note-length>{{this.note.length}}</p>
      {{! ember-stargate: the block renders into <PortalTarget @name="footer" /> }}
      <Portal @target='footer'>
        <p data-test-portal>{{this.items.length}} in the footer</p>
      </Portal>
    </section>
  </template>
}
