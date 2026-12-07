import { AbstractTestCase, moduleFor } from 'internal-test-helpers';
import { cached, tracked } from '../..';

moduleFor(
  '@cached decorator: get',
  class extends AbstractTestCase {
    '@test it works'() {
      let assert = this.assert;

      class Person {
        @tracked firstName = 'Jen';
        @tracked lastName = 'Weber';

        @cached
        get fullName() {
          let fullName = `${this.firstName} ${this.lastName}`;

          assert.step(fullName);
          return fullName;
        }
      }

      let person = new Person();

      assert.verifySteps([], 'getter is not called after class initialization');

      assert.strictEqual(person.fullName, 'Jen Weber');
      assert.verifySteps(['Jen Weber'], 'getter was called after property access');

      assert.strictEqual(person.fullName, 'Jen Weber');
      assert.verifySteps([], 'getter was not called again after repeated property access');

      person.firstName = 'Kenneth';
      assert.verifySteps([], 'changing a property does not trigger an eager re-computation');

      assert.strictEqual(person.fullName, 'Kenneth Weber');
      assert.verifySteps(['Kenneth Weber'], 'accessing the property triggers a re-computation');

      assert.strictEqual(person.fullName, 'Kenneth Weber');
      assert.verifySteps([], 'getter was not called again after repeated property access');

      person.lastName = 'Larsen';
      assert.verifySteps([], 'changing a property does not trigger an eager re-computation');

      assert.strictEqual(person.fullName, 'Kenneth Larsen');
      assert.verifySteps(['Kenneth Larsen'], 'accessing the property triggers a re-computation');
    }

    '@test it has a separate cache per class instance'() {
      let assert = this.assert;

      class Person {
        @tracked firstName;
        @tracked lastName;

        constructor(firstName, lastName) {
          this.firstName = firstName;
          this.lastName = lastName;
        }

        @cached
        get fullName() {
          let fullName = `${this.firstName} ${this.lastName}`;
          assert.step(fullName);
          return fullName;
        }
      }

      let jen = new Person('Jen', 'Weber');
      let chris = new Person('Chris', 'Garrett');

      assert.verifySteps([], 'getter is not called after class initialization');

      assert.strictEqual(jen.fullName, 'Jen Weber');
      assert.verifySteps(['Jen Weber'], 'getter was called after property access');

      assert.strictEqual(jen.fullName, 'Jen Weber');
      assert.verifySteps([], 'getter was not called again after repeated property access');

      assert.strictEqual(chris.fullName, 'Chris Garrett', 'other instance has a different value');
      assert.verifySteps(['Chris Garrett'], 'getter was called after property access');

      assert.strictEqual(chris.fullName, 'Chris Garrett');
      assert.verifySteps([], 'getter was not called again after repeated property access');

      chris.lastName = 'Manson';
      assert.verifySteps([], 'changing a property does not trigger an eager re-computation');

      assert.strictEqual(jen.fullName, 'Jen Weber', 'other instance is unaffected');
      assert.verifySteps([], 'getter was not called again after repeated property access');

      assert.strictEqual(chris.fullName, 'Chris Manson');
      assert.verifySteps(['Chris Manson'], 'getter was called after property access');

      assert.strictEqual(jen.fullName, 'Jen Weber', 'other instance is unaffected');
      assert.verifySteps([], 'getter was not called again after repeated property access');
    }

    '@test a getter can read the same getter on another instance'() {
      let assert = this.assert;

      class Folder {
        @tracked size;

        constructor(name, size, children = []) {
          this.name = name;
          this.size = size;
          this.children = children;
        }

        @cached
        get total() {
          assert.step(this.name);

          let total = 0;

          for (let child of this.children) {
            total += child.total;
          }

          return total + this.size;
        }
      }

      let photos = new Folder('photos', 1);
      let music = new Folder('music', 2);
      let root = new Folder('root', 4, [photos, music]);

      assert.strictEqual(root.total, 7);
      assert.verifySteps(['root', 'photos', 'music'], 'each instance computed its own value');

      assert.strictEqual(photos.total, 1);
      assert.strictEqual(music.total, 2);
      assert.strictEqual(root.total, 7);
      assert.verifySteps([], 'each instance kept its own value');

      music.size = 20;

      assert.strictEqual(root.total, 25);
      assert.verifySteps(['root', 'music'], 'only the instances that changed computed again');

      root.size = 40;

      assert.strictEqual(root.total, 61);
      assert.verifySteps(['root'], 'the values of the other instances were reused');
    }

    '@test a getter can read the getter that it overrides'() {
      let assert = this.assert;

      class Person {
        @tracked name = 'Jen';

        @cached
        get label() {
          assert.step('Person');
          return this.name;
        }
      }

      class Admin extends Person {
        @tracked role = 'admin';

        @cached
        get label() {
          assert.step('Admin');
          return `${super.label} (${this.role})`;
        }
      }

      let admin = new Admin();
      let person = new Person();

      assert.strictEqual(admin.label, 'Jen (admin)');
      assert.verifySteps(['Admin', 'Person']);

      assert.strictEqual(person.label, 'Jen');
      assert.verifySteps(['Person'], 'an instance of the parent class has its own cache');

      admin.role = 'owner';

      assert.strictEqual(admin.label, 'Jen (owner)');
      assert.verifySteps(['Admin'], 'the value of the overridden getter was reused');

      admin.name = 'Kenneth';

      assert.strictEqual(admin.label, 'Kenneth (owner)');
      assert.verifySteps(['Admin', 'Person']);
      assert.strictEqual(person.label, 'Jen', 'other instance is unaffected');
      assert.verifySteps([]);
    }

    '@test an error in the getter reaches the caller'() {
      let assert = this.assert;

      class Person {
        @tracked name;

        constructor(name) {
          this.name = name;
        }

        @cached
        get upperName() {
          assert.step(String(this.name));
          return this.name.toUpperCase();
        }
      }

      let broken = new Person(null);
      let jen = new Person('Jen');

      assert.throws(() => broken.upperName, TypeError, 'the error was thrown');
      assert.verifySteps(['null']);

      assert.strictEqual(jen.upperName, 'JEN', 'other instance is unaffected by the error');
      assert.verifySteps(['Jen']);

      broken.name = 'Chris';

      assert.strictEqual(broken.upperName, 'CHRIS', 'the getter runs again after a change');
      assert.verifySteps(['Chris']);
      assert.strictEqual(jen.upperName, 'JEN');
      assert.verifySteps([], 'other instance still has its value');
    }

    '@test an error in a nested getter does not affect later reads'() {
      let assert = this.assert;

      class Item {
        @tracked value;

        constructor(value, next) {
          this.value = value;
          this.next = next;
        }

        @cached
        get text() {
          let rest = this.next ? this.next.text : '';

          return this.value.toUpperCase() + rest;
        }
      }

      let last = new Item(null);
      let first = new Item('a', last);
      let other = new Item('b');

      assert.throws(() => first.text, TypeError, 'the error of the nested getter was thrown');
      assert.strictEqual(other.text, 'B', 'other instance is unaffected by the error');

      last.value = 'c';

      assert.strictEqual(first.text, 'AC', 'both getters run again after a change');
      assert.strictEqual(last.text, 'C');
    }

    '@test it works as a standard decorator'() {
      let assert = this.assert;

      class Person {
        @tracked name;

        constructor(name) {
          this.name = name;
        }
      }

      // The test build compiles decorators in the legacy form.
      // This calls `cached` the way that a standard getter decorator is called.
      let upperName = cached(
        function () {
          assert.step(this.name);
          return this.name.toUpperCase();
        },
        { kind: 'getter', name: 'upperName' }
      );

      Object.defineProperty(Person.prototype, 'upperName', { get: upperName });

      let jen = new Person('Jen');
      let chris = new Person('Chris');

      assert.strictEqual(jen.upperName, 'JEN');
      assert.strictEqual(chris.upperName, 'CHRIS', 'other instance has a different value');
      assert.verifySteps(['Jen', 'Chris']);

      assert.strictEqual(jen.upperName, 'JEN');
      assert.strictEqual(chris.upperName, 'CHRIS');
      assert.verifySteps([], 'getter was not called again after repeated property access');

      chris.name = 'Kenneth';

      assert.strictEqual(jen.upperName, 'JEN', 'other instance is unaffected');
      assert.strictEqual(chris.upperName, 'KENNETH');
      assert.verifySteps(['Kenneth'], 'getter was called again after a change');
    }
  }
);
