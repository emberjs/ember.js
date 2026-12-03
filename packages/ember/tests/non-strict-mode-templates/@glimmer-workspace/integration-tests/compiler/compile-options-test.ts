import type { WireFormat } from '@glimmer/interfaces';
import { precompile } from '@glimmer/compiler';
import { assert as debugAssert } from '@glimmer/debug-util';
import { SexpOpcodes } from '@glimmer/wire-format';

QUnit.module('non-strict-mode-templates: [glimmer-compiler] precompile', () => {
  QUnit.test('lowercased names are not resolved or customized in resolution mode', (assert) => {
    let wire = JSON.parse(
      precompile('<rental />', {
        customizeComponentName(input: string) {
          return input.split('').reverse().join('');
        },
      })
    );

    let block: WireFormat.SerializedTemplateBlock = JSON.parse(wire.block);
    let [openElementExpr] = block[0];

    debugAssert(
      Array.isArray(openElementExpr) && openElementExpr[0] === SexpOpcodes.OpenElement,
      `expr is open element`
    );

    let elementName = openElementExpr[1];
    assert.strictEqual(elementName, 'rental', 'element name is correct');
  });
});
