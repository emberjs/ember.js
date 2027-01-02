// gxt NATIVE layer: a dynamic component follows the path it is given, also
// where a member of the path is a property that is not tracked and `set()`
// changes it. Glimmer reads the path through references, which consume the
// tag of each member; the native build taps each member of the path.
import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import templateOnly from '@ember/component/template-only';
import { setComponentTemplate } from '@glimmer/manager';

const Foo = setComponentTemplate(precompileTemplate('Foo'), templateOnly());
const Bar = setComponentTemplate(precompileTemplate('Bar'), templateOnly());

moduleFor(
  'gxt-native | a dynamic component follows its path',
  class extends RenderingTestCase {
    ['@test a property of the template`s this']() {
      this.render('[{{component this.value}}|<this.value />]', { value: Foo });
      this.assertText('[Foo|Foo]');

      runTask(() => set(this.context, 'value', Bar));
      this.assertText('[Bar|Bar]');

      runTask(() => set(this.context, 'value', null));
      this.assertText('[|]');

      runTask(() => set(this.context, 'value', Foo));
      this.assertText('[Foo|Foo]');
    }

    ['@test a deeper path of this']() {
      let model = { component: Foo };
      this.render('[{{component this.model.component}}|<this.model.component />]', { model });
      this.assertText('[Foo|Foo]');

      runTask(() => set(model, 'component', Bar));
      this.assertText('[Bar|Bar]');

      runTask(() => set(this.context, 'model', { component: Foo }));
      this.assertText('[Foo|Foo]');
    }

    ['@test a property of an argument`s value']() {
      let model = { component: Foo };
      this.owner.register(
        'component:x-holder',
        setComponentTemplate(
          precompileTemplate('[{{component @model.component}}|<@model.component />]'),
          templateOnly()
        )
      );
      this.render('<XHolder @model={{this.model}} />', { model });
      this.assertText('[Foo|Foo]');

      runTask(() => set(model, 'component', Bar));
      this.assertText('[Bar|Bar]');
    }

    ['@test a property of a block param']() {
      let items = [{ component: Foo }, { component: Bar }];
      this.render(
        '{{#each this.items as |item|}}[{{component item.component}}|<item.component />]{{/each}}',
        { items }
      );
      this.assertText('[Foo|Foo][Bar|Bar]');

      runTask(() => set(items[0], 'component', Bar));
      this.assertText('[Bar|Bar][Bar|Bar]');

      runTask(() => set(items[1], 'component', Foo));
      this.assertText('[Bar|Bar][Foo|Foo]');
    }

    ['@test a property of a {{#let}} name']() {
      let model = { component: Foo };
      this.render('{{#let this.model as |m|}}[{{component m.component}}|<m.component />]{{/let}}', {
        model,
      });
      this.assertText('[Foo|Foo]');

      runTask(() => set(model, 'component', Bar));
      this.assertText('[Bar|Bar]');
    }

    ['@test the result of a helper']() {
      let map = { key: Foo };
      this.render('[{{component (get this.map "key")}}|{{component (if this.on this.a this.b)}}]', {
        map,
        on: true,
        a: Foo,
        b: Bar,
      });
      this.assertText('[Foo|Foo]');

      runTask(() => set(map, 'key', Bar));
      this.assertText('[Bar|Foo]');

      runTask(() => set(this.context, 'on', false));
      this.assertText('[Bar|Bar]');

      runTask(() => set(this.context, 'b', Foo));
      this.assertText('[Bar|Foo]');
    }
  }
);
