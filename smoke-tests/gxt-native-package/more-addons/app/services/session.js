import { isTesting } from '@embroider/macros';
import Configuration from 'ember-simple-auth/configuration';
import SessionService from 'ember-simple-auth/services/session';
import LocalStorageStore from 'ember-simple-auth/session-stores/local-storage';
import TokenAuthenticator from '../authenticators/token.js';
import config from '../config/environment.js';

// The session names its store and its authenticators itself
// (`useResolver: false`), so neither is looked up by name.
export default class Session extends SessionService {
  createConfiguration() {
    return Configuration.load({
      rootURL: config.rootURL,
      routeAfterAuthentication: 'account',
      useResolver: false,
    });
  }

  // A test gets the store of the addon that keeps the session in memory.
  createSessionStore(owner) {
    return isTesting() ? super.createSessionStore(owner) : new LocalStorageStore(owner);
  }

  createAuthenticators(owner) {
    return [new TokenAuthenticator(owner)];
  }
}
