import { scheduleDestroyed } from '@glimmer/global-context';
import { _drainScheduledDestroys } from '@ember/-internals/glimmer/lib/environment';
/**
@module ember
*/
import { InternalMixin } from '@ember/object/mixin-internal';

/**
  The internal counterpart to the public `ContainerProxyMixin`. Ember's own
  internals apply this so that they do not trigger the deprecation that the
  public mixin emits. The public API documentation lives on the public copy.

  @internal
*/
const InternalContainerProxyMixin = InternalMixin.create({
  __container__: null,

  ownerInjection() {
    return this.__container__.ownerInjection();
  },

  lookup(fullName: string, options: object) {
    return this.__container__.lookup(fullName, options);
  },

  destroy() {
    let container = this.__container__;

    if (container) {
      container.destroy();
      scheduleDestroyed(() => container.finalizeDestroy());

      // Classic wrapped the two calls above in `join`, which outside a
      // run loop flushed every queue before returning -- embedders
      // (SSR/prerender workers, FastBoot) rely on instance.destroy()
      // having torn down its rendered DOM by the time it returns, and
      // then reuse or reset the document. The drain no-ops when called
      // mid-render or mid-drain; the tick/microtask drain covers those.
      _drainScheduledDestroys();
    }

    this._super();
  },

  factoryFor(fullName: string) {
    return this.__container__.factoryFor(fullName);
  },
});

export default InternalContainerProxyMixin;
