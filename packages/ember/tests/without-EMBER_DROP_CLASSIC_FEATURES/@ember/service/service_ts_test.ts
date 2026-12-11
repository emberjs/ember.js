import Service, { inject, service } from '@ember/service';
import EmberObject from '@ember/object';
import {
  AbstractTestCase,
  buildOwner,
  expectDeprecation,
  moduleFor,
  runDestroy,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '../../../../../@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: inject - decorator (TS)',
    class extends AbstractTestCase {
      [`${testUnless(
        DEPRECATIONS.DEPRECATE_IMPORT_INJECT.isRemoved
      )} @test works with native decorators`](assert: QUnit['assert']) {
        expectDeprecation(
          /Importing `inject` from `@ember\/service` is deprecated. Please import `service` instead./,
          DEPRECATIONS.DEPRECATE_IMPORT_INJECT.isEnabled
        );

        let owner = buildOwner();

        class MainService extends Service {}

        class Foo extends EmberObject {
          @inject('main') main!: MainService;
        }

        owner.register('service:main', MainService);
        owner.register('foo:main', Foo);

        let foo = owner.lookup('foo:main') as Foo;

        assert.ok(foo.main instanceof Service, 'service injected correctly');

        runDestroy(owner);
      }

      [`${testUnless(
        DEPRECATIONS.DEPRECATE_IMPORT_INJECT.isRemoved
      )} @test uses the decorated property key if not provided`](assert: QUnit['assert']) {
        expectDeprecation(
          /Importing `inject` from `@ember\/service` is deprecated. Please import `service` instead./,
          DEPRECATIONS.DEPRECATE_IMPORT_INJECT.isEnabled
        );

        let owner = buildOwner();

        class MainService extends Service {}

        class Foo extends EmberObject {
          @inject main!: MainService;
        }

        owner.register('service:main', MainService);
        owner.register('foo:main', Foo);

        let foo = owner.lookup('foo:main') as Foo;

        assert.ok(foo.main instanceof Service, 'service injected correctly');

        runDestroy(owner);
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: service - decorator (TS)',
    class extends AbstractTestCase {
      ['@test works with native decorators'](assert: QUnit['assert']) {
        let owner = buildOwner();

        class MainService extends Service {}

        class Foo extends EmberObject {
          @service('main') main!: MainService;
        }

        owner.register('service:main', MainService);
        owner.register('foo:main', Foo);

        let foo = owner.lookup('foo:main') as Foo;

        assert.ok(foo.main instanceof Service, 'service injected correctly');

        runDestroy(owner);
      }

      ['@test uses the decorated property key if not provided'](assert: QUnit['assert']) {
        let owner = buildOwner();

        class MainService extends Service {}

        class Foo extends EmberObject {
          @service main!: MainService;
        }

        owner.register('service:main', MainService);
        owner.register('foo:main', Foo);

        let foo = owner.lookup('foo:main') as Foo;

        assert.ok(foo.main instanceof Service, 'service injected correctly');

        runDestroy(owner);
      }
    }
  );
}
