import { getOwner } from '@ember/-internals/owner';
import Controller from '@ember/controller';
import Application from '@ember/application';
import Component from '@glimmer/component';
import { setComponentTemplate } from '@glimmer/manager';
import Service, { overrideService, service } from '@ember/service';
import { _ProxyMixin } from '@ember/-internals/runtime';
import {
  expectDeprecation,
  moduleFor,
  ApplicationTestCase,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { computed } from '@ember/object';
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
      assert.ok(controller.get('myService') instanceof MyService);
    }

    async [`${testUnless(
      DEPRECATIONS.DEPRECATE_PROXY_MIXIN.isRemoved || import.meta.env?.EMBER_DROP_CLASSIC_FEATURES
    )} @test Service can be an object proxy and access owner in init GH#16484`](assert) {
      expectDeprecation(
        /The `ProxyMixin` mixin is deprecated/,
        DEPRECATIONS.DEPRECATE_PROXY_MIXIN.isEnabled
      );

      let serviceOwner;

      this.add(
        'controller:application',
        class extends Controller {
          @service('my-service')
          myService;
        }
      );
      let MyService = class extends Service.extend(_ProxyMixin) {
        init() {
          super.init(...arguments);

          serviceOwner = getOwner(this);
        }
      };
      this.add('service:my-service', MyService);
      this.add('template:application', precompileTemplate(''));

      let instance = await this.visit('/');

      let controller = this.applicationInstance.lookup('controller:application');
      assert.ok(controller.get('myService') instanceof MyService);
      assert.equal(serviceOwner, instance, 'should be able to `getOwner` in init');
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
        @computed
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

moduleFor(
  'Service Injection with class keys',
  class extends ApplicationTestCase {
    // Keeps `instanceInitializer` from leaking between tests.
    createApplication(options) {
      return super.createApplication(options, class extends Application {});
    }

    async ['@test a component injects by class, and an instance initializer overrides it'](assert) {
      class Greeter {
        greet() {
          return 'hello';
        }
      }

      class MockGreeter extends Greeter {
        greet() {
          return 'stubbed';
        }
      }

      class Greeting extends Component {
        @service(Greeter) greeter;
      }

      this.application.instanceInitializer({
        name: 'override-greeter',
        initialize(applicationInstance) {
          overrideService(applicationInstance, Greeter, MockGreeter);
        },
      });

      this.add(
        'component:greeting',
        setComponentTemplate(precompileTemplate('{{this.greeter.greet}}'), Greeting)
      );
      this.add('template:application', precompileTemplate('<Greeting />'));

      await this.visit('/');

      this.assertText('stubbed');
      assert.ok(service(this.applicationInstance, Greeter) instanceof MockGreeter);
    }
  }
);
