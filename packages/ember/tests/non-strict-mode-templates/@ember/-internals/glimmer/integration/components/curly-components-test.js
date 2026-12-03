import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';

import { template } from '@ember/template-compiler/runtime';
import { setComponentTemplate } from '@glimmer/manager';
import templateOnly from '@ember/component/template-only';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'non-strict-mode-templates: Components test: curly components',
  class extends RenderingTestCase {
    ['@test lookup of component takes priority over property']() {
      this.owner.register(
        'component:some-component',
        setComponentTemplate(precompileTemplate('some-component'), templateOnly())
      );

      this.render('{{this.some-prop}} {{some-component}}', {
        'some-component': 'not-some-component',
        'some-prop': 'some-prop',
      });

      this.assertText('some-prop some-component');

      runTask(() => this.rerender());

      this.assertText('some-prop some-component');
    }

    ['@test component without dash is looked up']() {
      this.owner.register(
        'component:somecomponent',
        setComponentTemplate(precompileTemplate('somecomponent'), templateOnly())
      );

      this.render('{{somecomponent}}', {
        somecomponent: 'notsomecomponent',
      });

      this.assertText('somecomponent');

      this.assertStableRerender();

      runTask(() => this.context.set('somecomponent', 'not not notsomecomponent'));

      this.assertText('somecomponent');

      runTask(() => this.context.set('somecomponent', 'notsomecomponent'));

      this.assertText('somecomponent');
    }

    ['@test non-block with properties access via attrs is asserted against']() {
      expectAssertion(() => {
        this.owner.register(
          'component:non-block',
          template('In layout - someProp: {{attrs.someProp}}', {
            component: templateOnly(),
            strictMode: false,
          })
        );
      }, 'Using {{attrs}} to reference named arguments is not supported. {{attrs.someProp}} should be updated to {{@someProp}}. (L1:C24) ');
    }

    ['@test block with properties on attrs is asserted against']() {
      expectAssertion(() => {
        this.owner.register(
          'component:with-block',
          template('In layout - someProp: {{attrs.someProp}} - {{yield}}', {
            component: templateOnly(),
            strictMode: false,
          })
        );
      }, 'Using {{attrs}} to reference named arguments is not supported. {{attrs.someProp}} should be updated to {{@someProp}}. (L1:C24) ');
    }

    '@test `{{#let blah as |foo|}}` does not affect `<Foo />` resolution'() {
      this.owner.register(
        'component:foo',
        setComponentTemplate(precompileTemplate('foo component'), templateOnly())
      );

      this.render('{{#let "foo block param" as |foo|}}<Foo />{{/let}}');

      this.assertText('foo component');

      runTask(() => this.rerender());

      this.assertText('foo component');
    }
  }
);
