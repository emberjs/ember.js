import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import type Owner from '@ember/owner';
import { rawTimeout, task, timeout } from 'ember-concurrency';
import perform from 'ember-concurrency/helpers/perform';

interface TickerSignature {
  Args: { onTick: () => void };
}

// A task that runs for as long as its component is rendered. (`rawTimeout`
// is a timer that a test does not wait for.)
class Ticker extends Component<TickerSignature> {
  tick = task(async () => {
    while (true) {
      await rawTimeout(20);
      this.args.onTick();
    }
  });

  constructor(owner: Owner, args: TickerSignature['Args']) {
    super(owner, args);
    void this.tick.perform();
  }

  <template>
    <p data-test-ticker>ticking</p>
  </template>
}

export class Concurrency extends Component {
  @tracked saved = 0;
  @tracked ticks = 0;
  @tracked ticking = true;

  // `drop`: a click while the task runs starts no second run.
  save = task({ drop: true }, async (amount: number) => {
    await timeout(1000);
    this.saved += amount;
    return `saved ${this.saved}`;
  });

  countTick = () => {
    this.ticks++;
  };

  stop = () => {
    this.ticking = false;
  };

  <template>
    <section data-test-concurrency>
      <button type='button' data-test-save {{on 'click' (perform this.save 2)}}>Save</button>
      <p data-test-state>{{if this.save.isRunning 'saving' 'idle'}}</p>
      <p data-test-result>{{this.save.lastSuccessful.value}}</p>
      {{#if this.ticking}}
        <Ticker @onTick={{this.countTick}} />
      {{/if}}
      <button type='button' data-test-stop {{on 'click' this.stop}}>Stop</button>
      <p data-test-ticks>{{this.ticks}}</p>
    </section>
  </template>
}

<template><Concurrency /></template>
