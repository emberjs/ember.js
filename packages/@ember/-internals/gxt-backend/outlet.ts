// The route outlets of the GXT compat backend.
//
// Upstream renders routes through route managers: `EmberRouter#_setOutlets`
// builds an `OutletState` chain (routing/route-managers/outlet-state.ts) and
// renders a `RootOutlet` component. The compat backend keeps its own outlet
// machinery instead, driven by the `{ render, outlets }` outlet-state chain
// that Ember used before route managers:
//
//   - `Route#setup` records each classic route's render state (`renderRoute`,
//     what `Route#[RENDER]()` / `buildRenderState` did) and
//     `Route#teardownViews` drops it (`teardownRoute`);
//   - `EmberRouter#_setOutlets` hands the active route infos to `setOutlets`,
//     which links the recorded render states into a chain and drives the
//     top-level `GxtOutletView`;
//   - the root template (root-template.ts) renders the
//     application route, and the `<ember-outlet>` element below renders each
//     nested level (GXT compiles `{{outlet}}` to `<ember-outlet />`).
//
// A route whose manager provides its own wrapper (`getRouteWrapper()`, RFC
// 1169) renders as upstream's outlet renders every level: the wrapper is
// invoked with the level's `@Component` (its invokable), `@bucket`, `@context`
// and `@outlet` (the next level). Only the classic route manager's wrapper is
// replaced by the machinery above.
//
// route.ts and router.ts reach this module through the gxt-bridge route-outlet
// hooks (`setRouteOutletHooks`), installed when compile.ts loads it.
import { getOwner, type InternalOwner } from '@ember/-internals/owner';
import { set } from '@ember/-internals/metal';
import { meta as metaFor } from '@ember/-internals/meta/lib/meta';
import { assert } from '@ember/debug';
import { _instrumentStart } from '@ember/instrumentation';
import { once, schedule, scheduleOnce } from '@ember/runloop';
import { isDestroying } from './destroyable';
import { DEBUG } from '@glimmer/env';
import { templateOnlyComponent } from '@glimmer/runtime/lib/component/template-only';
import { hasClassicInterop, invokableFor, type RouteManager } from 'router_js';
import { OUTLET_FROM_SCOPE, OUTLET_SOURCE_ATTRIBUTE } from './dialect-contract';
import {
  captureRenderError,
  componentCapabilities,
  gxtCreateRender,
  gxtCurrentBlock,
  gxtDestroyRender,
  gxtRenderInBlock,
  hasInternalComponentManager,
  setComponentManager,
  setComponentTemplate,
  type GxtRender,
} from './manager';
import { OutletTemplate, routeComponentTemplate, routeWrapperTemplate } from './templates';
import { markTemplateOnlySelf } from './utils';
import { defineControllerAccessors } from './cell-accessors';
import {
  getClassicRouteWrapper,
  getGxtRenderer,
  getRenderCommit,
  renderAndCommit,
  getCurrentOutletState,
  setCurrentOutletState,
  getActiveOutletElements,
  getAmbientOwner,
  setAmbientOwner,
  setRouteOutletHooks,
  setRouteContextModel,
  GXT_CONTEXT_SKIP_KEYS,
} from './gxt-bridge';

// SSR/Node-safety: a module-scope `class ... extends HTMLElement` evaluates
// HTMLElement at IMPORT time and crashes DOM-less environments. Define the
// element as a guarded class expression instead; in non-DOM environments the
// element is never constructed.
const EmberOutletElement: any =
  typeof HTMLElement === 'undefined'
    ? null
    : class EmberOutletElement extends HTMLElement {
        private _rendered = false;
        // The level whose template this `{{outlet}}` is in: the level the
        // outlet around it rendered, or the outlet state that was current,
        // when the element connected, or the one its level's render gave it
        // since (`renderLevelBelow`). The outlet renders the level below it.
        private _level: any = null;
        // What this outlet rendered and has not torn down (`renderOutlet`).
        private _renderedLevel: RenderedLevel | null = null;
        // The outlet states the template it rendered was rendered or updated
        // for: the `{{outlet}}`s of that template are the connected
        // `<ember-outlet>` elements of one of them.
        private _levels = new WeakSet<object>();
        // Where the built-in components of the levels below start in the
        // table of the owner this outlet's template renders in, read when
        // the outlet connected (manager.ts `_gxtBuiltinComponentPlaces`).
        builtinComponentOwner: object | null = null;
        builtinComponentPlaces: unknown = undefined;

        // The level this outlet rendered, as of its render or its last update.
        get renderedLevel(): GxtOutletState | null {
          return this._renderedLevel === null ? null : this._renderedLevel.level;
        }

        connectedCallback() {
          // Skip rendering if this element is being temporarily reattached to the DOM
          // for willDestroyElement/willClearRender lifecycle hooks (the destroy phase
          // reattaches removed component elements so `document.body.contains(this.element)`
          // holds in those hooks). Without this guard, the inner <ember-outlet> inside a
          // just-removed component wrapper would fire connectedCallback, read the NEW
          // route's outlet state, and render the new route's template with the old
          // wrapper's view on the parentView stack — corrupting the parentView of new
          // components.
          if (getGxtRenderer()?.compilePipeline.getDestroyReattachInProgress?.()) {
            return;
          }

          // An `{{outlet}}` of the template an outlet rendered is in the level
          // that outlet rendered, whenever it connects: in the render of the
          // template, or in a later update of it (a block that opens). An
          // `{{outlet}}` of the root's template is in the current outlet
          // state, which the root template keeps at the level it rendered.
          const around: any = this.parentElement?.closest('ember-outlet');
          this._level = around?.renderedLevel ?? getCurrentOutletState();

          // `{{outlet}}` in a template without `@outlet` (a component's)
          // renders the outlet of the level it is below, and a level of a
          // route manager without classic interop provides none: nothing
          // renders, and Glimmer's `outletHelper` assertion is raised. A
          // custom element's callback reports what it throws to the window,
          // so the render that connects this element takes the error from
          // the render-error queue.
          if (
            this.getAttribute(OUTLET_SOURCE_ATTRIBUTE) === OUTLET_FROM_SCOPE &&
            this._level?.render?.nonClassic === true
          ) {
            try {
              assert(
                '{{outlet}} in a component works only under a classic route. ' +
                  'Render {{outlet}} in the route template, or pass @outlet={{@outlet}} to the component.',
                false
              );
            } catch (error) {
              captureRenderError(error);
            }
            return;
          }

          const owner = getAmbientOwner();
          if (owner !== null && typeof owner === 'object') {
            this.builtinComponentOwner = owner;
            this.builtinComponentPlaces =
              getGxtRenderer()?.viewUtils.builtinComponentPlaces?.(owner);
          }

          // An element that left the document and is back in it (it was
          // moved) renders anew: what it rendered was torn down when it left.
          if (this._renderedLevel === null && this.firstChild !== null) this.innerHTML = '';

          if (getRenderCommit().committing()) {
            // In a root's render, a sync or a transition, which commits what
            // this outlet renders and throws the render errors it queues.
            this.renderOutlet();
          } else {
            // Connected by something else (the element was moved): the
            // outlet's render commits itself, and the first error it queued
            // is thrown here, to the window.
            const renderPass = getGxtRenderer()!.renderPass;
            const mark = renderPass.renderErrorMark();
            renderAndCommit(() => this.renderOutlet());
            renderPass.flushRenderErrors(mark);
          }

          // Register this outlet element for re-rendering when state changes
          getActiveOutletElements().add(this);
        }

        // The element left the document: with a block that closed, with a
        // level or a root that is rendered again, or moved. What it rendered
        // is torn down, as Glimmer destroys what a block rendered with the
        // block. (An owner that is being destroyed destroys what its routes
        // rendered itself.) A custom element's callback reports what it
        // throws to the window, so the error of a teardown is queued as a
        // render error.
        disconnectedCallback() {
          this._rendered = false;
          getActiveOutletElements().delete(this);

          const rendered = this._renderedLevel;
          if (rendered === null || isDestroying(rendered.render.owner)) return;
          try {
            this.teardownLevel();
          } catch (error) {
            captureRenderError(error);
          }
        }

        // Whether this is an `{{outlet}}` of a template rendered for one of
        // `levels`.
        isOutletOf(levels: WeakSet<object>): boolean {
          const level = this._level;
          return level !== null && typeof level === 'object' && levels.has(level);
        }

        // The level this outlet rendered, when it is also the one below `level`
        // (the new outlet state of the level this `{{outlet}}` is in): the
        // first level below it that has a template, with the template and the
        // controller of what the outlet rendered (`sameLevel`). Null when the
        // outlet is to render another level, or none.
        private keptLevelBelow(level: any): GxtOutletState | null {
          const first: GxtOutletState | undefined = level?.outlets?.main;
          const rendered = this._renderedLevel;
          if (!this._rendered || rendered === null || first?.render?.template === undefined) {
            return null;
          }
          const below = levelWithTemplate(first);
          return sameLevel(rendered.key, levelKey(first, below)) ? below : null;
        }

        // Gives the levels that stay rendered below `level` their new
        // arguments: what this outlet rendered, and what the `{{outlet}}`s of
        // its template rendered, down to the first level that is another one.
        // The sync that follows updates their bindings together with those of
        // the templates above, as Glimmer updates the route tree in one pass:
        // a binding that reads `@model` and the controller's `model` computes
        // once, with both new. An `{{outlet}}` that sync connects is in the
        // new level.
        updateLevelBelow(level: any) {
          const below = this.keptLevelBelow(level);
          if (below === null) return;
          const outlets = outletsOf(this._levels);
          updateRenderedLevel(this._renderedLevel!, below);
          this._levels.add(below);
          for (const outlet of outlets) outlet.updateLevelBelow(below);
        }

        // Renders the level below `level`, the new outlet state of the level
        // this `{{outlet}}` is in. The template around the outlet stays as it
        // is rendered, and so does what the outlet rendered when the level
        // below is the one it rendered: Glimmer keeps the template of a route
        // that stays active, updates what changed in it and replaces only the
        // content of its outlet. A level that stays has its new arguments
        // (`updateLevelBelow`), and its `{{outlet}}`s are given the level.
        // Another level is rendered in place of what the outlet rendered,
        // which is torn down first, as Glimmer destroys the block of a route
        // that is exited. What the teardown throws is thrown once the new
        // level is rendered.
        renderLevelBelow(level: any) {
          this._level = level;

          const below = this.keptLevelBelow(level);
          if (below !== null) {
            const rendered: RenderedLevel = this._renderedLevel!;
            updateRenderedLevel(rendered, below);
            this._levels.add(below);
            const outlets = outletsOf(this._levels);
            if (outlets.length === 0) return;

            // The levels below render in the block and in the render tree of
            // the template their `{{outlet}}` is in.
            const context = rendered.owned.context;
            const lib = getGxtRenderer()!.gxtLib;
            gxtRenderInBlock(rendered.owned.block, null, () => {
              if (context !== null) lib.setParentContext(context);
              try {
                renderLevelsBelow(outlets, below);
              } finally {
                if (context !== null) lib.setParentContext(null);
              }
            });
            return;
          }

          eachThenThrow(
            [
              () => this.teardownLevel(),
              () => {
                this.innerHTML = '';
                // The built-in components of the level take the places those
                // of the level before it had, after the ones of the templates
                // above.
                if (this.builtinComponentOwner !== null) {
                  getGxtRenderer()?.viewUtils.restoreBuiltinComponentPlaces?.(
                    this.builtinComponentOwner,
                    this.builtinComponentPlaces
                  );
                }
                // A render pass (backtracking detection) inside an outlet
                // render, as the render of the route tree is.
                const renderPass = getGxtRenderer()?.renderPass;
                const pipeline = getGxtRenderer()?.compilePipeline;
                const renderLevel = (): void => this.renderOutlet();
                renderPass?.beginRenderPass();
                try {
                  if (pipeline?.withInOutletRender) {
                    pipeline.withInOutletRender(renderLevel);
                  } else {
                    renderLevel();
                  }
                } finally {
                  renderPass?.endRenderPass();
                }
              },
            ],
            (step) => step()
          );
        }

        // Tears down what this outlet rendered, and what the `{{outlet}}`s in
        // it rendered outside of that render (an outlet an update connected
        // is not part of its tree): their components are destroyed, their
        // bindings stop, their helpers and modifiers are destroyed. The nodes
        // stay; the caller removes them. All of it is torn down also when a
        // destructor throws; the first error is thrown at the end.
        teardownLevel() {
          const rendered = this._renderedLevel;
          if (rendered === null) return;
          this._renderedLevel = null;
          this._levels = new WeakSet();
          this._rendered = false;
          eachThenThrow(
            [this as any, ...Array.from(this.querySelectorAll('ember-outlet'))],
            (outlet) => {
              if (outlet === this) teardownRenderedLevel(rendered);
              else outlet.teardownLevel?.();
            }
          );
        }

        renderOutlet() {
          if (this._rendered) return;

          // Guard: if this element is no longer connected to the live document,
          // it is a stale <ember-outlet> left over from a previous route render
          // (e.g. the outlet inside an x-toggle wrapper from the old route).
          // Rendering from a disconnected element would push the old wrapper view
          // onto the parentView stack, causing the new route's components to inherit
          // it as their parentView (and wrongly disappear from getRootViews).
          if (!this.isConnected) {
            return;
          }

          // Get the nested outlet (outlets.main)
          const nestedOutlet: GxtOutletState | undefined = this._level?.outlets?.main;
          if (!nestedOutlet?.render?.template) {
            return;
          }

          // A route without a template renders only its `{{outlet}}`: this
          // outlet renders the first level below that has a template.
          const level = levelWithTemplate(nestedOutlet);
          const { owner } = level.render!;

          // A level whose route manager provides its own wrapper renders through
          // it; a classic level renders its template with a context built from
          // its controller.
          const { rendered, render } = renderedLevelFor(nestedOutlet, level);
          const parentBlock = gxtCurrentBlock();

          // Update the current outlet state for nested outlets
          const previousOutletState = getCurrentOutletState();
          setCurrentOutletState(level);

          // If this outlet element is an immediate child of a classic-component
          // wrapper (`{{#x-toggle id="root-9"}}{{outlet}}{{/x-toggle}}`), push
          // that wrapper's view on the parent-view stack so nested components
          // end up with the correct parentView. Classic Ember does the same for
          // every owner: the outlet manager leaves `dynamicScope.view` alone,
          // so an engine route's components also get the enclosing app
          // component as their parentView.
          let _parentViewPushed = false;
          const viewUtils = getGxtRenderer()?.viewUtils;
          if (viewUtils) {
            const directParent = this.parentElement;
            if (directParent) {
              const v = viewUtils.getElementView(directParent) as any;
              if (v && !v.isDestroyed && !v.isDestroying) {
                viewUtils.pushParentView(v);
                _parentViewPushed = true;
              }
            }
          }
          // Below a route without a template, the view around this outlet is
          // the view of the element, of its parent or of the parent above.
          const enclosingViewPushed = level !== nestedOutlet && pushEnclosingView(this);

          // Engine support: when the nested outlet's render owner is an engine
          // instance (different from the application owner), swap the ambient owner
          // for the duration of tpl.render so that $_maybeHelper / $_tag / component
          // resolution find the engine's registry (e.g. engine-scoped helpers,
          // components registered only on the engine). Without this swap a shared
          // template registered in BOTH application and engine would resolve curly
          // bare identifiers (`{{ambiguous-curlies}}`) against the application owner
          // even while rendering inside the engine's outlet, leaking application
          // refinements into the engine's render output.
          const previousGlobalOwner = getAmbientOwner();
          const ownerSwapped = owner && owner !== previousGlobalOwner;
          if (ownerSwapped) {
            setAmbientOwner(owner);
          }
          // Classic `render.outlet` instrumentation: every route level an
          // outlet renders (a node without a view), from its render to its
          // rendered layout.
          const finalizeInstrumentation = _instrumentStart(
            'render.outlet',
            outletInstrumentationPayload,
            nestedOutlet
          );
          this._renderedLevel = rendered;
          this._levels = new WeakSet([level]);
          try {
            // The level is a block of its own, in the block its `{{outlet}}`
            // is in: tearing it down destroys what it rendered. Its
            // modifiers are installed with those of the render that connected
            // this outlet, once the levels its own `{{outlet}}`s render are
            // rendered too, as Glimmer installs the modifiers of the route
            // tree after it rendered it.
            getRenderCommit().renderWithCommit(() => {
              this._rendered =
                render === null ||
                gxtRenderInBlock(rendered.owned.block, parentBlock, () => render(this));
            });
          } finally {
            if (ownerSwapped) {
              setAmbientOwner(previousGlobalOwner);
            }
            setCurrentOutletState(previousOutletState);
            if (enclosingViewPushed) {
              getGxtRenderer()?.viewUtils.popParentView();
            }
            if (_parentViewPushed) {
              getGxtRenderer()?.viewUtils.popParentView();
            }
            finalizeInstrumentation();
          }
        }
      };

// The payload of an outlet level's `render.outlet` instrumentation, as the
// classic outlet manager's.
function outletInstrumentationPayload(level: GxtOutletState): { object: string } {
  return { object: `${level.render?.name}:main` };
}

// The `this` of a classic level's route template, rendered by an
// `<ember-outlet>`: its controller's properties through the prototype chain,
// with `@model`, `@controller` and `@outlet`.
function classicLevelContext(nestedOutlet: GxtOutletState): any {
  const { controller, model, owner, templateOnly } = nestedOutlet.render!;

  // Build context from controller via prototype chain. A `<template>` has no
  // `this` (`GxtRenderState#templateOnly`).
  const nestedContext: any = controller && !templateOnly ? Object.create(controller) : {};
  // `this.model`: the route's model, or the `model` the controller's class
  // defines (read through `defineControllerAccessors` below).
  if (templateOnly) markTemplateOnlySelf(nestedContext);
  else setRouteContextModel(nestedContext, model);
  nestedContext.owner = owner || getAmbientOwner();
  nestedContext.outletState = nestedOutlet;
  nestedContext.args = withOutletArg({ model, controller, outletState: nestedOutlet });

  const pipeline = getGxtRenderer()?.compilePipeline;
  const cellFor = pipeline?.cellFor;
  // `@model` is read through a cell, which an update of the level sets
  // (`updateRenderedLevel`); the model's own properties are followed through
  // it.
  if (cellFor) {
    cellFor(nestedContext.args, 'model', false);
    if (model && typeof model === 'object') {
      pipeline?.registerObjectValueOwner?.(model, nestedContext.args, 'model');
    }
  }

  // The controller's accessors, read and written with the controller as
  // `this`.
  if (controller && !templateOnly) {
    defineControllerAccessors(
      nestedContext,
      controller,
      new Set(GXT_CONTEXT_SKIP_KEYS),
      pipeline?.registerObjectValueOwner
    );
  }

  return nestedContext;
}

// Pushes the view of the classic component around `element` on the
// parent-view stack: the view of `element`, of its parent or of the parent
// above. Whether it pushed one (the caller pops it).
//
// Only a view whose element is still connected to the live document is
// pushed: stale wrappers from a previous route (whose elements were removed
// by parentElement.innerHTML = '') must not be pushed, or else the new
// route's components inherit the wrong parentView.
function pushEnclosingView(element: Element): boolean {
  const viewUtils = getGxtRenderer()?.viewUtils;
  if (!viewUtils) return false;
  let node: Element | null = element;
  let steps = 0;
  while (node && steps++ < 3) {
    const v = viewUtils.getElementView(node) as any;
    if (v && !v.isDestroyed && !v.isDestroying) {
      // Verify the view's element is in the live DOM
      const viewEl = viewUtils.getViewElement(v);
      const isLive = viewEl ? viewEl.isConnected : node.isConnected;
      if (isLive) viewUtils.pushParentView(v);
      return isLive;
    }
    node = node.parentElement;
  }
  return false;
}

// ---------------------------------------------------------------------------
// What an `<ember-outlet>` rendered
// ---------------------------------------------------------------------------

/**
 * What tells the level an outlet rendered from the one it is to render, as
 * Glimmer's outlet tells them apart (its `OutletComponentDefinition` is
 * another one when the template or the controller is another one): the
 * level's template and controller, or its route manager's wrapper and the
 * invokable the wrapper renders, and the controllers of the routes without a
 * template that it renders through.
 */
interface LevelKey {
  wrapper: object | undefined;
  template: unknown;
  controller: unknown;
  through: unknown[];
}

/** What an `<ember-outlet>`, or the root template, rendered for a level, until it is torn down. */
interface RenderedLevel {
  key: LevelKey;
  /** The level as of its render or its last update, and its render state. */
  level: GxtOutletState;
  render: GxtRenderState;
  /** The model its arguments have. */
  model: unknown;
  /** The arguments of a classic level's template (`@model`), else null. */
  args: object | null;
  /** The state of a wrapped level that the render's context stands for, else null. */
  wrapped: GxtWrappedLevel['state'] | null;
  owned: GxtRender;
}

/** The template of every route that has none: it stands for `{{outlet}}`. */
const NO_TEMPLATE = {};

/**
 * The level an outlet renders for `level`, the level below it: the first one
 * down from it that has a template of its own. A route without a template
 * renders only its `{{outlet}}`.
 */
function levelWithTemplate(level: GxtOutletState): GxtOutletState {
  let current = level;
  while (rendersOnlyItsOutlet(current)) {
    const below = current.outlets.main;
    if (below?.render?.template === undefined) break;
    current = below;
  }
  return current;
}

function rendersOnlyItsOutlet(level: GxtOutletState): boolean {
  const { wrapped, template } = level.render!;
  return wrapped === undefined && template !== undefined && OUTLET_TEMPLATES.has(template);
}

/** The key of `level`, which an outlet renders for `first` (`levelWithTemplate`). */
function levelKey(first: GxtOutletState, level: GxtOutletState): LevelKey {
  const through: unknown[] = [];
  for (let current = first; current !== level; current = current.outlets.main!) {
    through.push(current.render!.controller);
  }
  const { wrapped, template, controller } = level.render!;
  if (wrapped !== undefined) {
    return {
      wrapper: wrapped.wrapper,
      template: wrapped.state.Component,
      controller: undefined,
      through,
    };
  }
  return {
    wrapper: undefined,
    // A runtime-compiled template is a new object for each owner lookup of
    // one compiled function.
    template: rendersOnlyItsOutlet(level)
      ? NO_TEMPLATE
      : ((template as { _templateFn?: unknown })._templateFn ?? template),
    controller,
    through,
  };
}

function sameLevel(a: LevelKey, b: LevelKey): boolean {
  return (
    a.wrapper === b.wrapper &&
    a.template === b.template &&
    a.controller === b.controller &&
    a.through.length === b.through.length &&
    a.through.every((controller, index) => controller === b.through[index])
  );
}

/**
 * Calls `step` with each of `items`, also after one threw. Throws the first
 * error once all are done; a later one is queued as a render error.
 */
function eachThenThrow<T>(items: Iterable<T>, step: (item: T) => void): void {
  let first: { error: unknown } | null = null;
  for (const item of items) {
    try {
      step(item);
    } catch (error) {
      if (first === null) first = { error };
      else captureRenderError(error);
    }
  }
  if (first !== null) throw first.error;
}

/**
 * The connected `{{outlet}}`s of a template rendered or updated for one of
 * `levels`.
 */
function outletsOf(levels: WeakSet<object>): any[] {
  const outlets: any[] = [];
  for (const outlet of getActiveOutletElements()) {
    if (outlet.isConnected && outlet.isOutletOf?.(levels) === true) outlets.push(outlet);
  }
  return outlets;
}

/** Each of `outlets` renders the level below `level` (`renderLevelBelow`). */
function renderLevelsBelow(outlets: readonly any[], level: object): void {
  eachThenThrow(outlets, (outlet) => outlet.renderLevelBelow(level));
}

/**
 * The record of a render of `level`, which an outlet renders for `first`
 * (`levelWithTemplate`), and the render (`levelTemplate`): null for a level
 * that renders nothing.
 */
function renderedLevelFor(
  first: GxtOutletState,
  level: GxtOutletState
): { rendered: RenderedLevel; render: ((target: Element) => boolean) | null } {
  const levelRender = levelTemplate(level);
  const rendered: RenderedLevel = {
    key: levelKey(first, level),
    level,
    render: level.render!,
    model: level.render!.model,
    args: levelRender?.args ?? null,
    wrapped: levelRender?.wrapped ?? null,
    owned: gxtCreateRender(levelRender?.context ?? null),
  };
  if (rendered.wrapped !== null) wrappedContexts(rendered.wrapped).add(rendered.owned.context!);
  return { rendered, render: levelRender === null ? null : levelRender.render };
}

/**
 * Tears down what `rendered` rendered (manager.ts `gxtDestroyRender`); nothing
 * updates its context any more.
 */
function teardownRenderedLevel(rendered: RenderedLevel): void {
  const context = rendered.owned.context;
  if (context !== null) {
    if (rendered.wrapped !== null) WRAPPED_CONTEXTS.get(rendered.wrapped)?.delete(context);
    forgetContext(context);
  }
  gxtDestroyRender(rendered.owned);
}

/**
 * `context`, the `this` of a classic level's template, is registered under
 * its controller (its prototype) for the controller's property changes, until
 * its render is torn down.
 */
function forgetContext(context: object): void {
  getGxtRenderer()
    ?.compilePipeline.getComponentContextsMap?.()
    ?.get(Object.getPrototypeOf(context))
    ?.delete(context);
}

/**
 * What renders `level`: the `this` of the template (`context`), a classic
 * level's arguments, the state of a wrapped level that `context` stands for,
 * and the render, which returns whether it rendered. Null for a route without
 * a template that has no level below: it renders nothing.
 */
function levelTemplate(level: GxtOutletState): {
  context: object;
  args: object | null;
  wrapped: GxtWrappedLevel['state'] | null;
  render(target: Element): boolean;
} | null {
  const render = level.render!;
  const tpl = render.template as any;
  const { owner, wrapped, model, controller } = render;

  if (wrapped !== undefined) {
    // The wrapper renders with a context of this render, which stands for the
    // level's state: a render that was torn down leaves the state as it is.
    const state = wrapped.state;
    const context = {
      Component: state.Component,
      bucket: state.bucket,
      context: state.context,
      outlet: state.outlet,
      owner: state.owner,
    };
    const wrapperTpl = resolveTemplate(wrapperTemplate(wrapped.wrapper), owner) as {
      render(context: object, target: Element): void;
    };
    return {
      context,
      args: null,
      wrapped: state,
      render(target) {
        wrapperTpl.render(context, target);
        return true;
      },
    };
  }

  if (rendersOnlyItsOutlet(level)) return null;

  if (typeof tpl?.render === 'function') {
    const context = classicLevelContext(level);
    return {
      context,
      args: context.args,
      wrapped: null,
      render(target) {
        tpl.render(context, target);
        return true;
      },
    };
  }

  if (hasInternalComponentManager(tpl)) {
    const context = { model, controller, owner: owner || getAmbientOwner() };
    return {
      context,
      args: null,
      wrapped: null,
      render(target) {
        routeComponentTemplateFor(tpl, context.owner).render(context, target);
        return true;
      },
    };
  }

  const context = classicLevelContext(level);
  return {
    context,
    args: context.args,
    wrapped: null,
    render(target) {
      const resolved = typeof tpl === 'function' ? tpl(context.owner) : undefined;
      if (resolved && typeof resolved.render === 'function') {
        resolved.render(context, target);
        return true;
      }
      return false;
    },
  };
}

/**
 * Updates what `rendered` rendered for `level`, the same level as of now:
 * with another render state, a wrapped level's contexts take the route's new
 * bucket and context, and another level's `@model` and `this.model` the new
 * model, when it is another one than the one the level was given last.
 */
function updateRenderedLevel(rendered: RenderedLevel, level: GxtOutletState): void {
  rendered.level = level;
  const render = level.render!;
  if (rendered.render === render) return;
  rendered.render = render;
  const context = rendered.owned.context as any;

  if (render.wrapped !== undefined) {
    const state = render.wrapped.state;
    if (rendered.wrapped !== state) {
      if (rendered.wrapped !== null) WRAPPED_CONTEXTS.get(rendered.wrapped)?.delete(context);
      rendered.wrapped = state;
      wrappedContexts(state).add(context);
    }
    // The route's bucket and context; the rest is the same for the same
    // wrapper and invokable.
    for (const key of ['bucket', 'context'] as const) {
      if (context[key] !== state[key]) set(context, key, state[key]);
    }
    return;
  }

  if (context === null) return;
  const args = rendered.args as any;
  if (args !== null) {
    context.outletState = level;
    args.outletState = level;
  }

  const model = render.model;
  if (model === rendered.model) return;
  rendered.model = model;
  // As the render set them: `this.model` (a `model` the controller's class
  // defines follows the controller), and the cell `@model` is read through (a
  // classic level's argument, or the `model` of the context a route component
  // is invoked with).
  if (!render.templateOnly) setRouteContextModel(context, model);
  if (args !== null) args.model = model;
  // The model's own properties are followed through that cell.
  if (model && typeof model === 'object') {
    getGxtRenderer()?.compilePipeline.registerObjectValueOwner?.(model, args ?? context, 'model');
  }
}

export function defineEmberOutletElement(): void {
  if (typeof customElements !== 'undefined' && !customElements.get('ember-outlet')) {
    customElements.define('ember-outlet', EmberOutletElement);
  }
}

// The `-outlet` template: the template of a route that has none, and of the
// top-level view. It stands for `{{outlet}}`: what renders a level renders
// the first level below it that has a template instead (`levelWithTemplate`),
// so the template itself renders nothing (a route without a template and
// without a level below).
export function createOutletTemplate(_owner: any) {
  // The outlet template factory
  const factory = () => {
    return { nodes: [] };
  };

  // Mark as gxt template
  (factory as any).__gxtCompiled = true;
  (factory as any).moduleName = 'template:-outlet';

  // Add required interface methods
  (factory as any).asLayout = () => ({
    moduleName: 'template:-outlet',
    symbolTable: { hasEval: false, symbols: [], upvars: [] },
    meta: { moduleName: 'template:-outlet', owner: _owner, size: 0 },
    compile: () => 999999, // gxt handle
  });

  (factory as any).asWrappedLayout = (factory as any).asLayout;
  (factory as any).result = 'ok';

  (factory as any).render = (context: any) => {
    return { nodes: [], ctx: context };
  };

  OUTLET_TEMPLATES.add(factory);
  return factory;
}

/** The `-outlet` templates: the template of a route that has none. */
const OUTLET_TEMPLATES = new WeakSet<object>();

// ---------------------------------------------------------------------------
// The `{ render, outlets }` outlet-state chain
// ---------------------------------------------------------------------------

/** One rendered route (the pre-route-manager `RenderState`). */
export interface GxtRenderState {
  /** The route's owner; an engine instance below a mount point. */
  owner: InternalOwner;
  /** The route name. */
  name: string;
  /** The route's controller: the `this` of a route template. */
  controller: unknown;
  /** The route's model, as of its last `setup`. */
  model: unknown;
  /** A GXT template, a component, or the `-outlet` template. */
  template: object | undefined;
  /**
   * Set when the route's template is a `<template>` compiled at build time: a
   * template-only component. It is rendered with `@model`, `@controller` and
   * `@outlet`, and has no `this`, as in Glimmer.
   */
  templateOnly?: boolean;
  /** Set when the route's manager provides its own wrapper: what renders the level. */
  wrapped?: GxtWrappedLevel;
  /**
   * Whether the route's manager has no classic interop. A component below
   * such a level has no outlet to render: its `{{outlet}}` needs `@outlet`.
   */
  nonClassic?: boolean;
}

/**
 * A level whose route manager provides its own wrapper (`getRouteWrapper()`).
 * Upstream's outlet invokes the wrapper with the level's state curried on
 * (routing/route-managers/root-outlet.ts `OutletArgProvider`); `state` is the
 * `this` of that invocation here.
 */
export interface GxtWrappedLevel {
  /** The manager's module-stable wrapper component. */
  wrapper: object;
  state: {
    /** The route's invokable. */
    Component: object;
    /** The route manager's bucket. */
    bucket: object;
    /** The route's context (its model); updated with `set`. */
    context: unknown;
    /** The next level (`outletComponent`). */
    outlet: object;
    owner: InternalOwner;
  };
}

/** One outlet level (the pre-route-manager `OutletState`). */
export interface GxtOutletState {
  render: GxtRenderState | undefined;
  outlets: { main: GxtOutletState | undefined };
}

const TOP_LEVEL_NAME = '-top-level';

/**
 * The router's top-level view (the pre-route-manager `OutletView`, GXT half).
 * Its `ref` is the raw top-level outlet state; the root template reads it, and
 * `setOutletState` re-renders through the root template and the connected
 * `<ember-outlet>` elements.
 */
export class GxtOutletView {
  readonly ref: GxtOutletState;
  readonly state: { ref: GxtOutletState; name: string; template: object; controller: undefined };

  constructor(
    readonly owner: InternalOwner,
    readonly template: object
  ) {
    let outletState: GxtOutletState = {
      outlets: { main: undefined },
      render: {
        owner,
        name: TOP_LEVEL_NAME,
        controller: undefined,
        model: undefined,
        template,
      },
    };

    // A cellFor-backed reactive slot on outletState.outlets.main; the raw
    // outletState is the `ref` the root template dereferences.
    getGxtRenderer()?.gxtLib.cellFor(outletState.outlets, 'main');
    this.ref = outletState;

    this.state = {
      ref: this.ref,
      name: TOP_LEVEL_NAME,
      template,
      controller: undefined,
    };
  }

  appendTo(target: Element): void {
    let renderer = this.owner.lookup('renderer:-dom') as {
      _appendDefinition(root: object, definition: unknown, target: Element): void;
    };

    // The renderer renders this view as a root (glimmer/lib/renderer.ts
    // ClassicRootState, classic-roots.ts): it renders the root template with this
    // view's `ref` and `template`, so no root component definition is needed.
    schedule('render', renderer, '_appendDefinition', this, null, target);
  }

  rerender(): void {
    /**/
  }

  // The outlet state to render in this run loop's render queue.
  #pending: GxtOutletState | undefined = undefined;

  /**
   * Render `state` in the run loop's render queue, as Glimmer renders the
   * router's new outlet state (it revalidates at the end of the run loop):
   * the hooks and events of the transition that set the outlets, its
   * `routeDidChange` included, still see the DOM of the routes before it. The
   * last state set in a run loop is the one rendered.
   */
  scheduleOutletState(state: GxtOutletState): void {
    this.#pending = state;
    scheduleOnce('render', this, this.flushOutletState);
  }

  flushOutletState(): void {
    let state = this.#pending;
    this.#pending = undefined;
    // Nothing is rendered for an app that is torn down in the same run loop.
    if (state === undefined || isDestroying(this.owner)) return;
    // The same routes with the same render states: nothing to re-render.
    if (!sameChain(this.ref.outlets.main, state)) {
      this.setOutletState(state);
    }
  }

  setOutletState(state: GxtOutletState): void {
    // Directly mutate the raw OutletState (`this.ref` IS that state) and drive
    // re-render through GXT's outlet chain.
    this.ref.outlets['main'] = state;

    // Update the bridge outlet state so <ember-outlet> elements can access it
    setCurrentOutletState(this.ref);

    // The root template of this view renders the new state: the level it
    // rendered, and through the `{{outlet}}`s of each template that stays
    // rendered, the levels below (root-template.ts). Before the view is
    // rendered there is nothing to render again: its first render reads the
    // state.
    const rootRenderFn = getGxtRenderer()?.compilePipeline.getRootOutletRerender?.() ?? null;
    if (typeof rootRenderFn === 'function') rootRenderFn(this.ref);
  }

  destroy(): void {
    /**/
  }
}

// ---------------------------------------------------------------------------
// Route render states and the router hook
// ---------------------------------------------------------------------------

interface ClassicRouteLike {
  routeName: string;
  templateName?: string | null;
  controller?: unknown;
  currentModel?: unknown;
}

/** classic route → its render state, recorded by `Route#setup`. */
const ROUTE_RENDER_STATES = new WeakMap<object, GxtRenderState>();

/** route-manager bucket → render state, for routes of a non-classic manager. */
const BUCKET_RENDER_STATES = new WeakMap<object, GxtRenderState>();

/** router → its top-level view. */
const TOPLEVEL_VIEWS = new WeakMap<object, GxtOutletView>();

function buildRenderState(route: ClassicRouteLike): GxtRenderState {
  let owner = getOwner(route as object) as InternalOwner | undefined;
  assert('Route is unexpectedly missing an owner', owner);

  let name = route.routeName;
  let templateName = route.templateName || name;

  let templateFactoryOrComponent = owner.lookup(`template:${templateName}`) as
    | ((owner: InternalOwner) => object)
    | object
    | undefined;

  let template: object;
  let templateOnly = false;

  if (templateFactoryOrComponent) {
    if (hasInternalComponentManager(templateFactoryOrComponent)) {
      template = templateFactoryOrComponent;
    } else {
      if (DEBUG && typeof templateFactoryOrComponent !== 'function') {
        // A module namespace object (an invalid module export) has a null
        // prototype and no string form.
        const label =
          typeof (templateFactoryOrComponent as any).toString === 'function'
            ? `\`${String(templateFactoryOrComponent)}\``
            : 'an unknown object';

        assert(
          `Failed to render the ${name} route, expected ` +
            `\`template:${templateName}\` to resolve into ` +
            `a component or a \`TemplateFactory\`, got: ${label}. ` +
            `Most likely an improperly defined class or an invalid module export.`
        );
      }

      // A route template compiled at build time from a bare top-level
      // `<template>` in a `.gjs`/`.gts` file resolves to a raw GXT template
      // function. It is not an Ember `TemplateFactory` (no `asLayout`) and
      // carries none of the gxt wrapper brands (`__gxtCompiled` /
      // `__gxtFactory`). Calling it as `factory(owner)` here would crash
      // because no GXT root context or args exist yet. Ember
      // `TemplateFactory`s and wrapped gxt factories still go through
      // `factory(owner)`.
      let candidate = templateFactoryOrComponent as unknown as Record<string, unknown>;
      let isRawGxtFn =
        typeof templateFactoryOrComponent === 'function' &&
        !('asLayout' in templateFactoryOrComponent) &&
        !candidate['__gxtCompiled'] &&
        !candidate['__gxtFactory'];
      // The function gxt compiles a `<template>` to (`function () {…}`: no
      // declared parameter, it reads its arguments through `arguments`, and
      // constructible, as gxt constructs a template-only component) renders as
      // a runtime-compiled template renders gxt's own template function
      // (`templateForFunction`), at the top level and in a nested level's
      // `<ember-outlet>` alike. Any other raw function (a template factory
      // chain such as the test helpers' `(owner) => …` templates) is stored
      // uninvoked: the root template unwraps it when it renders
      // (root-template.ts `renderTemplateWithContext`).
      let isGxtTemplateFn =
        isRawGxtFn &&
        (templateFactoryOrComponent as Function).length === 0 &&
        (templateFactoryOrComponent as Function).prototype !== undefined;

      templateOnly = isGxtTemplateFn;
      template = isGxtTemplateFn
        ? (templateForFunction(
            templateFactoryOrComponent as Function,
            `template:${templateName}`
          )(owner) as object)
        : isRawGxtFn
          ? templateFactoryOrComponent
          : (templateFactoryOrComponent as (owner: InternalOwner) => object)(owner);
    }
  } else {
    // default `{{outlet}}`
    template = createOutletTemplate(owner) as object;
  }

  return {
    owner,
    name,
    controller: route.controller,
    model: route.currentModel,
    template,
    templateOnly,
  };
}

/**
 * The render state of a route of a non-classic route manager (RFC 1169): its
 * invokable (a component) renders with the route's context as `@model`.
 */
function managedRenderState(
  router: object,
  routeInfo: { name: string; context?: unknown; manager?: object; bucket?: object }
): GxtRenderState | undefined {
  let { manager, bucket } = routeInfo;
  if (manager === undefined || bucket === undefined) return undefined;

  let cached = BUCKET_RENDER_STATES.get(bucket);
  if (cached !== undefined) {
    if (cached.model === routeInfo.context) return cached;
    // A new context is a new render state (the outlet re-renders the level).
    cached = { ...cached, model: routeInfo.context };
    BUCKET_RENDER_STATES.set(bucket, cached);
    return cached;
  }

  let invokable = resolvedInvokable(manager, bucket);
  if (invokable === undefined) return undefined;

  let owner = getOwner(router) as InternalOwner;
  let state: GxtRenderState = {
    owner,
    name: routeInfo.name,
    controller: undefined,
    model: routeInfo.context,
    template: invokable,
    nonClassic: !hasClassicInterop(manager as RouteManager),
  };
  BUCKET_RENDER_STATES.set(bucket, state);
  return state;
}

type InvokableManager = { getInvokable(bucket: object): Promise<object> };

function isThenable(value: unknown): value is Promise<object> {
  return typeof (value as { then?: unknown } | undefined)?.then === 'function';
}

/**
 * The route manager's loaded invokable for `bucket`, or `undefined`: it failed
 * to load (this level renders nothing), or it is still loading (`setOutlets`
 * waits for it before it renders).
 */
function resolvedInvokable(manager: object, bucket: object): object | undefined {
  let invokable = invokableFor(manager as InvokableManager, bucket);
  return isThenable(invokable) ? undefined : invokable;
}

/**
 * The invokables of the non-classic levels that are still loading. As
 * upstream's `_setOutlets` does, `setOutlets` renders once they have loaded,
 * so that no level is missing from the pass.
 */
function pendingInvokables(routeInfos: readonly object[]): Promise<object>[] {
  let pending: Promise<object>[] = [];
  for (let info of routeInfos) {
    let { manager, bucket } = info as { manager?: object; bucket?: { route?: object } };
    if (manager === undefined || bucket === undefined || bucket.route !== undefined) continue;
    let invokable = invokableFor(manager as InvokableManager, bucket);
    if (isThenable(invokable)) pending.push(invokable);
  }
  return pending;
}

// ---------------------------------------------------------------------------
// Levels whose route manager provides its own wrapper
// ---------------------------------------------------------------------------

/** route-manager bucket → the render state of its wrapped level. */
const WRAPPED_RENDER_STATES = new WeakMap<object, GxtRenderState>();

/**
 * The state of a wrapped level → the contexts its wrapper is rendered with
 * (`levelTemplate`), one for each `{{outlet}}` that renders the level: they
 * take the state's changes.
 */
const WRAPPED_CONTEXTS = new WeakMap<object, Set<object>>();

function wrappedContexts(state: object): Set<object> {
  let contexts = WRAPPED_CONTEXTS.get(state);
  if (contexts === undefined) {
    contexts = new Set();
    WRAPPED_CONTEXTS.set(state, contexts);
  }
  return contexts;
}

/**
 * The render state of a route whose manager provides its own wrapper. It is
 * the same object while the bucket is active, so a new context re-renders only
 * what reads `@context`.
 */
function wrappedRenderState(
  router: object,
  routeInfo: { name: string; context?: unknown; manager: object; bucket: { route?: object } },
  wrapper: object
): GxtRenderState | undefined {
  let { name, context, manager, bucket } = routeInfo;
  let route = bucket.route;

  // A classic route renders once `Route#setup` has recorded it.
  if (route !== undefined && !ROUTE_RENDER_STATES.has(route)) return undefined;

  let render = WRAPPED_RENDER_STATES.get(bucket);
  if (render !== undefined && render.wrapped!.wrapper === wrapper) {
    let state = render.wrapped!.state;
    if (state.context !== context) {
      render.model = context;
      set(state, 'context', context);
      let rendered = WRAPPED_CONTEXTS.get(state);
      if (rendered !== undefined) {
        for (let renderedContext of rendered) set(renderedContext, 'context', context);
      }
    }
    return render;
  }

  let Component =
    route !== undefined
      ? classicRouteInvokable(route as ClassicRouteLike)
      : resolvedInvokable(manager, bucket);
  if (Component === undefined) return undefined;

  let owner = getOwner(route ?? router) as InternalOwner;
  render = {
    owner,
    name,
    controller: undefined,
    model: context,
    template: Component,
    nonClassic: !hasClassicInterop(manager as RouteManager),
    wrapped: {
      wrapper,
      state: { Component, bucket, context, outlet: outletComponent(), owner },
    },
  };
  WRAPPED_RENDER_STATES.set(bucket, render);
  return render;
}

/** classic route → the invokable a route manager's wrapper receives for it. */
const CLASSIC_ROUTE_INVOKABLES = new WeakMap<object, object>();

/** invokable class → its classic route. */
const INVOKABLE_ROUTES = new WeakMap<object, ClassicRouteLike>();

/**
 * Upstream's `RouteTemplate`: the route's template rendered with the
 * `@controller` its wrapper passes as `this` (none when the wrapper passes
 * none) and the arguments the wrapper passes. A route whose template is a
 * component is invoked as that component.
 */
class ClassicRouteTemplate {}

let classicRouteTemplateManager: object | undefined;

function classicRouteInvokable(route: ClassicRouteLike): object {
  let template = ROUTE_RENDER_STATES.get(route)?.template;
  if (template !== undefined && hasInternalComponentManager(template)) return template;

  let invokable = CLASSIC_ROUTE_INVOKABLES.get(route);
  if (invokable !== undefined) return invokable;

  if (classicRouteTemplateManager === undefined) {
    let manager = {
      capabilities: componentCapabilities('3.13', {}),
      createComponent(definition: object, args: { named: { controller?: unknown } }): unknown {
        let route = INVOKABLE_ROUTES.get(definition);
        // A `<template>` has no `this` (`GxtRenderState#templateOnly`).
        if (route !== undefined && ROUTE_RENDER_STATES.get(route)?.templateOnly) return undefined;
        return args.named.controller;
      },
      getContext(controller: unknown): unknown {
        return controller;
      },
    };
    classicRouteTemplateManager = manager;
    setComponentManager(() => manager, ClassicRouteTemplate);
  }

  invokable = class extends ClassicRouteTemplate {};
  INVOKABLE_ROUTES.set(invokable, route);
  // The template `Route#setup` recorded last; a route without one renders the
  // next level, as `{{outlet}}`.
  setComponentTemplate((owner: InternalOwner) => {
    let current = ROUTE_RENDER_STATES.get(route)?.template;
    if (current === undefined) return undefined;
    return resolveTemplate(OUTLET_TEMPLATES.has(current) ? outletTemplate() : current, owner);
  }, invokable);
  CLASSIC_ROUTE_INVOKABLES.set(route, invokable);
  return invokable;
}

/** A template factory's template for `owner`; a template is its own. */
function resolveTemplate(template: object, owner: InternalOwner): unknown {
  return typeof (template as { render?: unknown }).render !== 'function' &&
    typeof template === 'function'
    ? (template as (owner: InternalOwner) => unknown)(owner)
    : template;
}

function templateForFunction(
  templateFn: Function,
  moduleName: string
): (owner: InternalOwner) => unknown {
  let forFunction = getGxtRenderer()?.compilePipeline.templateForFunction;
  assert('[gxt] the GXT template layer is not installed', typeof forFunction === 'function');
  return forFunction(templateFn, moduleName) as (owner: InternalOwner) => unknown;
}

let outletTemplateFactory: object | undefined;

/** `{{outlet}}`: `<ember-outlet />`, which renders the next level (templates.gts). */
function outletTemplate(): object {
  outletTemplateFactory ??= templateForFunction(OutletTemplate, 'gxt-route-outlet');
  return outletTemplateFactory;
}

let outletComponentDefinition: object | undefined;

/**
 * A classic level's arguments with `@outlet`, which its template invokes as
 * `<@outlet />`. The component is made when `@outlet` is first read.
 */
function withOutletArg<T extends object>(args: T): T {
  return Object.defineProperty(args, 'outlet', {
    get: outletComponent,
    enumerable: true,
    configurable: true,
  });
}

/**
 * What `<@outlet />` invokes. It renders the next level of the current outlet
 * state and ignores the arguments of the call site: a parent cannot
 * parameterize the outlet it places.
 */
function outletComponent(): object {
  outletComponentDefinition ??= setComponentTemplate(outletTemplate(), templateOnlyComponent());
  return outletComponentDefinition!;
}

/** route component → the template that invokes it (`renderRouteComponent`). */
const ROUTE_COMPONENT_TEMPLATES = new WeakMap<object, object>();

/**
 * Render `component`, the template of a route or of a mounted engine that is a
 * component, into `target`: invoked with `@model` and `@controller`, as
 * Glimmer invokes it (the classic outlet's `RouteTemplate`, the mount
 * manager's `ComponentApplicationTemplate`).
 */
export function renderRouteComponent(
  component: object,
  owner: InternalOwner,
  model: unknown,
  controller: unknown,
  target: Element
): void {
  routeComponentTemplateFor(component, owner).render({ model, controller, owner }, target);
}

/**
 * The template that invokes `component`, a route's template, with the
 * `model` and the `controller` of its `this` as `@model` and `@controller`.
 */
function routeComponentTemplateFor(
  component: object,
  owner: InternalOwner
): { render(context: object, target: Element): void } {
  let factory = ROUTE_COMPONENT_TEMPLATES.get(component);
  if (factory === undefined) {
    factory = templateForFunction(routeComponentTemplate(component), 'gxt-route-component');
    ROUTE_COMPONENT_TEMPLATES.set(component, factory);
  }
  return resolveTemplate(factory, owner) as {
    render(context: object, target: Element): void;
  };
}

/** wrapper → the template that invokes it with a level's state. */
const WRAPPER_TEMPLATES = new WeakMap<object, object>();

function wrapperTemplate(wrapper: object): object {
  let template = WRAPPER_TEMPLATES.get(wrapper);
  if (template === undefined) {
    template = templateForFunction(routeWrapperTemplate(wrapper), 'gxt-route-wrapper');
    WRAPPER_TEMPLATES.set(wrapper, template);
  }
  return template;
}

function sameChain(a: GxtOutletState | undefined, b: GxtOutletState | undefined): boolean {
  while (a !== undefined && b !== undefined) {
    if (a.render !== b.render) return false;
    a = a.outlets.main;
    b = b.outlets.main;
  }
  return a === b;
}

function setOutlets(router: object, routeInfos: readonly object[]): void {
  let pending = pendingInvokables(routeInfos);
  if (pending.length > 0) {
    let target = router as { _setOutlets(): void };
    let remaining = pending.length;
    let settled = () => {
      remaining--;
      if (remaining === 0) once(target, target._setOutlets);
    };
    for (let invokable of pending) invokable.then(settled, settled);
    return;
  }

  let root: GxtOutletState | null = null;
  let parent: GxtOutletState | null = null;
  let classicWrapper = getClassicRouteWrapper();
  assert('[gxt] the classic route wrapper is not registered', classicWrapper !== null);

  for (let info of routeInfos) {
    let routeInfo = info as {
      name: string;
      context?: unknown;
      manager?: { getRouteWrapper?(): object };
      bucket?: { route?: object };
    };
    let route = routeInfo.bucket?.route;
    let wrapper = routeInfo.manager?.getRouteWrapper?.();
    let render =
      wrapper !== undefined && wrapper !== classicWrapper && routeInfo.bucket !== undefined
        ? wrappedRenderState(router, routeInfo as never, wrapper)
        : route !== undefined
          ? ROUTE_RENDER_STATES.get(route)
          : managedRenderState(router, routeInfo as never);

    if (render === undefined) {
      // A parent route that did not render leaves its child routes nowhere to
      // render into.
      break;
    }

    let state: GxtOutletState = { render, outlets: { main: undefined } };

    if (parent) {
      parent.outlets.main = state;
    } else {
      root = state;
    }

    parent = state;
  }

  // when a transitionTo happens after the validation phase during the initial
  // transition _setOutlets is called when no routes are active. However, it
  // will get called again with the correct values during the next turn of the
  // runloop
  if (root === null) {
    return;
  }

  let view = TOPLEVEL_VIEWS.get(router);

  if (view !== undefined) {
    view.scheduleOutletState(root);
    return;
  }

  let owner = getOwner(router) as InternalOwner | undefined;
  assert('Router is unexpectedly missing an owner', owner);

  view = new GxtOutletView(owner, createOutletTemplate(owner) as object);
  TOPLEVEL_VIEWS.set(router, view);
  view.setOutletState(root);

  let instance = owner.lookup('-application-instance:main') as
    | { rootElement?: Element | null }
    | undefined;
  assert('[BUG] unexpectedly missing `-application-instance:main`', instance !== undefined);

  if (instance.rootElement) {
    view.appendTo(instance.rootElement);
  }
}

// `Route#setup`.
// GXT fix: Ensure the controller has a writable instance meta, not just an
// inherited prototype meta. Without this, notifyPropertyChange on QP values
// skips markObjectAsDirty because isPrototypeMeta(controller) returns true —
// causing async QP observers to never detect the dirty tag, so URL/LinkTo
// hrefs never update when QPs change.
//
// Additionally: in some GXT paths the instance meta is created with
// meta.proto === controller (instead of controller.constructor.prototype),
// which makes `isPrototypeMeta(controller)` return true for the *instance*.
// That short-circuits `ComputedProperty.get` to return `undefined`,
// breaking every `@computed` getter on controllers. Repair it here.
function pinControllerMeta(controller: object): void {
  let m = metaFor(controller);
  const correctProto = Object.getPrototypeOf(controller);
  if (correctProto && correctProto !== controller) {
    // Pin meta.proto to the real class prototype. Without this, the GXT
    // outlet render builds `renderContext = Object.create(controller)` and the
    // first `peekMeta(renderContext)` walks up to `controller`, sees
    // `meta.proto !== controller`, and mutates `meta.proto = controller`.
    // That makes `isPrototypeMeta(controller)` return true,
    // which short-circuits `ComputedProperty.get` to return `undefined` for
    // every `@computed` getter on the controller — breaking templates that
    // read things like `this.allSitesAllArticles`.
    m.proto = correctProto;
    // `proto` is a configurable property of the meta (a data property, or
    // this accessor from an earlier setup), so it can be redefined.
    Object.defineProperty(m, 'proto', {
      get() {
        return correctProto;
      },
      set(_v) {
        /* ignore — see comment above */
      },
      configurable: true,
      enumerable: false,
    });
  }
}

setRouteOutletHooks({
  renderRoute(route: object): void {
    ROUTE_RENDER_STATES.set(route, buildRenderState(route as ClassicRouteLike));
  },
  teardownRoute(route: object): void {
    ROUTE_RENDER_STATES.delete(route);
  },
  setOutlets,
  levelWithTemplate(level: object): object {
    return levelWithTemplate(level as GxtOutletState);
  },
  outletsOf,
  updateLevelsBelow(outlets: readonly any[], level: object): void {
    for (const outlet of outlets) outlet.updateLevelBelow(level);
  },
  renderLevelsBelow,
  teardownOutletsIn(element: Element): void {
    eachThenThrow(Array.from(element.querySelectorAll('ember-outlet')), (outlet: any) =>
      outlet.teardownLevel?.()
    );
  },
  ownedRender(context: object) {
    const owned = gxtCreateRender(context);
    const parentBlock = gxtCurrentBlock();
    return {
      context,
      inBlock: <T>(render: () => T): T => gxtRenderInBlock(owned.block, parentBlock, render),
      destroy(): void {
        forgetContext(context);
        gxtDestroyRender(owned);
      },
    };
  },
  wrappedLevel(level: object) {
    const first = level as GxtOutletState;
    const { rendered, render } = renderedLevelFor(first, first);
    const { block } = rendered.owned;
    const parentBlock = gxtCurrentBlock();
    const inBlock = <T>(run: () => T): T => gxtRenderInBlock(block, parentBlock, run);
    return {
      context: rendered.owned.context!,
      inBlock,
      render(target: Element): void {
        inBlock(() => render!(target));
      },
      update(next: object): boolean {
        const nextLevel = next as GxtOutletState;
        if (!sameLevel(rendered.key, levelKey(nextLevel, nextLevel))) return false;
        updateRenderedLevel(rendered, nextLevel);
        return true;
      },
      destroy(): void {
        teardownRenderedLevel(rendered);
      },
    };
  },
  withOutletArg,
  pinControllerMeta,
});
