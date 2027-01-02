import Route from '@ember/routing/route';
import { service } from '@ember/service';

export default class NotesRoute extends Route {
  @service notes;

  async model() {
    await this.notes.load();
    return this.notes;
  }
}
