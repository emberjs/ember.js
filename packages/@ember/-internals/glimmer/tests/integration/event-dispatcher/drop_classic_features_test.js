import { EventDispatcher } from '@ember/-internals/views';
import { getOwner } from '@ember/owner';
import EmberObject from '@ember/object/lib/ember-object';
import { isDestroyed, registerDestructor } from '@ember/destroyable';
import { RenderingTestCase, moduleFor, runDestroy } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: EventDispatcher',
    class extends RenderingTestCase {
      getBootOptions() {
        return {
          skipEventDispatcher: true,
        };
      }

      ['@test EventDispatcher extends no other class'](assert) {
        let base = Object.getPrototypeOf(EventDispatcher);

        assert.strictEqual(Object.getPrototypeOf(base), Function.prototype);
        assert.strictEqual(Object.getPrototypeOf(base.prototype), Object.prototype);
        assert.false(EventDispatcher.prototype instanceof EmberObject);
      }

      ['@test the owner passes itself to the constructor'](assert) {
        let dispatcher = this.owner.lookup('event_dispatcher:main');

        assert.ok(dispatcher instanceof EventDispatcher);
        assert.strictEqual(getOwner(dispatcher), this.owner);
        assert.false('destroy' in dispatcher, 'an event dispatcher has no destroy method');
      }

      ['@test create() assigns its properties after the class fields'](assert) {
        class MainDispatcher extends EventDispatcher {
          name = 'field';
          other = 'field';
        }

        let dispatcher = MainDispatcher.create({ name: 'prop' });

        assert.strictEqual(dispatcher.name, 'prop', 'the property replaces the class field');
        assert.strictEqual(dispatcher.other, 'field', 'a class field without a property stays');
      }

      ['@test setup sets the root element'](assert) {
        let dispatcher = this.owner.lookup('event_dispatcher:main');
        this.element.innerHTML = '<div id="app"></div>';

        dispatcher.setup({}, '#app');

        assert.strictEqual(dispatcher.rootElement, '#app');
        assert.true(this.element.querySelector('#app').classList.contains('ember-application'));
      }

      ['@test destroying the dispatcher removes its listeners'](assert) {
        let dispatcher = this.owner.lookup('event_dispatcher:main');
        registerDestructor(dispatcher, () => assert.step('destructor'));
        this.element.innerHTML = '<div id="app"></div>';
        let app = this.element.querySelector('#app');

        dispatcher.setup({}, app);
        dispatcher.setupHandlerForBrowserEvent('click');

        let removed = [];
        let removeEventListener = app.removeEventListener;
        app.removeEventListener = function (event, handler) {
          removed.push(event);
          return removeEventListener.call(this, event, handler);
        };

        runDestroy(dispatcher);

        assert.verifySteps(['destructor']);
        assert.deepEqual(removed, ['click']);
        assert.false(app.classList.contains('ember-application'));
        assert.true(isDestroyed(dispatcher));
      }
    }
  );
}
