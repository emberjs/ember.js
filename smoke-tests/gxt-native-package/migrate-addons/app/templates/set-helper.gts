import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { set } from 'ember-set-helper';

export class Greeter extends Component {
  @tracked greeting = 'Hello';

  <template>
    <section data-test-set-helper>
      <p data-test-greeting>{{this.greeting}}</p>
      <button
        type='button'
        data-test-bye
        {{on 'click' (set this 'greeting' 'Goodbye')}}
      >Bye</button>
    </section>
  </template>
}

<template><Greeter /></template>
