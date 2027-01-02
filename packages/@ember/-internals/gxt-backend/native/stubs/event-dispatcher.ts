// gxt NATIVE layer — alias target for
// `@ember/-internals/views/lib/system/event_dispatcher`.
//
// The classic EventDispatcher delegates DOM events to classic Component
// instances (`click() {}` handlers on curly components) — a documented legacy
// drop. Modern templates bind listeners directly (`{{on}}`, compiled by gxt to
// element listeners), so the native dispatcher delegates NO events. It keeps
// the Application boot contract: registered as `event_dispatcher:main`,
// `instanceof`-checked by ApplicationInstance, `setup(customEvents, root)`
// called once, destroyed with the container.
//
// It also keeps the part of the classic `setup` that is about the application
// rather than its events: the root element carries the `ember-application`
// class while the application runs (stylesheets select on it), and in
// development a second application whose root element is the same as, inside
// or around the root element of a running one is an assertion.
import { assert } from '@ember/debug';
import EmberObject from '@ember/object';

const ROOT_ELEMENT_CLASS = 'ember-application';

export default class EventDispatcher extends EmberObject {
  /**
    The root element as `setup` was given it: a selector or an element, as
    the classic dispatcher keeps it.
  */
  rootElement: string | Element = 'body';

  private _rootElement: Element | null = null;

  setup(_addedEvents: Record<string, string | null>, root: string | Element | null): void {
    const specifiedRootElement = (this.rootElement = root ?? this.rootElement);
    const rootElement =
      typeof specifiedRootElement === 'string'
        ? document.querySelector(specifiedRootElement)
        : specifiedRootElement;

    assert(`Could not find rootElement (${specifiedRootElement})`, rootElement);
    assert(
      `You cannot use the same root element (${specifiedRootElement}) multiple times in an Ember.Application`,
      !rootElement.classList.contains(ROOT_ELEMENT_CLASS)
    );
    assert(
      'You cannot make a new Ember.Application using a root element that is a descendent of an existing Ember.Application',
      !rootElement.parentElement?.closest(`.${ROOT_ELEMENT_CLASS}`)
    );
    assert(
      'You cannot make a new Ember.Application using a root element that is an ancestor of an existing Ember.Application',
      !rootElement.querySelector(`.${ROOT_ELEMENT_CLASS}`)
    );

    rootElement.classList.add(ROOT_ELEMENT_CLASS);
    this._rootElement = rootElement;
  }

  // Not `willDestroy`: the class is gone when `destroy()` returns, as with the
  // classic dispatcher, so an application booted into the same root element
  // right after this one is destroyed is not taken for a second one.
  destroy(): this {
    this._rootElement?.classList.remove(ROOT_ELEMENT_CLASS);
    return super.destroy();
  }

  toString(): string {
    return '(EventDispatcher)';
  }
}
