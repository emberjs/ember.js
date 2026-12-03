import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';
import { setComponentTemplate } from '@glimmer/manager';

import Component from '@glimmer/component';
import { template } from '@ember/template-compiler/runtime';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'non-strict-mode-templates: AngleBracket Invocation',
  class extends RenderingTestCase {
    '@test it can resolve <XBlah /> to x-blah'() {
      this.owner.register(
        'component:x-blah',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<XBlah />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }

    '@test it can resolve <X-Blah /> to x-blah'() {
      this.owner.register(
        'component:x-blah',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<X-Blah />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }

    '@test it can render a single word component name'() {
      this.owner.register(
        'component:foo',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<Foo />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }

    '@test it can not render a component name without initial capital letter'(assert) {
      this.owner.register(
        'component:div',
        class extends Component {
          constructor() {
            super(...arguments);
            assert.ok(false, 'should not have created component');
          }
        }
      );

      this.render('<div></div>');

      this.assertElement(this.firstChild, { tagName: 'div', content: '' });
    }

    '@test can not invoke curried components with an implicit `this` path'(assert) {
      assert.throws(() => {
        // attempting to compile this template will throw
        this.owner.register(
          'component:test-harness',
          template('<foo.bar />', { component: class extends Component {}, strictMode: false })
        );
      }, /Error: You used foo.bar as a tag name, but foo is not in scope/);
    }
  }
);

moduleFor(
  'non-strict-mode-templates: AngleBracket Invocation Nested Lookup',
  class extends RenderingTestCase {
    '@test it can resolve <Foo::Bar::BazBing /> to foo/bar/baz-bing'() {
      this.owner.register(
        'component:foo/bar/baz-bing',
        setComponentTemplate(precompileTemplate('hello'), class extends Component {})
      );

      this.render('<Foo::Bar::BazBing />');

      this.assertText('hello');

      runTask(() => this.rerender());

      this.assertText('hello');
    }
  }
);
