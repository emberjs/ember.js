import Route from '@ember/routing/route';
import { service } from '@ember/service';
import type { IntlService } from 'ember-intl';
import translationsForDeDe from 'virtual:ember-intl/translations/de-de';
import translationsForEnUs from 'virtual:ember-intl/translations/en-us';
import type SessionService from 'test-app/services/session';

export default class ApplicationRoute extends Route {
  @service declare intl: IntlService;
  @service declare session: SessionService;

  async beforeModel(): Promise<void> {
    // ember-simple-auth: restores the session that the store holds.
    await this.session.setup();
    // ember-intl: the translations of translations/, which @ember-intl/vite
    // loads.
    this.intl.addTranslations('de-de', translationsForDeDe);
    this.intl.addTranslations('en-us', translationsForEnUs);
    this.intl.setLocale(['en-us']);
  }
}
