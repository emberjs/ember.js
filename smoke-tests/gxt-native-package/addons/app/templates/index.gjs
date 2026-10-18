import { pageTitle } from 'ember-page-title';
import Addons from '../components/addons.gjs';
import Counter from '../components/counter.gjs';
import Greeting from '../components/greeting.gts';

<template>
  {{pageTitle 'Home'}}
  <Greeting @name='Ember' />
  <Counter />
  <Addons />
</template>
