import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { service } from '@ember/service';
import { pageTitle } from 'ember-page-title';
import type SessionService from 'test-app/services/session';

export class LoginForm extends Component {
  @service declare session: SessionService;
  @tracked name = '';
  @tracked password = '';
  @tracked error = '';

  setName = (event: Event) => {
    this.name = (event.target as HTMLInputElement).value;
  };

  setPassword = (event: Event) => {
    this.password = (event.target as HTMLInputElement).value;
  };

  signIn = async (event: SubmitEvent) => {
    event.preventDefault();
    this.error = '';
    try {
      await this.session.authenticate('authenticator:token', this.name, this.password);
    } catch (error) {
      // What the authenticator rejects with is what the form shows.
      this.error = error instanceof Error ? error.message : String(error);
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

<template>
  {{pageTitle 'Sign in'}}
  <LoginForm />
</template>
