import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import type Owner from '@ember/owner';
import { runTask } from 'ember-lifeline';

interface TimerSignature {
  Args: { onDone: () => void };
}

// Calls back a second after it was rendered, unless it is gone by then.
class Timer extends Component<TimerSignature> {
  constructor(owner: Owner, args: TimerSignature['Args']) {
    super(owner, args);
    runTask(this, () => this.args.onDone(), 1000);
  }

  <template>
    <p data-test-timer>waiting</p>
  </template>
}

export class Lifeline extends Component {
  @tracked kept = false;
  @tracked keptDone = false;
  @tracked removed = false;
  @tracked removedDone = false;

  startKept = () => {
    this.kept = true;
  };

  doneKept = () => {
    this.keptDone = true;
  };

  startRemoved = () => {
    this.removed = true;
  };

  remove = () => {
    this.removed = false;
  };

  doneRemoved = () => {
    this.removedDone = true;
  };

  <template>
    <section data-test-lifeline>
      <button type='button' data-test-start-kept {{on 'click' this.startKept}}>Start</button>
      {{#if this.kept}}
        <Timer @onDone={{this.doneKept}} />
      {{/if}}
      <p data-test-kept>{{if this.keptDone 'done' 'pending'}}</p>
      <button type='button' data-test-start-removed {{on 'click' this.startRemoved}}>Start</button>
      <button type='button' data-test-remove {{on 'click' this.remove}}>Remove</button>
      {{#if this.removed}}
        <Timer @onDone={{this.doneRemoved}} />
      {{/if}}
      <p data-test-removed>{{if this.removedDone 'done' 'pending'}}</p>
    </section>
  </template>
}

<template><Lifeline /></template>
