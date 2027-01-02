import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { didInsert, didUpdate, willDestroy } from '@ember/render-modifiers';

export class Lifecycle extends Component {
  @tracked count = 0;
  @tracked shown = true;
  @tracked removed = 'nothing';

  inserted = (element: HTMLParagraphElement, [label]: [string]) => {
    element.textContent = `${label} inserted`;
  };

  updated = (element: HTMLParagraphElement, [count]: [number]) => {
    element.textContent = `updated to ${count}`;
  };

  willRemove = (element: HTMLParagraphElement) => {
    this.removed = element.textContent ?? '';
  };

  increment = () => {
    this.count++;
  };

  hide = () => {
    this.shown = false;
  };

  <template>
    <section data-test-render-modifiers>
      {{#if this.shown}}
        <p
          data-test-box
          {{didInsert this.inserted 'box'}}
          {{didUpdate this.updated this.count}}
          {{willDestroy this.willRemove}}
        ></p>
      {{/if}}
      <button type='button' data-test-count {{on 'click' this.increment}}>Count</button>
      <button type='button' data-test-hide {{on 'click' this.hide}}>Hide</button>
      <p data-test-removed>{{this.removed}}</p>
    </section>
  </template>
}

<template><Lifecycle /></template>
