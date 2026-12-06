import { jitSuite, RenderTest, test } from '@glimmer-workspace/integration-tests';

class GlimmerComponents extends RenderTest {
  static suiteName = 'non-strict-mode-templates: Glimmer';

  @test
  'invoking dynamic component (path) via angle brackets does not support implicit `this` fallback'() {
    this.assert.throws(() => {
      this.registerComponent('TemplateOnly', 'Test', '<stuff.Foo />');
    }, /stuff is not in scope/u);
  }
}

jitSuite(GlimmerComponents);
