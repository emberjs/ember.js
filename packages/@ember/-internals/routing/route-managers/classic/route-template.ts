import type { InternalOwner } from '@ember/-internals/owner';
import type {
  CapturedArguments,
  CustomRenderNode,
  Destroyable,
  InternalComponentCapabilities,
  Template,
  VMArguments,
  WithCreateInstance,
  WithCustomDebugRenderTree,
} from '@glimmer/interfaces';
import type { Nullable } from '@ember/-internals/utility-types';
import { setInternalComponentManager } from '@glimmer/manager/lib/internal/api';
import { setComponentTemplate } from '@glimmer/manager/lib/public/template';
import type { Reference } from '@glimmer/reference/lib/reference';
import { createConstRef, valueForRef } from '@glimmer/reference/lib/reference';

interface RouteTemplateInstanceState {
  self: Reference;
}

const CAPABILITIES: InternalComponentCapabilities = {
  dynamicLayout: false,
  dynamicTag: false,
  prepareArgs: false,
  createArgs: true,
  attributeHook: false,
  elementHook: false,
  createCaller: false,
  dynamicScope: false,
  updateHook: false,
  createInstance: true,
  wrapped: false,
  willDestroy: false,
  hasSubOwner: false,
};

class RouteTemplateManager
  implements
    WithCreateInstance<RouteTemplateInstanceState, RouteTemplate>,
    WithCustomDebugRenderTree<RouteTemplateInstanceState, RouteTemplate>
{
  // The template's `this` is the `@controller` it is rendered with. It is read
  // once, because `this` must be a constant reference. The classic wrapper in
  // `outlet-component.ts` renders the template again when the controller
  // changes.
  create(
    _owner: InternalOwner,
    _definition: RouteTemplate,
    args: VMArguments
  ): RouteTemplateInstanceState {
    let controller = args.named.has('controller')
      ? valueForRef(args.named.get('controller'))
      : undefined;

    return { self: createConstRef(controller, 'this') };
  }

  getSelf({ self }: RouteTemplateInstanceState): Reference {
    return self;
  }

  getDebugName({ name }: RouteTemplate) {
    return `route-template (${name})`;
  }

  getDebugCustomRenderTree(
    { name }: RouteTemplate,
    state: RouteTemplateInstanceState,
    args: CapturedArguments
  ): CustomRenderNode[] {
    return [
      {
        bucket: state,
        type: 'route-template',
        name,
        args,
        instance: valueForRef(state.self),
      },
    ];
  }

  getCapabilities(): InternalComponentCapabilities {
    return CAPABILITIES;
  }

  didRenderLayout() {}
  didUpdateLayout() {}

  didCreate() {}
  didUpdate() {}

  getDestroyable(): Nullable<Destroyable> {
    return null;
  }
}

const ROUTE_TEMPLATE_MANAGER = /*@__PURE__*/ new RouteTemplateManager();

/**
  Makes a classic route template, which is a `Template` and not a component,
  into a component whose `this` is the route's controller. A `RouteTemplate`
  *is* its own definition state; the VM turns it into a `ComponentDefinition`
  via the manager on the prototype below.

  Routes that render the same template share one `RouteTemplate`, so that an
  outlet keeps its DOM when the app goes from one of these routes to another.
*/
export class RouteTemplate {
  constructor(readonly name: string) {}
}

setInternalComponentManager(ROUTE_TEMPLATE_MANAGER, RouteTemplate.prototype);

export function makeRouteTemplate(name: string, template: Template): RouteTemplate {
  let routeTemplate = new RouteTemplate(name);

  setComponentTemplate(() => template, routeTemplate);

  return routeTemplate;
}
