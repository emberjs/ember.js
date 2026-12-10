import type Registry from '@ember/-internals/container/lib/registry';
import { privatize as P } from '@ember/-internals/container/lib/registry';
import { getOwner } from '@ember/-internals/owner';
import { assert } from '@ember/debug';
import Input from './components/input';
import LinkTo from './components/link-to';
import Textarea from './components/textarea';
import { clientBuilder, rehydrationBuilder, serializeBuilder } from './dom';
import { Renderer } from './renderer';
import RootTemplate from './templates/root';

export function setupApplicationRegistry(registry: Registry): void {
  // because we are using injections we can't use instantiate false
  // we need to use bind() to copy the function so factory for
  // association won't leak
  registry.register('service:-dom-builder', {
    // Additionally, we *must* constrain this to require `props` on create, else
    // we *know* it cannot have an owner.
    create(props: object) {
      let owner = getOwner(props);
      assert('DomBuilderService is unexpectedly missing an owner', owner);
      let env = owner.lookup('-environment:main') as { _renderMode: string };

      switch (env._renderMode) {
        case 'serialize':
          return serializeBuilder.bind(null);
        case 'rehydrate':
          return rehydrationBuilder.bind(null);
        default:
          return clientBuilder.bind(null);
      }
    },
  });

  registry.register(P`template:-root`, RootTemplate as any);

  registry.register('renderer:-dom', Renderer);
}

export function setupEngineRegistry(registry: Registry): void {
  registry.optionsForType('template', { instantiate: false });

  registry.register('view:-outlet', {
    create() {
      throw new Error(
        'The private OutletView API has been removed. Use `renderComponent` from `@ember/renderer` instead.\n' +
          'See https://rfcs.emberjs.com/id/1099-rendercomponent/ for usage and examples.\n' +
          'If you see this error in tests, ensure you are using `@ember/test-helpers` >= v5.5.1.'
      );
    },
  });

  registry.optionsForType('helper', { instantiate: false });

  registry.register('component:input', Input);

  registry.register('component:link-to', LinkTo);
  registry.register('component:textarea', Textarea);
}
