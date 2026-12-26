import { LinkTo } from '@ember/routing';
import BasicDropdownWormhole from 'ember-basic-dropdown/components/basic-dropdown-wormhole';
import { pageTitle } from 'ember-page-title';
import PortalTarget from 'ember-stargate/components/portal-target';

<template>
  {{pageTitle 'my-app'}}
  <nav>
    <LinkTo @route='index' data-test-link-index>Home</LinkTo>
    <LinkTo @route='about' data-test-link-about>About</LinkTo>
  </nav>
  <main>{{outlet}}</main>
  <PortalTarget @name='footer' data-test-footer />
  <BasicDropdownWormhole />
</template>
