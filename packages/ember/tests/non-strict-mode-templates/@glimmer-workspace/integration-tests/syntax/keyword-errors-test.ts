import { KEYWORDS_TYPES } from '@glimmer/syntax';
import { jitSuite, preprocess, RenderTest, test } from '@glimmer-workspace/integration-tests';

type KeywordName = keyof typeof KEYWORDS_TYPES;
const KEYWORDS = Object.keys(KEYWORDS_TYPES) as KeywordName[];

for (const keyword of KEYWORDS) {
  class KeywordSyntaxErrors extends RenderTest {
    static suiteName = `non-strict-mode-templates: \`${keyword}\` keyword syntax errors`;

    @test
    'keyword can be used as a value in non-strict mode'() {
      preprocess(`{{some-helper ${keyword}}}`, { meta: { moduleName: 'test-module' } });
    }

    @test
    'keyword can be yielded as a parameter in other keywords in non-strict mode'() {
      preprocess(
        `
          {{#let this.value as |${keyword}|}}
            {{some-helper ${keyword}}}
          {{/let}}
        `,
        { meta: { moduleName: 'test-module' } }
      );
    }

    @test
    'keyword can be yielded as a parameter in curly invocation in non-strict mode'() {
      preprocess(
        `
          {{#my-component this.value as |${keyword}|}}
            {{some-helper ${keyword}}}
          {{/my-component}}
        `,
        { meta: { moduleName: 'test-module' } }
      );
    }

    @test
    'keyword can be yielded as a parameter in component blocks in non-strict mode'() {
      preprocess(
        `
          <SomeComponent as |${keyword}|>
            {{some-helper ${keyword}}}
          </SomeComponent>
        `,
        { meta: { moduleName: 'test-module' } }
      );
    }

    @test
    'keyword can be yielded as a parameter in component named blocks in non-strict mode'() {
      preprocess(
        `
          <SomeComponent>
            <:main as |${keyword}|>
              {{some-helper ${keyword}}}
            </:main>
          </SomeComponent>
        `,
        { meta: { moduleName: 'test-module' } }
      );
    }
  }

  jitSuite(KeywordSyntaxErrors);
}
