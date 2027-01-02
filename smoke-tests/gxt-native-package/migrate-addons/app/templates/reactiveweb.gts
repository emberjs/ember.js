import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { use } from 'ember-resources';
import { debounce } from 'reactiveweb/debounce';
import { trackedFunction } from 'reactiveweb/function';

export class Search extends Component {
  @tracked query = 'ember';

  // What `query` was 100 ms after its last change.
  @use settled = debounce(100, () => this.query);

  // Runs again when `query` changes.
  results = trackedFunction(this, async () => {
    let query = this.query;
    await Promise.resolve();
    return `results for ${query}`;
  });

  type = (event: Event) => {
    this.query = (event.target as HTMLInputElement).value;
  };

  <template>
    <section data-test-reactiveweb>
      <input data-test-query value={{this.query}} {{on 'input' this.type}} />
      <p data-test-results>{{this.results.value}}</p>
      <p data-test-settled>{{this.settled}}</p>
    </section>
  </template>
}

<template><Search /></template>
