import Route from '@ember/routing/route';
import { service } from '@ember/service';
import type ClicksService from '../services/clicks.ts';

export default class AboutRoute extends Route {
  @service declare clicks: ClicksService;

  model(): { clicks: number } {
    return { clicks: this.clicks.total };
  }
}
