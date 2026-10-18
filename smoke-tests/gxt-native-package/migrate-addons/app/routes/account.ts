import Route from '@ember/routing/route';
import { service } from '@ember/service';
import type Transition from '@ember/routing/transition';
import type SessionService from 'test-app/services/session';

export default class AccountRoute extends Route {
  @service declare session: SessionService;

  beforeModel(transition: Transition): void {
    this.session.requireAuthentication(transition, 'login');
  }
}
