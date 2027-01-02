// The templates of build-time-content-test.ts: `<template>`s compiled at build
// time with the flags of an app's `.gjs` / `.gts`, as an app's components are.
// A value a template reads comes in through its lexical scope.
import Component from '@glimmer/component';

/** Two template-only components. */
export const Hello = <template>Hello, world!</template>;
export const Bye = <template><b>Goodbye!</b></template>;

/** `state.value` as the content of the template's top level. */
export function contentAtTopLevel(state: object) {
  return <template>{{state.value}}</template>;
}

/** `state.value` as the content of an element. */
export function contentInElement(state: object) {
  return <template><p>{{state.value}}</p></template>;
}

/** `state.value` as the content of a block. */
export function contentInBlock(state: object) {
  return <template>{{#if state.shown}}[{{state.value}}]{{/if}}</template>;
}

/** A template-only component read from `this`, at the top level and in an element. */
export class ContentOfThis extends Component {
  Hello = Hello;

  <template>{{this.Hello}}|<p>{{this.Hello}}</p></template>
}

/** A component read from an argument, at the top level and in an element. */
export const ContentOfArgument = <template>{{@value}}|<p>{{@value}}</p></template>;

/** `ContentOfArgument` given the template-only component `Hello`. */
export const PassesComponent = <template><ContentOfArgument @value={{Hello}} /></template>;

/** A template-only component read from the template's scope. */
export const ContentOfScope = <template>{{Hello}}|<p>{{Hello}}</p></template>;

/** A template-only component with a block that follows `state.on`, and a component in it. */
export function withBlock(state: object) {
  return <template>{{#if state.on}}<i>on</i>{{else}}off{{/if}}<Bye /></template>;
}

/** A template-only component yielded to a block, which renders it as content. */
export const YieldsComponent = <template>{{yield Hello}}</template>;
export const RendersYielded = <template><YieldsComponent as |Yielded|>{{Yielded}}|<p>{{Yielded}}</p></YieldsComponent></template>;
