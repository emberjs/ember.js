import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { load, TrackedAsyncData } from 'ember-async-data';

// A promise that a click settles.
function deferred() {
  let settle = {};
  settle.promise = new Promise((resolve, reject) => Object.assign(settle, { resolve, reject }));
  return settle;
}

export class Reports extends Component {
  report = deferred();
  upload = deferred();
  data = new TrackedAsyncData(this.report.promise);

  finish = () => {
    this.report.resolve('42 rows');
  };

  fail = () => {
    this.upload.reject(new Error('No connection'));
  };

  <template>
    <section data-test-async-data>
      <p data-test-report-state>{{this.data.state}}</p>
      <p data-test-report>{{if this.data.isResolved this.data.value 'no report'}}</p>
      <button type='button' data-test-finish {{on 'click' this.finish}}>Finish</button>
      {{#let (load this.upload.promise) as |upload|}}
        <p data-test-upload-state>{{upload.state}}</p>
        <p data-test-upload>{{if upload.isRejected upload.error.message 'no error'}}</p>
      {{/let}}
      <button type='button' data-test-fail {{on 'click' this.fail}}>Fail</button>
    </section>
  </template>
}

<template><Reports /></template>
