import { defineComponent, RenderTest, jitSuite, test } from '@glimmer-workspace/integration-tests';

class OwnerTest extends RenderTest {
  static suiteName = 'non-strict-mode-templates: [owner]';

  @test
  'resolution mode components defined within strict mode components receive correct owner during compilation'() {
    this.registerComponent('TemplateOnly', 'Foo', 'Hello, world!');

    const Bar = defineComponent(null, '<Foo/>');
    const Baz = defineComponent({ Bar }, '<Bar/>');

    this.renderComponent(Baz);
  }
}

jitSuite(OwnerTest);
