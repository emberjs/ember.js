import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { focusTrap } from 'ember-focus-trap';

export class Trap extends Component {
  @tracked active = false;

  activate = () => {
    this.active = true;
  };

  release = () => {
    this.active = false;
  };

  <template>
    <section data-test-focus-trap>
      <button type='button' data-test-activate {{on 'click' this.activate}}>Trap</button>
      <div {{focusTrap isActive=this.active}}>
        <button type='button' data-test-first>First</button>
        <button type='button' data-test-second>Second</button>
        <button type='button' data-test-release {{on 'click' this.release}}>Release</button>
      </div>
      <p data-test-active>{{if this.active 'trapped' 'free'}}</p>
    </section>
  </template>
}

<template><Trap /></template>
