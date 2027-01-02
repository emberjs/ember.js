import Service from '@ember/service';
import { tracked } from '@glimmer/tracking';

export default class NotesService extends Service {
  @tracked all = [];

  // The notes arrive a moment later, as they would from a server.
  async load() {
    await new Promise((resolve) => setTimeout(resolve, 20));
    this.all = ['Buy milk'];
  }

  add(note) {
    this.all = [...this.all, note];
  }
}
