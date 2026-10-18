import Route from '@ember/routing/route';
import { service } from '@ember/service';
import translationsForDeDe from 'virtual:ember-intl/translations/de-de';
import translationsForEnUs from 'virtual:ember-intl/translations/en-us';

export default class ApplicationRoute extends Route {
  @service intl;
  @service session;

  async beforeModel() {
    // ember-simple-auth: restores the session that the store holds.
    await this.session.setup();
    // ember-intl: the translations of translations/, which @ember-intl/vite
    // loads.
    this.intl.addTranslations('de-de', translationsForDeDe);
    this.intl.addTranslations('en-us', translationsForEnUs);
    this.intl.setLocale(['en-us']);
  }
}
