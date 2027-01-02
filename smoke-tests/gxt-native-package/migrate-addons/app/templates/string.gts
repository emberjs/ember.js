import { camelize, classify, dasherize, underscore } from '@ember/string';

<template>
  <section data-test-string>
    <p data-test-dasherized>{{dasherize 'innerHTML'}}</p>
    <p data-test-camelized>{{camelize 'my favorite items'}}</p>
    <p data-test-classified>{{classify 'css-class-name'}}</p>
    <p data-test-underscored>{{underscore 'actionName'}}</p>
  </section>
</template>
