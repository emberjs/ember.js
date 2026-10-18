import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { Resource } from 'ember-modify-based-class-resource';

class Doubler extends Resource<{ positional: [number] }> {
  @tracked value = 0;

  modify([number]: [number]) {
    this.value = number * 2;
  }
}

export class ClassResource extends Component {
  @tracked number = 2;

  doubler = Doubler.from(this, () => [this.number]);

  increment = () => {
    this.number++;
  };

  <template>
    <section data-test-class-resource>
      <p data-test-doubled>{{this.doubler.value}}</p>
      <button type='button' data-test-increment {{on 'click' this.increment}}>+1</button>
    </section>
  </template>
}

<template><ClassResource /></template>
