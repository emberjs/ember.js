// The templates of build-time-triple-curlies-test.ts: `<template>`s compiled
// at build time with the flags of an app's `.gjs` / `.gts`, as an app's
// components are. A value a template reads comes in through its lexical scope.

/** The HTML of `state.value`, at the top level and in an element. */
export function tripleCurlies(state: object) {
  return <template>{{{state.value}}}|<p>{{{state.value}}}</p></template>;
}

/** The HTML of an argument, at the top level and in an element. */
export const TripleCurliesOfArgument = <template>{{{@value}}}|<p>{{{@value}}}</p></template>;
