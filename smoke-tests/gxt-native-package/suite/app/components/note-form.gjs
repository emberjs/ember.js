import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { service } from '@ember/service';
import { Input, Textarea } from '@ember/component';
import { on } from '@ember/modifier';

export default class NoteForm extends Component {
  @service notes;
  @tracked draft = '';
  @tracked details = '';
  @tracked urgent = false;

  get preview() {
    const note = this.details ? `${this.draft}: ${this.details}` : this.draft;
    return this.urgent ? `${note} (urgent)` : note;
  }

  save = () => {
    this.notes.add(this.preview);
    this.draft = '';
    this.details = '';
    this.urgent = false;
  };

  <template>
    <Input data-test-draft @value={{this.draft}} @enter={{this.save}} />
    <Textarea data-test-details @value={{this.details}} />
    <label>
      <Input data-test-urgent @type='checkbox' @checked={{this.urgent}} />
      Urgent
    </label>
    <p data-test-preview>{{this.preview}}</p>
    <button type='button' data-test-save {{on 'click' this.save}}>Save</button>
  </template>
}
