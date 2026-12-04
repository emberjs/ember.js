import {
  ApplicationTestCase,
  ModuleBasedTestResolver,
  moduleFor,
  expectClassicComponentDeprecation,
  testUnless,
} from 'internal-test-helpers';

import { ENV } from '@ember/-internals/environment';
import {
  Component as EmberComponent,
  renderComponent,
  setComponentManager,
} from '@ember/-internals/glimmer';
import Component from '@glimmer/component';
import type { InternalOwner } from '@ember/-internals/owner';
import Route from '@ember/routing/route';
import { assert, captureRenderTree } from '@ember/debug';
import Engine from '@ember/engine';
import type { EngineInstanceOptions } from '@ember/engine/instance';
import type EngineInstance from '@ember/engine/instance';
import type { CapturedRenderNode } from '@glimmer/interfaces';
import { componentCapabilities, setComponentTemplate } from '@glimmer/manager';
import templateOnlyComponent from '@ember/component/template-only';
import type { SimpleElement, SimpleNode } from '@simple-dom/interface';
import { precompileTemplate } from '@ember/template-compilation';
import { runTask } from 'internal-test-helpers/lib/run';
import templateOnly from '@ember/component/template-only';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { trackedObject } from '@ember/reactive/collections';

interface CapturedBounds {
  parentElement: SimpleElement;
  firstNode: SimpleNode;
  lastNode: SimpleNode;
}

function anyFunc() {}

type Expected<T> = T | ((actual: T) => boolean);

function isExpectedFunc<T>(expected: Expected<T>): expected is (actual: T) => boolean {
  return typeof expected === 'function';
}

interface ExpectedRenderNode {
  type: CapturedRenderNode['type'];
  name: CapturedRenderNode['name'];
  args: Expected<CapturedRenderNode['args']>;
  instance: Expected<CapturedRenderNode['instance']>;
  bounds: Expected<CapturedRenderNode['bounds']>;
  children: Expected<CapturedRenderNode['children']> | ExpectedRenderNode[];
}

if (ENV._DEBUG_RENDER_TREE && !__GXT_MODE__) {
  moduleFor(
    'Application test: debug render tree',
    class extends ApplicationTestCase {
      applicationModel: unknown;

      /* The application template reads the state that a test changes from `@model`. */
      useApplicationModel(model: object): void {
        this.applicationModel = model;
        this.add(
          'route:application',
          class extends Route {
            model() {
              return model;
            }
          }
        );
      }

      async '@test routes'() {
        this.add(
          'template:index',
          precompileTemplate('Index', { moduleName: 'my-app/templates/index.hbs' })
        );
        this.add(
          'template:foo',
          precompileTemplate('Foo {{outlet}}', { moduleName: 'my-app/templates/foo.hbs' })
        );
        this.add(
          'template:foo.index',
          precompileTemplate('index', { moduleName: 'my-app/templates/foo/index.hbs' })
        );
        this.add(
          'template:foo.inner',
          precompileTemplate('{{@model}}', { moduleName: 'my-app/templates/foo/inner.hbs' })
        );
        this.add(
          'template:bar',
          precompileTemplate('Bar {{outlet}}', { moduleName: 'my-app/templates/bar.hbs' })
        );
        this.add(
          'template:bar.index',
          precompileTemplate('index', { moduleName: 'my-app/templates/bar/index.hbs' })
        );
        this.add(
          'template:bar.inner',
          precompileTemplate('{{@model}}', { moduleName: 'my-app/templates/bar/inner.hbs' })
        );

        this.router.map(function (this: any) {
          this.route('foo', function (this: any) {
            this.route('inner', { path: '/:model' });
          });
          this.route('foo', function (this: any) {
            this.route('inner', { path: '/:model' });
          });
        });

        class PassThroughRoute extends Route {
          model({ model }: { model: string }) {
            return model;
          }
        }

        this.add('route:foo.inner', PassThroughRoute);
        this.add('route:bar.inner', PassThroughRoute);

        await this.visit('/');

        this.assertRenderTree([
          this.outlet({
            type: 'route-template',
            name: 'index',
            args: {
              positional: [],
              named: { controller: this.controllerFor('index'), model: undefined, outlet: null },
            },
            instance: this.controllerFor('index'),
            bounds: this.elementBounds(this.element!),
            children: [],
          }),
        ]);

        await this.visit('/foo');

        this.assertRenderTree([
          this.outlet({
            type: 'route-template',
            name: 'foo',
            args: {
              positional: [],
              named: { controller: this.controllerFor('foo'), model: undefined },
            },
            instance: this.controllerFor('foo'),
            bounds: this.elementBounds(this.element!),
            children: [
              this.outlet({
                type: 'route-template',
                name: 'foo.index',
                args: {
                  positional: [],
                  named: { controller: this.controllerFor('foo.index'), model: undefined },
                },
                instance: this.controllerFor('foo.index'),
                bounds: this.nodeBounds(this.element!.lastChild),
                children: [],
              }),
            ],
          }),
        ]);

        await this.visit('/foo/wow');

        this.assertRenderTree([
          this.outlet({
            type: 'route-template',
            name: 'foo',
            args: {
              positional: [],
              named: { controller: this.controllerFor('foo'), model: undefined },
            },
            instance: this.controllerFor('foo'),
            bounds: this.elementBounds(this.element!),
            children: [
              this.outlet({
                type: 'route-template',
                name: 'foo.inner',
                args: {
                  positional: [],
                  named: { controller: this.controllerFor('foo.inner'), model: 'wow' },
                },
                instance: this.controllerFor('foo.inner'),
                bounds: this.nodeBounds(this.element!.lastChild),
                children: [],
              }),
            ],
          }),
        ]);

        await this.visit('/foo/zomg');

        this.assertRenderTree([
          this.outlet({
            type: 'route-template',
            name: 'foo',
            args: {
              positional: [],
              named: { controller: this.controllerFor('foo'), model: undefined },
            },
            instance: this.controllerFor('foo'),
            bounds: this.elementBounds(this.element!),
            children: [
              this.outlet({
                type: 'route-template',
                name: 'foo.inner',
                args: {
                  positional: [],
                  named: { controller: this.controllerFor('foo.inner'), model: 'zomg' },
                },
                instance: this.controllerFor('foo.inner'),
                bounds: this.nodeBounds(this.element!.lastChild),
                children: [],
              }),
            ],
          }),
        ]);
      }

      async '@test {{mount}}'() {
        let state = trackedObject({
          engineName: undefined as string | null | undefined,
          engineModel: undefined as unknown,
          showMore: false,
        });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate(
            '<div id="static">{{mount "foo"}}</div><div id="dynamic">{{mount @model.engineName}}</div>{{#if @model.showMore}}<div id="static-with-model">{{mount "foo" model=@model.engineModel}}</div><div id="dynamic-with-model">{{mount @model.engineName model=@model.engineModel}}</div>{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        this.add(
          'engine:foo',
          class extends Engine {
            isFooEngine = true;
            Resolver = ModuleBasedTestResolver;

            init(properties: object | undefined) {
              super.init(properties);
              this.register(
                'template:application',
                precompileTemplate('{{#if @model}}<InspectModel @model={{@model}} />{{/if}}', {
                  moduleName: 'foo/templates/application.hbs',
                })
              );
              this.register(
                'component:inspect-model',
                setComponentTemplate(
                  precompileTemplate('{{@model}}', {
                    moduleName: 'foo/components/inspect-model.hbs',
                  }),
                  templateOnly()
                )
              );
            }

            buildInstance(options?: EngineInstanceOptions): EngineInstance {
              let instance: EngineInstance & {
                isFooEngineInstance?: boolean;
              } = super.buildInstance(options);
              instance['isFooEngineInstance'] = true;
              return instance;
            }
          }
        );

        this.add(
          'engine:bar',
          class extends Engine {
            Resolver = ModuleBasedTestResolver;

            init(properties: object | undefined) {
              super.init(properties);
              this.register(
                'template:application',
                precompileTemplate('{{#if @model}}<InspectModel @model={{@model}} />{{/if}}', {
                  moduleName: 'bar/templates/application.hbs',
                })
              );
              this.register(
                'component:inspect-model',
                setComponentTemplate(
                  precompileTemplate('{{@model}}', {
                    moduleName: 'bar/components/inspect-model.hbs',
                  }),
                  templateOnly()
                )
              );
            }

            buildInstance(options?: EngineInstanceOptions): EngineInstance {
              let instance: EngineInstance & {
                isBarEngineInstance?: boolean;
              } = super.buildInstance(options);
              instance['isBarEngineInstance'] = true;
              return instance;
            }
          }
        );

        await this.visit('/');

        this.assertRenderTree([
          {
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: (instance: Record<string, boolean>) =>
              instance['isFooEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#static')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: {} },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#static')[0]!),
                children: [],
              },
            ],
          },
        ]);

        runTask(() => {
          state.engineName = 'bar';
        });

        this.assertRenderTree([
          {
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: (instance: Record<string, boolean>) =>
              instance['isFooEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#static')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: {} },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#static')[0]!),
                children: [],
              },
            ],
          },
          {
            type: 'engine',
            name: 'bar',
            args: { positional: [], named: {} },
            instance: (instance: Record<string, boolean>) =>
              instance['isBarEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#dynamic')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: {} },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#dynamic')[0]!),
                children: [],
              },
            ],
          },
        ]);

        runTask(() => {
          state.engineName = undefined;
        });

        this.assertRenderTree([
          {
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: (instance: Record<string, boolean>) =>
              instance['isFooEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#static')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: {} },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#static')[0]!),
                children: [],
              },
            ],
          },
        ]);

        let model = {
          toString() {
            return 'some model';
          },
        };

        runTask(() => {
          state.showMore = true;
          state.engineModel = model;
        });

        this.assertRenderTree([
          {
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: (instance: Record<string, boolean>) =>
              instance['isFooEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#static')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: {} },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#static')[0]!),
                children: [],
              },
            ],
          },
          {
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: { model } },
            instance: (instance: Record<string, boolean>) =>
              instance['isFooEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#static-with-model')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: { model } },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#static-with-model')[0]!),
                children: [
                  {
                    type: 'component',
                    name: 'inspect-model',
                    args: { positional: [], named: { model } },
                    instance: null,
                    bounds: this.nodeBounds(this.$('#static-with-model')[0]!.lastChild),
                    children: [],
                  },
                ],
              },
            ],
          },
        ]);

        runTask(() => {
          state.engineName = 'bar';
        });

        this.assertRenderTree([
          {
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: (instance: Record<string, boolean>) =>
              instance['isFooEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#static')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: {} },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#static')[0]!),
                children: [],
              },
            ],
          },
          {
            type: 'engine',
            name: 'bar',
            args: { positional: [], named: {} },
            instance: (instance: Record<string, boolean>) =>
              instance['isBarEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#dynamic')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: {} },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#dynamic')[0]!),
                children: [],
              },
            ],
          },
          {
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: { model } },
            instance: (instance: Record<string, boolean>) =>
              instance['isFooEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#static-with-model')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: { model } },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#static-with-model')[0]!),
                children: [
                  {
                    type: 'component',
                    name: 'inspect-model',
                    args: { positional: [], named: { model } },
                    instance: null,
                    bounds: this.nodeBounds(this.$('#static-with-model')[0]!.lastChild),
                    children: [],
                  },
                ],
              },
            ],
          },
          {
            type: 'engine',
            name: 'bar',
            args: { positional: [], named: { model } },
            instance: (instance: Record<string, boolean>) =>
              instance['isBarEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#dynamic-with-model')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: { model } },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#dynamic-with-model')[0]!),
                children: [
                  {
                    type: 'component',
                    name: 'inspect-model',
                    args: { positional: [], named: { model } },
                    instance: null,
                    bounds: this.nodeBounds(this.$('#dynamic-with-model')[0]!.lastChild),
                    children: [],
                  },
                ],
              },
            ],
          },
        ]);

        runTask(() => {
          state.showMore = false;
          state.engineName = undefined;
        });

        this.assertRenderTree([
          {
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: (instance: Record<string, boolean>) =>
              instance['isFooEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#static')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: {} },
                instance: (instance: object) =>
                  instance.toString() === '(generated application controller)',
                bounds: this.elementBounds(this.$('#static')[0]!),
                children: [],
              },
            ],
          },
        ]);
      }

      async '@test {{mount}} with a component as the application template'() {
        let state = trackedObject({ engineModel: undefined as unknown });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate('<div id="mounted">{{mount "baz" model=@model.engineModel}}</div>', {
            moduleName: 'my-app/templates/application.hbs',
          })
        );

        this.add(
          'engine:baz',
          class extends Engine {
            Resolver = ModuleBasedTestResolver;

            init(properties: object | undefined) {
              super.init(properties);
              this.register(
                'template:application',
                setComponentTemplate(
                  precompileTemplate('{{@model}}', {
                    moduleName: 'baz/templates/application.hbs',
                  }),
                  templateOnly()
                )
              );
            }

            buildInstance(options?: EngineInstanceOptions): EngineInstance {
              let instance: EngineInstance & {
                isBazEngineInstance?: boolean;
              } = super.buildInstance(options);
              instance['isBazEngineInstance'] = true;
              return instance;
            }
          }
        );

        let model = 'some model';

        await this.visit('/');

        runTask(() => {
          state.engineModel = model;
        });

        let isGeneratedController = (instance: object) =>
          instance.toString() === '(generated application controller)';

        this.assertRenderTree([
          {
            type: 'engine',
            name: 'baz',
            args: { positional: [], named: { model } },
            instance: (instance: Record<string, boolean>) =>
              instance['isBazEngineInstance'] === true,
            bounds: this.elementBounds(this.$('#mounted')[0]!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: { positional: [], named: { model } },
                instance: isGeneratedController,
                bounds: this.elementBounds(this.$('#mounted')[0]!),
                children: [
                  {
                    type: 'component',
                    // Named after its invocation, as a route's component is `@Component`.
                    name: 'this.Component',
                    args: ({ named }: { named: Record<string, unknown> }) =>
                      named['model'] === model &&
                      isGeneratedController(named['controller'] as object),
                    instance: null,
                    bounds: this.nodeBounds(this.$('#mounted')[0]!.lastChild),
                    children: [],
                  },
                ],
              },
            ],
          },
        ]);
      }

      async '@test routable engine'() {
        let state = trackedObject({ message: undefined as string | undefined });

        this.add(
          'template:index',
          precompileTemplate('Index', { moduleName: 'my-app/templates/index.hbs' })
        );

        let instance: EngineInstance;

        this.add(
          'engine:foo',
          class extends Engine {
            isFooEngine = true;
            Resolver = ModuleBasedTestResolver;

            init(properties: object | undefined) {
              super.init(properties);
              this.register(
                'template:application',
                precompileTemplate(
                  '{{outlet}}{{#if @model.message}}<Hello @message={{@model.message}} />{{/if}}',
                  { moduleName: 'foo/templates/application.hbs' }
                )
              );
              this.register(
                'route:application',
                class extends Route {
                  model() {
                    return state;
                  }
                }
              );
              this.register(
                'template:index',
                precompileTemplate('Foo', { moduleName: 'foo/templates/index.hbs' })
              );
              this.register(
                'component:hello',
                setComponentTemplate(
                  precompileTemplate('<span>Hello {{@message}}</span>', {
                    moduleName: 'foo/components/hello.hbs',
                  }),
                  templateOnlyComponent()
                )
              );
            }

            buildInstance(options?: EngineInstanceOptions): EngineInstance {
              return (instance = super.buildInstance(options));
            }
          }
        );

        this.router.map(function (this: any) {
          this.mount('foo');
        });

        this.add('route-map:foo', function () {});

        await this.visit('/');

        this.assertRenderTree([
          this.outlet({
            type: 'route-template',
            name: 'index',
            args: {
              positional: [],
              named: { controller: this.controllerFor('index'), model: undefined },
            },
            instance: this.controllerFor('index'),
            bounds: this.elementBounds(this.element!),
            children: [],
          }),
        ]);

        await this.visit('/foo');

        this.assertRenderTree([
          this.outlet({
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: instance!,
            bounds: this.elementBounds(this.element!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: {
                  positional: [],
                  named: {
                    controller: instance!.lookup('controller:application'),
                    model: state,
                  },
                },
                instance: instance!.lookup('controller:application'),
                bounds: this.elementBounds(this.element!),
                children: [
                  this.outlet({
                    type: 'route-template',
                    name: 'index',
                    args: {
                      positional: [],
                      named: { controller: instance!.lookup('controller:index'), model: state },
                    },
                    instance: instance!.lookup('controller:index'),
                    bounds: this.nodeBounds(this.element!.firstChild),
                    children: [],
                  }),
                ],
              },
            ],
          }),
        ]);

        runTask(() => {
          state.message = 'World';
        });

        this.assertRenderTree([
          this.outlet({
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: instance!,
            bounds: this.elementBounds(this.element!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: {
                  positional: [],
                  named: {
                    controller: instance!.lookup('controller:application'),
                    model: state,
                  },
                },
                instance: instance!.lookup('controller:application'),
                bounds: this.elementBounds(this.element!),
                children: [
                  this.outlet({
                    type: 'route-template',
                    name: 'index',
                    args: {
                      positional: [],
                      named: { controller: instance!.lookup('controller:index'), model: state },
                    },
                    instance: instance!.lookup('controller:index'),
                    bounds: this.nodeBounds(this.element!.firstChild),
                    children: [],
                  }),
                  {
                    type: 'component',
                    name: 'hello',
                    args: { positional: [], named: { message: 'World' } },
                    instance: null,
                    bounds: this.nodeBounds(this.element!.lastChild),
                    children: [],
                  },
                ],
              },
            ],
          }),
        ]);

        runTask(() => {
          state.message = undefined;
        });

        this.assertRenderTree([
          this.outlet({
            type: 'engine',
            name: 'foo',
            args: { positional: [], named: {} },
            instance: instance!,
            bounds: this.elementBounds(this.element!),
            children: [
              {
                type: 'route-template',
                name: 'application',
                args: {
                  positional: [],
                  named: {
                    controller: instance!.lookup('controller:application'),
                    model: state,
                  },
                },
                instance: instance!.lookup('controller:application'),
                bounds: this.elementBounds(this.element!),
                children: [
                  this.outlet({
                    type: 'route-template',
                    name: 'index',
                    args: {
                      positional: [],
                      named: { controller: instance!.lookup('controller:index'), model: state },
                    },
                    instance: instance!.lookup('controller:index'),
                    bounds: this.nodeBounds(this.element!.firstChild),
                    children: [],
                  }),
                ],
              },
            ],
          }),
        ]);

        await this.visit('/');

        this.assertRenderTree([
          this.outlet({
            type: 'route-template',
            name: 'index',
            args: {
              positional: [],
              named: { controller: this.controllerFor('index'), model: undefined },
            },
            instance: this.controllerFor('index'),
            bounds: this.elementBounds(this.element!),
            children: [],
          }),
        ]);
      }

      async [`@test template-only components`]() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate(
            '<HelloWorld @name="first" />{{#if @model.showSecond}}<HelloWorld @name="second" />{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        this.add(
          'component:hello-world',
          setComponentTemplate(precompileTemplate('{{@name}}'), templateOnly())
        );

        await this.visit('/');

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = true;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'second' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = false;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);
      }

      async '@feature(EMBER_GLIMMER_SET_COMPONENT_TEMPLATE) templateOnlyComponent()'() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate(
            '<HelloWorld @name="first" />{{#if @model.showSecond}}<HelloWorld @name="second" />{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        this.add(
          'component:hello-world',
          setComponentTemplate(precompileTemplate('{{@name}}'), templateOnlyComponent())
        );

        await this.visit('/');

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = true;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'second' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = false;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);
      }

      async '@feature(EMBER_GLIMMER_SET_COMPONENT_TEMPLATE) templateOnlyComponent() + setComponentTemplate()'() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate(
            '<HelloWorld @name="first" />{{#if @model.showSecond}}<HelloWorld @name="second" />{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        this.add(
          'component:hello-world',
          setComponentTemplate(
            precompileTemplate('{{@name}}', { moduleName: 'my-app/components/hello-world.hbs' }),
            templateOnlyComponent('my-app/components/hello-world', 'HelloWorld')
          )
        );

        await this.visit('/');

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = true;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'second' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = false;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: null,
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);
      }

      async '@test Glimmer components'() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate(
            '<HelloWorld @name="first" />{{#if @model.showSecond}}<HelloWorld @name="second" />{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        this.add(
          'component:hello-world',
          setComponentTemplate(precompileTemplate('Hello World'), class extends Component {})
        );

        await this.visit('/');

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Component<{ Args: { name: string } }>) =>
              instance.args.name === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = true;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Component<{ Args: { name: string } }>) =>
              instance.args.name === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'second' } },
            instance: (instance: Component<{ Args: { name: string } }>) =>
              instance.args.name === 'second',
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = false;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Component<{ Args: { name: string } }>) =>
              instance.args.name === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);
      }

      async [`${testUnless(DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved)} @test classic components`]() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        expectClassicComponentDeprecation();

        this.add(
          'template:application',
          precompileTemplate(
            '<HelloWorld @name="first" />{{#if @model.showSecond}}<HelloWorld @name="second" />{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        this.add(
          'component:hello-world',
          setComponentTemplate(precompileTemplate('Hello World'), class extends EmberComponent {})
        );

        await this.visit('/');

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Record<string, string>) => instance['name'] === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = true;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Record<string, string>) => instance['name'] === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'second' } },
            instance: (instance: Record<string, string>) => instance['name'] === 'second',
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = false;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Record<string, string>) => instance['name'] === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);
      }

      async '@test custom components'() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate(
            '<HelloWorld @name="first" />{{#if @model.showSecond}}<HelloWorld @name="second" />{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        this.add(
          'component:hello-world',
          setComponentTemplate(
            precompileTemplate('Hello World'),
            setComponentManager((_owner) => {
              return {
                capabilities: componentCapabilities('3.13', {}),

                createComponent(_, { named: { name } }) {
                  return { name };
                },

                getContext(instances) {
                  return instances;
                },
              };
            }, {})
          )
        );

        await this.visit('/');

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Record<string, string>) => instance['name'] === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = true;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Record<string, string>) => instance['name'] === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'second' } },
            instance: (instance: Record<string, string>) => instance['name'] === 'second',
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ]);

        runTask(() => {
          state.showSecond = false;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'hello-world',
            args: { positional: [], named: { name: 'first' } },
            instance: (instance: Record<string, string>) => instance['name'] === 'first',
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ]);
      }

      async '@test components rendered with renderComponent'() {
        await this.visit('/');

        let HelloWorld = setComponentTemplate(
          precompileTemplate('Hello {{@name}}', { strictMode: true }),
          templateOnly()
        );
        let Root = setComponentTemplate(
          precompileTemplate('<HelloWorld @name="world" />', {
            strictMode: true,
            scope: () => ({ HelloWorld }),
          }),
          templateOnly()
        );
        let into = document.createElement('div');

        let result = runTask(() => renderComponent(Root, { owner: this.owner, into }));

        let roots = captureRenderTree(this.owner).filter((node) => node.type === 'component');

        this.assertRenderNodes(
          roots,
          [
            {
              type: 'component',
              name: '{ROOT}',
              args: { positional: [], named: {} },
              instance: null,
              bounds: this.elementBounds(into),
              children: [
                {
                  type: 'component',
                  name: 'HelloWorld',
                  args: { positional: [], named: { name: 'world' } },
                  instance: null,
                  bounds: this.elementBounds(into),
                  children: [],
                },
              ],
            },
          ],
          'root'
        );

        runTask(() => result.destroy());
      }

      async '@test components rendered with renderComponent and a different owner'() {
        await this.visit('/');

        let HelloWorld = setComponentTemplate(
          precompileTemplate('Hello {{@name}}', { strictMode: true }),
          templateOnly()
        );
        let Root = setComponentTemplate(
          precompileTemplate('<HelloWorld @name="world" />', {
            strictMode: true,
            scope: () => ({ HelloWorld }),
          }),
          templateOnly()
        );
        let owner = {};
        let into = document.createElement('div');

        let result = runTask(() => renderComponent(Root, { owner, into }));

        let roots = captureRenderTree(this.owner).filter((node) => node.type === 'component');

        this.assertRenderNodes(
          roots,
          [
            {
              type: 'component',
              name: '{ROOT}',
              args: { positional: [], named: {} },
              instance: null,
              bounds: this.elementBounds(into),
              children: [
                {
                  type: 'component',
                  name: 'HelloWorld',
                  args: { positional: [], named: { name: 'world' } },
                  instance: null,
                  bounds: this.elementBounds(into),
                  children: [],
                },
              ],
            },
          ],
          'root'
        );

        runTask(() => result.destroy());
      }

      async '@test <Input> components'() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate(
            '<Input @type="text" @value="first" />{{#if @model.showSecond}}<Input @type="checkbox" @checked={{false}} />{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        await this.visit('/');

        let inputToString = /<Input:ember[0-9]+>/;

        const firstModifiers: ExpectedRenderNode['children'] = [
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['change', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['input', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['keyup', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['paste', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['cut', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ];

        this.assertRenderTree([
          {
            type: 'component',
            name: 'input',
            args: { positional: [], named: { type: 'text', value: 'first' } },
            instance: (instance: object) => inputToString.test(instance.toString()),
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [...firstModifiers],
          },
        ]);

        runTask(() => (state.showSecond = true));

        const secondModifiers: ExpectedRenderNode['children'] = [
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['change', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['input', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['keyup', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['paste', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['cut', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ];

        this.assertRenderTree([
          {
            type: 'component',
            name: 'input',
            args: { positional: [], named: { type: 'text', value: 'first' } },
            instance: (instance: object) => inputToString.test(instance.toString()),
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [...firstModifiers],
          },
          {
            type: 'component',
            name: 'input',
            args: { positional: [], named: { type: 'checkbox', checked: false } },
            instance: (instance: object) => inputToString.test(instance.toString()),
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [...secondModifiers],
          },
        ]);

        runTask(() => (state.showSecond = false));

        this.assertRenderTree([
          {
            type: 'component',
            name: 'input',
            args: { positional: [], named: { type: 'text', value: 'first' } },
            instance: (instance: object) => inputToString.test(instance.toString()),
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [...firstModifiers],
          },
        ]);
      }

      async '@test <Textarea> components'() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        this.add(
          'template:application',
          precompileTemplate(
            '<Textarea @value="first" />{{#if @model.showSecond}}<Textarea @value="second" />{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        await this.visit('/');

        const firstModifiers: ExpectedRenderNode['children'] = [
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['change', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['input', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['keyup', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['paste', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['cut', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ];

        let textareaNode = (
          value: string,
          node: Node | null,
          children: ExpectedRenderNode['children']
        ): ExpectedRenderNode => {
          return {
            type: 'component',
            name: 'textarea',
            args: { positional: [], named: { value } },
            instance: (instance: Record<string, string>) => instance['value'] === value,
            bounds: this.nodeBounds(node),
            children,
          };
        };

        this.assertRenderTree([textareaNode('first', this.element!.firstChild, firstModifiers)]);

        runTask(() => {
          state.showSecond = true;
        });

        const secondModifiers: ExpectedRenderNode['children'] = [
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['change', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['input', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['keyup', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['paste', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['cut', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ];

        this.assertRenderTree([
          textareaNode('first', this.element!.firstChild, firstModifiers),
          textareaNode('second', this.element!.lastChild, secondModifiers),
        ]);

        runTask(() => {
          state.showSecond = false;
        });

        this.assertRenderTree([textareaNode('first', this.element!.firstChild, firstModifiers)]);
      }

      async '@test <LinkTo> components'() {
        let state = trackedObject({ showSecond: false });

        this.useApplicationModel(state);

        this.router.map(function (this: any) {
          this.route('foo');
          this.route('bar');
        });

        this.add(
          'template:application',
          precompileTemplate(
            '<LinkTo @route="foo">Foo</LinkTo>{{#if @model.showSecond}}<LinkTo @route="bar">Bar</LinkTo>{{/if}}',
            { moduleName: 'my-app/templates/application.hbs' }
          )
        );

        await this.visit('/');

        const firstModifiers: ExpectedRenderNode['children'] = [
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['click', anyFunc] },
            bounds: this.nodeBounds(this.element!.firstChild),
            children: [],
          },
        ];

        this.assertRenderTree([
          {
            type: 'component',
            name: 'link-to',
            args: { positional: [], named: { route: 'foo' } },
            instance: (instance: Record<string, string>) => instance['route'] === 'foo',

            bounds: this.nodeBounds(this.element!.firstChild),
            children: firstModifiers,
          },
        ]);

        runTask(() => {
          state.showSecond = true;
        });

        const secondModifiers: ExpectedRenderNode['children'] = [
          {
            type: 'modifier',
            name: 'on',
            instance: null,
            args: { named: {}, positional: ['click', anyFunc] },
            bounds: this.nodeBounds(this.element!.lastChild),
            children: [],
          },
        ];

        this.assertRenderTree([
          {
            type: 'component',
            name: 'link-to',
            args: { positional: [], named: { route: 'foo' } },
            instance: (instance: Record<string, string>) => instance['route'] === 'foo',

            bounds: this.nodeBounds(this.element!.firstChild),
            children: firstModifiers,
          },
          {
            type: 'component',
            name: 'link-to',
            args: { positional: [], named: { route: 'bar' } },
            instance: (instance: Record<string, string>) => instance['route'] === 'bar',

            bounds: this.nodeBounds(this.element!.lastChild),
            children: secondModifiers,
          },
        ]);

        runTask(() => {
          state.showSecond = false;
        });

        this.assertRenderTree([
          {
            type: 'component',
            name: 'link-to',
            args: { positional: [], named: { route: 'foo' } },
            instance: (instance: Record<string, string>) => instance['route'] === 'foo',

            bounds: this.nodeBounds(this.element!.firstChild),
            children: firstModifiers,
          },
        ]);
      }

      get owner(): InternalOwner {
        return this.applicationInstance!;
      }

      outlet(
        name: string,
        node: ExpectedRenderNode & { type: 'engine' | 'route-template' }
      ): ExpectedRenderNode;
      outlet(node: ExpectedRenderNode & { type: 'engine' | 'route-template' }): ExpectedRenderNode;
      outlet(
        nodeOrName: string | (ExpectedRenderNode & { type: 'engine' | 'route-template' }),
        node?: ExpectedRenderNode & { type: 'engine' | 'route-template' }
      ): ExpectedRenderNode {
        let name: string;

        if (typeof nodeOrName === 'string') {
          name = nodeOrName;
          node = node!;
        } else {
          name = 'main';
          node = nodeOrName;
        }

        return {
          type: 'outlet',
          name,
          instance: undefined,
          args: { positional: [], named: {} },
          bounds: node.bounds,
          children: [node],
        };
      }

      nodeBounds(node: Node | null): CapturedBounds {
        if (!node?.parentNode) {
          throw new Error('BUG: detached node');
        }

        return {
          parentElement: node.parentNode as unknown as SimpleElement,
          firstNode: node as unknown as SimpleNode,
          lastNode: node as unknown as SimpleNode,
        };
      }

      elementBounds(element: Element): CapturedBounds {
        return {
          parentElement: element as unknown as SimpleElement,
          firstNode: element.firstChild! as unknown as SimpleNode,
          lastNode: element.lastChild! as unknown as SimpleNode,
        };
      }

      assertRenderTree(expected: ExpectedRenderNode[]): void {
        let actual = captureRenderTree(this.owner);
        let controller = this.controllerFor('application');
        let model = this.applicationModel;
        // The root outlet contributes no node.
        let wrapped: ExpectedRenderNode[] = [
          this.outlet({
            type: 'route-template',
            name: 'application',
            args: { positional: [], named: { controller, model } },
            instance: controller,
            bounds: this.elementBounds(this.element!),
            children: expected,
          }),
        ];

        this.assertRenderNodes(actual, wrapped, 'root');
      }

      assertRenderNodes(
        actual: CapturedRenderNode[],
        expected: ExpectedRenderNode[],
        path: string
      ): void {
        this.assert.strictEqual(
          actual.length,
          expected.length,
          `Expecting ${expected.length} render nodes at ${path}, got ${actual.length}.\n`
        );

        if (actual.length === expected.length) {
          let byTypeAndName = <T, U, V extends { type: T; name: U }>(a: V, b: V): number => {
            if (a.type > b.type) {
              return 1;
            } else if (a.type < b.type) {
              return -1;
            } else if (a.name > b.name) {
              return 1;
            } else if (a.name < b.name) {
              return -1;
            } else {
              return 0;
            }
          };

          actual = actual.sort(byTypeAndName);
          expected = expected.sort(byTypeAndName);

          for (let i = 0; i < actual.length; i++) {
            let actualVal = actual[i];
            let expectedVal = expected[i];
            assert('has actualVal and expectedVal', actualVal && expectedVal);
            this.assertRenderNode(actualVal, expectedVal, `${actualVal.type}:${actualVal.name}`);
          }
        } else {
          this.assert.deepEqual(actual, [], path);
        }
      }

      assertRenderNode(
        actual: CapturedRenderNode,
        expected: ExpectedRenderNode,
        path: string
      ): void {
        this.assertProperty(actual.type, expected.type, false, `${path} (type)`);
        this.assertProperty(actual.name, expected.name, false, `${path} (name)`);
        this.assertProperty(actual.args, expected.args, true, `${path} (args)`);
        this.assertProperty(actual.instance, expected.instance, false, `${path} (instance)`);
        this.assertProperty(actual.bounds, expected.bounds, true, `${path} (bounds)`);

        if (Array.isArray(expected.children)) {
          this.assertRenderNodes(actual.children, expected.children, path);
        } else {
          this.assertProperty(actual.children, expected.children, false, `${path} (children)`);
        }
      }

      assertArgs<Named, Positional>(
        actual: { named: Named; positional: Positional },
        expected: { named: Named; positional: Positional },
        path: string
      ): void {
        this.assertNamedArgs(actual.named, expected.named, `${path} (named)`);
        this.assertPositionalArgs(actual.positional, expected.positional, `${path} (positional)`);
      }

      assertNamedArgs<T>(actual: T, expected: T, path: string) {
        const allKeys = new Set([
          ...Object.keys(actual as object),
          ...Object.keys(expected as object),
        ]);

        for (let key of allKeys) {
          let inExpected = key in (expected as object);
          let inActual = key in (actual as object);

          if (inExpected && inActual) {
            // TODO we should probably not rely on qunit's version of deepEqual here but at least now we're not
            // trying to print full render trees (32MB of string) to the browser unless the key exists in both
            // places and is different
            this.assert.deepEqual((actual as any)[key], (expected as any)[key], `${path}.${key}`);
          }
        }
      }

      assertPositionalArgs<T>(actual: T, expected: T, path: string) {
        assert(`actual must be an array`, Array.isArray(actual));
        assert(`expected must be an array`, Array.isArray(expected));

        this.assert.strictEqual(actual.length, expected.length, `${path} length`);

        for (let i = 0; i < actual.length; i++) {
          let actualItem = actual[i];
          let expectedItem = expected[i];

          if (typeof actualItem === 'function') {
            this.assert.strictEqual(
              typeof actualItem,
              typeof expectedItem,
              `${path} function @ ${i}`
            );
            continue;
          }

          this.assert.deepEqual(actualItem, expectedItem, `${path} @ ${i}`);
        }
      }

      assertProperty<T>(actual: T, expected: Expected<T>, deep: boolean, path: string): void {
        if (isExpectedFunc(expected)) {
          this.assert.ok(expected(actual), `Matching ${path}, got ${actual}`);
        } else if (deep) {
          if (
            typeof actual === 'object' &&
            actual !== null &&
            Object.keys(actual).length === 2 &&
            'named' in actual &&
            'positional' in actual
          ) {
            // We have can't compare functions
            this.assertArgs(
              actual,
              // SAFETY: these types are getting in the way more than helping,
              //         there doesn't seem to be a way to correlate the shape via narrowing of actual
              //         to the shape of expected
              expected as unknown as { named: unknown; positional: unknown },
              path
            );
          } else {
            this.assert.deepEqual(actual, expected, `Matching ${path}`);
          }
        } else {
          this.assert.strictEqual(actual, expected, `Matching ${path}`);
        }
      }

      async '@test cleans up correctly after errors'(assert: Assert) {
        this.add(
          'template:application',
          precompileTemplate('<HelloWorld @name="first" />', {
            moduleName: 'my-app/templates/application.hbs',
          })
        );

        this.add(
          'component:hello-world',
          setComponentTemplate(
            precompileTemplate('{{@name}}'),
            class extends Component {
              constructor(owner: InternalOwner, args: object) {
                super(owner, args);
                throw new Error('oops!');
              }
            }
          )
        );

        await assert.rejects(this.visit('/'), /oops!/);

        assert.deepEqual(captureRenderTree(this.owner), [], 'there was no output');
      }
    }
  );
}

// GXT-mode counterpart. The classic module above is guarded off in GXT mode
// (its outlet/engine/route-template node structure is produced by the Glimmer
// VM's DebugRenderTree, which is purged from the GXT build). Under GXT,
// `renderer.debugRenderTree` is instead backed by `@lifeart/gxt`'s
// `captureRenderTree` — see the `debugRenderTree` getter in renderer.ts. This
// exercises that wiring end-to-end.
//
// gxt returns `CapturedRenderNode[]` nodes `{ id, type:'component', name,
// args:{positional, named}, instance, bounds:{parentElement,firstNode,lastNode}|null,
// children }` (plus an extra `template:null`), matching @glimmer/interfaces.
// This test asserts (1) the getter is wired (no throw) and (2) `.capture()`
// returns a non-trivial tree whose every node conforms to the
// `CapturedRenderNode` shape. gxt reports each node's `name` as its runtime
// class name and leaves `bounds` null, so names and bounds are not asserted.
if (ENV._DEBUG_RENDER_TREE && __GXT_MODE__) {
  moduleFor(
    'Application test: GXT debug render tree (captureRenderTree)',
    class extends ApplicationTestCase {
      async '@test debugRenderTree is wired to gxt captureRenderTree'(assert: Assert) {
        this.add(
          'template:application',
          precompileTemplate('<div id="app-root">Hello world!</div>', {
            moduleName: 'my-app/templates/application.hbs',
          })
        );

        await this.visit('/');

        // 1. The getter is wired (previously it threw unconditionally in GXT
        //    mode). It now returns a real DebugRenderTree backed by gxt.
        let renderer = this.applicationInstance!.lookup('renderer:-dom') as {
          debugRenderTree: { capture: () => CapturedRenderNode[] };
        };
        assert.ok(renderer, 'the -dom renderer is present');
        assert.ok(
          renderer.debugRenderTree,
          'renderer.debugRenderTree resolves (no longer throws in GXT mode)'
        );
        assert.strictEqual(
          typeof renderer.debugRenderTree.capture,
          'function',
          'debugRenderTree exposes a capture() method'
        );

        // 2. capture() returns a real, well-formed tree.
        //    `@ember/debug`'s captureRenderTree(owner) delegates to this path.
        const tree = captureRenderTree(this.applicationInstance!);
        assert.ok(Array.isArray(tree), 'captureRenderTree returns an array (no overflow)');
        assert.ok(tree.length >= 1, 'the captured tree has at least one root node');

        // Recursively validate the CapturedRenderNode shape + confirm the walk
        // actually descended (a nested child proves the cycle guard let the
        // traversal run to completion instead of overflowing/truncating).
        let nodeCount = 0;
        let maxDepth = 0;
        const validate = (nodes: CapturedRenderNode[], depth: number): void => {
          assert.ok(Array.isArray(nodes), `children at depth ${depth} is an array`);
          if (depth > maxDepth) maxDepth = depth;
          for (let node of nodes) {
            nodeCount++;
            assert.strictEqual(typeof node.type, 'string', 'node.type is a string');
            assert.ok('name' in node, 'node has a name');
            assert.ok('id' in node, 'node has an id');
            assert.ok('instance' in node, 'node has an instance slot');
            assert.ok(node.args && typeof node.args === 'object', 'node.args is present');
            assert.ok(Array.isArray(node.args.positional), 'node.args.positional is an array');
            assert.ok(
              node.args.named && typeof node.args.named === 'object',
              'node.args.named is an object'
            );
            assert.ok(
              node.bounds === null || typeof node.bounds === 'object',
              'node.bounds is null or an object'
            );
            validate(node.children, depth + 1);
          }
        };
        validate(tree, 0);
        assert.ok(nodeCount >= 2, `the tree has multiple nodes (got ${nodeCount})`);
        assert.ok(maxDepth >= 1, `the walk descended past the root (maxDepth ${maxDepth})`);
      }
    }
  );
}
