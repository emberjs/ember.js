import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import onKey from 'ember-keyboard/helpers/on-key';
import onKeyOf from 'ember-keyboard/modifiers/on-key';

export class Shortcuts extends Component {
  @tracked saves = 0;
  @tracked submitted = '';

  save = () => {
    this.saves++;
  };

  submit = (event: KeyboardEvent) => {
    this.submitted = (event.target as HTMLInputElement).value;
  };

  <template>
    <section data-test-keyboard>
      {{! The helper: a shortcut of the page, for as long as it is rendered. }}
      {{onKey 'alt+KeyS' this.save}}
      <p data-test-saves>{{this.saves}}</p>
      {{! The modifier: a key of the field while it has the focus. }}
      <input data-test-field {{onKeyOf 'Enter' this.submit}} />
      <p data-test-submitted>{{this.submitted}}</p>
    </section>
  </template>
}

<template><Shortcuts /></template>
