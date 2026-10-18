import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { service } from '@ember/service';
import { FlashMessage } from 'ember-cli-flash';
import type { FlashMessagesService } from 'ember-cli-flash';

export class Notices extends Component {
  @service declare flashMessages: FlashMessagesService;

  saved = () => {
    this.flashMessages.success('Saved', { sticky: true });
  };

  warn = () => {
    this.flashMessages.warning('Careful', { timeout: 1000 });
  };

  <template>
    <section data-test-flash>
      <button type='button' data-test-saved {{on 'click' this.saved}}>Save</button>
      <button type='button' data-test-warn {{on 'click' this.warn}}>Warn</button>
      {{#each this.flashMessages.queue as |flash|}}
        <FlashMessage @flash={{flash}} data-test-message />
      {{/each}}
    </section>
  </template>
}

<template><Notices /></template>
