import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { localCopy, trackedReset } from 'tracked-toolbox';

class Editor extends Component {
  // A copy of the argument that the component may change, and that follows
  // the argument when that changes.
  @localCopy('args.title') title;
  // Back to 0 when the argument changes.
  @trackedReset('args.title') edits = 0;

  edit = (event) => {
    this.title = event.target.value;
    this.edits++;
  };

  <template>
    <input data-test-title value={{this.title}} {{on 'input' this.edit}} />
    <p data-test-local>{{this.title}}</p>
    <p data-test-edits>{{this.edits}}</p>
  </template>
}

export class Toolbox extends Component {
  @tracked title = 'Draft';

  publish = () => {
    this.title = 'Published';
  };

  <template>
    <section data-test-tracked-toolbox>
      <Editor @title={{this.title}} />
      <p data-test-source>{{this.title}}</p>
      <button type='button' data-test-publish {{on 'click' this.publish}}>Publish</button>
    </section>
  </template>
}

<template><Toolbox /></template>
