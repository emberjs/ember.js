// gxt NATIVE layer — alias target for
// `@ember/-internals/glimmer/lib/setup-registry` (called by @ember/application
// and @ember/engine). Registers the native renderer instead of the classic VM
// one; NO `service:-dom-builder` (VM tree builders) and NO
// `template:-root` (the native renderer renders the outlet directly).
//
// The built-in components have no registration by name, so an app ships only
// the ones it uses: a template gets `<LinkTo>` from `@ember/routing` (the
// classic LinkTo class, whose InternalComponent base runs on native
// manager-api / reference / validator, and whose layout is the AOT
// native/templates/link-to.gts, rendered by the internal-component adapter in
// native/managers.ts) and `<Input>` and `<Textarea>` from `@ember/component`
// (native/input.ts, native/textarea.ts). A loose-mode template that writes one
// of the tags gets the component from the build that compiles it
// (scripts/gxt-native-package/loose-built-ins.mjs, native/runtime-compile.ts).
import type Registry from '@ember/-internals/container/lib/registry';
import { outletTemplateFactory } from './outlet';
import { Renderer } from './renderer';

export function setupApplicationRegistry(registry: Registry): void {
  registry.register('renderer:-dom', Renderer);
}

export function setupEngineRegistry(registry: Registry): void {
  registry.optionsForType('template', { instantiate: false });

  // The router renders its top-level view itself (root-outlet.ts); the
  // private `view:-outlet` factory is gone, as in classic Ember.
  registry.register('view:-outlet', {
    create() {
      throw new Error(
        'The private OutletView API has been removed. Use `renderComponent` from `@ember/renderer` instead.\n' +
          'See https://rfcs.emberjs.com/id/1099-rendercomponent/ for usage and examples.\n' +
          'If you see this error in tests, ensure you are using `@ember/test-helpers` >= v5.5.1.'
      );
    },
  });
  // A TemplateFactory (`factory(owner) -> template`): the router hands it to
  // the top-level `OutletView` (root-outlet.ts), route.ts invokes it for
  // routes without a template. Its template renders just `{{outlet}}`
  // (native/outlet.ts).
  registry.register('template:-outlet', outletTemplateFactory as any);

  registry.optionsForType('helper', { instantiate: false });
}
