/* eslint-disable qunit/no-test-expect-argument */

import type { BuilderStatement } from '@glimmer/compiler';
import type {
  SerializedTemplate,
  SerializedTemplateBlock,
  SerializedTemplateWithLazyBlock,
} from '@glimmer/interfaces';
import { buildStatements, precompile, ProgramSymbols, WireFormatDebugger } from '@glimmer/compiler';
import { assign } from '@glimmer/util';

QUnit.module('non-strict-mode-templates: @glimmer/compiler - compiling source to wire format');

function compile(content: string): SerializedTemplate {
  let parsed = JSON.parse(precompile(content, {})) as unknown as SerializedTemplateWithLazyBlock;
  let block = JSON.parse(parsed.block) as SerializedTemplateBlock;

  return assign({}, parsed, { block });
}

function test(desc: string, template: string, ...expectedStatements: BuilderStatement[]) {
  QUnit.test(desc, (assert) => {
    let actual = compile(template);

    let symbols = new ProgramSymbols();

    let statements = buildStatements(expectedStatements, symbols);

    let expected: SerializedTemplateBlock = [statements, symbols.toSymbols(), symbols.toUpvars()];

    let debugExpected = new WireFormatDebugger(expected).format(expected);
    let debugActual = new WireFormatDebugger(actual.block).format(actual.block);

    assert.deepEqual(debugActual, debugExpected);
  });
}

test(
  `Smoke test (blocks don't produce 'this' fallback)`,
  `{{#let person as |name|}}{{#let this.name as |test|}}{{test}}{{/let}}{{/let}}`,
  ['!let', ['^person'], { as: 'name' }, [['!let', ['this.name'], { as: 'test' }, ['test']]]]
);
