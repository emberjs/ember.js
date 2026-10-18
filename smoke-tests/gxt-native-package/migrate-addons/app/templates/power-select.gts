import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import type Owner from '@ember/owner';
import PowerSelect from 'ember-power-select/components/power-select';

interface CityLabelSignature {
  Args: { city: string };
}

// The select renders its block for the city it shows and, while its list is
// open, for each option. `labels` is how many of these renders there are.
let labels = 0;

class CityLabel extends Component<CityLabelSignature> {
  constructor(owner: Owner, args: CityLabelSignature['Args']) {
    super(owner, args);
    labels++;
  }

  willDestroy(): void {
    super.willDestroy();
    labels--;
  }

  <template>
    <span data-test-label>{{@city}}</span>
  </template>
}

export class CitySelect extends Component {
  cities = ['Barcelona', 'Berlin', 'Lisbon', 'Madrid'];
  @tracked city = 'Lisbon';
  @tracked counted = '';
  counts = 0;

  choose = (city: string | undefined) => {
    if (city !== undefined) this.city = city;
  };

  // The renders of the block and the ones of them that are on the page.
  count = () => {
    let onPage = document.querySelectorAll('[data-test-label]').length;
    this.counted = `${labels} rendered, ${onPage} on the page (${++this.counts})`;
  };

  <template>
    <section data-test-power-select>
      <PowerSelect
        @options={{this.cities}}
        @selected={{this.city}}
        @onChange={{this.choose}}
        @searchEnabled={{true}}
        as |city|
      >
        <CityLabel @city={{city}} />
      </PowerSelect>
      <p data-test-city>{{this.city}}</p>
      <button type='button' data-test-count-labels {{on 'click' this.count}}>Count the labels</button>
      <p data-test-labels>{{this.counted}}</p>
    </section>
  </template>
}

<template><CitySelect /></template>
