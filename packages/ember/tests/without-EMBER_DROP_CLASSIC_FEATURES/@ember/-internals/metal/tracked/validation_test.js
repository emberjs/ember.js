import {
  computed,
  defineProperty,
  get,
  set,
  tagForProperty,
  tracked,
  notifyPropertyChange,
} from '@ember/-internals/metal';
import { AbstractTestCase, moduleFor } from 'internal-test-helpers';
import { track, valueForTag, validateTag } from '@glimmer/validator';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: @tracked get validation',
    class extends AbstractTestCase {
      [`@test interaction with Ember object model (Ember computed property depending on tracked property)`](
        assert
      ) {
        class EmberObject {
          constructor(name) {
            this.name = name;
          }
        }

        defineProperty(
          EmberObject.prototype,
          'full',
          computed('name.first', 'name.last', function () {
            let name = get(this, 'name');
            return `${name.first} ${name.last}`;
          })
        );

        class Name {
          @tracked first;
          @tracked last;

          constructor(first, last) {
            this.first = first;
            this.last = last;
          }
        }

        let tom = new Name('Tom', 'Dale');
        let obj = new EmberObject(tom);

        let tag = tagForProperty(obj, 'full');
        let full = get(obj, 'full');
        assert.equal(full, 'Tom Dale');

        let snapshot = valueForTag(tag);
        assert.equal(validateTag(tag, snapshot), true);

        tom.first = 'Thomas';
        assert.equal(
          validateTag(tag, snapshot),
          false,
          'invalid after setting with tracked properties'
        );

        assert.equal(get(obj, 'full'), 'Thomas Dale');
        snapshot = valueForTag(tag);

        assert.equal(validateTag(tag, snapshot), true);
      }

      ['@test interaction with the Ember object model (paths going through tracked properties)'](
        assert
      ) {
        let self;
        class EmberObject {
          contact;
          constructor(contact) {
            this.contact = contact;
            self = this;
          }
        }

        defineProperty(
          EmberObject.prototype,
          'full',
          computed('contact.name.first', 'contact.name.last', function () {
            let contact = get(self, 'contact');
            return `${get(contact.name, 'first')} ${get(contact.name, 'last')}`;
          })
        );

        class Contact {
          @tracked name = undefined;
          constructor(name) {
            this.name = name;
          }
        }

        class EmberName {
          first;
          last;
          constructor(first, last) {
            this.first = first;
            this.last = last;
          }
        }

        let tom = new EmberName('Tom', 'Dale');
        let contact = new Contact(tom);
        let obj = new EmberObject(contact);

        let tag = tagForProperty(obj, 'full');
        let full = get(obj, 'full');
        assert.equal(full, 'Tom Dale');

        let snapshot = valueForTag(tag);
        assert.equal(validateTag(tag, snapshot), true);

        set(tom, 'first', 'Thomas');
        assert.equal(validateTag(tag, snapshot), false, 'invalid after setting with Ember.set');

        assert.equal(get(obj, 'full'), 'Thomas Dale');
        snapshot = valueForTag(tag);

        tom = contact.name = new EmberName('T', 'Dale');
        assert.equal(validateTag(tag, snapshot), false, 'invalid after setting with Ember.set');

        assert.equal(get(obj, 'full'), 'T Dale');
        snapshot = valueForTag(tag);

        set(tom, 'first', 'Tizzle');
        assert.equal(validateTag(tag, snapshot), false, 'invalid after setting with Ember.set');

        assert.equal(get(obj, 'full'), 'Tizzle Dale');
      }

      ['@test ember get interaction with arrays'](assert) {
        class EmberObject {
          array = [];
        }

        let obj = new EmberObject();
        let array;

        let tag = track(() => (array = get(obj, 'array')));
        let snapshot = valueForTag(tag);

        assert.deepEqual(array, []);
        assert.equal(validateTag(tag, snapshot), true);

        array.push(1);
        notifyPropertyChange(array, '[]');
        assert.equal(
          validateTag(tag, snapshot),
          false,
          'invalid after pushing an object and notifying on the array'
        );
      }

      ['@test native get interaction with arrays'](assert) {
        class EmberObject {
          @tracked array = [];
        }

        let obj = new EmberObject();
        let array;

        let tag = track(() => (array = obj.array));
        let snapshot = valueForTag(tag);

        assert.deepEqual(array, []);
        assert.equal(validateTag(tag, snapshot), true);

        array.push(1);
        notifyPropertyChange(array, '[]');
        assert.equal(
          validateTag(tag, snapshot),
          false,
          'invalid after pushing an object and notifying on the array'
        );
      }

      ['@test get() does not entangle in the autotracking stack until after retrieving the value'](
        assert
      ) {
        assert.expect(0);

        class EmberObject {
          get foo() {
            notifyPropertyChange(this, 'foo');

            return 123;
          }
        }

        let obj = new EmberObject();

        track(() => {
          get(obj, 'foo');
        });
      }
    }
  );
}
