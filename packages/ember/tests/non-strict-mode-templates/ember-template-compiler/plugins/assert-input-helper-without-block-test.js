import { moduleFor, AbstractTestCase } from 'internal-test-helpers';
import { compile } from 'ember-template-compiler';

moduleFor(
  'non-strict-mode-templates: ember-template-compiler: assert-input-helper-without-block',
  class extends AbstractTestCase {
    ['@test Using {{#input}}{{/input}} is not valid']() {
      let expectedMessage = `The {{input}} helper cannot be used in block form. ('baz/foo-bar' @ L1:C0) `;

      expectAssertion(() => {
        compile('{{#input value="123"}}Completely invalid{{/input}}', {
          moduleName: 'baz/foo-bar',
        });
      }, expectedMessage);
    }
  }
);
