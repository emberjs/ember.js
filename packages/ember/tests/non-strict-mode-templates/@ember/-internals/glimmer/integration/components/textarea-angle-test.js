import { RenderingTestCase, moduleFor } from 'internal-test-helpers';

moduleFor(
  'non-strict-mode-templates: Components test: <Textarea>',
  class extends RenderingTestCase {
    ['@test Should catch <TextArea />` typo']() {
      expectAssertion(() => {
        this.render('<TextArea />');
      }, 'Could not find component `<TextArea />` (did you mean `<Textarea />`?)');
    }
  }
);
