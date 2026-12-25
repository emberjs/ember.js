import { moduleFor, AbstractTestCase } from 'internal-test-helpers';
import { template } from '@ember/template-compiler';
import { template as runtimeTemplate } from '@ember/template-compiler/runtime';
import { getComponentTemplate, getInternalComponentManager } from '@glimmer/manager';
import { DEBUG } from '@glimmer/env';
import compileOptions from '../lib/compile-options';

moduleFor(
  'template',
  class extends AbstractTestCase {
    ['@test template() can be called with the implicit form'](assert: QUnit['assert']) {
      const component = template(`<template>hello</template>`, {
        eval: function () {
          return eval(arguments[0]);
        },
      });

      // This is a smoke test -- integration tests are forthcoming
      const internalTemplate = getComponentTemplate(component);
      assert.ok(internalTemplate, 'template is not null');

      const internalManager = getInternalComponentManager(component);
      assert.ok(internalManager, 'manager is not null');
    }

    ['@test compileOptions lexicalScope ignores Object.prototype properties on explicit scope'](
      assert: QUnit['assert']
    ) {
      let emptyScopeOpts = compileOptions({
        strictMode: true,
        scope: () => ({}),
      });

      for (let key of ['toString', 'valueOf', 'constructor', 'hasOwnProperty', '__proto__']) {
        assert.false(
          emptyScopeOpts.lexicalScope!(key),
          `empty scope does not treat ${key} as in lexical scope`
        );
      }

      let explicitScopeOpts = compileOptions({
        strictMode: true,
        scope: () => ({ toString: () => 'custom' }),
      });
      assert.true(
        explicitScopeOpts.lexicalScope!('toString'),
        'own property named toString is treated as in lexical scope'
      );
      assert.false(
        explicitScopeOpts.lexicalScope!('valueOf'),
        'inherited valueOf is still not in lexical scope'
      );

      let nullProtoScope = Object.assign(Object.create(null), { greeting: 'hi' }) as Record<
        string,
        unknown
      >;
      let nullProtoOpts = compileOptions({
        strictMode: true,
        scope: () => nullProtoScope,
      });
      assert.true(nullProtoOpts.lexicalScope!('greeting'), 'null-proto own property is in scope');
      assert.false(
        nullProtoOpts.lexicalScope!('toString'),
        'null-proto absent key is not in scope'
      );
    }

    ['@test compileOptions lookupKeyword rejects Object.prototype keys'](assert: QUnit['assert']) {
      let opts = compileOptions();
      let lookupKeyword = opts.meta!.emberRuntime!.lookupKeyword;

      assert.strictEqual(
        lookupKeyword('on'),
        '__ember_keywords__.on',
        'known keyword resolves cleanly'
      );

      if (DEBUG) {
        for (let key of ['toString', 'valueOf', 'constructor', 'hasOwnProperty']) {
          assert.throws(
            () => lookupKeyword(key),
            new RegExp(`${key} is not a known keyword`),
            `lookupKeyword(${key}) asserts in DEBUG`
          );
        }
      }
    }

    ['@test template() rejects out-of-scope Object.prototype names in strict mode'](
      assert: QUnit['assert']
    ) {
      for (let key of ['toString', 'valueOf', 'constructor', 'hasOwnProperty']) {
        assert.throws(
          () => runtimeTemplate(`{{${key}}}`, { scope: () => ({}) }),
          new RegExp(`not in scope: ${key}`),
          `{{${key}}} throws strict-mode scope error`
        );
        assert.throws(
          () => runtimeTemplate(`<div {{${key}}}></div>`, { scope: () => ({}) }),
          new RegExp(`not in scope: ${key}`),
          `<div {{${key}}}> throws strict-mode scope error`
        );
      }
    }
  }
);
