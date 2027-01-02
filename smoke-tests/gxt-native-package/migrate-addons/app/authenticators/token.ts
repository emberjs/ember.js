import BaseAuthenticator from 'ember-simple-auth/authenticators/base';

// Stands for a request to a server: one password is right.
export default class TokenAuthenticator extends BaseAuthenticator {
  authenticate(name: string, password: string): Promise<{ name: string; token: string }> {
    return password === 'secret'
      ? Promise.resolve({ name, token: `token of ${name}` })
      : Promise.reject(new Error('Wrong password'));
  }

  restore(data: { token?: unknown }): Promise<{ token?: unknown }> {
    return typeof data.token === 'string'
      ? Promise.resolve(data)
      : Promise.reject(new Error('No token'));
  }
}
