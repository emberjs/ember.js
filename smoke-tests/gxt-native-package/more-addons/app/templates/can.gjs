import can from 'ember-can/helpers/can';
import cannot from 'ember-can/helpers/cannot';

const posts = [
  { title: 'Mine', author: 'zoey' },
  { title: 'Theirs', author: 'tomster' },
];

<template>
  <section data-test-can>
    {{#each posts as |post|}}
      <p data-test-post>{{post.title}}: {{if (can 'edit post' post) 'editable' 'read only'}}</p>
    {{/each}}
    <p data-test-create>{{if (cannot 'create post') 'cannot create' 'can create'}}</p>
  </section>
</template>
