import NoneLocation from '@ember/routing/none-location';
import { moduleFor, AbstractTestCase, buildOwner, runDestroy } from 'internal-test-helpers';

let owner, location;

function createLocation(props) {
  owner = buildOwner();
  owner.register('location:none', NoneLocation);
  location = owner.lookup('location:none');
  Object.assign(location, props);
}

moduleFor(
  'NoneLocation',
  class extends AbstractTestCase {
    teardown() {
      runDestroy(owner);
      owner = location = null;
    }

    ['@test NoneLocation.formatURL() returns the current url always appending rootURL'](assert) {
      createLocation({
        rootURL: '/en/',
      });

      assert.equal(location.formatURL('/foo/bar'), '/en/foo/bar');
    }

    ['@test NoneLocation.getURL() returns the current path minus rootURL'](assert) {
      createLocation({
        rootURL: '/foo/',
        path: '/foo/bar',
      });

      assert.equal(location.getURL(), '/bar');
    }

    ['@test NoneLocation.getURL() will remove the rootURL only from the beginning of a url'](
      assert
    ) {
      createLocation({
        rootURL: '/bar/',
        path: '/foo/bar/baz',
      });

      assert.equal(location.getURL(), '/foo/bar/baz');
    }

    ['@test NoneLocation.getURL() will not remove the rootURL when only a partial match'](assert) {
      createLocation({
        rootURL: '/bar/',
        path: '/bars/baz',
      });

      assert.equal(location.getURL(), '/bars/baz');
    }

    ['@test NoneLocation.getURL() treats regex metacharacters in rootURL literally'](assert) {
      createLocation({
        rootURL: '/a.c/',
        path: '/axc/secret',
      });

      assert.equal(location.getURL(), '/axc/secret');
    }

    ['@test NoneLocation.getURL() strips the rootURL when it has an extra trailing slash'](assert) {
      createLocation({
        rootURL: '/foo//',
        path: '/foo//bar',
      });

      assert.equal(location.getURL(), '/bar');
    }
  }
);
