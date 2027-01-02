import { LinkTo } from '@ember/routing';
import BasicDropdownWormhole from 'ember-basic-dropdown/components/basic-dropdown-wormhole';

<template>
  <nav>
    <LinkTo @route='index' data-test-link-index>Home</LinkTo>
    <LinkTo @route='about' data-test-link-about>About</LinkTo>
  </nav>
  <main>{{outlet}}</main>
  {{! ember-power-select renders its options into this element. }}
  <BasicDropdownWormhole />
</template>
