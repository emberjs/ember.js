'use strict';

// The compat build checks the templates the gxt compiler plugin compiles at
// build time for the syntax errors its runtime compile gives a template
// (scripts/gxt-template-checks.mjs): the build fails with the same error.

const { join } = require('node:path');

const ROOT = join(__dirname, '..', '..');

function syntaxError(message, code, moduleName, line, column) {
  return {
    name: 'SyntaxError',
    message: `${message}: \n\n|\n|  ${code}\n|\n\n(error occurred in '${moduleName}' @ line ${line} : column ${column})`,
  };
}

QUnit.module('the syntax checks of build-time templates', function (hooks) {
  let check;

  hooks.before(async function () {
    let { buildTimeTemplateTools, checkBuildTimeTemplates } =
      await import('../../scripts/gxt-template-checks.mjs');
    let tools = buildTimeTemplateTools();
    // The error a module of the repository gets, as `{ name, message }`, or
    // null when its templates have none.
    check = async (file, code, options) => {
      try {
        await checkBuildTimeTemplates(code, join(ROOT, file), tools, options);
        return null;
      } catch (error) {
        return { name: error.name, message: error.message };
      }
    };
  });

  QUnit.test(
    'a keyword where the template language has none, in a <template>',
    async function (assert) {
      let error = await check(
        'app/a.gjs',
        'const Block = <template>{{#yield}}{{/yield}}</template>;\nexport default Block;'
      );

      assert.strictEqual(error.name, 'SyntaxError');
      assert.true(
        error.message.startsWith(
          'The `yield` keyword was used incorrectly. It was used as a block statement, but its valid usages are:'
        ),
        error.message
      );
      assert.true(
        error.message.endsWith("(error occurred in 'app/a.gjs' @ line 1 : column 0)"),
        'with the module and the place in the template'
      );
    }
  );

  QUnit.test('a named block in an element, in a class of a .gts module', async function (assert) {
    assert.deepEqual(
      await check(
        'app/b.gts',
        'export default class B {\n  count: number = 1;\n  <template><div><:main></:main></div></template>\n}\n'
      ),
      syntaxError(
        'Unexpected named block <:foo> inside <div> HTML element',
        '<div><:main></:main></div>',
        'app/b.gts',
        1,
        0
      )
    );
  });

  QUnit.test('the arguments of {{#if}}, in a precompileTemplate() call', async function (assert) {
    let code = [
      "import { precompileTemplate } from '@ember/template-compilation';",
      "export default precompileTemplate('<p>{{#if}}shown{{/if}}</p>', { moduleName: 'my/template.hbs' });",
    ].join('\n');

    assert.deepEqual(
      await check('packages/c.ts', code, { precompileTemplate: true }),
      syntaxError(
        '{{#if}} requires a condition as its first positional parameter, did not receive any parameters',
        '{{#if}}shown{{/if}}',
        'my/template.hbs',
        1,
        3
      )
    );
    assert.strictEqual(
      await check('packages/c.ts', code),
      null,
      'a call is checked only where the build compiles it'
    );
  });

  QUnit.test('the arguments of {{#each}} and of the helper keyword', async function (assert) {
    assert.deepEqual(
      await check(
        'app/h.gjs',
        'export default <template>{{#each @rows index=1 as |row|}}{{row}}{{/each}}</template>;'
      ),
      syntaxError(
        "{{#each}} can only receive the 'key' named parameter, received index",
        'index=1',
        'app/h.gjs',
        1,
        14
      )
    );
    assert.deepEqual(
      await check('app/i.gjs', 'export default <template>{{helper "name"}}</template>;'),
      syntaxError(
        '(helper) cannot resolve string values, you must pass a helper definition directly',
        '{{helper "name"}}',
        'app/i.gjs',
        1,
        0
      ),
      'a string in a strict-mode template'
    );
    let loose = (source) =>
      [
        "import { precompileTemplate } from '@ember/template-compilation';",
        `export default precompileTemplate(${JSON.stringify(source)});`,
      ].join('\n');
    assert.strictEqual(
      await check('packages/j.ts', loose('{{helper "name"}}'), { precompileTemplate: true }),
      null,
      'a loose-mode template resolves the string'
    );
    assert.deepEqual(
      await check('packages/j.ts', loose('{{helper}}'), { precompileTemplate: true }),
      {
        name: 'SyntaxError',
        message:
          "(helper) requires a helper definition or identifier as its first positional parameter, did not receive any parameters.: (error occurred in 'packages/j.ts' @ line 1 : column 8)",
      },
      'the keyword without a definition'
    );
  });

  QUnit.test('block params on an element', async function (assert) {
    assert.deepEqual(
      await check(
        'app/k.gjs',
        'export default <template><ul><li as |item|>{{item}}</li></ul></template>;'
      ),
      syntaxError(
        'Unexpected block params in <li>: simple elements cannot have block params',
        '<li as |item|>{{item}}</li>',
        'app/k.gjs',
        1,
        4
      )
    );
    assert.strictEqual(
      await check(
        'app/l.gjs',
        "import li from './li';\nexport default <template><ul><li as |item|>{{item}}</li></ul></template>;"
      ),
      null,
      'a tag the module binds is a component'
    );
  });

  QUnit.test('a name the module or the scope binds is no keyword', async function (assert) {
    assert.strictEqual(
      await check(
        'app/d.gjs',
        "import { helper } from './helpers';\nexport default <template>{{#helper}}{{/helper}}</template>;"
      ),
      null,
      'an import of a .gjs module'
    );
    assert.strictEqual(
      await check(
        'packages/e.ts',
        [
          "import { precompileTemplate } from '@ember/template-compilation';",
          "import each from './each';",
          "export default precompileTemplate('{{each 1}}', { strictMode: true, scope: () => ({ each }) });",
        ].join('\n'),
        { precompileTemplate: true }
      ),
      null,
      'a name of the scope of a precompileTemplate() call'
    );
    assert.notStrictEqual(
      await check('app/f.gjs', 'export default <template>{{#helper}}{{/helper}}</template>;'),
      null,
      'the keyword without the import'
    );
  });

  QUnit.test('templates without an error pass', async function (assert) {
    assert.strictEqual(
      await check(
        'app/g.gjs',
        [
          "import Foo from './foo';",
          'export default <template>',
          '  {{#if @open}}<Foo><:header>{{yield}}</:header><:body as |row|>{{row}}</:body></Foo>{{/if}}',
          '  {{#each @rows key="id" as |row|}}{{if row.on "on" "off"}}{{/each}}',
          '  {{#let (has-block "inverse") as |inverse|}}{{yield inverse to="inverse"}}{{/let}}',
          '</template>;',
        ].join('\n')
      ),
      null
    );
  });
});
