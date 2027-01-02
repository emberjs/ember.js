/**
 * Regression tests for compat-layer fixes where gxt-backend diverged from
 * classic Ember. The test page loads this file only in GXT builds
 * (`virtual:gxt-tests`).
 */
import {
  moduleFor,
  RenderingTestCase,
  ApplicationTestCase,
  runTask,
  runLoopSettled,
  ignoreDeprecation,
} from 'internal-test-helpers';
import { action, set } from '@ember/object';
import Controller from '@ember/controller';
import ObjectProxy from '@ember/object/proxy';
import Route from '@ember/routing/route';
import { precompileTemplate } from '@ember/template-compilation';
import { VERSION } from '@ember/version';
import * as templateCompiler from 'ember-template-compiler';
import { CustomComponentManager, componentCapabilities } from '../manager';
import { destroy } from '../destroyable';
import { getGxtRenderer } from '../gxt-bridge';
import { createCache, getValue, isConst } from '@glimmer/tracking/primitives/cache';

declare const QUnit: any;

QUnit.module('GXT correctness: CustomComponentManager', function () {
  function managerFor(delegate: object) {
    const manager = new CustomComponentManager(() => delegate);
    const state = manager.create({}, {}, { named: {}, positional: [] });
    return { manager, state };
  }

  QUnit.test(
    'didCreate / didUpdate call the delegate when it has asyncLifecycleCallbacks',
    function (assert: any) {
      const calls: string[] = [];
      const { manager, state } = managerFor({
        capabilities: componentCapabilities('3.13', {
          asyncLifecycleCallbacks: true,
          updateHook: true,
        }),
        createComponent: () => ({}),
        updateComponent() {},
        didCreateComponent: () => calls.push('didCreateComponent'),
        didUpdateComponent: () => calls.push('didUpdateComponent'),
      });

      manager.didCreate(state);
      manager.didUpdate(state);

      assert.deepEqual(calls, ['didCreateComponent', 'didUpdateComponent']);
    }
  );

  QUnit.test(
    'destroying the destroyable runs the delegate destroyComponent',
    async function (assert: any) {
      const calls: string[] = [];
      const { manager, state } = managerFor({
        capabilities: componentCapabilities('3.13', { destructor: true }),
        createComponent: () => ({}),
        destroyComponent: () => calls.push('destroyComponent'),
      });

      const destroyable = manager.getDestroyable(state);
      assert.strictEqual(destroyable, state, 'the bucket is the destroyable');
      destroy(destroyable);
      assert.deepEqual(calls, [], 'not yet when destroy returns: it is scheduled');

      await runLoopSettled();
      assert.deepEqual(calls, ['destroyComponent']);
    }
  );
});

QUnit.module('GXT correctness: ember-template-compiler shim', function () {
  QUnit.test('exports the public underscore-prefixed names', function (assert: any) {
    assert.strictEqual(typeof (templateCompiler as any)._buildCompileOptions, 'function');
    assert.strictEqual(typeof (templateCompiler as any)._transformsFor, 'function');
  });

  QUnit.test('VERSION is the Ember version', function (assert: any) {
    assert.strictEqual((templateCompiler as any).VERSION, VERSION);
  });

  QUnit.test('compile runs the AST plugins of plugins.ast', function (assert: any) {
    const removeDataTest = () => ({
      name: 'remove-data-test',
      visitor: {
        ElementNode(node: { attributes: Array<{ name: string }> }) {
          node.attributes = node.attributes.filter((attr) => attr.name !== 'data-test');
        },
      },
    });
    const factory = (templateCompiler as any).compile('<p data-test="x" class="y">z</p>', {
      plugins: { ast: [removeDataTest] },
    });
    const element = document.createElement('div');
    factory().render({}, element);
    assert.strictEqual(element.innerHTML, '<p class="y">z</p>');
  });
});

QUnit.module('GXT correctness: @glimmer/tracking/primitives/cache', function () {
  QUnit.test('isConst is the validator one (as upstream re-exports it)', function (assert: any) {
    const constCache = createCache(() => 123);
    assert.throws(
      () => isConst(constCache),
      /isConst\(\) can only be used on a cache once getValue\(\) has been called at least once/
    );
    getValue(constCache);
    assert.true(isConst(constCache), 'a cache that consumed no tags is constant');
  });
});

QUnit.module('GXT correctness: compile pipeline errors', function () {
  function compile(source: string, options: object = {}) {
    return getGxtRenderer()!.compilePipeline.compileTemplate!(source, options);
  }

  const failingPlugin = () => ({
    name: 'failing-plugin',
    visitor: {
      ElementNode() {
        throw new Error('plugin failed');
      },
    },
  });

  QUnit.test('compileTemplate throws a parse error', function (assert: any) {
    assert.throws(() => compile('<div>{{#if this.x}}</div>'), /Parse error on line 1/);
  });

  QUnit.test('compileTemplate throws the error of an AST plugin', function (assert: any) {
    assert.throws(() => compile('<p></p>', { plugins: { ast: [failingPlugin] } }), /plugin failed/);
  });

  QUnit.test('precompileTemplate throws a parse error', function (assert: any) {
    assert.throws(() => precompileTemplate('<div>{{#if this.x}}</div>'), /Parse error on line 1/);
  });

  QUnit.test('precompileTemplate throws the error of an AST plugin', function (assert: any) {
    assert.throws(
      // @ts-expect-error -- precompileTemplate's options type has no plugins; the runtime compile applies them
      () => precompileTemplate('<p></p>', { plugins: { ast: [failingPlugin] } }),
      /plugin failed/
    );
  });

  QUnit.test('the template compiler throws a parse error', function (assert: any) {
    assert.throws(
      () => templateCompiler.compile('<p>{{#each this.list as |item|}}</p>'),
      /Parse error on line 1/
    );
  });
});

moduleFor(
  'GXT correctness: {{#if}} truthiness',
  class extends RenderingTestCase {
    ['@test a plain object with a `content` key is truthy']() {
      this.render('{{#if this.obj}}yes{{else}}no{{/if}}', { obj: { content: '' } });
      this.assertText('yes');
    }

    ['@test an object that implements unknownProperty is truthy']() {
      this.render('{{#if this.obj}}yes{{else}}no{{/if}}', {
        obj: { unknownProperty() {}, setUnknownProperty() {} },
      });
      this.assertText('yes');
    }

    ['@test an ObjectProxy is truthy only when its content is']() {
      this.render('{{#if this.empty}}yes{{else}}no{{/if}}|{{#if this.full}}yes{{else}}no{{/if}}', {
        empty: ignoreDeprecation(() => ObjectProxy.create({ content: null })),
        full: ignoreDeprecation(() => ObjectProxy.create({ content: {} })),
      });
      this.assertText('no|yes');
    }
  }
);

moduleFor(
  'GXT correctness: URL sanitization',
  class extends RenderingTestCase {
    ['@test a bound href and xlink:href of an SVG <a> are sanitized, also on update'](assert: any) {
      this.render('<svg><a href={{this.url}}></a><a xlink:href={{this.url}}></a></svg>', {
        url: 'javascript:foo()',
      });
      const urls = () => {
        const [a, b] = this.element!.querySelectorAll('a');
        return [a!.getAttribute('href'), b!.getAttribute('xlink:href')];
      };
      assert.deepEqual(urls(), ['unsafe:javascript:foo()', 'unsafe:javascript:foo()']);

      runTask(() => set(this.context, 'url', 'http://foo.bar'));
      assert.deepEqual(urls(), ['http://foo.bar', 'http://foo.bar']);

      runTask(() => set(this.context, 'url', 'vbscript:foo()'));
      assert.deepEqual(urls(), ['unsafe:vbscript:foo()', 'unsafe:vbscript:foo()']);
    }

    ['@test a URL attribute written camelCased (formAction) is sanitized, also on update'](
      assert: any
    ) {
      this.render('<button formAction={{this.url}}></button>', { url: 'javascript:foo()' });
      const url = () => this.element!.querySelector('button')!.getAttribute('formaction');
      assert.strictEqual(url(), 'unsafe:javascript:foo()');

      runTask(() => set(this.context, 'url', 'http://foo.bar/derp'));
      assert.strictEqual(url(), 'http://foo.bar/derp');

      runTask(() => set(this.context, 'url', 'javascript:bar()'));
      assert.strictEqual(url(), 'unsafe:javascript:bar()');
    }

    ['@test a URL attribute that is a property of its element is removed for false, also on update'](
      assert: any
    ) {
      this.render('<form action={{this.url}}></form><button formAction={{this.url}}></button>', {
        url: false,
      });
      const urls = () => [
        this.element!.querySelector('form')!.getAttribute('action'),
        this.element!.querySelector('button')!.getAttribute('formaction'),
      ];
      assert.deepEqual(urls(), [null, null]);

      runTask(() => set(this.context, 'url', '/a'));
      assert.deepEqual(urls(), ['/a', '/a']);

      runTask(() => set(this.context, 'url', 'javascript:foo()'));
      assert.deepEqual(urls(), ['unsafe:javascript:foo()', 'unsafe:javascript:foo()']);

      runTask(() => set(this.context, 'url', false));
      assert.deepEqual(urls(), [null, null]);

      runTask(() => set(this.context, 'url', '/b'));
      assert.deepEqual(urls(), ['/b', '/b']);

      runTask(() => set(this.context, 'url', null));
      assert.deepEqual(urls(), [null, null]);
    }
  }
);

moduleFor(
  'GXT correctness: route models',
  class extends ApplicationTestCase {
    async ['@test rendering a route does not serialize its model'](assert: any) {
      let serialized = 0;
      const model = {
        name: 'Tomster',
        toJSON() {
          serialized++;
          return {};
        },
      };
      this.add(
        'route:application',
        class extends Route {
          model() {
            return model;
          }
        }
      );
      this.add('template:application', precompileTemplate('{{@model.name}}'));

      await this.visit('/');

      this.assertText('Tomster');
      assert.strictEqual(serialized, 0, 'the model was never passed to JSON.stringify');
    }
  }
);

moduleFor(
  'GXT correctness: route template actions',
  class extends ApplicationTestCase {
    async ['@test an action keeps its controller as this after a controller property changes'](
      assert: any
    ) {
      // A classic `action` in an extended controller is bound to the object it
      // is read from. The route template's first render reads it from the
      // controller; a later write to the controller must not rebind it to the
      // template's own context, whose writes would shadow the controller's.
      this.add(
        'controller:application',
        Controller.extend({
          count: 0,
          // @ts-expect-error -- action is typed as a decorator; classic extend() passes it a function
          bump: action(function (this: any) {
            this.incrementProperty('count');
          }),
        })
      );
      this.add(
        'template:application',
        precompileTemplate('<button id="bump" {{on "click" this.bump}}></button>{{this.count}}')
      );

      await this.visit('/');
      const controller = this.applicationInstance!.lookup('controller:application') as any;
      const button = () => this.element!.querySelector('#bump') as HTMLButtonElement;

      runTask(() => button().click());
      assert.strictEqual(controller.count, 1, 'the first click set the controller');

      runTask(() => button().click());
      assert.strictEqual(controller.count, 2, 'the second click set the controller too');
      this.assertText('2');
    }
  }
);

moduleFor(
  'GXT correctness: transforming setters',
  class extends ApplicationTestCase {
    async ['@test a write through a transforming setter renders what the getter returns'](
      assert: any
    ) {
      // A JS setter may store something other than the value written. The
      // route template's context and its cells must show what the getter
      // returns, and must not shadow the accessor.
      class ApplicationController extends Controller {
        _name = 'a';
        get name() {
          return this._name;
        }
        set name(value: string) {
          this._name = String(value).toUpperCase();
        }
      }
      this.add('controller:application', ApplicationController);
      this.add('template:application', precompileTemplate('{{this.name}}'));

      await this.visit('/');
      this.assertText('a');
      const controller = this.applicationInstance!.lookup('controller:application') as any;

      runTask(() => set(controller, 'name', 'b'));
      this.assertText('B');
      assert.strictEqual(controller.name, 'B', 'the getter returns what the setter stored');

      // A second write goes through the setter too.
      runTask(() => set(controller, 'name', 'c'));
      this.assertText('C');
    }
  }
);
