import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import onClickOutside from 'ember-click-outside/modifiers/on-click-outside';

export class Popup extends Component {
  @tracked outside = 0;

  count = () => {
    this.outside++;
  };

  <template>
    <section data-test-click-outside>
      <div data-test-inside {{onClickOutside this.count}}>Inside</div>
      <button type='button' data-test-elsewhere>Elsewhere</button>
      <p data-test-outside>{{this.outside}}</p>
    </section>
  </template>
}

<template><Popup /></template>
