import { RenderingTestCase, moduleFor, strip, runTask } from 'internal-test-helpers';
import EmberObject, { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import Component from '@glimmer/component';
import { IfUnlessWithSyntaxTest } from '../../../../../../../../@ember/-internals/glimmer/tests/utils/shared-conditional-tests';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#if}} with inverse',
    class extends IfUnlessWithSyntaxTest {
      templateFor({ cond, truthy, falsy }) {
        return `{{#if ${cond}}}${truthy}{{else}}${falsy}{{/if}}`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#unless}} with inverse',
    class extends IfUnlessWithSyntaxTest {
      templateFor({ cond, truthy, falsy }) {
        return `{{#unless ${cond}}}${falsy}{{else}}${truthy}{{/unless}}`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#if}} and {{#unless}} without inverse',
    class extends IfUnlessWithSyntaxTest {
      templateFor({ cond, truthy, falsy }) {
        return `{{#if ${cond}}}${truthy}{{/if}}{{#unless ${cond}}}${falsy}{{/unless}}`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Syntax test: {{#if}}',
    class extends RenderingTestCase {
      ['@test an EmberObject instance is truthy']() {
        this.render('{{#if this.cond}}T{{else}}F{{/if}}', { cond: EmberObject.create() });
        this.assertText('T');

        runTask(() => set(this.context, 'cond', null));
        this.assertText('F');

        runTask(() => set(this.context, 'cond', EmberObject.create({ foo: 'bar' })));
        this.assertText('T');
      }

      ['@test using `if` with an `{{each}}` destroys components when transitioning to and from inverse (GH #12267)'](
        assert
      ) {
        let destroyedChildrenCount = 0;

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
      {{#if this.cond}}
        {{#each this.numbers as |number|}}
          {{foo-bar number=number}}
        {{/each}}
      {{else}}
        Nothing Here!
      {{/if}}`,
          { cond: true, numbers: [1, 2, 3] }
        );

        this.assertText('123');

        runTask(() => this.rerender());

        this.assertText('123');

        runTask(() => set(this.context, 'cond', false));

        this.assertText('Nothing Here!');
        assert.equal(destroyedChildrenCount, 3, 'the children were properly destroyed');

        runTask(() => set(this.context, 'cond', true));

        this.assertText('123');
      }

      ['@test looking up `undefined` property defaults to false']() {
        this.render(
          strip`
      {{#if this.foo.bar.baz}}
        Here!
      {{else}}
        Nothing Here!
      {{/if}}`,
          { foo: {} }
        );

        this.assertText('Nothing Here!');

        runTask(() => this.rerender());

        this.assertText('Nothing Here!');

        runTask(() => set(this.context, 'foo', { bar: { baz: true } }));

        this.assertText('Here!');

        runTask(() => set(this.context, 'foo', {}));

        this.assertText('Nothing Here!');
      }
    }
  );
}
