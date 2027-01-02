// The templates of the last module of in-element-block-content-test.ts:
// `<template>`s compiled at build time with the flags of an app's `.gjs` /
// `.gts`, as an app's components are. A value a template reads comes in
// through its lexical scope.
import { on } from '@ember/modifier';

export const One = <template><i>one</i></template>;
export const Two = <template><b>two</b></template>;

/** A component that renders its block in `@to`. */
const Modal = <template>{{#in-element @to}}{{yield}}{{/in-element}}</template>;

export function conditional(destination: Element, state: object) {
  return <template>{{#in-element destination}}{{#if state.show}}<i>shown</i>{{/if}}{{/in-element}}</template>;
}

export function list(destination: Element, state: object) {
  return <template>{{#in-element destination}}{{#each state.items key="id" as |item|}}<b>{{item.id}}</b>{{else}}<i>none</i>{{/each}}{{/in-element}}</template>;
}

export function modal(destination: Element, state: object) {
  return <template><Modal @to={{destination}}>{{#if state.show}}<i>shown</i>{{/if}}{{#each state.items as |item|}}<b>{{item}}</b>{{/each}}</Modal></template>;
}

export function values(safe: Element, other: Element, state: object) {
  return <template>{{#in-element safe}}{{state.safe}}{{/in-element}}{{#in-element other}}{{state.shown}}{{/in-element}}</template>;
}

export function closing(destination: Element, state: object, Content: object, click: () => void) {
  return <template>{{#if state.open}}{{#in-element destination}}{{#if state.show}}<Content @text="shown" /><button type="button" {{on "click" click}}>go</button>{{/if}}{{#each state.items as |item|}}<u>{{item}}</u>{{/each}}{{/in-element}}{{/if}}</template>;
}

export function appended(destination: Element, state: object) {
  return <template>{{#if state.first}}{{#in-element destination insertBefore=null}}<i>first</i>{{/in-element}}{{/if}}{{#in-element destination insertBefore=null}}{{#if state.show}}<b>second</b>{{/if}}{{/in-element}}</template>;
}

export function moving(state: object) {
  return <template>{{#in-element state.destination}}{{#if state.show}}<i>shown</i>{{/if}}{{/in-element}}</template>;
}

export function svg(destination: Element) {
  return <template>{{#in-element destination}}<g><a /></g>{{/in-element}}</template>;
}
