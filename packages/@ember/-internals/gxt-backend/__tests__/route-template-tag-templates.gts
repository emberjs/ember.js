// The route templates of route-template-tag-test.ts: `<template>`s compiled at
// build time with the flags of an app's `.gjs` / `.gts`, as an app's route
// templates are. A value a template invokes comes in through its lexical
// scope.

/** The application template: the level below renders in its `{{outlet}}`. */
export const Application = <template><main>{{outlet}}</main></template>;

/**
 * A count and a list: `rendered` is a helper called with the length of
 * `@model`, `rows` a helper that derives the rows from `@model`, and
 * `inserted` a modifier of each row's element.
 */
export function listTemplate(rendered: object, rows: object, inserted: object) {
  return <template>
    <p>{{rendered @model.length}}</p>
    <ul>
      {{#each (rows @model) as |row|}}
        <li {{inserted row.name}}>{{row.name}}</li>
      {{/each}}
    </ul>
  </template>;
}

/** The names of `@model`, a list of strings. */
export const Names = <template>{{#each @model as |name|}}<b>{{name}}</b>{{/each}}</template>;

/** A title read from `@model`. */
export const Title = <template><h1>{{@model.title}}</h1></template>;

/** What the template has as `this.heading` and as `@controller.heading`. */
export const Headings = <template>[{{this.heading}}][{{@controller.heading}}]</template>;
