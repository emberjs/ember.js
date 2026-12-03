import { jitSuite, RenderTest, test } from '@glimmer-workspace/integration-tests';

class AttributesTests extends RenderTest {
  static suiteName = 'non-strict-mode-templates: Attributes';

  @test
  'helpers shadow self'() {
    this.registerHelper('foo', () => {
      return 'hello';
    });

    this.render('<div data-test="{{foo}}"></div>', { foo: 'bye' });
    this.assertHTML('<div data-test="hello"></div>');
    this.assertStableRerender();

    this.rerender({ foo: 'bar' });
    this.assertHTML('<div data-test="hello"></div>');
    this.assertStableNodes();

    this.rerender({ foo: 'bye' });
    this.assertHTML('<div data-test="hello"></div>');
    this.assertStableNodes();
  }
}

jitSuite(AttributesTests);
