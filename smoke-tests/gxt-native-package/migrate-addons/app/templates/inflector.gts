import { singularize } from 'ember-inflector';
import pluralize from 'ember-inflector/helpers/pluralize';

<template>
  <section data-test-inflector>
    <p data-test-one>{{pluralize 1 'person'}}</p>
    <p data-test-many>{{pluralize 3 'person'}}</p>
    <p data-test-word>{{pluralize 'category'}}</p>
    <p data-test-single>{{singularize 'people'}}</p>
  </section>
</template>
