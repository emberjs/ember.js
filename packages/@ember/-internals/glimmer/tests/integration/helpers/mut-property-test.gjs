// `(mut this.key)` writes the property of the component as `set()` does: the
// template follows the write and a setter runs, whether the property is a
// class field, a `@tracked` field or an accessor pair, in a `<template>` and
// in a template string.
import Component from '@glimmer/component';
import { setComponentTemplate } from '@ember/component';
import { fn } from '@ember/helper';
import { on } from '@ember/modifier';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, render, settled } from '@ember/test-helpers';

// The component of the test, and how many times its setter ran.
let host = null;
let calls = 0;

class Capture extends Component {
  constructor(...args) {
    super(...args);
    host = this;
  }
}

// [what `value` is, the class, the calls of its setter for one write]
const SHAPES = [
  [
    'a class field',
    () =>
      class extends Capture {
        value = 'on';
      },
    0,
  ],
  [
    'a @tracked field',
    () =>
      class extends Capture {
        @tracked value = 'on';
      },
    0,
  ],
  [
    'an accessor pair',
    () =>
      class extends Capture {
        @tracked _value = 'on';
        get value() {
          return this._value;
        }
        set value(value) {
          calls++;
          this._value = value;
        }
      },
    1,
  ],
];

const FORMS = [
  [
    '<template>',
    (Base) =>
      class extends Base {
        <template>
          <button type='button' {{on 'click' (fn (mut this.value) 'off')}}>{{this.value}}</button>
        </template>
      },
  ],
  [
    'template string',
    (Base) =>
      setComponentTemplate(
        precompileTemplate(
          '<button type="button" {{on "click" (fn (mut this.value) "off")}}>{{this.value}}</button>',
          { strictMode: true, scope: () => ({ fn, on }) }
        ),
        class extends Base {}
      ),
  ],
];

module('(mut) of a property of the component', function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    host = null;
    calls = 0;
  });

  for (let [name, define, setterCalls] of SHAPES) {
    for (let [form, make] of FORMS) {
      test(`${name}, ${form}`, async function (assert) {
        let Shape = make(define());
        let text = () => this.element.textContent.trim();

        await render(<template><Shape /></template>);
        assert.strictEqual(text(), 'on', 'rendered');

        await click('button');
        assert.strictEqual(text(), 'off', 'the template follows the write');
        assert.strictEqual(host.value, 'off', 'the component has the value');
        assert.strictEqual(calls, setterCalls, 'the calls of the setter');

        set(host, 'value', 'on');
        await settled();
        assert.strictEqual(text(), 'on', 'a change after the write');
      });
    }
  }
});
