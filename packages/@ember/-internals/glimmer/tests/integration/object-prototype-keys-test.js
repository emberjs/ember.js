import { RenderingTestCase, defineSimpleModifier, moduleFor } from 'internal-test-helpers';
import { template } from '@ember/template-compiler/runtime';
import { helper } from '@ember/-internals/glimmer';
import ResolverImpl from '../../lib/resolver';
import RouterResolver from '../../lib/router-resolver';

const OBJECT_PROTO_KEYS = ['toString', 'valueOf', 'constructor', 'hasOwnProperty', '__proto__'];

moduleFor(
  'Glimmer Resolver & Template Rendering - Object.prototype keys',
  class extends RenderingTestCase {
    '@test ResolverImpl and RouterResolver do not leak Object.prototype methods'(assert) {
      for (let [label, resolver] of [
        ['ResolverImpl', new ResolverImpl()],
        ['RouterResolver', new RouterResolver()],
      ]) {
        for (let key of OBJECT_PROTO_KEYS) {
          assert.strictEqual(
            resolver.lookupHelper(key, this.owner),
            null,
            `${label}.lookupHelper('${key}') returns null when unregistered`
          );
          assert.strictEqual(
            resolver.lookupBuiltInHelper(key),
            null,
            `${label}.lookupBuiltInHelper('${key}') returns null`
          );
          assert.strictEqual(
            resolver.lookupModifier(key, this.owner),
            null,
            `${label}.lookupModifier('${key}') returns null when unregistered`
          );
          assert.strictEqual(
            resolver.lookupBuiltInModifier(key),
            null,
            `${label}.lookupBuiltInModifier('${key}') returns null`
          );
        }

        assert.ok(
          resolver.lookupHelper('hash', this.owner),
          `${label}.lookupHelper('hash') still resolves built-in helper`
        );
        assert.ok(
          resolver.lookupModifier('on', this.owner),
          `${label}.lookupModifier('on') still resolves built-in modifier`
        );
      }

      let routerResolver = new RouterResolver();
      assert.ok(
        routerResolver.lookupBuiltInHelper('-outlet'),
        'RouterResolver still resolves -outlet'
      );
      assert.ok(
        routerResolver.lookupBuiltInHelper('-mount'),
        'RouterResolver still resolves -mount'
      );
    }

    '@test ResolverImpl and RouterResolver resolve registered helpers and modifiers named after Object.prototype'(
      assert
    ) {
      let toStringHelper = helper(() => 'custom-toString');
      let constructorHelper = helper(() => 'custom-constructor');
      let toStringModifier = defineSimpleModifier((element) => {
        element.setAttribute('data-mod', 'toString');
      });

      this.owner.register('helper:toString', toStringHelper);
      this.owner.register('helper:constructor', constructorHelper);
      this.owner.register('modifier:toString', toStringModifier);

      for (let [label, resolver] of [
        ['ResolverImpl', new ResolverImpl()],
        ['RouterResolver', new RouterResolver()],
      ]) {
        assert.strictEqual(
          resolver.lookupHelper('toString', this.owner),
          toStringHelper,
          `${label}.lookupHelper('toString') returns registered helper`
        );
        assert.strictEqual(
          resolver.lookupHelper('constructor', this.owner),
          constructorHelper,
          `${label}.lookupHelper('constructor') returns registered helper`
        );
        assert.strictEqual(
          resolver.lookupModifier('toString', this.owner),
          toStringModifier,
          `${label}.lookupModifier('toString') returns registered modifier`
        );
      }

      this.owner.register(
        'helper:hash',
        helper(() => 'bad')
      );
      expectAssertion(() => {
        new ResolverImpl().lookupHelper('hash', this.owner);
      }, /You attempted to overwrite the built-in helper "hash" which is not allowed/);
    }

    '@test loose-mode helpers, modifiers, and block components named after Object.prototype render cleanly'() {
      this.registerHelper('toString', () => 'helper-toString');
      this.registerHelper('valueOf', ([v]) => `helper-valueOf:${v}`);
      this.registerHelper('constructor', ([v]) => `helper-constructor:${v}`);
      this.registerHelper('pass-through', (_params, hash) => hash.val);

      this.owner.register(
        'modifier:toString',
        defineSimpleModifier((element) => {
          element.setAttribute('data-tostring-mod', 'applied');
        })
      );
      this.owner.register(
        'modifier:constructor',
        defineSimpleModifier((element) => {
          element.setAttribute('data-constructor-mod', 'applied');
        })
      );
      this.owner.register('component:hasOwnProperty', template('[block:{{yield}}]'));

      this.render(
        `{{toString}}|{{valueOf "ok"}}|{{concat (constructor "a")}}|<div {{toString}} {{constructor}} data-val={{toString}}></div>|{{pass-through val=(toString)}}|{{#hasOwnProperty}}body{{/hasOwnProperty}}`
      );

      this.assertHTML(
        'helper-toString|helper-valueOf:ok|helper-constructor:a|<div data-val="helper-toString" data-tostring-mod="applied" data-constructor-mod="applied"></div>|helper-toString|[block:body]'
      );
      this.assertStableRerender();
    }

    '@test HTML elements and attributes named after Object.prototype render without corruption'(
      assert
    ) {
      this.render(
        `<toString><constructor toString="a" constructor="b" valueOf="c" hasOwnProperty="d">hello</constructor></toString>`
      );

      let outer = this.firstChild;
      assert.strictEqual(outer.tagName.toLowerCase(), 'tostring', 'outer element tag preserved');
      let inner = outer.firstChild;
      assert.strictEqual(inner.tagName.toLowerCase(), 'constructor', 'inner element tag preserved');
      assert.strictEqual(inner.getAttribute('tostring'), 'a', 'toString attribute preserved');
      assert.strictEqual(inner.getAttribute('constructor'), 'b', 'constructor attribute preserved');
      assert.strictEqual(inner.getAttribute('valueof'), 'c', 'valueOf attribute preserved');
      assert.strictEqual(
        inner.getAttribute('hasownproperty'),
        'd',
        'hasOwnProperty attribute preserved'
      );
      assert.strictEqual(inner.getAttribute('undefined'), null, 'no corrupted undefined attribute');
      assert.strictEqual(inner.textContent, 'hello', 'element text content preserved');
      this.assertStableRerender();
    }

    async '@test strict-mode template() with empty explicit scope treats Object.prototype tag as HTML element'(
      assert
    ) {
      await this.renderComponentModule(() => {
        return template(
          '<toString data-check="ok"><div toString="a" constructor="b">hello</div></toString>',
          {
            scope: () => ({}),
          }
        );
      });

      let outer = this.firstChild;
      assert.strictEqual(
        outer.tagName.toLowerCase(),
        'tostring',
        'lowercase <toString> with empty scope renders as HTML element, not component'
      );
      assert.strictEqual(outer.getAttribute('data-check'), 'ok');
      let div = outer.firstChild;
      assert.strictEqual(div.getAttribute('tostring'), 'a');
      assert.strictEqual(div.getAttribute('constructor'), 'b');
      this.assertStableRerender();
    }

    async '@test strict-mode template() with explicit own Object.prototype locals renders cleanly'() {
      await this.renderComponentModule(() => {
        let toString = () => 'local-toString';
        let valueOf = () => 'local-valueOf';
        return template('{{toString}}|{{valueOf}}', {
          scope: () => ({ toString, valueOf }),
        });
      });

      this.assertHTML('local-toString|local-valueOf');
      this.assertStableRerender();
    }

    async '@test named blocks handle Object.prototype block names cleanly across static and dynamic invocations'() {
      await this.renderComponentModule(() => {
        let Box = template(
          'hasToString={{has-block "toString"}}|hasValueOf={{has-block "valueOf"}}|content={{#if (has-block "toString")}}{{yield to="toString"}}{{else}}none{{/if}}'
        );

        return template(
          '[<Box />][<Box><:toString>from-static</:toString></Box>][{{#let (component Box) as |DynBox|}}<DynBox />{{/let}}][{{#let (component Box) as |DynBox|}}<DynBox><:toString>from-dynamic</:toString></DynBox>{{/let}}]',
          {
            scope: () => ({ Box }),
          }
        );
      });

      this.assertHTML(
        '[hasToString=false|hasValueOf=false|content=none][hasToString=true|hasValueOf=false|content=from-static][hasToString=false|hasValueOf=false|content=none][hasToString=true|hasValueOf=false|content=from-dynamic]'
      );
      this.assertStableRerender();
    }
  }
);
