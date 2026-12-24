import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';
import { template } from '@ember/template-compiler/runtime';

/**
 * The `{{action}}` helper and modifier were removed in Ember 6.0.
 * `action` is an ordinary name now: it is not a keyword,
 * and templates are not rewritten to pass `this` to it.
 */
module('`action` is not a keyword', function (hooks) {
  setupRenderingTest(hooks);

  test('in strict mode, an unbound `action` is not in scope', function (assert) {
    /**
     * A `<template>` with an unbound `action` fails the build,
     * so this compiles the template at runtime.
     */
    assert.throws(() => {
      template('<button {{action "save"}}></button>');
    }, /Attempted to resolve a modifier in a strict mode template, but that value was not in scope: action/);
  });

  test('in strict mode, `action` can be bound in the lexical scope', async function (assert) {
    // eslint-disable-next-line no-unused-vars -- the linter does not see the template use
    let action = () => 'my action';

    await render(<template>{{action}}</template>);

    assert.dom().hasText('my action');
  });
});
