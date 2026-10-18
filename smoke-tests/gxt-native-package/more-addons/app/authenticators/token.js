import BaseAuthenticator from 'ember-simple-auth/authenticators/base';

// Stands for a request to a server: one password is right.
export default class TokenAuthenticator extends BaseAuthenticator {
  static id = 'token';

  async authenticate(name, password) {
    if (password !== 'secret') throw new Error('Wrong password');
    return { name, token: `token of ${name}` };
  }

  async restore(data) {
    if (typeof data?.token !== 'string') throw new Error('No token');
    return data;
  }
}
