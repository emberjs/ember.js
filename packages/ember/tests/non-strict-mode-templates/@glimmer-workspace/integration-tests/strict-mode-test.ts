import { defineComponent, jitSuite, RenderTest, test } from '@glimmer-workspace/integration-tests';

class GeneralStrictModeTest extends RenderTest {
  static suiteName = 'non-strict-mode-templates: strict mode: general properties';

  @test
  'Can call helper in argument position as subexpression in non-strict template (cross-compat test)'() {
    this.registerHelper('plusOne', () => 'Hello, world!');
    this.registerComponent('TemplateOnly', 'Foo', '{{@value}}');
    this.registerComponent('TemplateOnly', 'Bar', '<Foo @value={{(plusOne)}}/>');

    this.render('<Bar/>');
    this.assertHTML('Hello, world!');
    this.assertStableRerender();
  }

  @test
  'works with a curried string component defined in a resolution mode component'() {
    this.registerComponent('TemplateOnly', 'Hello', 'Hello, world!');

    const Foo = defineComponent(null, '{{component "hello"}}');
    const Bar = defineComponent({ Foo }, '<Foo/>');

    this.renderComponent(Bar);
    this.assertHTML('Hello, world!');
    this.assertStableRerender();
  }
}

jitSuite(GeneralStrictModeTest);
