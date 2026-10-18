import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { service } from '@ember/service';

export class LoginForm extends Component {
  @service session;
  @tracked name = '';
  @tracked password = '';
  @tracked error = '';

  setName = (event) => {
    this.name = event.target.value;
  };

  setPassword = (event) => {
    this.password = event.target.value;
  };

  signIn = async (event) => {
    event.preventDefault();
    this.error = '';
    try {
      await this.session.authenticate('authenticator:token', this.name, this.password);
    } catch (error) {
      // What the authenticator rejects with is what the form shows.
      this.error = error.message;
    }
  };

  <template>
    <form data-test-login {{on 'submit' this.signIn}}>
      <input data-test-name value={{this.name}} {{on 'input' this.setName}} />
      <input
        data-test-password
        type='password'
        value={{this.password}}
        {{on 'input' this.setPassword}}
      />
      <button type='submit' data-test-sign-in>Sign in</button>
      <p data-test-error>{{this.error}}</p>
    </form>
  </template>
}

<template><LoginForm /></template>
