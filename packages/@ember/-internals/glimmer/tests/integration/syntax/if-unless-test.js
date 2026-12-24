import { moduleFor } from 'internal-test-helpers';

import { IfUnlessWithSyntaxTest } from '../../utils/shared-conditional-tests';

moduleFor(
  'Syntax test: {{#if}} with inverse',
  class extends IfUnlessWithSyntaxTest {
    templateFor({ cond, truthy, falsy }) {
      return `{{#if ${cond}}}${truthy}{{else}}${falsy}{{/if}}`;
    }
  }
);

moduleFor(
  'Syntax test: {{#unless}} with inverse',
  class extends IfUnlessWithSyntaxTest {
    templateFor({ cond, truthy, falsy }) {
      return `{{#unless ${cond}}}${falsy}{{else}}${truthy}{{/unless}}`;
    }
  }
);

moduleFor(
  'Syntax test: {{#if}} and {{#unless}} without inverse',
  class extends IfUnlessWithSyntaxTest {
    templateFor({ cond, truthy, falsy }) {
      return `{{#if ${cond}}}${truthy}{{/if}}{{#unless ${cond}}}${falsy}{{/unless}}`;
    }
  }
);
