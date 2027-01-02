// gxt NATIVE layer — what captures the debug render tree: gxt's capture of
// the rendered tree, made into the tree Glimmer's debug render tree lists
// (components, outlets, route templates, engines, `{{#in-element}}` blocks and
// element modifiers). native/debug-render-tree.ts says when a build has it.
//
// An entry of the native dist of its own. No module of the dist's app closure
// imports it in a production build, and it runs nothing when it loads:
// `installRenderTreeCapture()` makes it the capture of every debug render
// tree.
import { DEBUG } from '@glimmer/env';
import { guidFor } from '@ember/-internals/utils';
import { captureRenderTree, type CapturedRenderNode } from '@lifeart/gxt';
import { unwrapArg } from './args';
import { setRenderTreeCapture, type CapturableRoot } from './debug-render-tree';
import { instanceOfNode, ownerOfContext, resolveComponentName } from './managers';
import { debugModifiersOf } from './modifier-manager';
import { outletNodeKind } from './outlet';
import { untrack } from './validator';

/** Make this module the capture of every debug render tree. */
export function installRenderTreeCapture(): void {
  setRenderTreeCapture(captureRoots);
}

/**
 * The render tree of `roots`, the render roots of `owner` (native/renderer.ts),
 * as Glimmer's debug render tree lists one.
 */
export function captureRoots(roots: Iterable<CapturableRoot>, owner: object): CapturedRenderNode[] {
  // A failed root (torn down, see `renderRoot`) has no tree to capture.
  const live = Array.from(roots)
    .filter((r) => !r.isTornDown)
    .map((r) => r.root);
  // Each gxt Root is a container node; its children are the rendered components.
  const seen = new Set<string>();
  return captureRenderTree(live as never).flatMap((node) => emberNodes(node.children, seen, owner));
}

// `children` with the `modifiers` of the elements beside them, each before
// the first child that follows its element in the document: Glimmer lists a
// modifier where it renders the element.
function inDocumentOrder(
  modifiers: CapturedRenderNode[],
  children: CapturedRenderNode[]
): CapturedRenderNode[] {
  const nodes = children.slice();
  for (const modifier of modifiers) {
    const element = modifier.bounds?.firstNode;
    const at =
      element === undefined
        ? -1
        : nodes.findIndex(
            ({ bounds }) =>
              bounds !== null &&
              (element.compareDocumentPosition(bounds.firstNode) &
                Node.DOCUMENT_POSITION_FOLLOWING) !==
                0
          );
    nodes.splice(at < 0 ? nodes.length : at, 0, modifier);
  }
  return nodes;
}

// What `node` lists under its nearest named ancestor: the modifiers of the
// elements it rendered and the Ember nodes among its children. A development
// build lists a modifier where its element is; a production build lists the
// modifiers first.
function childNodes(
  node: CapturedRenderNode,
  seen: Set<string>,
  owner: object
): CapturedRenderNode[] {
  const modifiers = modifierNodes(node, seen);
  const children = emberNodes(node.children, seen, owner);
  return DEBUG && modifiers.length > 0 && children.length > 0
    ? inDocumentOrder(modifiers, children)
    : [...modifiers, ...children];
}

// Glimmer's render tree lists components, outlets, route templates and
// `{{#in-element}}` blocks only: gxt's other block nodes (`{{#if}}` /
// `{{#each}}` / yield / wrapper / content units — the nodes Ember has no name
// for) are transparent, their children take their place. Element modifiers
// are listed too (`modifier` nodes, under the component rendering the
// element): those of the elements a gxt node rendered join that node's
// children — a transparent node's join its named ancestor's. `seen` lists each
// modifier once (gxt may reach a block twice). `owner` is the owner of the
// template the nodes are in.
function emberNodes(
  nodes: CapturedRenderNode[],
  seen: Set<string>,
  owner: object
): CapturedRenderNode[] {
  const out: CapturedRenderNode[] = [];
  for (const node of nodes) {
    const instance = node.instance;
    // The node gxt captures for the scope an `{{#in-element}}` block renders
    // in is Glimmer's `in-element` node (type `keyword`), which has no
    // instance.
    const keyword = node.type === 'keyword';
    if (
      keyword ||
      (instance !== null &&
        typeof instance === 'object' &&
        (outletNodeKind(instance) !== undefined || resolveComponentName(instance) !== undefined))
    ) {
      // gxt names a node by its component id, which it hands to a later
      // component once this one is destroyed. Ember Inspector keeps what it
      // knows of a node (its parent, whether it is expanded) under the
      // node's id from one capture to the next: the id here is the guid of
      // the gxt node, which the node has for as long as it is rendered and
      // which no other node gets, as Glimmer numbers its render nodes.
      node.id = guidFor(instance);
      const listed = withOutletKinds(node, seen, owner);
      if (keyword) listed.instance = null;
      out.push(listed);
    } else {
      out.push(...childNodes(node, seen, owner));
    }
  }
  return out;
}

function modifierNodes(node: CapturedRenderNode, seen: Set<string>): CapturedRenderNode[] {
  const instance = node.instance;
  if (instance === null || typeof instance !== 'object') return [];
  const nodes = debugModifierNodes(instance);
  if (nodes.length === 0) return nodes;
  return nodes.filter((modifier) => {
    if (seen.has(modifier.id)) return false;
    seen.add(modifier.id);
    return true;
  });
}

// The `engine` node around `top`, the node rendered at the top of an engine.
function engineNode(top: CapturedRenderNode, name: string, engine: object): CapturedRenderNode {
  return {
    ...top,
    id: `${top.id}-engine`,
    type: 'engine',
    name,
    args: { positional: [], named: {} },
    instance: engine,
    children: [top],
  };
}

// gxt captures every node as `type: 'component'`; the outlet layer knows which
// nodes are outlets and route templates (classic shapes: an outlet node has no
// args / instance; a route-template node's instance is its controller). An
// outlet whose level has another owner than the template the outlet is in
// renders the application route of a routable engine: classic shows that
// route inside an `engine` node (name = the mount point, instance = the engine
// instance, the route's bounds).
function withOutletKinds(
  node: CapturedRenderNode,
  seen: Set<string>,
  owner: object
): CapturedRenderNode {
  const kind = outletNodeKind(node.instance);
  // An outlet provides the owner of the level it renders.
  const level = kind === 'outlet' ? (ownerOfContext(node.instance) ?? owner) : owner;
  const children = childNodes(node, seen, level);
  switch (kind) {
    case 'outlet': {
      const mountPoint = level !== owner && (level as { mountPoint?: string }).mountPoint;
      return {
        ...node,
        type: 'outlet',
        args: { positional: [], named: {} },
        instance: undefined,
        children: mountPoint
          ? children.map((route) => engineNode(route, mountPoint, level))
          : children,
      };
    }
    case 'route-template':
      return { ...node, type: 'route-template', instance: node.args.named['controller'], children };
    default: {
      const instance =
        node.instance !== null && typeof node.instance === 'object'
          ? instanceOfNode(node.instance)
          : node.instance;
      return instance === node.instance ? { ...node, children } : { ...node, instance, children };
    }
  }
}

/**
 * The debug render tree's `modifier` nodes for the elements rendered in the
 * gxt render context `ctx` (Glimmer's `CapturedRenderNode` shape; arguments
 * read now, untracked — Glimmer reifies them at capture).
 */
function debugModifierNodes(ctx: object): CapturedRenderNode[] {
  const entries = debugModifiersOf(ctx);
  if (entries === undefined || entries.size === 0) return [];
  const nodes: CapturedRenderNode[] = [];
  for (const entry of entries) {
    const { element, source } = entry;
    const parentElement = element.parentNode;
    nodes.push({
      id: entry.id,
      type: 'modifier',
      name: entry.name,
      args: untrack(() => {
        const named: Record<string, unknown> = {};
        for (const key of Object.keys(source.named)) named[key] = unwrapArg(source.named[key]);
        return { positional: source.positional.map(unwrapArg), named };
      }),
      instance: entry.instance,
      template: null,
      bounds:
        parentElement === null ? null : { parentElement, firstNode: element, lastNode: element },
      children: [],
    });
  }
  return nodes;
}
