import Service from 'ember-simple-auth/services/session';

// What the authenticator of the app (app/authenticators/token.ts) resolves
// with, and the name the session keeps of it.
type Data = {
  authenticated: {
    authenticator: string;
    name: string;
    token: string;
  };
};

export default class SessionService extends Service<Data> {}
