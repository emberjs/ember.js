// The templates of build-time-keywords-test.ts: `<template>`s compiled at
// build time with the flags of an app's `.gjs` / `.gts`, as an app's
// components are. A value a template reads comes in through its lexical scope.
import Component from '@glimmer/component';
import { concat } from '@ember/helper';

/** A template-only component. */
export const Hello = <template>Hello, world!</template>;

/**
 * A block rendered in `state.destination`: in place of its content, or (with
 * `insertBefore=null`) after it.
 */
export function inElement(state: object) {
  return <template>{{#in-element state.destination}}<b>{{state.value}}</b>{{/in-element}}<i>after</i></template>;
}

export function inElementAppended(state: object) {
  return <template>{{#in-element state.destination insertBefore=null}}<b>{{state.value}}</b>{{/in-element}}<i>after</i></template>;
}

/** Which blocks an invocation has, and what it yields to them. */
export const Blocks = <template>{{#if (has-block)}}[default:{{yield "a" "b"}}]{{/if}}{{#if (has-block-params)}}[params]{{/if}}{{#if (has-block "inverse")}}[inverse:{{yield to="inverse"}}]{{/if}}</template>;

export const WithParams = <template><Blocks as |x y|>{{x}}{{y}}</Blocks></template>;
export const WithoutParams = <template><Blocks>plain</Blocks></template>;
export const WithoutBlock = <template>[<Blocks />]</template>;
export const WithInverse = <template>{{#Blocks}}main{{else}}other{{/Blocks}}</template>;

/** Named blocks: `header`, and `footer` when the invocation has one. */
export const NamedBlocks = <template><header>{{yield to="header"}}</header>{{#if (has-block "footer")}}<footer>{{yield "f" to="footer"}}</footer>{{/if}}</template>;

export const WithNamedBlocks = <template><NamedBlocks><:header>H</:header><:footer as |f|>{{f}}!</:footer></NamedBlocks></template>;
export const WithOneNamedBlock = <template><NamedBlocks><:header>H</:header></NamedBlocks></template>;

/** The component an argument holds, invoked as a block. */
export const BlockOfArgument = <template>{{#@value as |x|}}<i>{{x}}</i>{{/@value}}</template>;
export const PassesBlocks = <template><BlockOfArgument @value={{Blocks}} /></template>;

/** `{{#let}}` with two values. */
export function letBlock(state: object) {
  return <template>{{#let state.value (concat state.value "!") as |a b|}}{{a}}-{{b}}{{/let}}</template>;
}

/** A quoted attribute with a helper call. */
export function quotedAttribute(state: object) {
  return <template><p title="{{concat state.value "!"}} {{state.value}}"></p></template>;
}

/** `{{debugger}}` in a row. */
export function debuggerInRow(state: object) {
  return <template>{{#each state.value as |item i|}}{{debugger}}{{i}}{{item}}{{/each}}</template>;
}

/** `{{log}}` and `(unique-id)`. */
export function uniqueIdAndLog(state: object) {
  return <template>{{log "build-time" state.value}}{{#let (unique-id) as |id|}}<label for={{id}}>{{state.value}}</label><input id={{id}} />{{/let}}</template>;
}

/** The `component` keyword with a template-only component. */
export const ComponentKeyword = <template>{{component Hello}}|{{#let (component Hello) as |Curried|}}<Curried />{{/let}}</template>;

export class ComponentKeywordOfThis extends Component {
  Hello = Hello;

  <template>{{component this.Hello}}|<this.Hello /></template>
}
