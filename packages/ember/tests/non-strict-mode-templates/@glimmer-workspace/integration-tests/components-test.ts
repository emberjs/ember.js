import { jitSuite, RenderTest, stripTight, test } from '@glimmer-workspace/integration-tests';

class DynamicComponentTest extends RenderTest {
  static suiteName = 'non-strict-mode-templates: [components] dynamic components';

  @test
  'initially missing, then present, then missing'() {
    this.registerComponent('Glimmer', 'FooBar', `<p>{{@arg1}}</p>`);

    this.render(
      stripTight`
        <div>
          {{component this.something arg1="hello"}}
        </div>
      `,
      {
        something: undefined,
      }
    );
    this.assertHTML('<div><!----></div>');

    this.rerender({ something: 'foo-bar' });
    this.assertHTML('<div><p>hello</p></div>');

    this.rerender({ something: undefined });
    this.assertHTML('<div><!----></div>');
  }
}

jitSuite(DynamicComponentTest);
