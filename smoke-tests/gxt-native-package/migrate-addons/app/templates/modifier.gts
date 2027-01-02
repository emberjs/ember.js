import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { modifier } from 'ember-modifier';
import { pageTitle } from 'ember-page-title';
import { eq, not } from 'ember-truth-helpers';

// ember-modifier: the page has the class while the element is in it.
const pageClass = modifier((_element: HTMLElement, [name]: [string]) => {
  document.body.classList.add(name);
  return () => document.body.classList.remove(name);
});

export class Marked extends Component {
  @tracked level = 1;
  @tracked shown = true;

  raise = () => {
    this.level++;
  };

  hide = () => {
    this.shown = false;
  };

  <template>
    <section data-test-modifier>
      {{#if this.shown}}
        <p data-test-marked {{pageClass 'is-marked'}}>Marked</p>
      {{/if}}
      <button type='button' data-test-raise {{on 'click' this.raise}}>Raise</button>
      <button type='button' data-test-hide {{on 'click' this.hide}}>Hide</button>
      {{! ember-truth-helpers }}
      <p data-test-level>{{if (eq this.level 1) 'first level' 'higher'}}</p>
      <p data-test-hidden>{{if (not this.shown) 'hidden' 'shown'}}</p>
    </section>
  </template>
}

<template>
  {{pageTitle 'Modifier'}}
  <Marked />
</template>
