import { getOwner } from '@ember/-internals/owner';
import { Container, Registry } from '@ember/-internals/container';
import ContainerProxy from '../../../../../../../@ember/-internals/runtime/lib/mixins/container_proxy';
import EmberObject from '@ember/object';
import { run, schedule } from '@ember/runloop';
import { expectDeprecation, moduleFor, AbstractTestCase, testUnless } from 'internal-test-helpers';
import { DEPRECATIONS } from '../../../../../../../@ember/-internals/deprecations';
import { destroy } from '@glimmer/destroyable';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let MIXIN = DEPRECATIONS.DEPRECATE_CONTAINER_PROXY_MIXIN;

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: @ember/-internals/runtime/mixins/container_proxy',
    class extends AbstractTestCase {
      beforeEach() {
        expectDeprecation(/The `ContainerProxyMixin` mixin is deprecated/, MIXIN.isEnabled);

        this.Owner = EmberObject.extend(ContainerProxy);
        this.instance = this.Owner.create();

        this.registry = new Registry();

        this.instance.__container__ = new Container(this.registry, {
          owner: this.instance,
        });
      }

      [`${testUnless(MIXIN.isRemoved)} @test provides ownerInjection helper method`](assert) {
        let result = this.instance.ownerInjection();

        assert.equal(getOwner(result), this.instance, 'returns an object with an associated owner');
      }

      [`${testUnless(MIXIN.isRemoved)} @test actions queue completes before destruction`](assert) {
        assert.expect(2);

        this.registry.register(
          'service:auth',
          class extends EmberObject {
            willDestroy() {
              assert.ok(getOwner(this).lookup('service:auth'), 'can still lookup');
            }
          }
        );

        let service = this.instance.lookup('service:auth');

        run(() => {
          schedule('actions', service, 'destroy');
          this.instance.destroy();
        });
      }

      [`${testUnless(
        MIXIN.isRemoved
      )} @test being destroyed by @ember/destroyable properly destroys the container and created instances`](
        assert
      ) {
        assert.expect(2);

        this.registry.register(
          'service:foo',
          class FooService extends EmberObject {
            willDestroy() {
              assert.ok(true, 'is properly destroyed');
            }
          }
        );

        this.instance.lookup('service:foo');

        run(() => {
          destroy(this.instance);
        });
      }
    }
  );
}
