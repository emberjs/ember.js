import { dasherize } from '@ember/-internals/string';
import { capabilities, setComponentManager, setComponentTemplate } from '@ember/component';
import { renderComponent } from '@ember/renderer';
import { run } from '@ember/runloop';
import type {
  Dict,
  ElementNamespace,
  Nullable,
  SimpleDocument,
  SimpleDocumentFragment,
  SimpleElement,
  SimpleText,
} from '@glimmer/interfaces';
import type { ASTPluginBuilder, PrecompileOptions } from '@glimmer/syntax';
import { castToBrowser, castToSimple } from '@glimmer/debug-util';

import type { ComponentKind, ComponentTypes } from '../../components';
import type { UserHelper } from '../../helpers';
import type { TestModifierConstructor } from '../../modifiers';
import type RenderDelegate from '../../render-delegate';
import type { RenderDelegateOptions, RenderHandle } from '../../render-delegate';

import { createTemplate } from '../../compile';
import {
  registerComponent,
  registerHelper,
  registerHelperDefinition,
  registerModifier,
} from '../jit/register';
import { createOwner, teardownOwners, type TestOwner } from '../owner';

/**
 * `../jit/delegate` for the gxt-native build, which has no Glimmer VM: the same delegate
 * (same name, same `jit` style, so the suites and their module names are the same), written
 * with Ember's public API only.
 *
 * A template renders as the layout of a component whose manager gives the test's context as
 * `this` (`setComponentManager`, `setComponentTemplate`), through `renderComponent` of
 * `@ember/renderer`, with an owner that holds what the test registers by name.
 *
 * Left out: `debugBounds` and `getCapturedRenderTree` (they read the Glimmer VM's render
 * result and the renderer's debug render tree), and AST plugins (see `./compile`).
 */
export class JitRenderDelegate implements RenderDelegate {
  static readonly isEager = false;
  static style = 'jit';

  private plugins: ASTPluginBuilder[] = [];
  /** A real owner, destroyed in `teardown()`. */
  protected owner: TestOwner = createOwner();
  private doc: SimpleDocument;

  constructor({ doc }: RenderDelegateOptions = {}) {
    this.doc = castToSimple(doc ?? document);
  }

  /** Called after each test. Destroys the owner and with it every render made with it. */
  teardown(): void {
    teardownOwners(this.owner);
  }

  getInitialElement(): SimpleElement {
    if (isBrowserTestDocument(this.doc)) {
      return castToSimple(castToBrowser(this.doc).getElementById('qunit-fixture')!);
    } else {
      return this.createElement('div');
    }
  }

  createElement(tagName: string): SimpleElement {
    return this.doc.createElement(tagName);
  }

  createTextNode(content: string): SimpleText {
    return this.doc.createTextNode(content);
  }

  createElementNS(namespace: ElementNamespace, tagName: string): SimpleElement {
    return this.doc.createElementNS(namespace, tagName);
  }

  createDocumentFragment(): SimpleDocumentFragment {
    return this.doc.createDocumentFragment();
  }

  /**
   * The value `(component "name")` evaluates to in a template of this delegate's owner: a
   * template that hands it to a helper is rendered and destroyed. `null` if the owner has no
   * such component.
   */
  createCurriedComponent(name: string): unknown {
    let componentName = dasherize(name);
    if (this.owner.factoryFor(`component:${componentName}`) === undefined) return null;

    let curried: unknown = null;
    let capture = (value: unknown) => {
      curried = value;
    };
    run(() => {
      this.renderWithContext(
        createTemplate(`{{capture (component "${componentName}")}}`, {}, { capture }),
        {},
        this.createElement('div')
      ).destroy();
    });

    return curried;
  }

  registerPlugin(plugin: ASTPluginBuilder): void {
    this.plugins.push(plugin);
  }

  registerComponent<K extends ComponentKind, L extends ComponentKind>(
    type: K,
    _testType: L,
    name: string,
    layout: Nullable<string>,
    Class?: ComponentTypes[K]
  ) {
    registerComponent(this.owner, type, name, layout, Class);
  }

  registerModifier(name: string, ModifierClass: TestModifierConstructor): void {
    registerModifier(this.owner, name, ModifierClass);
  }

  registerHelper(name: string, helper: UserHelper): void {
    registerHelper(this.owner, name, helper);
  }

  registerHelperDefinition(name: string, definition: object) {
    registerHelperDefinition(this.owner, name, definition);
  }

  renderTemplate(template: string, context: Dict, element: SimpleElement): RenderHandle {
    return this.renderWithContext(
      createTemplate(template, this.precompileOptions),
      context,
      element
    );
  }

  renderComponent(
    component: object,
    args: Record<string, unknown>,
    element: SimpleElement
  ): RenderHandle {
    let result = renderComponent(component, {
      into: { element, nextSibling: null } as unknown as Element,
      owner: this.owner,
      args,
    });

    return {
      rerender: () => this.rerender(),
      destroy: () => result.destroy(),
    };
  }

  /**
   * Renders `template` with `context` as its `this`. Each call uses a fresh definition, since
   * `setComponentTemplate` works once per object.
   */
  private renderWithContext(
    template: ReturnType<typeof createTemplate>,
    context: object,
    element: SimpleElement
  ): RenderHandle {
    let definition = {};

    setComponentManager(
      () => ({
        capabilities: capabilities('3.13'),
        createComponent: () => context,
        getContext: (instance: object) => instance,
      }),
      definition
    );
    setComponentTemplate(template, definition);

    return this.renderComponent(definition, {}, element);
  }

  /** A render pass over whatever is stale, in every render of the owner. */
  private rerender(): void {
    (this.owner.lookup('renderer:-dom') as { rerender(): void }).rerender();
  }

  private get precompileOptions(): PrecompileOptions {
    return {
      plugins: {
        ast: this.plugins,
      },
    };
  }
}

function isBrowserTestDocument(doc: SimpleDocument | Document): doc is Document {
  return 'getElementById' in doc && doc.getElementById('qunit-fixture') !== null;
}
