'use strict';

// The compat build's gxt compile flags have one source,
// scripts/gxt-alias-map.mjs. The v2 app template stands for an app outside the
// repo, which cannot import it, so it spells the app flags out; this test
// keeps them equal.

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const babel = require('@babel/core');

const ROOT = join(__dirname, '..', '..');

// The `flags` object literal of the app template's vite config, as plain data.
function templateFlags() {
  let file = join(ROOT, 'smoke-tests/v2-app-gxt-template/vite.config.mjs');
  let ast = babel.parseSync(readFileSync(file, 'utf8'), {
    filename: file,
    configFile: false,
    babelrc: false,
    sourceType: 'module',
  });
  let found = [];
  babel.traverse(ast, {
    ObjectProperty(path) {
      let { key, value } = path.node;
      if (key.type !== 'Identifier' || key.name !== 'flags') return;
      if (value.type !== 'ObjectExpression') return;
      let flags = {};
      for (let property of value.properties) {
        if (property.value.type !== 'BooleanLiteral') {
          throw new Error(`${file}: the flag ${property.key.name} is not a boolean literal`);
        }
        flags[property.key.name] = property.value.value;
      }
      found.push(flags);
    },
  });
  if (found.length !== 1) {
    throw new Error(`${file}: expected one flags object, found ${found.length}`);
  }
  return found[0];
}

QUnit.module('the compat compile flags', function (hooks) {
  let flags;

  hooks.before(async function () {
    flags = await import('../../scripts/gxt-alias-map.mjs');
  });

  QUnit.test('the v2 app template compiles with the compat app flags', function (assert) {
    assert.deepEqual(templateFlags(), { ...flags.COMPAT_APP_FLAGS });
  });

  QUnit.test("an app's flags are Ember's own templates' flags and three more", function (assert) {
    let { COMPAT_APP_FLAGS, COMPAT_TEMPLATE_FLAGS } = flags;
    let differences = Object.keys(COMPAT_APP_FLAGS).filter(
      (flag) => COMPAT_APP_FLAGS[flag] !== COMPAT_TEMPLATE_FLAGS[flag]
    );

    assert.deepEqual(differences.sort(), [
      'EMBER_OUTLET',
      'EMBER_PROPERTY_TAGS',
      'EMBER_TRUSTED_HTML',
    ]);
  });

  QUnit.test(
    'the DEBUG sets differ from the others by the argument labels only',
    function (assert) {
      let {
        COMPAT_APP_FLAGS,
        COMPAT_APP_DEBUG_FLAGS,
        COMPAT_TEMPLATE_FLAGS,
        COMPAT_DEBUG_TEMPLATE_FLAGS,
      } = flags;

      assert.deepEqual(COMPAT_APP_DEBUG_FLAGS, { ...COMPAT_APP_FLAGS, EMBER_ARG_LABELS: true });
      assert.deepEqual(COMPAT_DEBUG_TEMPLATE_FLAGS, {
        ...COMPAT_TEMPLATE_FLAGS,
        EMBER_ARG_LABELS: true,
      });
    }
  );
});
