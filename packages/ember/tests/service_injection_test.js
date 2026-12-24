import Controller from '@ember/controller';
import Service, { service } from '@ember/service';
import { moduleFor, ApplicationTestCase } from 'internal-test-helpers';
import { precompileTemplate } from '@ember/template-compilation';

moduleFor(
  'Service Injection',
  class extends ApplicationTestCase {
    async ['@test Service can be injected and is resolved'](assert) {
      this.add(
        'controller:application',
        class extends Controller {
          @service('my-service')
          myService;
        }
      );
      let MyService = class extends Service {};
      this.add('service:my-service', MyService);
      this.add('template:application', precompileTemplate(''));

      await this.visit('/');

      let controller = this.applicationInstance.lookup('controller:application');
      assert.ok(controller.myService instanceof MyService);
    }
  }
);

moduleFor(
  'Service Injection with ES5 Getters',
  class extends ApplicationTestCase {
    async ['@test Service can be injected and is resolved without calling `get`'](assert) {
      this.add(
        'controller:application',
        class extends Controller {
          @service('my-service')
          myService;
        }
      );
      let MyService = class extends Service {
        get name() {
          return 'The service name';
        }
      };
      this.add('service:my-service', MyService);
      this.add('template:application', precompileTemplate(''));

      await this.visit('/');

      let controller = this.applicationInstance.lookup('controller:application');
      assert.ok(controller.myService instanceof MyService);
      assert.equal(controller.myService.name, 'The service name', 'service property accessible');
    }
  }
);
