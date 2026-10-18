// The root template of GXT builds, moved here from
// glimmer/lib/templates/root.ts: that module's default export calls
// `createRootTemplate` through the glimmer host (glimmer-host.ts) in GXT
// builds. It renders a classic component a rendering test appends, or the
// outlet state of an application.
//
// BARREL specifier is load-bearing: the rollup GXT alias map redirects the
// exact '@glimmer/manager' key to the gxt-backend shim; a deep lib/* path
// would resolve to the real VM source in GXT builds (scripts/gxt-alias-map.mjs).
import { getComponentTemplate } from '@glimmer/manager';
import {
  getGxtRenderer,
  getRenderCommit,
  getRouteOutletHooks,
  renderAndCommit,
  setCurrentOutletState,
  setAmbientOwner,
  setControllerOutletRerender,
  setRouteContextModel,
  GXT_ARGS_SYMBOL,
  GXT_CONTEXT_SKIP_KEYS,
  GXT_VIEW_SKIP_KEYS,
  type GxtLevelRender,
  type GxtWrappedLevelRender,
} from './gxt-bridge';
import { markTemplateOnlySelf } from './utils';
import { defineControllerAccessors, readsThroughAccessor } from './cell-accessors';
// Lazy accessor for @lifeart/gxt symbols through the bridge. Avoiding a static
// `import * as _gxt from '@lifeart/gxt'` keeps the GXT runtime out of the
// classic bundle; classic mode never reaches these call sites.
function _gxtLib(): any {
  return getGxtRenderer()?.gxtLib;
}

// DOM API provided to the shared GXT root context (see `ensureGxtContext`).
let gxtDomApi: any = null;

// Per-outlet rerender registry. Shared across all `createRootTemplate`
// factory invocations within this module so that multiple concurrent
// ApplicationInstances (e.g. Ember Islands-style setup) each get their
// own closure + parentElement and don't clobber each other. Keyed by
// `instance.outletRef` (each visit creates a fresh one); the root-outlet
// rerender dispatcher looks up the closure for the incoming outletRef. The
// registry holds a root's closure (and the render states it remembers) as
// long as its outlet ref lives: an entry goes with the router's top-level
// view.
const _gxtRootOutletRerenderMap = new WeakMap<object, (ref: any, cellOnlyKey?: string) => void>();

// Forwards a re-render to the closure registered for the outlet ref. A ref
// without one (`setOutletState` before the root's first render, which reads
// the state) is ignored: another root's closure would render this view's
// state into that root's element. The bridge applies any registered
// instrumentation wrap (`setRootOutletRerenderWrap`) when it is set.
function _gxtRootOutletDispatcher(outletRef: any): void {
  if (outletRef !== null && typeof outletRef === 'object') {
    _gxtRootOutletRerenderMap.get(outletRef)?.(outletRef);
  }
}

// Maps each controller bound to a rendered outlet to that outlet's
// `outletRef`, so a controller property write can find the outlet and run its
// `rerenderForThisRoot` closure. The cells themselves update through the
// component-contexts fan-out, but the outlet template's text-binding effects
// don't always flush without that rerender pass.
const _gxtControllerToOutletRefMap: WeakMap<object, any> = new WeakMap();
let _gxtInControllerRerender = false;

// The GXT re-render trigger calls this hook after a controller property
// write. It is a no-op when no outlet is registered for the controller (e.g.
// controllers that have been torn down). The re-entrancy guard prevents
// infinite recursion when the rerender's own `set()` cascades fire the hook
// again for the same controller.
if (__GXT_MODE__) {
  setControllerOutletRerender(function (controller: object, keyName?: string): void {
    if (_gxtInControllerRerender) return;
    if (!controller || typeof controller !== 'object') return;
    const outletRef = _gxtControllerToOutletRefMap.get(controller);
    if (!outletRef) return;
    const rerender = _gxtRootOutletRerenderMap.get(outletRef);
    if (typeof rerender !== 'function') return;
    // Take the cell-only fast path for ALL controller-property writes rather
    // than a full (innerHTML='' + renderOutletState) re-render. The fast path
    // covers each write kind:
    //
    // - route-MODEL identity swap (`set(controller,'model',newModel)` from
    //   `setupController` on a dynamic-segment transition): the cell-only fast
    //   path re-evaluates `{{@model.…}}` bindings (leaf-owner re-registration)
    //   WITHOUT destroying the route template's components. A full re-render
    //   would re-instantiate those components and fire `didInsertElement` again.
    // - QP-tracked / other controller properties: `set(controller, qpKey,
    //   value)`'s cell was ALREADY updated by the component-contexts fan-out
    //   before this hook fires. The cell-only
    //   fast path then sets outletState + `syncDomNow()`, which flushes the
    //   subscribed text-binding effects so `{{this.qp}}` updates in-place. The
    //   changed key is forwarded so the fast path can refresh that key's
    //   renderContext cell directly.
    // - interior model mutation (`set(model, 'color', 'blue')`, keyName
    //   undefined): the interior leaf cell was already dirtied by the `set()`,
    //   and the cell-only path's `syncDomNow()` flushes it.
    //
    // What the re-render throws (the sync's error: a lifecycle hook of a
    // component the template renders, …) reaches the code that changed the
    // controller, inside the run loop Glimmer would throw it from.
    _gxtInControllerRerender = true;
    try {
      // Cell-only fast path; the changed key is forwarded so its renderContext
      // cell is refreshed before syncDomNow().
      rerender(outletRef, keyName);
    } finally {
      _gxtInControllerRerender = false;
    }
  });
}

function ensureGxtContext() {
  const lib = _gxtLib();
  // The canonical root context is the module-local `_gxtRootContext` in
  // compile.ts; it is read/written through the `compilePipeline.getRootContext`
  // / `setRootContext` bridge.
  const _cp119 = getGxtRenderer()?.compilePipeline;
  let gxtRootContext = _cp119?.getRootContext?.();
  if (!gxtRootContext) {
    gxtRootContext = lib.createRoot(document);
    // Create proper DOM API and provide it to the context
    // This sets fastRenderingContext which is checked first by initDOM
    gxtDomApi = new lib.HTMLBrowserDOMApi(document);
    lib.provideContext(gxtRootContext, lib.RENDERING_CONTEXT, gxtDomApi);
    _cp119?.setRootContext?.(gxtRootContext);
  }
  // Always set the context before rendering
  const currentContext = lib.getParentContext();
  if (!currentContext) {
    lib.setParentContext(gxtRootContext);
  }
  return gxtRootContext;
}

interface RootState {
  root: {
    ref: any;
    template: any;
  };
  render: {
    owner: any;
  };
}

// The nodes a render of the root template has in its target, which the
// teardown of the root removes (classic-roots.ts `removeRootNodes`): the
// target's children from the one after `before`, the target's last child when
// the render started (`null`: the target had none), through `last`. `first`
// and `last` are the first and the last node of the render (`null`: it has
// none).
export interface RootRenderNodes {
  before: Node | null;
  first: Node | null;
  last: Node | null;
}

// The nodes of a render that appended to `target`, whose last child was
// `before` when the render started.
function appendedNodes(target: Element, before: Node | null): RootRenderNodes {
  const first = before === null ? target.firstChild : before.nextSibling;
  return { before, first, last: first === null ? null : target.lastChild };
}

// RootTemplate - helper class to access outlet state structure
class RootTemplate {
  args: { rootState: RootState };

  constructor(args: { rootState: RootState }) {
    this.args = args;
  }

  // The outlet ref contains the outlet state structure
  get outletRef() {
    return this.args.rootState?.root?.ref;
  }

  // The main outlet contains the application route's render info
  get mainOutlet() {
    return this.outletRef?.outlets?.main;
  }

  get owner() {
    return this.args.rootState?.render?.owner;
  }

  // The application template is in the main outlet's render
  get routeTemplate() {
    return this.mainOutlet?.render?.template;
  }

  get routeModel() {
    return this.mainOutlet?.render?.model;
  }

  get routeController() {
    return this.mainOutlet?.render?.controller;
  }

  get outletState() {
    return this.mainOutlet;
  }
}

// Renders `tpl` into `target` with `ctx` as its `this`. `tpl` is a template
// (it has `render`), or what gives one:
// - a template factory, which makes the template for `owner`: what
//   `owner.lookup('template:…')`, `getComponentTemplate` and a component's
//   `layout` give (`getTemplateForComponent`);
// - what the test helpers' `addTemplate(name, fn)` registers
//   (internal-test-helpers `asTemplate`): factories that end in
//   `{ template: fn }`, with `fn` gxt's own template function. Called with
//   `ctx` as its `this`, it renders and returns the `this` it rendered with,
//   which holds the nodes it rendered.
// Anything else renders nothing.
function renderTemplateWithContext(tpl: any, target: Element, ctx: any, owner: any) {
  // The ambient owner is set before any template rendering, so that
  // `$_tag_ember` can resolve Ember components via the registry.
  if (owner) {
    setAmbientOwner(owner);
  }

  // The parent context chain that GXT's $_if, $_c, etc. need.
  ensureGxtContext();

  // gxt reads the arguments of a template from the `args` of its `this`.
  if (ctx && !ctx.args) {
    ctx.args = {};
  }

  let template = tpl;
  while (typeof template?.render !== 'function') {
    if (typeof template === 'function') {
      template = template.call(ctx, owner);
      const renderedNodes = template?.[_gxtLib().RENDERED_NODES_PROPERTY];
      if (Array.isArray(renderedNodes)) {
        for (const node of renderedNodes) {
          if (node instanceof Node) {
            target.appendChild(node);
          }
        }
        return;
      }
    } else if (template !== null && typeof template === 'object' && 'template' in template) {
      template = template.template;
    } else {
      return;
    }
  }

  // What `render` throws (init-phase user errors, assertion failures, etc.)
  // propagates up to classic-roots.ts's try/catch around
  // `template.render(...)`, which clears the partially-rendered DOM and
  // re-throws.
  template.render(ctx, target);
}

// The component manager factory (`setComponentManager`) a component class has
// or inherits from a base class, as @glimmer/component's subclasses do; none
// for a component with an internal manager (classic, template-only).
function customComponentManagerFactory(definition: object): Function | undefined {
  const registries = getGxtRenderer()?.registries;
  if (!registries) return undefined;
  for (
    let pointer: any = definition;
    pointer && pointer !== Function.prototype && pointer !== Object.prototype;
    pointer = Object.getPrototypeOf(pointer)
  ) {
    if (registries.internalManagers.has(pointer)) return undefined;
    const factory = registries.componentManagers.get(pointer);
    if (factory !== undefined) return typeof factory === 'function' ? factory : undefined;
  }
  return undefined;
}

// Helper to get component's template
function getTemplateForComponent(component: any, owner: any): any {
  // Try getComponentTemplate from @glimmer/manager (WeakMap lookups along the
  // prototype chain)
  const ownTemplate = getComponentTemplate(component.constructor || component);
  if (ownTemplate) {
    return ownTemplate;
  }

  // Try the bridge component-template registry
  const globalTemplates = getGxtRenderer()?.registries.componentTemplates;
  if (globalTemplates) {
    const tpl = globalTemplates.get(component.constructor) || globalTemplates.get(component);
    if (tpl) {
      return tpl;
    }
  }

  // Try layout or layoutName lookup
  if (component.layout) {
    return component.layout;
  }

  if (component.layoutName && owner) {
    const tpl = owner.lookup(`template:${component.layoutName}`);
    if (tpl) {
      return tpl;
    }
  }

  return null;
}

// Factory function for Ember's template registration system (GXT backend):
// glimmer/lib/templates/root.ts's default export in GXT builds, which classic
// builds replace with the precompiled classic root template.
export function createRootTemplate(_owner: any) {
  // Create a factory that returns a gxt-compatible result
  const factory = () => {
    // Return empty nodes - the actual rendering is done via the render method
    return { nodes: [] };
  };

  // Mark as gxt template
  (factory as any).__gxtCompiled = true;
  (factory as any).moduleName = 'template:-root';

  // Add required interface methods
  (factory as any).asLayout = () => ({
    moduleName: 'template:-root',
    symbolTable: { hasEval: false, symbols: [], upvars: [] },
    meta: { moduleName: 'template:-root', owner: _owner, size: 0 },
    compile: () => 999999, // gxt handle
  });

  (factory as any).asWrappedLayout = (factory as any).asLayout;
  (factory as any).result = 'ok';

  // Add render method for runtime gxt rendering
  (factory as any).render = (context: any, parentElement: Element) => {
    // CASE 1: ClassicComponent rendering (from RenderingTestCase.appendTo)
    // Detect by checking for layoutName property (ClassicComponent indicator)
    if (
      context &&
      ('layoutName' in context || context._debugContainerKey?.startsWith('component:'))
    ) {
      const component = context;
      const owner = context.owner || _owner;
      const before = parentElement.lastChild;

      // Get the component's template
      const componentTemplate = getTemplateForComponent(component, owner);

      if (componentTemplate) {
        // Use the component itself as the render context so that `{{log this}}`
        // and strict equality checks (like in log-test.js) compare against the
        // same object that owner.lookup() returned.
        // Previously this used Object.create(component) to avoid mutating the
        // component, but that created a separate object with a different guidFor
        // identity, causing `this` in the template to differ from this.context.
        const renderContext: any = component;

        // Ensure required GXT properties are present
        if (!renderContext.args) {
          renderContext.args = {};
        }

        // Store the render context for cross-cell dirtying.
        const ctxsMap = getGxtRenderer()?.compilePipeline.getComponentContextsMap?.();
        if (ctxsMap) {
          if (!ctxsMap.has(component)) {
            ctxsMap.set(component, new Set());
          }
          ctxsMap.get(component)!.add(renderContext);
        }

        // Install GXT cells for keys declared on the component's
        // `Component.extend({ key: value })` properties that never became
        // own properties on the instance because Ember's Mixin system skips
        // entries whose value is `undefined` (see `mergeProps` in
        // `@ember/object/mixin.ts`). Without this, a template binding like
        // `<input value={{this.value}}>` on `{ value: undefined }` has no
        // cell to track on initial render. The formula is marked `isConst`
        // and a subsequent `set(component, 'value', 'hello')` never dirties
        // anything, leaving the DOM stale.
        //
        // Recover the original keys from the class's `PrototypeMixin` chain
        // and pre-install cells for any missing keys. This mirrors the cell
        // install that CASE 2 (OutletView rendering) performs for controllers.
        const _cellFor = getGxtRenderer()?.compilePipeline.cellFor;
        if (_cellFor) {
          const skipKeys = new Set([...GXT_CONTEXT_SKIP_KEYS, ...GXT_VIEW_SKIP_KEYS, 'ownerView']);
          const ctor: any = (component as any).constructor;
          if (ctor && ctor.PrototypeMixin) {
            const collected = new Set<string>();
            const walk = (mx: any, depth = 0) => {
              if (!mx || depth > 20) return;
              if (mx.properties && typeof mx.properties === 'object') {
                for (const k of Object.keys(mx.properties)) collected.add(k);
              }
              if (Array.isArray(mx.mixins)) {
                for (const inner of mx.mixins) walk(inner, depth + 1);
              }
            };
            walk(ctor.PrototypeMixin);
            for (const key of collected) {
              if (key.startsWith('_') || key.startsWith('$') || skipKeys.has(key)) continue;
              // Only install a cell if the component doesn't already have
              // an own descriptor for this key. If the key is already on
              // the component (with a value or as a cell-backed
              // getter/setter), classic-roots.ts's earlier pass has handled it.
              const existing = Object.getOwnPropertyDescriptor(renderContext, key);
              if (existing) continue;
              // Walk the prototype chain of the COMPONENT to detect
              // mixin-installed accessors (computed properties like
              // `actionContextObject` from TargetActionSupport). If any
              // ancestor has an accessor descriptor (get OR set) for this
              // key, skip cellFor install — otherwise `_cellFor(..., false)`
              // would install a cell-backed own getter whose `__fn = () =>
              // component[key]` would re-read the CP's getter through the
              // prototype chain, recursing without bound (`cell.value →
              // __fn() → component[key] → cell.value → ...`). Matches the
              // same guard in classic-roots.ts. `properties[key]` holds the
              // ComputedProperty itself, so the proto descriptor is the
              // reliable signal.
              let hasAccessor = false;
              let proto: any = Object.getPrototypeOf(component);
              while (proto && proto !== Object.prototype) {
                const protoDesc = Object.getOwnPropertyDescriptor(proto, key);
                if (protoDesc) {
                  if (protoDesc.get || protoDesc.set) hasAccessor = true;
                  break;
                }
                proto = Object.getPrototypeOf(proto);
              }
              if (hasAccessor) continue;
              // `cellFor(..., skipDefine=false)` creates a cell and installs a
              // tracked getter/setter for the key, even if the property did
              // not previously exist on the object. The key is not an own
              // property and no accessor is inherited, so creating the cell
              // reads an inherited data value (or `undefined`).
              _cellFor(renderContext, key, /* skipDefine */ false);
            }
          }
        }

        renderTemplateWithContext(componentTemplate, parentElement, renderContext, owner);
      }

      return { nodes: [], ctx: context, rendered: appendedNodes(parentElement, before) };
    }

    // CASE 2: OutletView rendering (routes)
    // During a forced full rerender, skip this once the root-outlet rerender
    // dispatcher exists: OutletView content is managed by that dispatcher
    // (called from setOutletState). Re-rendering here would APPEND a second
    // copy of the application template to parentElement, creating duplicate
    // components and corrupting the view registry.
    if (
      (getGxtRenderer()?.compilePipeline.isForceRerender?.() ?? false) &&
      (getGxtRenderer()?.compilePipeline.getRootOutletRerender?.() ?? null)
    ) {
      return { nodes: [], ctx: context };
    }
    // Create component instance to access outlet state
    const args = context.rootState ? { rootState: context.rootState } : context;
    const instance = new RootTemplate(args) as any;
    // The nodes this root has in `parentElement`, kept current by the initial
    // render and by each full re-render below.
    const rendered: RootRenderNodes = { before: parentElement.lastChild, first: null, last: null };

    // Render the outlet state into the parent element.
    // This function is also called by setOutletState to re-render on route changes.
    function renderOutletState(outletRef: any, targetElement?: Element) {
      const mainOutlet = outletRef?.outlets?.main;
      if (!mainOutlet?.render?.template) return;

      // A route without a template renders only its `{{outlet}}`: the root
      // renders the first level down from the application's that has a
      // template of its own.
      const outletState: any = getRouteOutletHooks()!.levelWithTemplate(mainOutlet);
      let routeTemplate = outletState.render.template;
      const controller = outletState.render.controller;
      const model = outletState.render.model;
      // The `this` of the route template: the route's controller. A
      // `<template>` (a template-only component) has none, as in Glimmer.
      const templateOnly = outletState.render.templateOnly === true;
      const self = templateOnly ? undefined : controller;
      // The owner of the level (an engine instance below a mount point).
      const outletOwner = outletState.render.owner || mainOutlet.render.owner || instance.owner;

      // A level whose route manager provides its own wrapper renders through
      // it (gxt-backend/outlet.ts), with the level as the current outlet state
      // of its `{{outlet}}`s, as a classic level below.
      if (outletState.render.wrapped !== undefined) {
        const level = outletState;
        const target = targetElement || parentElement;
        setAmbientOwner(outletOwner);
        ensureGxtContext();
        setCurrentOutletState(level);
        outletLevels.add(level);
        const wrappedRender = getRouteOutletHooks()!.wrappedLevel(level);
        lastLevel = wrappedRender;
        lastWrapped = wrappedRender;
        // No classic render context: the wrapper's render is updated.
        lastRenderContext = null;
        lastArgsObj = null;
        lastController = undefined;
        lastPropagatedModel = model;
        lastRouteTemplate = routeTemplate;
        lastNestedSnapshot = snapshotOutletTree(level);
        const _renderPass = getGxtRenderer()?.renderPass;
        _renderPass?.beginRenderPass();
        const _cp = getGxtRenderer()?.compilePipeline;
        // The modifiers of the route tree are installed once the levels
        // below are rendered (`renderWithCommit`).
        const renderWrapped = (): void => {
          getRenderCommit().renderWithCommit(() => wrappedRender.render(target));
        };
        try {
          if (_cp?.withInOutletRender) {
            _cp.withInOutletRender(renderWrapped);
          } else {
            renderWrapped();
          }
        } finally {
          _renderPass?.endRenderPass();
        }
        return;
      }

      // Build the render context's `args`: @model, @controller and @outlet.
      const argsObj: any = getRouteOutletHooks()!.withOutletArg({
        model: model,
        controller: controller,
        outletState: outletState,
      });

      // Check if routeTemplate is a component (e.g., from template('First'))
      // rather than a regular template factory. Components have templates
      // set via setComponentTemplate and retrievable here.
      let componentInstance: any = null;
      if (routeTemplate && typeof routeTemplate?.render !== 'function') {
        const componentTpl =
          getComponentTemplate(routeTemplate) ||
          getComponentTemplate(routeTemplate?.constructor) ||
          (typeof routeTemplate === 'function' && getComponentTemplate(routeTemplate.prototype));
        if (componentTpl) {
          // The route template is a component, so that `this.message` in the
          // template reads from the component, not the controller.
          const ComponentClass =
            typeof routeTemplate === 'function' ? routeTemplate : routeTemplate?.constructor;
          const managerFactory =
            typeof ComponentClass === 'function'
              ? customComponentManagerFactory(ComponentClass)
              : undefined;
          if (managerFactory !== undefined) {
            // A component with a component manager (a Glimmer component) is
            // created by its manager, with @model and @controller as its
            // arguments, as the route manager invokes a component route
            // template (`buildInvokable`); its template renders with the
            // manager's context as `this`.
            const manager = managerFactory(outletOwner);
            const component = manager.createComponent(ComponentClass, {
              named: argsObj,
              positional: [],
            });
            componentInstance =
              typeof manager.getContext === 'function' ? manager.getContext(component) : component;
          } else if (typeof ComponentClass === 'function') {
            componentInstance = new ComponentClass();
          }

          // Instantiate the template factory with the owner
          const resolvedTemplate =
            typeof componentTpl === 'function' ? componentTpl(outletOwner) : componentTpl;
          if (resolvedTemplate) {
            routeTemplate = resolvedTemplate;
          }
        }
      }

      // Build the render context; `args` (above) carries @model and @controller.
      let renderContext: any;
      if (componentInstance) {
        // When a Component class is the route template, use the component
        // instance as the render context so `this.message` reads from the
        // component. Pass @model and @controller through args.
        renderContext = componentInstance;
      } else if (self) {
        // Build render context via Object.create(controller) so property
        // reads fall through to the controller via prototype chain.
        // GXT cells are installed on this renderContext, and the
        // component-contexts map links the controller (prototype) to
        // this renderContext, so set(controller, key, val) updates propagate.
        renderContext = Object.create(self);
      } else {
        renderContext = {};
        if (templateOnly) markTemplateOnlySelf(renderContext);
      }
      renderContext.owner = outletOwner;
      renderContext.outletState = outletState;
      renderContext.args = argsObj;
      renderContext[GXT_ARGS_SYMBOL] = argsObj;
      renderContext[_gxtLib().$SLOTS_SYMBOL] = {};
      renderContext.$fw = [[], [], []];

      // `this.model`: the route's model as a plain property, so cellFor can
      // install a tracked getter/setter. A manual getter (get() { return
      // ctrl.model }) prevents GXT formula tracking: the formula sees no cell
      // reads, marks itself isConst, and never re-evaluates when the model
      // changes on route transitions. With a plain property + cellFor, the
      // formula tracks the cell and re-evaluates when the cell is updated via
      // component-contexts propagation (triggered by set(controller, 'model',
      // newValue)). A controller whose class defines `model` as an accessor
      // keeps it, read through `defineControllerAccessors` below
      // (`setRouteContextModel`).
      if (!componentInstance && !templateOnly) setRouteContextModel(renderContext, model);

      // Register the renderContext in the component-contexts map (keyed by
      // the controller, i.e. its prototype) so the GXT re-render trigger for
      // `set(controller, key)` can find and update cells on it.
      if (controller && typeof controller === 'object') {
        const ctxsMap = getGxtRenderer()?.compilePipeline.getComponentContextsMap?.();
        if (ctxsMap) {
          if (!ctxsMap.has(controller)) {
            ctxsMap.set(controller, new Set());
          }
          ctxsMap.get(controller)!.add(renderContext);
        }
        // Register controller → outletRef so set(controller, key, val)
        // can locate the outlet for a full rerender. See the docblock on
        // `_gxtControllerToOutletRefMap` at module top.
        _gxtControllerToOutletRefMap.set(controller, instance.outletRef);
      }

      // Install GXT cells on the render context so property reads inside formulas
      // are tracked. Without this, set(model, 'color', 'blue') won't trigger
      // re-renders because the formula never tracked cell(context, 'model').
      const _cellFor = getGxtRenderer()?.compilePipeline.cellFor;
      const _registerOwner = getGxtRenderer()?.compilePipeline.registerObjectValueOwner;
      // Each key is an own configurable data property, so creating its cell
      // reads a plain value and redefines a configurable property.
      if (_cellFor) {
        const skipKeys = new Set(GXT_CONTEXT_SKIP_KEYS);
        for (const key of Object.getOwnPropertyNames(renderContext)) {
          if (key.startsWith('_') || key.startsWith('$') || skipKeys.has(key)) continue;
          const desc = Object.getOwnPropertyDescriptor(renderContext, key);
          if (
            desc &&
            !desc.get &&
            !desc.set &&
            desc.configurable &&
            typeof desc.value !== 'function'
          ) {
            _cellFor(renderContext, key, false);
            // Register reverse mapping so nested object mutations
            // dirty the parent cell (e.g., model.color changes → dirty cell(ctx, 'model'))
            if (desc.value && typeof desc.value === 'object' && _registerOwner) {
              _registerOwner(desc.value, renderContext, key);
            }
          }
        }
        // Also install cells on argsObj for @model etc.
        for (const key of ['model', 'controller']) {
          const desc = Object.getOwnPropertyDescriptor(argsObj, key);
          if (
            desc &&
            !desc.get &&
            !desc.set &&
            desc.configurable &&
            typeof desc.value !== 'function'
          ) {
            _cellFor(argsObj, key, false);
            if (desc.value && typeof desc.value === 'object' && _registerOwner) {
              _registerOwner(desc.value, argsObj, key);
            }
          }
        }
      }

      // The controller's accessors, read and written with the controller as
      // `this` (`defineControllerAccessors`): through the prototype chain they
      // would run with the render context as `this`, where a `@tracked`
      // property has a fresh storage entry and its initial value. Before
      // renderTemplateWithContext, so the initial render reads them.
      if (self) {
        defineControllerAccessors(renderContext, self, new Set<string>(), _registerOwner);
      }

      // Set the current outlet state for nested <ember-outlet> elements
      setCurrentOutletState(outletState);
      outletLevels.add(outletState);

      // Begin render pass for backtracking detection (detects mutations
      // to already-consumed values during rendering, e.g., component init
      // setting a property that was already read by the template).
      const _renderPass = getGxtRenderer()?.renderPass;
      _renderPass?.beginRenderPass();
      // DEV: what the template reads, for the backtracking check.
      _renderPass?.noteRouteTemplate?.(renderContext, self, model);
      // Render inside `withInOutletRender` so `isInOutletRender()` is true for
      // the duration; the render pass ends regardless.
      const _cp110 = getGxtRenderer()?.compilePipeline;
      // The render is a block of its own: tearing it down destroys what the
      // template rendered (outlet.ts `ownedRender`).
      const ownedRender = getRouteOutletHooks()!.ownedRender(renderContext);
      lastLevel = ownedRender;
      lastWrapped = null;
      // The template's `{{outlet}}`s render the levels below when its nodes
      // are in the document, and the modifiers of the route tree are
      // installed once all of it is rendered (`renderWithCommit`), as Glimmer
      // installs them after it rendered the tree: a modifier of this template
      // finds the levels below in its element.
      const renderFn = (): void => {
        getRenderCommit().renderWithCommit(() =>
          ownedRender.inBlock(() =>
            renderTemplateWithContext(
              routeTemplate,
              targetElement || parentElement,
              renderContext,
              outletOwner
            )
          )
        );
      };
      try {
        if (_cp110?.withInOutletRender) {
          _cp110.withInOutletRender(renderFn);
        } else {
          renderFn();
        }
      } finally {
        _renderPass?.endRenderPass();
      }

      // Track render context for cell-based updates on re-render, and the
      // controller of the level that was rendered.
      lastRenderContext = renderContext;
      lastArgsObj = argsObj;
      lastController = controller;
      // Remember the propagated model so subsequent phantom rerenders can
      // detect "outlet model hasn't changed" and avoid clobbering fresher
      // values set by the controller's tracked-property propagation.
      lastPropagatedModel = model;
      // The template that was rendered: with the controller, what tells
      // this level from the one a re-render is given (a re-render with a
      // fresh `compile()` template under the same route name renders it).
      lastRouteTemplate = routeTemplate;
      // A snapshot of the levels below at render time: a caller may mutate
      // the outlet state object in place (set `outlets.main` on the same
      // reference), which a comparison of the live reference against itself
      // would miss.
      lastNestedSnapshot = snapshotOutletTree(outletState);
    }

    // Store the top-level outlet ref for re-rendering on property changes (read
    // by the render-tree outlet branch and the renderer's OutletView re-render
    // fallback).
    getGxtRenderer()?.compilePipeline.setTopOutletRef?.(instance.outletRef);

    // The render of the level this root rendered, torn down when another
    // level replaces it; `lastWrapped` when it is a level whose route manager
    // provides its own wrapper.
    let lastLevel: GxtLevelRender | null = null;
    let lastWrapped: GxtWrappedLevelRender | null = null;
    // Track the last render context and args for cell-based updates.
    let lastRenderContext: any = null;
    let lastArgsObj: any = null;
    // The controller of the level that was rendered: with the template, what
    // tells that level from the one a re-render is given.
    let lastController: unknown = undefined;
    // Last model reference propagated into the render-context cells.
    // Used to detect phantom rerenders triggered by the tag-revalidate loop:
    // those fire with the SAME outletState.render.model as a prior rerender,
    // but the controller may have been updated to a NEWER model via
    // `set(controller, 'model', x)` propagation through the component-contexts map.
    // Overwriting the ctx cell back to the stale model in that case clobbers
    // the fresh value and the template renders the old value.
    let lastPropagatedModel: any = undefined;
    // The template that was last rendered for the level (`lastController`).
    let lastRouteTemplate: any = null;
    // A snapshot of the levels below, as of the last render or update: the
    // structure (template and route name) and the render state of each.
    let lastNestedSnapshot: any = null;
    // The outlet states this root's route template was rendered or updated
    // for: the `{{outlet}}`s of that template are the connected
    // `<ember-outlet>` elements of one of them (outlet.ts `outletsOf`).
    const outletLevels = new WeakSet<object>();

    // Gives the template's `{{outlet}}`s (`outlets`) `level`, the new outlet
    // state of this root's route template: each keeps what it rendered when
    // the level below is the one it rendered, or renders the new level below
    // in its place (outlet.ts `renderLevelBelow`), in the block and the
    // render tree of the template and in its owner.
    function renderLevelBelow(level: any, outlets: object[]): void {
      const rendered = lastLevel!;
      setAmbientOwner(level.render?.owner || instance.owner);
      ensureGxtContext();
      const lib = _gxtLib();
      lib.setParentContext(rendered.context);
      try {
        rendered.inBlock(() => getRouteOutletHooks()!.renderLevelsBelow(outlets, level));
      } finally {
        lib.setParentContext(null);
      }
    }

    // Snapshot an outlet sub-tree into a lightweight structural record that can
    // be compared later against a freshly mutated object to detect nested
    // outlet changes.
    function snapshotOutletTree(node: any, depth = 0): any {
      if (!node || depth > 10) return null;
      const main = node.outlets?.main;
      return {
        template: node.render?.template ?? null,
        name: node.render?.name ?? null,
        render: node.render ?? null,
        nested: main ? snapshotOutletTree(main, depth + 1) : null,
      };
    }

    function nestedTreeDiffers(snapshot: any, node: any, depth = 0): boolean {
      if (depth > 10) return false;
      const main = node?.outlets?.main;
      const snapNested = snapshot?.nested;
      if (!main && !snapNested) return false;
      if (Boolean(main) !== Boolean(snapNested)) return true;
      if ((snapNested?.template ?? null) !== (main?.render?.template ?? null)) return true;
      if ((snapNested?.name ?? null) !== (main?.render?.name ?? null)) return true;
      return nestedTreeDiffers(snapNested, main, depth + 1);
    }

    // Whether a level below `node` has another render state than the one in
    // `snapshot` (the same routes, one of them set up again: another model).
    function rendersBelowDiffer(snapshot: any, node: any, depth = 0): boolean {
      if (depth > 10) return false;
      const main = node?.outlets?.main;
      const snapNested = snapshot?.nested;
      if (!main || !snapNested) return false;
      if (snapNested.render !== (main.render ?? null)) return true;
      return rendersBelowDiffer(snapNested, main, depth + 1);
    }

    // The re-render of this root, which `setOutletState` runs through the
    // dispatcher (`_gxtRootOutletRerenderMap`, keyed by `instance.outletRef`:
    // each of several application instances has its own closure and
    // `parentElement`), and a change of the controller's `model` or of a
    // query param with `cellOnlyKey`.
    const rerenderLevels = (outletRef: any, cellOnlyKey?: string) => {
      const mainOutlet = outletRef?.outlets?.main;

      // The level this root renders: the first one that has a template of its
      // own, as `renderOutletState` renders it.
      const effectiveOutlet: any = mainOutlet?.render?.template
        ? getRouteOutletHooks()!.levelWithTemplate(mainOutlet)
        : mainOutlet;

      const newModel = effectiveOutlet?.render?.model;
      const newController = effectiveOutlet?.render?.controller;
      const newTemplate = effectiveOutlet?.render?.template;

      // Whether the structure of the levels below changed at any depth
      // (another route, an error or loading substate), against the snapshot of
      // the last render: a caller may mutate the outlet state object in place.
      const nestedOutletChanged =
        lastNestedSnapshot !== null && nestedTreeDiffers(lastNestedSnapshot, effectiveOutlet);

      // Whether the level's template is another one than the one rendered. A
      // runtime template factory returns a new wrapper object for each
      // `templateFactory(owner)` call, and a route's render state is built
      // with one for every `Route#setup`: two wrappers of one compiled
      // function (`_templateFn`) are the same template.
      const routeTemplateChanged = (() => {
        if (lastRouteTemplate === null || !newTemplate) return false;
        if (lastRouteTemplate === newTemplate) return false;
        const lastFn = (lastRouteTemplate as any)?._templateFn;
        const newFn = (newTemplate as any)?._templateFn;
        if (lastFn && newFn && lastFn === newFn) return false;
        return true;
      })();

      // The level this root rendered stays as it is rendered when the new
      // level is the same one: the same template with the same controller,
      // also for another route (Glimmer's outlet tells the levels apart by
      // these two), or the same route manager wrapper and invokable. Glimmer
      // does not render the template of a route that stays active again: what
      // it rendered lives on (its helper instances and their state, its
      // modifiers, its elements, its components), and only what changed is
      // updated:
      //
      // - a classic level's cells are updated in place: `@model` and
      //   `this.model` for another model (a dynamic segment, a
      //   `transitionTo` with a model), whose own properties the bindings
      //   follow through the cell that holds it, and the cell of a changed
      //   controller property (`cellOnlyKey`);
      // - a wrapped level takes the route's new bucket and context;
      // - when the levels below changed (another child route, a substate, a
      //   route set up again), the levels that stay rendered below take their
      //   new arguments, one sync updates the route tree, and the template's
      //   `{{outlet}}`s render the levels that are other ones.
      //
      // A template without a connected `<ember-outlet>` element has nowhere
      // to render a new level below into: it takes the full re-render.
      const sameClassic =
        lastRenderContext &&
        lastArgsObj &&
        newController === lastController &&
        newTemplate &&
        !routeTemplateChanged;
      const sameLevel =
        sameClassic ||
        (lastWrapped !== null &&
          effectiveOutlet?.render?.wrapped !== undefined &&
          lastWrapped.update(effectiveOutlet));
      // The levels below changed: other routes, or the same routes with
      // another render state.
      const levelsBelowChanged =
        nestedOutletChanged ||
        (lastNestedSnapshot !== null && rendersBelowDiffer(lastNestedSnapshot, effectiveOutlet));
      const outletsBelow =
        sameLevel && levelsBelowChanged ? getRouteOutletHooks()!.outletsOf(outletLevels) : [];
      if (sameLevel && (!nestedOutletChanged || outletsBelow.length > 0)) {
        const _cellFor = getGxtRenderer()?.compilePipeline.cellFor;
        if (sameClassic && _cellFor) {
          // Detect phantom rerender: when the outletState's model is the SAME
          // object as the previous render's model, this rerender was likely
          // triggered by the renderer's tag-revalidate loop (e.g., from a
          // `set(controller, 'model', x)` call in setupController) rather
          // than by a new setOutletState with a fresh model. In that case,
          // skip the model cell updates — the cells may have been refreshed
          // by the set() call's propagation through the component-contexts map
          // to a NEWER value (the controller's current model), and writing
          // the stale outlet model back would clobber that fresh value.
          // The model update from set() will be picked up by the next
          // legitimate setOutletState rerender (which carries the new
          // render.model).
          const isPhantomRerender =
            lastPropagatedModel !== undefined && newModel === lastPropagatedModel;
          // Update the model cell on the args object
          const cell = _cellFor(lastArgsObj, 'model', /* skipDefine */ true);
          if (cell && !isPhantomRerender) {
            cell.value = newModel;
          }
          // Re-register the new model object for interior mutation tracking.
          // The previous model was registered via registerObjectValueOwner,
          // but the new model is a different object reference that needs its
          // own entry in _objectValueCellMap.
          const _registerOwner = getGxtRenderer()?.compilePipeline.registerObjectValueOwner;
          if (newModel && typeof newModel === 'object' && _registerOwner && !isPhantomRerender) {
            _registerOwner(newModel, lastArgsObj, 'model');
            _registerOwner(newModel, lastRenderContext, 'model');
          }
          // Always update model on the render context cell.
          // The cell was installed by cellFor during initial render; updating
          // it here ensures GXT formulas tracking this.model re-evaluate.
          const ctxCell = _cellFor(lastRenderContext, 'model', /* skipDefine */ true);
          if (ctxCell && !isPhantomRerender) {
            ctxCell.value = newModel;
          }
          if (!isPhantomRerender) {
            lastPropagatedModel = newModel;
          }
          // For a non-model controller-property write (QP key, etc.) the
          // changed key's renderContext cell was already dirtied by
          // the component-contexts fan-out; touch it
          // here too (idempotent) so a freshly-encountered key whose cell
          // hadn't yet been installed on lastRenderContext picks up the
          // controller's current value before the syncDomNow flush. The
          // value is read back through the renderContext (prototype →
          // controller), so this never overwrites with a stale value. What
          // a controller getter throws here reaches the write, as the
          // change trigger's own read of the property does.
          // An accessor of the controller's is read through (no cell).
          if (
            cellOnlyKey &&
            cellOnlyKey !== 'model' &&
            !readsThroughAccessor(lastRenderContext, cellOnlyKey)
          ) {
            const keyCell = _cellFor(lastRenderContext, cellOnlyKey, /* skipDefine */ false);
            if (keyCell) {
              keyCell.value = (lastRenderContext as any)[cellOnlyKey];
            }
          }
          lastRenderContext.outletState = effectiveOutlet;
        }
        // The level is the current outlet state from here on: an `{{outlet}}`
        // of the template that connects from now on (in the sync below, or
        // when a block around it opens) renders the level below it.
        outletLevels.add(effectiveOutlet);
        setCurrentOutletState(effectiveOutlet);
        // The levels that stay rendered below take their new arguments
        // before the sync, which updates the route tree in one pass.
        getRouteOutletHooks()!.updateLevelsBelow(outletsBelow, effectiveOutlet);
        // Sync DOM now so GXT formulas re-evaluate and update text nodes.
        // What the cell updates or the sync throw (an error of the update it
        // renders) is the re-render's error: it does not fall back to a full
        // re-render.
        const _cpRoot = getGxtRenderer()?.compilePipeline;
        const syncDomNow = _cpRoot?.syncDomNow;
        if (typeof syncDomNow === 'function') {
          _cpRoot?.setPendingSync?.(true);
          _cpRoot?.setPendingSyncFromPropertyChange?.(true);
          syncDomNow();
        }
        // After the template's own bindings, as Glimmer updates a template
        // in order and reaches its `{{outlet}}` after what is before it. The
        // snapshot is of the levels the outlets were given, also when one of
        // them threw.
        if (outletsBelow.length > 0) {
          try {
            renderAndCommit(() => renderLevelBelow(effectiveOutlet, outletsBelow));
          } finally {
            lastNestedSnapshot = snapshotOutletTree(effectiveOutlet);
          }
        }
        return;
      }

      // Full re-render: what this root rendered is torn down, the parent is
      // cleared and the level is rendered from scratch. The <ember-outlet>
      // elements fire connectedCallback when inserted into the live DOM and
      // render the levels below.
      //
      // DOM identity preservation (scoped to anchors with ids): callers may
      // capture LinkTo elements (`document.getElementById('a-1')` etc.) and
      // expect them to stay live across route transitions, which a blanket
      // innerHTML='' would orphan. Preservation is narrowed to `<a id="...">`
      // elements; classic component wrappers, ember-outlet and other elements
      // take the normal full re-render so their pool-managed lifecycle keeps
      // working.
      const oldAnchorMap: Map<string, HTMLAnchorElement> = new Map();
      if (lastRenderContext !== null) {
        const anchors = parentElement.querySelectorAll('a[id]');
        for (const a of Array.from(anchors)) {
          if (a instanceof HTMLAnchorElement && a.id) {
            oldAnchorMap.set(a.id, a);
          }
        }
      }

      // Each step runs also after one before it threw (a destructor of what
      // is torn down): the first error is thrown once the level is rendered,
      // and a later one is queued as a render error.
      const errors: unknown[] = [];
      const attempt = (step: () => void): void => {
        try {
          step();
        } catch (error) {
          if (errors.length === 0) errors.push(error);
          else getGxtRenderer()?.compilePipeline.captureRenderError?.(error);
        }
      };
      // What the levels below rendered is torn down while it is in the
      // document, as Glimmer destroys the block of a route that is exited.
      const replaced = lastLevel;
      lastLevel = null;
      lastWrapped = null;
      attempt(() => getRouteOutletHooks()!.teardownOutletsIn(parentElement));
      // So is what this root rendered, when the level is another one.
      if (!sameLevel) attempt(() => replaced?.destroy());
      parentElement.innerHTML = '';
      // The same level rendered again (its template has no `{{outlet}}` to
      // render the new level below into): its invocations take back their
      // component instances, which Glimmer keeps on a transition, and then
      // the render it replaces is torn down, with the instances no invocation
      // took back.
      const reRenderInvocations = sameLevel
        ? getGxtRenderer()?.viewUtils.reRenderInvocations
        : undefined;
      attempt(() => {
        try {
          renderAndCommit(() => {
            if (reRenderInvocations) {
              reRenderInvocations(() => renderOutletState(outletRef));
            } else {
              renderOutletState(outletRef);
            }
          });
        } finally {
          // The target was cleared, so the nodes in it are this render's, also
          // when the render threw part-way.
          Object.assign(rendered, appendedNodes(parentElement, null));
        }
      });
      if (sameLevel) attempt(() => replaced?.destroy());

      // DOM and attribute operations on the live anchors (their attribute
      // names are valid, they come from an element), and a MutationObserver,
      // which every DOM this renders into has.
      if (oldAnchorMap.size > 0) {
        const newAnchors = parentElement.querySelectorAll('a[id]');
        for (const newA of Array.from(newAnchors)) {
          if (!(newA instanceof HTMLAnchorElement) || !newA.id) continue;
          const oldA = oldAnchorMap.get(newA.id);
          if (!oldA || oldA === newA) continue;

          // Sync initial state: copy new's attrs & children onto old so the
          // captured `oldA` reference is immediately up-to-date (reflects
          // whatever the re-render computed). Keep NEW in the DOM so the
          // reactive effects that fire later (on classic tag dirty) continue
          // to target the element their closure captured (`el` inside
          // renderLinkToElement), which is NEW.
          const syncAttrs = (src: HTMLAnchorElement, dst: HTMLAnchorElement) => {
            const dstAttrs = Array.from(dst.attributes);
            for (const a of dstAttrs) {
              if (!src.hasAttribute(a.name)) dst.removeAttribute(a.name);
            }
            const srcAttrs = Array.from(src.attributes);
            for (const a of srcAttrs) {
              if (dst.getAttribute(a.name) !== a.value) {
                dst.setAttribute(a.name, a.value);
              }
            }
          };
          syncAttrs(newA, oldA);

          // Install a MutationObserver on NEW that mirrors attribute /
          // child-list changes onto OLD. This lets the captured `oldA`
          // reference stay in sync when subsequent reactive effects
          // (driven by `dirtyTagFor(routing, 'currentState')`) mutate NEW.
          // The observer is never disconnected explicitly; once a later
          // re-render replaces NEW, nothing mutates it any more.
          const obs = new MutationObserver((records) => {
            for (const rec of records) {
              if (rec.type === 'attributes' && rec.attributeName) {
                const name = rec.attributeName;
                const val = newA.getAttribute(name);
                if (val === null) {
                  oldA.removeAttribute(name);
                } else if (oldA.getAttribute(name) !== val) {
                  oldA.setAttribute(name, val);
                }
              } else if (rec.type === 'childList') {
                // Mirror text content for simple inner text cases
                // (LinkTo yields block content). Full child mirroring
                // would require recursive DOM cloning; for most LinkTo
                // use cases the block is a static text label so
                // textContent suffices.
                if (oldA.textContent !== newA.textContent) {
                  oldA.textContent = newA.textContent;
                }
              }
            }
          });
          obs.observe(newA, { attributes: true, childList: true, subtree: true });
        }
      }

      if (errors.length > 0) throw errors[0];
    };

    // The levels a transition renders commit as a root does (`renderAndCommit`:
    // the insert hooks of their components, then their modifiers). The errors
    // the re-render queued and no sync inside it took (what an insert hook, a
    // modifier's install or a level's render reported while the levels below
    // rendered) are its errors: the first one is thrown once it is done, to
    // the run loop that rendered the transition.
    const rerenderForThisRoot = (outletRef: any, cellOnlyKey?: string) => {
      const renderPass = getGxtRenderer()!.renderPass;
      const mark = renderPass.renderErrorMark();
      rerenderLevels(outletRef, cellOnlyKey);
      renderPass.flushRenderErrors(mark);
    };

    // Register this root's rerender function, keyed by its outletRef: the
    // dispatcher looks up the closure for the ref it is given.
    if (instance.outletRef) {
      _gxtRootOutletRerenderMap.set(instance.outletRef, rerenderForThisRoot);
    }
    getGxtRenderer()?.compilePipeline.setRootOutletRerender?.(_gxtRootOutletDispatcher);

    // Perform initial render
    renderOutletState(instance.outletRef);
    Object.assign(rendered, appendedNodes(parentElement, rendered.before));

    return { nodes: [], ctx: context, rendered };
  };

  return factory;
}
