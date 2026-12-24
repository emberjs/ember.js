import { getOwner, setOwner } from '@ember/-internals/owner';
import type Owner from '@ember/owner';
import { registerDestructor } from '@glimmer/destroyable';
import { assert } from '@ember/debug';
import { get } from '@ember/-internals/metal/lib/property_get';
import { set } from '@ember/-internals/metal/lib/property_set';
import EmberObject from '@ember/object/lib/ember-object';
import { getElementView } from './utils';
import type { BootEnvironment } from '@ember/engine/instance';
import type Component from '@ember/-internals/glimmer/lib/component';

/**
@module ember
*/

const ROOT_ELEMENT_CLASS = 'ember-application';
const ROOT_ELEMENT_SELECTOR = `.${ROOT_ELEMENT_CLASS}`;

/**
  The base class of `EventDispatcher` when the `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES`
  build flag is set. It extends no other class.
*/
class PlainEventDispatcherBase {
  /** The container creates instances only through `create`. */
  static create<T extends PlainEventDispatcherBase>(
    this: new (owner?: Owner) => T,
    props?: object
  ): T {
    return Object.assign(new this(props === undefined ? undefined : getOwner(props)), props);
  }

  constructor(owner?: Owner) {
    if (owner !== undefined) {
      setOwner(this, owner);
    }
  }
}

const EventDispatcherBase = (
  import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES ? PlainEventDispatcherBase : EmberObject
) as typeof EmberObject;

/**
  `EventDispatcher` handles delegating browser events to their
  corresponding `Ember.Views.` For example, when you click on a view,
  `EventDispatcher` ensures that that view's `mouseDown` method gets
  called.

  @class EventDispatcher
  @namespace Ember
  @private
  @extends EmberObject
*/
class EventDispatcher extends EventDispatcherBase {
  /**
    The set of events names (and associated handler function names) to be setup
    and dispatched by the `EventDispatcher`. Modifications to this list can be done
    at setup time, generally via the `Application.customEvents` hash.

    To add new events to be listened to:

    ```javascript
    import Application from '@ember/application';

    let App = Application.create({
      customEvents: {
        paste: 'paste'
      }
    });
    ```

    To prevent default events from being listened to:

    ```javascript
    import Application from '@ember/application';

    let App = Application.create({
      customEvents: {
        mouseenter: null,
        mouseleave: null
      }
    });
    ```
    @property events
    @type Object
    @private
  */
  events: Record<string, string> = {
    touchstart: 'touchStart',
    touchmove: 'touchMove',
    touchend: 'touchEnd',
    touchcancel: 'touchCancel',
    keydown: 'keyDown',
    keyup: 'keyUp',
    keypress: 'keyPress',
    mousedown: 'mouseDown',
    mouseup: 'mouseUp',
    contextmenu: 'contextMenu',
    click: 'click',
    dblclick: 'doubleClick',
    focusin: 'focusIn',
    focusout: 'focusOut',
    submit: 'submit',
    input: 'input',
    change: 'change',
    dragstart: 'dragStart',
    drag: 'drag',
    dragenter: 'dragEnter',
    dragleave: 'dragLeave',
    dragover: 'dragOver',
    drop: 'drop',
    dragend: 'dragEnd',
  };

  /**
    The root DOM element to which event listeners should be attached. Event
    listeners will be attached to the document unless this is overridden.

    Can be specified as a DOMElement or a selector string.

    The default body is a string since this may be evaluated before document.body
    exists in the DOM.

    @private
    @property rootElement
    @type DOMElement
    @default 'body'
  */
  rootElement: string | Element = 'body';

  _eventHandlers = Object.create(null);
  _didSetup = false;
  finalEventNameMapping: Record<string, string | null> | null = null;
  _sanitizedRootElement: Element | null = null;
  lazyEvents: Map<string, string | null> = new Map();
  _reverseEventNameMapping: Record<string, string> | null = null;

  constructor(owner?: Owner) {
    super(owner);

    if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
      registerDestructor(this, () => this._teardown());
    }
  }

  /**
    Sets up event listeners for standard browser events.

    This will be called after the browser sends a `DOMContentReady` event. By
    default, it will set up all of the listeners on the document body. If you
    would like to register the listeners on a different element, set the event
    dispatcher's `root` property.

    @private
    @method setup
    @param addedEvents {Object}
  */
  setup(addedEvents: Record<string, string | null>, _rootElement: string | Element | null): void {
    assert(
      'EventDispatcher should never be setup in fastboot mode. Please report this as an Ember bug.',
      (() => {
        let owner = getOwner(this);
        assert('[BUG] Missing owner', owner);

        // SAFETY: This is not guaranteed to be safe, but this is what we expect to be returned.
        let environment = owner.lookup('-environment:main') as BootEnvironment;

        return environment.isInteractive;
      })()
    );

    let events: Record<string, string | null> = (this.finalEventNameMapping = {
      ...(import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES
        ? this.events
        : get(this, 'events')),
      ...addedEvents,
    });
    this._reverseEventNameMapping = Object.keys(events).reduce((result, key) => {
      let eventName = events[key];
      return eventName ? { ...result, [eventName]: key } : result;
    }, {});
    let lazyEvents = this.lazyEvents;

    if (_rootElement !== undefined && _rootElement !== null) {
      if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
        this.rootElement = _rootElement;
      } else {
        set(this, 'rootElement', _rootElement);
      }
    }

    let specifiedRootElement = import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES
      ? this.rootElement
      : get(this, 'rootElement');

    let rootElement: Element | null =
      typeof specifiedRootElement !== 'string'
        ? specifiedRootElement
        : document.querySelector(specifiedRootElement);

    assert(`Could not find rootElement (${specifiedRootElement})`, rootElement);
    assert(
      `You cannot use the same root element (${specifiedRootElement}) multiple times in an Ember.Application`,
      !rootElement.classList.contains(ROOT_ELEMENT_CLASS)
    );
    assert(
      'You cannot make a new Ember.Application using a root element that is a descendent of an existing Ember.Application',
      (() => {
        let target = rootElement.parentNode;
        while (target instanceof Element) {
          if (target.classList.contains(ROOT_ELEMENT_CLASS)) {
            return false;
          }

          target = target.parentNode;
        }

        return true;
      })()
    );
    assert(
      'You cannot make a new Ember.Application using a root element that is an ancestor of an existing Ember.Application',
      !rootElement.querySelector(ROOT_ELEMENT_SELECTOR)
    );

    rootElement.classList.add(ROOT_ELEMENT_CLASS);

    assert(
      `Unable to add '${ROOT_ELEMENT_CLASS}' class to root element (${
        specifiedRootElement || rootElement.tagName
      }). Make sure you set rootElement to the body or an element in the body.`,
      rootElement.classList.contains(ROOT_ELEMENT_CLASS)
    );

    // save off the final sanitized root element (for usage in setupHandler)
    this._sanitizedRootElement = rootElement;

    // setup event listeners for the non-lazily setup events
    for (let event in events) {
      if (Object.prototype.hasOwnProperty.call(events, event)) {
        lazyEvents.set(event, events[event] ?? null);
      }
    }

    this._didSetup = true;
  }

  /**
    Setup event listeners for the given browser event name

    @private
    @method setupHandlerForBrowserEvent
    @param event the name of the event in the browser
  */
  setupHandlerForBrowserEvent(event: string) {
    assert('[BUG] Expected finalEventNameMapping to be set', this.finalEventNameMapping);
    assert('[BUG] Expected _santizedRootElement to be set', this._sanitizedRootElement);
    this.setupHandler(this._sanitizedRootElement, event, this.finalEventNameMapping[event] ?? null);
  }

  /**
    Setup event listeners for the given Ember event name (camel case)

    @private
    @method setupHandlerForEmberEvent
    @param eventName
  */
  setupHandlerForEmberEvent(eventName: string) {
    assert('[BUG] Expected _sanitizedRootElement to be set', this._sanitizedRootElement);

    let event = this._reverseEventNameMapping?.[eventName];

    if (event) {
      this.setupHandler(this._sanitizedRootElement, event, eventName);
    }
  }

  /**
    Registers an event listener on the rootElement. If the given event is
    triggered, the provided event handler will be triggered on the target view.

    If the target view does not implement the event handler, or if the handler
    returns `false`, the parent view will be called. The event will continue to
    bubble to each successive parent view until it reaches the top.

    @private
    @method setupHandler
    @param {Element} rootElement
    @param {String} event the name of the event in the browser
    @param {String} eventName the name of the method to call on the view
  */
  setupHandler(rootElement: Element, event: string, eventName: string | null) {
    if (eventName === null || !this.lazyEvents.has(event)) {
      return; // nothing to do
    }

    let viewHandler = (target: Element, event: Event) => {
      let view = getElementView(target);
      let result = true;

      if (view) {
        // SAFETY: As currently written, this is not safe. Though it seems to always be true.
        result = (view as Component).handleEvent(eventName, event);
      }

      return result;
    };

    let handleEvent = (this._eventHandlers[event] = (event: Event) => {
      let target = event.target;

      // Dragging selected text dispatches dragstart on the Text node, so start from its parent element.
      if (target instanceof Text) {
        target = target.parentElement;
      }

      assert(
        `[BUG] Received event without an Element target: ${event.type}, ${target}`,
        target instanceof Element
      );

      do {
        if (getElementView(target)) {
          if (viewHandler(target, event) === false) {
            event.preventDefault();
            event.stopPropagation();
            break;
          } else if (event.cancelBubble === true) {
            break;
          }
        }

        target = target.parentNode;
      } while (target instanceof Element);
    });

    rootElement.addEventListener(event, handleEvent);

    this.lazyEvents.delete(event);
  }

  /** Returns `false` when `setup` never ran. */
  _teardown(): boolean {
    if (this._didSetup === false) {
      return false;
    }

    let rootElement = this._sanitizedRootElement;

    if (!rootElement) {
      return false;
    }

    for (let event in this._eventHandlers) {
      rootElement.removeEventListener(event, this._eventHandlers[event]);
    }

    rootElement.classList.remove(ROOT_ELEMENT_CLASS);

    return true;
  }

  toString() {
    return '(EventDispatcher)';
  }
}

/**
  The classic `EventDispatcher` skips `EmberObject#destroy` when `setup`
  never ran.
*/
class ClassicEventDispatcher extends EventDispatcher {
  destroy() {
    if (!this._teardown()) {
      return this;
    }

    return super.destroy();
  }
}

const ExportedEventDispatcher = (
  import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES ? EventDispatcher : ClassicEventDispatcher
) as typeof EventDispatcher;
type ExportedEventDispatcher = EventDispatcher;

export default ExportedEventDispatcher;
