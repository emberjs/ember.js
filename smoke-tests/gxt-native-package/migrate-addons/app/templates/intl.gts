import Component from '@glimmer/component';
import { on } from '@ember/modifier';
import { service } from '@ember/service';
import { formatDate, formatNumber, t } from 'ember-intl';
import type { IntlService } from 'ember-intl';
import { pageTitle } from 'ember-page-title';

export class Translated extends Component {
  @service declare intl: IntlService;

  day = new Date(Date.UTC(2026, 0, 15, 12));

  german = () => {
    this.intl.setLocale(['de-de']);
  };

  <template>
    <section data-test-intl>
      <p data-test-greeting>{{t 'greeting' name='Zoey'}}</p>
      <p data-test-items>{{t 'items' count=3}}</p>
      <p data-test-price>{{formatNumber 1234.5 style='currency' currency='EUR'}}</p>
      <p data-test-day>{{formatDate
          this.day
          year='numeric'
          month='long'
          day='numeric'
          timeZone='UTC'
        }}</p>
      <p data-test-locale>{{this.intl.primaryLocale}}</p>
      <button type='button' data-test-german {{on 'click' this.german}}>Deutsch</button>
    </section>
  </template>
}

<template>
  {{pageTitle 'Intl'}}
  <Translated />
</template>
