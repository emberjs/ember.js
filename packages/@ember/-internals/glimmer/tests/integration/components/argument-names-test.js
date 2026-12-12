import {
  expectClassicComponentDeprecation,
  moduleFor,
  RenderingTestCase,
  runTask,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

import { set } from '@ember/object';
import ClassicComponent from '@ember/component';
import Component from '@glimmer/component';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';

// The classic `Component` is deprecated, and with the
// UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag it is not exported.
const NO_CLASSIC_COMPONENT =
  DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved ||
  Boolean(import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES);

// An argument may have any name: one that starts with `Symbol` reaches the
// component as any other argument does.
moduleFor(
  'Components test: argument names',
  class extends RenderingTestCase {
    [`${testUnless(NO_CLASSIC_COMPONENT)} a classic component gets an argument named SymbolTable`]() {
      expectClassicComponentDeprecation();

      this.owner.register(
        'component:show-table',
        setComponentTemplate(
          precompileTemplate('{{this.SymbolTable}}|{{@SymbolTable}}'),
          ClassicComponent.extend({ tagName: '' })
        )
      );

      this.render('<ShowTable @SymbolTable={{this.table}} />', { table: 'a' });

      this.assertText('a|a');

      runTask(() => set(this.context, 'table', 'b'));

      this.assertText('b|b');
    }

    [`${testUnless(NO_CLASSIC_COMPONENT)} a classic component invoked with curlies gets an argument named SymbolTable`]() {
      expectClassicComponentDeprecation();

      this.owner.register(
        'component:show-table',
        setComponentTemplate(
          precompileTemplate('{{this.SymbolTable}}'),
          ClassicComponent.extend({ tagName: '' })
        )
      );

      this.render('{{show-table SymbolTable=this.table}}', { table: 'a' });

      this.assertText('a');

      runTask(() => set(this.context, 'table', 'b'));

      this.assertText('b');
    }

    ['@test a Glimmer component gets an argument named SymbolTable']() {
      this.owner.register(
        'component:show-table',
        setComponentTemplate(
          precompileTemplate('{{this.table}}|{{@SymbolTable}}'),
          class extends Component {
            get table() {
              return this.args.SymbolTable;
            }
          }
        )
      );

      this.render('<ShowTable @SymbolTable={{this.table}} />', { table: 'a' });

      this.assertText('a|a');

      runTask(() => set(this.context, 'table', 'b'));

      this.assertText('b|b');
    }
  }
);
