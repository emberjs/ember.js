// The components and route templates of backtracking-keys-test.ts that are
// compiled at build time, with the flags of an app's `.gjs` / `.gts`: gxt's
// property tags, so every member a path reads is a tap that reports the object
// and the key.
import Component from '@glimmer/component';
import { set } from '@ember/object';

/** Sets `@key` of `@target` to `@value` when it is created. */
export class Writer extends Component<{
  Args: { target: object; key: string; value: unknown };
}> {
  constructor(owner: any, args: any) {
    super(owner, args);
    set(this.args.target, this.args.key, this.args.value);
  }

  <template>writer</template>
}

/** Renders `name` of the object it holds in content, then the writer. */
export class ContentReader extends Component<{
  Args: { person: object; key: string; value: unknown };
}> {
  person = this.args.person;

  <template>
    <p>{{this.person.name}}</p><Writer @target={{this.person}} @key={{@key}} @value={{@value}} />
  </template>
}

/** Renders its own `label` in content, then a writer of one of its properties. */
export class OwnReader extends Component<{ Args: { key: string; value: unknown } }> {
  label = 'label';
  other = 'other';

  get self() {
    return this;
  }

  <template>
    <p>{{this.label}}</p><Writer @target={{this.self}} @key={{@key}} @value={{@value}} />
  </template>
}

/** The writer, then `name` of the object it holds in content. */
export class LateReader extends Component<{
  Args: { person: object; key: string; value: unknown };
}> {
  person = this.args.person;

  <template>
    <Writer @target={{this.person}} @key={{@key}} @value={{@value}} /><p>{{this.person.name}}</p>
  </template>
}

/** Renders `name` of its `@person` in content, then the writer. */
export const ArgumentReader = <template>
  <p>{{@person.name}}</p><Writer @target={{@person}} @key={{@key}} @value={{@value}} />
</template>;

/** Renders `name` of its `@person` in an attribute, then the writer. */
export const AttributeReader = <template>
  <p title={{@person.name}}>attribute</p><Writer
    @target={{@person}}
    @key={{@key}}
    @value={{@value}}
  />
</template>;

/** Renders `name` of each of its `@people` in content, each with a writer. */
export const RowReader = <template>
  {{#each @people as |person|}}<p>{{person.name}}</p><Writer
      @target={{person}}
      @key={{@key}}
      @value={{@value}}
    />{{/each}}
</template>;

/**
 * A route template that renders `title` of its `@model`, then a writer of
 * `key` of the model.
 */
export function modelTemplate(key: string, value: unknown) {
  return <template>
    <p>{{@model.title}}</p><Writer @target={{@model}} @key={{key}} @value={{value}} />
  </template>;
}

/**
 * A route template that renders `heading` of its `@controller`, then a writer
 * of `key` of the controller. (A `<template>` is a template-only component: it
 * has no `this`.)
 */
export function controllerTemplate(key: string, value: unknown) {
  return <template>
    <p>{{@controller.heading}}</p><Writer @target={{@controller}} @key={{key}} @value={{value}} />
  </template>;
}
