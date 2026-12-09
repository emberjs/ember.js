import { RenderingTestCase, moduleFor, strip } from 'internal-test-helpers';

import { tracked } from '@glimmer/tracking';
import { settled } from '@ember/test-helpers';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';

import Component from '@glimmer/component';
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

moduleFor(
  'Syntax test: {{#if}}',
  class extends RenderingTestCase {
    async ['@test using `if` with an `{{each}}` destroys components when transitioning to and from inverse (GH #12267)'](
      assert
    ) {
      let destroyedChildrenCount = 0;

      class State {
        @tracked cond = true;
        numbers = [1, 2, 3];
      }

      let state = new State();

      this.owner.register(
        'component:foo-bar',
        setComponentTemplate(
          precompileTemplate('{{@number}}'),
          class extends Component {
            willDestroy() {
              super.willDestroy();
              destroyedChildrenCount++;
            }
          }
        )
      );

      this.render(
        strip`
      {{#if this.state.cond}}
        {{#each this.state.numbers as |number|}}
          {{foo-bar number=number}}
        {{/each}}
      {{else}}
        Nothing Here!
      {{/if}}`,
        { state }
      );

      this.assertText('123');

      this.rerender();
      await settled();

      this.assertText('123');

      state.cond = false;
      await settled();

      this.assertText('Nothing Here!');
      assert.equal(destroyedChildrenCount, 3, 'the children were properly destroyed');

      state.cond = true;
      await settled();

      this.assertText('123');
    }

    async ['@test looking up `undefined` property defaults to false']() {
      class State {
        @tracked foo = {};
      }

      let state = new State();

      this.render(
        strip`
      {{#if this.state.foo.bar.baz}}
        Here!
      {{else}}
        Nothing Here!
      {{/if}}`,
        { state }
      );

      this.assertText('Nothing Here!');

      this.rerender();
      await settled();

      this.assertText('Nothing Here!');

      state.foo = { bar: { baz: true } };
      await settled();

      this.assertText('Here!');

      state.foo = {};
      await settled();

      this.assertText('Nothing Here!');
    }
  }
);
