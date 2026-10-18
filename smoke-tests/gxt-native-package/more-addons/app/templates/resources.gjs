import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { cell, resource, use } from 'ember-resources';

const stopped = cell(0);

// Counts for as long as it is rendered, and clears its timer after that.
const Stopwatch = resource(({ on: lifetime }) => {
  let elapsed = cell(0);
  let timer = setInterval(() => elapsed.current++, 20);
  lifetime.cleanup(() => {
    clearInterval(timer);
    stopped.current++;
  });
  return elapsed;
});

export class Resources extends Component {
  @tracked running = true;
  count = cell(1);

  @use doubled = resource(() => this.count.current * 2);

  stop = () => {
    this.running = false;
  };

  increment = () => {
    this.count.current++;
  };

  <template>
    <section data-test-resources>
      {{#if this.running}}
        <p data-test-elapsed>{{Stopwatch}}</p>
      {{/if}}
      <button type='button' data-test-stop {{on 'click' this.stop}}>Stop</button>
      <p data-test-stopped>{{stopped.current}}</p>
      <button type='button' data-test-increment {{on 'click' this.increment}}>+1</button>
      <p data-test-count>{{this.count.current}}</p>
      <p data-test-doubled>{{this.doubled}}</p>
    </section>
  </template>
}

<template><Resources /></template>
