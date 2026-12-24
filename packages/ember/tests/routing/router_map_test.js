import { moduleFor, ApplicationTestCase } from 'internal-test-helpers';
import Router from '@ember/routing/router';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'Router.map',
  class extends ApplicationTestCase {
    ['@test Router.map returns an Ember Router class'](assert) {
      assert.expect(1);

      let ret = this.router.map(function () {
        this.route('hello');
      });

      assert.ok(ret.prototype instanceof Router);
    }

    async ['@test Router.map can be called multiple times'](assert) {
      assert.expect(2);

      this.add('template:hello', precompileTemplate('Hello!'));
      this.add('template:goodbye', precompileTemplate('Goodbye!'));

      this.router.map(function () {
        this.route('hello');
      });

      this.router.map(function () {
        this.route('goodbye');
      });

      await this.visit('/hello');
      this.assertText('Hello!');

      await this.visit('/goodbye');
      this.assertText('Goodbye!');
    }
  }
);
