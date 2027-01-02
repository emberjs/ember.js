import { LinkTo } from '@ember/routing';
import NoteForm from '../components/note-form.gjs';

<template>
  <ul>
    {{#each @model.all as |note|}}
      <li data-test-note>{{note}}</li>
    {{/each}}
  </ul>
  <NoteForm />
  <LinkTo @route='about' data-test-notes-about>About</LinkTo>
</template>
