import { LinkTo } from '@ember/routing';
import BasicDropdownWormhole from 'ember-basic-dropdown/components/basic-dropdown-wormhole';
import { pageTitle } from 'ember-page-title';

<template>
  {{pageTitle 'TestApp'}}
  <nav>
    <LinkTo @route='index' data-test-link-index>Home</LinkTo>
    <LinkTo @route='intl' data-test-link-intl>Intl</LinkTo>
  </nav>
  <main>{{outlet}}</main>
  {{! ember-power-select renders its options into this element. }}
  <BasicDropdownWormhole />
</template>
