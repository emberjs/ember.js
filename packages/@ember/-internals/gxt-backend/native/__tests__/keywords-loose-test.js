// gxt NATIVE layer: the keywords `mut`, `readonly` and `unbound`
// (native/keywords.ts) in loose-mode templates and in templates compiled at
// runtime. The gxt compiler lowers a free keyword to a call of the helper
// (NATIVE_FLAGS.EMBER_KEYWORDS): a build-time `precompileTemplate(…)` imports
// it, and the runtime compiler binds it (RenderingTestCase#render, the
// runtime `template()`: native/runtime-compile.ts).
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@ember/component';
import templateOnly from '@ember/component/template-only';
import { on } from '@ember/modifier';
import { set } from '@ember/object';
import { template } from '@ember/template-compiler/runtime';
import { tracked } from '@glimmer/tracking';
import Component from '@glimmer/component';
import { DEBUG } from '@glimmer/env';
import { RenderingTestCase, moduleFor, runTask } from 'internal-test-helpers';

const NOT_A_PATH = /You can only pass a path to mut/;

moduleFor(
  'gxt-native | keywords in loose-mode and runtime templates',
  class extends RenderingTestCase {
    // The template `source`, which gives `(mut …)` something that is no path,
    // does not render (development builds).
    refused(assert, source) {
      if (!DEBUG) {
        assert.expect(0);
        return;
      }
      this.owner.register(
        'component:x-show',
        setComponentTemplate(precompileTemplate('{{@value}}'), templateOnly())
      );
      assert.throws(
        () => this.render(source, { first: true, name: 'Zoey', other: 'Tomster' }),
        NOT_A_PATH
      );
    }

    ['@test (fn (mut this.path) value) in a build-time loose template sets the property'](assert) {
      let counter;
      this.owner.register(
        'component:x-counter',
        setComponentTemplate(
          precompileTemplate(
            '<button {{on "click" (fn (mut this.count) 5)}}>five</button><p>{{this.count}}</p>'
          ),
          class extends Component {
            @tracked count = 0;
            constructor(owner, args) {
              super(owner, args);
              counter = this;
            }
          }
        )
      );

      this.render('<XCounter />');
      this.assertText('five0');

      runTask(() => this.element.querySelector('button').click());
      assert.strictEqual(counter.count, 5);
      this.assertText('five5');
    }

    ['@test (mut this.path) of a runtime template is the value for the component, which sets it with (fn (mut @arg))'](
      assert
    ) {
      this.owner.register(
        'component:x-child',
        setComponentTemplate(
          precompileTemplate(
            '<span>{{@value}}</span><button {{on "click" (fn (mut @value) "from the child")}}>set</button>'
          ),
          templateOnly()
        )
      );

      this.render('{{x-child value=(mut this.name)}}|<XChild @value={{mut this.model.title}} />', {
        name: 'Zoey',
        model: { title: 'Ms' },
      });
      this.assertText('Zoeyset|Msset');
      this.assertStableRerender();

      runTask(() => set(this.context, 'name', 'Tomster'));
      this.assertText('Tomsterset|Msset');

      let [first, second] = this.element.querySelectorAll('button');
      runTask(() => first.click());
      assert.strictEqual(this.context.name, 'from the child');
      runTask(() => second.click());
      assert.strictEqual(this.context.model.title, 'from the child', 'a nested path');
      this.assertText('from the childset|from the childset');
    }

    ['@test <Input @value={{mut this.path}} /> of a runtime template writes what is typed'](
      assert
    ) {
      this.render('<Input @value={{mut this.name}} />', { name: 'Zoey' });
      let input = this.element.querySelector('input');
      assert.strictEqual(input.value, 'Zoey');

      runTask(() => {
        input.value = 'Tomster';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.strictEqual(this.context.name, 'Tomster');
    }

    ['@test a literal is no path for mut in a runtime template'](assert) {
      this.refused(assert, '{{x-show value=(mut "literal")}}');
    }

    ['@test the result of a helper is no path for mut in a runtime template'](assert) {
      this.refused(assert, '{{x-show value=(mut (concat this.name "!"))}}');
    }

    ['@test one of two paths is no path for mut in a runtime template'](assert) {
      this.refused(assert, '{{x-show value=(mut (if this.first this.name this.other))}}');
    }

    ['@test (fn (mut this.path) value) in a runtime template sets the property'](assert) {
      this.render('<button {{on "click" (fn (mut this.count) 5)}}>five</button>{{this.count}}', {
        count: 0,
      });
      this.assertText('five0');

      runTask(() => this.element.querySelector('button').click());
      assert.strictEqual(this.context.count, 5);
      this.assertText('five5');
    }

    ['@test (fn (mut @arg.path) value) in a strict-mode runtime template() sets the property'](
      assert
    ) {
      let state = { count: 0 };
      this.owner.register(
        'component:x-five',
        template('<button {{on "click" (fn (mut @state.count) 5)}}>five</button>', {
          scope: () => ({ on }),
        })
      );
      this.render('<XFive @state={{this.state}} />', { state });

      runTask(() => this.element.querySelector('button').click());
      assert.strictEqual(state.count, 5);
    }

    ['@test (readonly this.path) of a runtime template is the value; <Input> does not write it'](
      assert
    ) {
      this.render('<p>{{readonly this.name}}</p><Input @value={{readonly this.name}} />', {
        name: 'Zoey',
      });
      let input = this.element.querySelector('input');
      assert.strictEqual(this.element.querySelector('p').textContent, 'Zoey');
      assert.strictEqual(input.value, 'Zoey');

      runTask(() => {
        input.value = 'Tomster';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      assert.strictEqual(this.context.name, 'Zoey', 'the property is not set');

      runTask(() => set(this.context, 'name', 'Yehuda'));
      assert.strictEqual(this.element.querySelector('p').textContent, 'Yehuda');
      assert.strictEqual(input.value, 'Yehuda');
    }

    ['@test (unbound this.path) of a runtime template is the value as it is first read']() {
      this.render('{{this.name}}|{{unbound this.name}}|{{if (unbound this.shown) "yes" "no"}}', {
        name: 'Zoey',
        shown: true,
      });
      this.assertText('Zoey|Zoey|yes');
      this.assertStableRerender();

      runTask(() => {
        set(this.context, 'name', 'Tomster');
        set(this.context, 'shown', false);
      });
      this.assertText('Tomster|Zoey|yes');
    }

    ['@test a strict-mode runtime template() has the keywords, and a name of its scope comes first'](
      assert
    ) {
      class State {
        @tracked name = 'Zoey';
      }
      let state = new State();
      let Show = template('<span>{{@value}}</span>');
      let Keywords = template(
        '<Show @value={{mut @state.name}} /><Show @value={{readonly @state.name}} /><Show @value={{unbound @state.name}} />',
        { scope: () => ({ Show }) }
      );
      let unbound = (text) => `own ${text}`;
      let Scoped = template('<Show @value={{unbound @state.name}} />', {
        scope: () => ({ Show, unbound }),
      });
      this.owner.register('component:x-keywords', Keywords);
      this.owner.register('component:x-scoped', Scoped);

      this.render('<XKeywords @state={{this.state}} />|<XScoped @state={{this.state}} />', {
        state,
      });
      this.assertText('ZoeyZoeyZoey|own Zoey');

      runTask(() => (state.name = 'Tomster'));
      this.assertText('TomsterTomsterZoey|own Tomster');
      assert.strictEqual(state.name, 'Tomster');
    }
  }
);
