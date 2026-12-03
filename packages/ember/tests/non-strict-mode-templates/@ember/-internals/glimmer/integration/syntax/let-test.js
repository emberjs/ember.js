import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';

import { set } from '@ember/object';

moduleFor(
  'non-strict-mode-templates: Syntax test: {{#let as}}',
  class extends RenderingTestCase {
    ['@test the scoped variable is not available outside the {{#let}} block.']() {
      this.render(`{{name}}-{{#let this.other as |name|}}{{name}}{{/let}}-{{name}}`, {
        other: 'Yehuda',
      });

      this.assertText('-Yehuda-');

      runTask(() => this.rerender());

      this.assertText('-Yehuda-');

      runTask(() => set(this.context, 'other', 'Chad'));

      this.assertText('-Chad-');

      runTask(() => set(this.context, 'name', 'Tom'));

      this.assertText('-Chad-');

      runTask(() => {
        set(this.context, 'other', 'Yehuda');
      });

      this.assertText('-Yehuda-');
    }

    ['@test `attrs` can be used as a block param [GH#14678]']() {
      this.render('{{#let this.hash as |attrs|}}[{{this.hash.foo}}-{{attrs.foo}}]{{/let}}', {
        hash: { foo: 'foo' },
      });

      this.assertText('[foo-foo]');

      runTask(() => this.rerender());

      this.assertText('[foo-foo]');

      runTask(() => this.context.set('hash.foo', 'FOO'));

      this.assertText('[FOO-FOO]');

      runTask(() => this.context.set('hash.foo', 'foo'));

      this.assertText('[foo-foo]');
    }
  }
);

moduleFor(
  'non-strict-mode-templates: Syntax test: Multiple {{#let as}} helpers',
  class extends RenderingTestCase {
    ['@test the scoped variable is not available outside the {{#let}} block']() {
      this.render(
        `{{ring}}-{{#let this.first as |ring|}}{{ring}}-{{#let this.fifth as |ring|}}{{ring}}-{{#let this.ninth as |ring|}}{{ring}}-{{/let}}{{ring}}-{{/let}}{{ring}}-{{/let}}{{ring}}`,
        {
          first: 'Limbo',
          fifth: 'Wrath',
          ninth: 'Treachery',
        }
      );

      this.assertText('-Limbo-Wrath-Treachery-Wrath-Limbo-');

      runTask(() => this.rerender());

      this.assertText('-Limbo-Wrath-Treachery-Wrath-Limbo-');

      runTask(() => {
        set(this.context, 'fifth', 'D');
      });

      this.assertText('-Limbo-D-Treachery-D-Limbo-');

      runTask(() => {
        set(this.context, 'first', 'I');
        set(this.context, 'ninth', 'K');
      });

      this.assertText('-I-D-K-D-I-');

      runTask(() => {
        set(this.context, 'first', 'Limbo');
        set(this.context, 'fifth', 'Wrath');
        set(this.context, 'ninth', 'Treachery');
      });

      this.assertText('-Limbo-Wrath-Treachery-Wrath-Limbo-');
    }
  }
);
