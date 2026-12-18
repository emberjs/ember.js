import EmberObject from 'ember-source/@ember/object/index.js';
import Application from 'ember-source/@ember/application/index.js';
import ApplicationInstance from 'ember-source/@ember/application/instance.js';
import {
  RegistryProxyMixin,
  ContainerProxyMixin,
} from 'ember-source/@ember/-internals/runtime/index.js';
import { Registry } from 'ember-source/@ember/-internals/container/index.js';

export default function buildOwner(resolver, bootOptions = {}) {
  let Owner = EmberObject.extend(RegistryProxyMixin, ContainerProxyMixin);

  let namespace = EmberObject.create({
    Resolver: {
      create: function () {
        return resolver;
      },
    },
  });

  let fallbackRegistry = Application.buildRegistry(namespace);
  let registry = new Registry({
    fallback: fallbackRegistry,
  });

  ApplicationInstance.setupRegistry(registry, bootOptions);

  let owner = Owner.create({
    __registry__: registry,
    __container__: null,
  });

  let container = registry.container({ owner: owner });
  owner.__container__ = container;

  return owner;
}
