// gxt NATIVE layer: Ember's keyword helpers `neq`, `gt`, `gte`, `lt` and `lte`
// in a template compiled at build time as a strict-mode template
// (`precompileTemplate(…, { strictMode: true })`). They need no import there,
// as in a `.gjs` template (helpers-test.gjs) and in a template compiled at
// runtime, and a value of the template's scope with such a name is that value.
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@ember/component';
import templateOnly from '@ember/component/template-only';
import { setupNativeRendering, textOf } from './-helpers';

const { module, test } = QUnit;

module('gxt-native | keyword helpers in a build-time strict template', function (hooks) {
  setupNativeRendering(hooks);

  test('neq, gt, gte, lt and lte need no import', function (assert) {
    let Compare = setComponentTemplate(
      precompileTemplate(
        '{{if (neq @a @b) "neq"}} {{if (gt @a @b) "gt" "not-gt"}} {{if (gte @a @a) "gte"}} {{if (lt @a @b) "lt"}} {{if (lte @b @b) "lte"}}',
        { strictMode: true }
      ),
      templateOnly()
    );
    this.render(Compare, { a: 1, b: 2 });
    assert.strictEqual(textOf(this.element), 'neq not-gt gte lt lte');
  });

  test('a value of the scope with the name of a keyword helper is that value', function (assert) {
    let gt = () => 'mine';
    let Shadowed = setComponentTemplate(
      precompileTemplate('{{gt 2 1}}', { strictMode: true, scope: () => ({ gt }) }),
      templateOnly()
    );
    this.render(Shadowed);
    assert.strictEqual(textOf(this.element), 'mine');
  });
});
