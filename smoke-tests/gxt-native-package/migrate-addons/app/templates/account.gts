import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { service } from '@ember/service';
import type SessionService from 'test-app/services/session';

export class Account extends Component {
  @service declare session: SessionService;

  signOut = () => {
    void this.session.invalidate();
  };

  <template>
    <section data-test-account>
      <p data-test-user>Signed in as {{this.session.data.authenticated.name}}</p>
      <button type='button' data-test-sign-out {{on 'click' this.signOut}}>Sign out</button>
    </section>
  </template>
}

<template><Account /></template>
