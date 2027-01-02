import { Accordion, Switch } from 'ember-primitives';

<template>
  <section data-test-primitives>
    <Accordion @type='single' @collapsible={{true}} as |accordion|>
      <accordion.Item @value='shipping' as |item|>
        <item.Header as |header|>
          <header.Trigger data-test-trigger-shipping>Shipping</header.Trigger>
        </item.Header>
        <item.Content data-test-content-shipping>Three days</item.Content>
      </accordion.Item>
      <accordion.Item @value='returns' as |item|>
        <item.Header as |header|>
          <header.Trigger data-test-trigger-returns>Returns</header.Trigger>
        </item.Header>
        <item.Content data-test-content-returns>Thirty days</item.Content>
      </accordion.Item>
    </Accordion>
    <Switch as |control|>
      <control.Control data-test-switch />
      <control.Label>Notify me</control.Label>
      <p data-test-switch-state>{{if control.isChecked 'on' 'off'}}</p>
    </Switch>
  </section>
</template>
