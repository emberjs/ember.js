import type { InternalOwner } from '@ember/-internals/owner';
import { generateControllerFactory } from '@ember/routing/lib/generate_controller';
import { assert } from '@ember/debug';
import { DEBUG } from '@glimmer/env';
import type EngineInstance from '@ember/engine/instance';
import { associateDestroyableChild } from '@glimmer/destroyable';
import { set } from '@ember/-internals/metal/lib/property_set';
import type {
  CapturedArguments,
  ComponentDefinition,
  CustomRenderNode,
  Destroyable,
  Environment,
  InternalComponentCapabilities,
  Template,
  TemplateFactory,
  VMArguments,
  WithCreateInstance,
  WithCustomDebugRenderTree,
  WithDynamicLayout,
  WithSubOwner,
} from '@glimmer/interfaces';
import type { Nullable } from '@ember/-internals/utility-types';
import { hasInternalComponentManager } from '@glimmer/manager/lib/internal/api';
import { capabilityFlagsFrom } from '@glimmer/manager/lib/util/capabilities';
import { precompileTemplate } from '@ember/template-compilation';
import type { Reference } from '@glimmer/reference/lib/reference';
import { createConstRef, valueForRef } from '@glimmer/reference/lib/reference';
import { unwrapTemplate } from './unwrap-template';
import type RuntimeResolver from '../resolver';

interface EngineState {
  engine: EngineInstance;
  controller: any;
  self: Reference;
  modelRef?: Reference;
  template: Template;
}

// When the engine's `template:application` is a component, the layout invokes
// it the way an outlet invokes a route's component.
const ComponentApplicationTemplate = precompileTemplate(
  `<this.Component @model={{@model}} @controller={{this.controller}} />`,
  {
    moduleName: 'packages/@ember/-internals/glimmer/lib/component-managers/mount.hbs',
    strictMode: true,
  }
);

interface EngineDefinitionState {
  name: string;
}

const CAPABILITIES = {
  dynamicLayout: true,
  dynamicTag: false,
  prepareArgs: false,
  createArgs: true,
  attributeHook: false,
  elementHook: false,
  createCaller: true,
  dynamicScope: true,
  updateHook: true,
  createInstance: true,
  wrapped: false,
  willDestroy: false,
  hasSubOwner: true,
};

class MountManager
  implements
    WithCreateInstance<EngineState>,
    WithDynamicLayout<EngineState, RuntimeResolver>,
    WithCustomDebugRenderTree<EngineState, EngineDefinitionState>,
    WithSubOwner<EngineState>
{
  getDynamicLayout(state: EngineState) {
    return unwrapTemplate(state.template).asLayout();
  }

  getCapabilities(): InternalComponentCapabilities {
    return CAPABILITIES;
  }

  getOwner(state: EngineState) {
    return state.engine;
  }

  create(
    owner: InternalOwner,
    { name }: EngineDefinitionState,
    args: VMArguments,
    env: Environment
  ) {
    // TODO
    // mount is a runtime helper, this shouldn't use dynamic layout
    // it also should use the owner that looked up the mount helper.

    assert('Expected owner to be an EngineInstance', 'buildChildEngineInstance' in owner);
    let engine = (owner as EngineInstance).buildChildEngineInstance(name);

    engine.boot();

    let applicationFactory = engine.factoryFor(`controller:application`);
    let controllerFactory = applicationFactory || generateControllerFactory(engine, 'application');
    let controller: any;
    let modelRef;

    if (args.named.has('model')) {
      modelRef = args.named.get('model');
    }

    if (modelRef === undefined) {
      controller = controllerFactory.create();
    } else {
      let model = valueForRef(modelRef);

      /** The plain `Controller` asserts when `create` receives properties. */
      if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
        controller = controllerFactory.create();
        controller.model = model;
      } else {
        controller = controllerFactory.create({ model });
      }
    }

    let templateFactoryOrComponent = engine.lookup('template:application') as
      | TemplateFactory
      | object
      | undefined;
    let template: Template;
    let self: Reference;

    if (templateFactoryOrComponent && hasInternalComponentManager(templateFactoryOrComponent)) {
      template = ComponentApplicationTemplate(engine);
      self = createConstRef({ Component: templateFactoryOrComponent, controller }, 'this');
    } else {
      assert(
        `The \`${name}\` engine has no \`template:application\` to render.`,
        templateFactoryOrComponent !== undefined
      );

      if (DEBUG && typeof templateFactoryOrComponent !== 'function') {
        let label: string;
        try {
          label = `\`${String(templateFactoryOrComponent)}\``;
        } catch {
          label = 'an unknown object';
        }
        assert(
          `Expected \`template:application\` in the \`${name}\` engine to resolve into ` +
            `a component or a \`TemplateFactory\`, got: ${label}. ` +
            `Most likely an improperly defined class or an invalid module export.`
        );
      }

      template = (templateFactoryOrComponent as TemplateFactory)(engine);
      self = createConstRef(controller, 'this');
    }

    if (env.debugRenderTree) {
      associateDestroyableChild(engine, controller);
    }

    return { engine, controller, self, modelRef, template };
  }

  getDebugName({ name }: EngineDefinitionState) {
    return name;
  }

  getDebugCustomRenderTree(
    definition: EngineDefinitionState,
    state: EngineState,
    args: CapturedArguments
  ): CustomRenderNode[] {
    return [
      {
        bucket: state.engine,
        instance: state.engine,
        type: 'engine',
        name: definition.name,
        args,
      },
      {
        bucket: state.controller,
        instance: state.controller,
        type: 'route-template',
        name: 'application',
        args,
      },
    ];
  }

  getSelf({ self }: EngineState): Reference {
    return self;
  }

  getDestroyable(bucket: EngineState): Nullable<Destroyable> {
    return bucket.engine;
  }

  didCreate() {}
  didUpdate() {}

  didRenderLayout(): void {}
  didUpdateLayout(): void {}

  update(bucket: EngineState): void {
    let { controller, modelRef } = bucket;

    if (modelRef !== undefined) {
      if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
        controller.model = valueForRef(modelRef);
      } else {
        set(controller, 'model', valueForRef(modelRef));
      }
    }
  }
}

const MOUNT_MANAGER = /*@__PURE__*/ new MountManager();

export class MountDefinition implements ComponentDefinition {
  // handle is not used by this custom definition
  public handle = -1;

  public state: EngineDefinitionState;
  public manager = MOUNT_MANAGER;
  public compilable = null;
  public capabilities = capabilityFlagsFrom(CAPABILITIES);

  constructor(public resolvedName: string) {
    this.state = { name: resolvedName };
  }
}
