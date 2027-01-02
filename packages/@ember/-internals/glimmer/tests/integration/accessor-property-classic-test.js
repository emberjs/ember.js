// A getter, an accessor pair or a computed property of a classic component, or
// of a route's controller, that a template reads stays what its object
// defines: the template follows the value, a read in JavaScript runs the
// getter, a write (in JavaScript, or through `(mut)` in the template) runs the
// setter, and the object gets no property of its own in the getter's place. A
// write through `(mut)` to a field of the controller is the controller's too.
// accessor-property-test.gjs states the same for a Glimmer component and the
// objects its template reaches.
import {
  ApplicationTestCase,
  RenderingTestCase,
  expectClassicComponentDeprecation,
  moduleFor,
  runTask,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import Controller from '@ember/controller';
import { computed, set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import { cached, tracked } from '@glimmer/tracking';

import { Component } from '../utils/helpers';

// A build with the UNSTABLE_EMBER_DROP_CLASSIC_FEATURES flag has no computed
// properties, and neither it nor one with the classic `Component` removed has
// classic components.
const NO_COMPUTED = Boolean(import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES);
const NO_CLASSIC_COMPONENT = DEPRECATIONS.DEPRECATE_EMBER_COMPONENT.isRemoved || NO_COMPUTED;

// What a getter that holds no value of its own reads.
class State {
  @tracked flag = true;
}

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

const CONDITIONS = precompileTemplate(
  '{{#if this.flag}}yes{{/if}}{{#unless this.flag}}no{{/unless}}[{{this.flag}}]'
);

moduleFor(
  'A getter or an accessor pair read by the template of a classic component',
  class extends RenderingTestCase {
    // Renders the component with `CONDITIONS` as its template and returns the
    // instance.
    renderWith(ComponentClass) {
      let instance = null;
      this.owner.register(
        'component:x-flag',
        setComponentTemplate(
          CONDITIONS,
          class extends ComponentClass {
            init() {
              super.init(...arguments);
              instance = this;
            }
          }
        )
      );
      this.render('<XFlag />');
      return instance;
    }

    [`${testUnless(NO_CLASSIC_COMPONENT)} a computed property`](assert) {
      expectClassicComponentDeprecation();
      let instance = this.renderWith(
        Component.extend({
          source: true,
          flag: computed('source', function () {
            return this.source;
          }),
        })
      );
      this.assertText('yes[true]');

      runTask(() => set(instance, 'source', false));
      this.assertText('no[false]');
      assert.false(instance.flag, 'a read in JavaScript returns the value');

      runTask(() => set(instance, 'source', true));
      this.assertText('yes[true]');
      assert.true(instance.flag, 'in JavaScript too');
      assert.false(hasOwn(instance, 'flag'), 'the instance has no property of its own');
    }

    [`${testUnless(NO_CLASSIC_COMPONENT)} a computed property with a setter`](assert) {
      expectClassicComponentDeprecation();
      let calls = 0;
      let instance = this.renderWith(
        Component.extend({
          source: true,
          flag: computed('source', {
            get() {
              return this.source;
            },
            set(_key, value) {
              calls++;
              set(this, 'source', value);
              return value;
            },
          }),
        })
      );
      this.assertText('yes[true]');

      runTask(() => set(instance, 'source', false));
      this.assertText('no[false]');
      assert.false(instance.flag, 'a read in JavaScript returns the value');
      assert.false(hasOwn(instance, 'flag'), 'the instance has no property of its own');

      runTask(() => set(instance, 'flag', true));
      this.assertText('yes[true]');
      assert.strictEqual(calls, 1, 'a write runs the setter');
      assert.true(instance.source, 'which wrote what it writes');

      runTask(() => set(instance, 'source', false));
      this.assertText('no[false]');
    }

    [`${testUnless(NO_CLASSIC_COMPONENT)} an accessor pair of the class over a tracked field`](
      assert
    ) {
      expectClassicComponentDeprecation();
      let calls = 0;
      let instance = this.renderWith(
        class extends Component {
          @tracked _flag = true;
          get flag() {
            return this._flag;
          }
          set flag(value) {
            calls++;
            this._flag = value;
          }
        }
      );
      this.assertText('yes[true]');

      runTask(() => (instance._flag = false));
      this.assertText('no[false]');
      assert.false(instance.flag, 'a read in JavaScript returns the value');

      runTask(() => (instance.flag = true));
      this.assertText('yes[true]');
      assert.strictEqual(calls, 1, 'a write runs the setter');

      runTask(() => (instance._flag = false));
      this.assertText('no[false]');
      assert.false(hasOwn(instance, 'flag'), 'the instance has no property of its own');
    }

    [`${testUnless(NO_CLASSIC_COMPONENT)} a getter of the class`](assert) {
      expectClassicComponentDeprecation();
      let state = new State();
      let instance = this.renderWith(
        class extends Component {
          get flag() {
            return state.flag;
          }
        }
      );
      this.assertText('yes[true]');

      runTask(() => (state.flag = false));
      this.assertText('no[false]');
      assert.false(instance.flag, 'a read in JavaScript returns the value');

      runTask(() => (state.flag = true));
      this.assertText('yes[true]');
      assert.false(hasOwn(instance, 'flag'), 'the instance has no property of its own');
    }
  }
);

moduleFor(
  "A getter or an accessor pair read by a route's template",
  class extends ApplicationTestCase {
    // Visits the index route, whose template is `template` and whose
    // controller is of `ControllerClass`, and returns the controller.
    async visitWith(ControllerClass, template = CONDITIONS) {
      this.add('controller:index', ControllerClass);
      this.add('template:index', template);
      await this.visit('/');
      return this.applicationInstance.lookup('controller:index');
    }

    async ['@test a getter of the controller that reads a tracked value of another object'](
      assert
    ) {
      let state = new State();
      let controller = await this.visitWith(
        class extends Controller {
          get flag() {
            return state.flag;
          }
        }
      );
      this.assertText('yes[true]');

      runTask(() => (state.flag = false));
      this.assertText('no[false]');
      assert.false(controller.flag, 'a read in JavaScript returns the value');

      runTask(() => (state.flag = true));
      this.assertText('yes[true]');
      assert.false(hasOwn(controller, 'flag'), 'the controller has no property of its own');
    }

    async ['@test a @cached getter of the controller'](assert) {
      let state = new State();
      let controller = await this.visitWith(
        class extends Controller {
          @cached
          get flag() {
            return state.flag;
          }
        }
      );
      this.assertText('yes[true]');

      runTask(() => (state.flag = false));
      this.assertText('no[false]');
      assert.false(controller.flag, 'a read in JavaScript returns the value');

      runTask(() => (state.flag = true));
      this.assertText('yes[true]');
    }

    async [`${testUnless(NO_COMPUTED)} a computed property of the controller`](assert) {
      let controller = await this.visitWith(
        class extends Controller {
          source = true;
          @computed('source')
          get flag() {
            return this.source;
          }
        }
      );
      this.assertText('yes[true]');

      runTask(() => set(controller, 'source', false));
      this.assertText('no[false]');
      assert.false(controller.flag, 'a read in JavaScript returns the value');

      runTask(() => set(controller, 'source', true));
      this.assertText('yes[true]');
    }

    async ['@test an accessor pair of the controller over a tracked field'](assert) {
      let calls = 0;
      let controller = await this.visitWith(
        class extends Controller {
          @tracked _flag = true;
          get flag() {
            return this._flag;
          }
          set flag(value) {
            calls++;
            this._flag = value;
          }
        }
      );
      this.assertText('yes[true]');

      runTask(() => (controller._flag = false));
      this.assertText('no[false]');

      runTask(() => (controller.flag = true));
      this.assertText('yes[true]');
      assert.strictEqual(calls, 1, 'a write runs the setter');
      assert.false(hasOwn(controller, 'flag'), 'the controller has no property of its own');
    }

    async ['@test a write through (mut) runs the setter of the controller'](assert) {
      let calls = 0;
      let controller = await this.visitWith(
        class extends Controller {
          @tracked _flag = true;
          get flag() {
            return this._flag;
          }
          set flag(value) {
            calls++;
            this._flag = value;
          }
        },
        precompileTemplate(
          '<button {{on "click" (fn (mut this.flag) false)}}>[{{this.flag}}]</button>'
        )
      );
      this.assertText('[true]');

      runTask(() => this.element.querySelector('button').click());
      this.assertText('[false]');
      assert.strictEqual(calls, 1, 'the write runs the setter');
      assert.false(controller.flag, 'the controller has the value');

      runTask(() => (controller.flag = true));
      this.assertText('[true]');
    }

    async ["@test a write through (mut) to a field of the controller is the controller's"](assert) {
      let controller = await this.visitWith(
        class extends Controller {
          flag = true;
        },
        precompileTemplate(
          '<button {{on "click" (fn (mut this.flag) false)}}>[{{this.flag}}]</button>'
        )
      );
      this.assertText('[true]');

      runTask(() => this.element.querySelector('button').click());
      this.assertText('[false]');
      assert.false(controller.flag, 'the controller has the value');

      runTask(() => set(controller, 'flag', true));
      this.assertText('[true]');
    }
  }
);
