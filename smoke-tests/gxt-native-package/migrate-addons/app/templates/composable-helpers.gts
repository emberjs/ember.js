import { chunk, sortBy } from '@nullvoxpopuli/ember-composable-helpers';

interface Person {
  name: string;
}

const people: Person[] = [{ name: 'Zoey' }, { name: 'Tomster' }, { name: 'Alex' }];

<template>
  <section data-test-composable-helpers>
    <p data-test-sorted>{{#each (sortBy 'name' people) as |person|}}{{person.name}} {{/each}}</p>
    <p data-test-chunks>{{#each (chunk 2 people) as |pair|}}[{{pair.length}}]{{/each}}</p>
  </section>
</template>
