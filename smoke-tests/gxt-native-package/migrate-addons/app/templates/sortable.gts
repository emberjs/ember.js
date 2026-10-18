import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import sortableGroup from 'ember-sortable/modifiers/sortable-group';
import sortableItem from 'ember-sortable/modifiers/sortable-item';

export class Sortable extends Component {
  @tracked items = ['One', 'Two', 'Three'];

  reorder = (items: string[]) => {
    this.items = items;
  };

  get order(): string {
    return this.items.join(', ');
  }

  <template>
    <section data-test-sortable>
      <ol {{sortableGroup onChange=this.reorder}}>
        {{#each this.items as |item|}}
          <li data-test-item tabindex='0' {{sortableItem model=item}}>{{item}}</li>
        {{/each}}
      </ol>
      <p data-test-order>{{this.order}}</p>
    </section>
  </template>
}

<template><Sortable /></template>
