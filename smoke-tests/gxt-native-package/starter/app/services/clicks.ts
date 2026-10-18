import Service from '@ember/service';
import { tracked } from '@glimmer/tracking';

export default class ClicksService extends Service {
  @tracked total: number = 0;

  add(): void {
    this.total++;
  }
}
