import Route from '@ember/routing/route';

import { moduleFor, ApplicationTestCase } from 'internal-test-helpers';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'The example renders correctly',
  class extends ApplicationTestCase {
    async ['@test Render index template into application outlet'](assert) {
      this.add('template:application', precompileTemplate('{{outlet}}'));
      this.add(
        'template:index',
        precompileTemplate(
          '<h1>People</h1><ul>{{#each @model as |person|}}<li>Hello, <b>{{person.fullName}}</b>!</li>{{/each}}</ul>'
        )
      );

      class Person {
        constructor(firstName, lastName) {
          this.firstName = firstName;
          this.lastName = lastName;
        }

        get fullName() {
          return `${this.firstName} ${this.lastName}`;
        }
      }

      this.add(
        'route:index',
        class extends Route {
          model() {
            return [new Person('Tom', 'Dale'), new Person('Yehuda', 'Katz')];
          }
        }
      );

      await this.visit('/');

      let $ = this.$();

      assert.equal($.findAll('h1').text(), 'People');
      assert.equal($.findAll('li').length, 2);
      assert.equal($.findAll('li:nth-of-type(1)').text(), 'Hello, Tom Dale!');
      assert.equal($.findAll('li:nth-of-type(2)').text(), 'Hello, Yehuda Katz!');
    }
  }
);
