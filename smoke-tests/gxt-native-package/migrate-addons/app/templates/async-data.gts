import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { load, TrackedAsyncData } from 'ember-async-data';

// A promise that a click settles.
class Deferred<T> {
  declare resolve: (value: T) => void;
  declare reject: (reason: Error) => void;

  promise = new Promise<T>((resolve, reject) => {
    this.resolve = resolve;
    this.reject = reject;
  });
}

export class Reports extends Component {
  report = new Deferred<string>();
  upload = new Deferred<string>();
  data = new TrackedAsyncData(this.report.promise);

  finish = () => {
    this.report.resolve('42 rows');
  };

  fail = () => {
    this.upload.reject(new Error('No connection'));
  };

  messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'no message');

  <template>
    <section data-test-async-data>
      <p data-test-report-state>{{this.data.state}}</p>
      <p data-test-report>{{if this.data.isResolved this.data.value 'no report'}}</p>
      <button type='button' data-test-finish {{on 'click' this.finish}}>Finish</button>
      {{#let (load this.upload.promise) as |upload|}}
        <p data-test-upload-state>{{upload.state}}</p>
        <p data-test-upload>{{if upload.isRejected (this.messageOf upload.error) 'no error'}}</p>
      {{/let}}
      <button type='button' data-test-fail {{on 'click' this.fail}}>Fail</button>
    </section>
  </template>
}

<template><Reports /></template>
