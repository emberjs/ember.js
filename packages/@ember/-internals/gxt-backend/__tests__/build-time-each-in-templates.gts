// The templates of build-time-each-in-test.ts: `<template>`s compiled at build
// time with the flags of an app's `.gjs` / `.gts`, as an app's components are.
// A value a template reads comes in through its lexical scope.

/** The entries of `state.value`, or `empty` when it has none. */
export function eachIn(state: object) {
  return <template>{{#each-in state.value as |key value|}}[{{key}}:{{value}}]{{else}}empty{{/each-in}}</template>;
}

/** The entries of `state.value` as list items, keyed by their key. */
export function eachInKeyed(state: object) {
  return <template>
    <ul>
      {{#each-in state.value key="@key" as |key value|}}
        <li>{{key}}={{value}}</li>
      {{/each-in}}
    </ul>
  </template>;
}

/** The keys of `state.value`, and the entries of the value of each. */
export function eachInNested(state: object) {
  return <template>{{#each-in state.value as |name inner|}}{{name}}({{#each-in inner as |key value|}}{{key}}{{value}}{{/each-in}}){{/each-in}}</template>;
}
